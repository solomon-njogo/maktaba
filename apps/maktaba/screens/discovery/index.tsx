import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SymbolView } from 'expo-symbols';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  DiscoveryBookModal,
  type DiscoverySelectableBook,
} from '@/components/discovery-book-modal';
import { useLibrary } from '@/components/library-provider';
import { BookRow } from '@/components/ui/book-row';
import { CoverStack } from '@/components/ui/cover-stack';
import { ScreenHeader } from '@/components/ui/screen-header';
import { Section } from '@/components/ui/section';
import {
  ACCENT,
  BORDER,
  CARD,
  INK,
  MUTED,
  ON_ACCENT,
  PAPER,
} from '@/constants/MaktabaPalette';
import {
  ApiError,
  enrichCatalogCandidate,
  fetchDiscovery,
  searchCatalog,
} from '@/lib/api/books';
import {
  buildExclusionIndex,
  buildRetrievalPlan,
  buildTasteProfile,
  isBookInLibrary,
  rankDiscoveryCandidates,
  toTasteSummary,
  type DiscoveryCandidateInput,
} from '@/lib/discovery-engine';
import { CURATED_GENRES } from '@/lib/genres';
import { cleanIsbnString, isCompleteIsbn } from '@/lib/isbn';
import { createLocalBook } from '@/lib/offline/books-repository';
import { coverSources, groupBooksByGenre } from '@/lib/shelf';
import { localToday, STATUS_META } from '@/lib/status';
import type {
  BookStatus,
  CatalogSearchCandidate,
  DiscoveryLibrarySeed,
  DiscoveryRecommendation,
  DiscoveryResponse,
  DiscoveryTasteSummary,
} from '@/types/books';

function cleanClientDescription(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const text = raw
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/^\s*\[\d+\]:\s*\S+.*$/gm, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\[([^\]]+)\]\[\d+\]/g, '$1')
    .replace(/^\s*[-_*]{3,}\s*$/gm, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/(^|\s)\*([^*\n]+)\*(?=\s|[.,!?;:]|$)/g, '$1$2')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
  return text || undefined;
}

async function fetchClientOpenLibrarySynopsis(
  candidate: CatalogSearchCandidate,
  signal: AbortSignal
): Promise<string | undefined> {
  const extractDesc = (data: { description?: string | { value?: string } }) =>
    cleanClientDescription(
      typeof data.description === 'string'
        ? data.description
        : data.description?.value
    );

  try {
    let workKey = candidate.openLibraryWorkKey;
    const isbn = candidateIsbn(candidate);

    if (!workKey && isbn) {
      const edRes = await fetch(
        `https://openlibrary.org/isbn/${encodeURIComponent(isbn)}.json`,
        { signal, headers: { Accept: 'application/json' } }
      );
      if (edRes.ok) {
        const ed = (await edRes.json()) as {
          description?: string | { value?: string };
          works?: Array<{ key?: string }>;
        };
        const edDesc = extractDesc(ed);
        workKey = ed.works?.find((w) =>
          Boolean(w.key && /^\/works\/OL[0-9]+W$/.test(w.key))
        )?.key;
        if (edDesc && !workKey) return edDesc;
      }
    }

    if (workKey && /^\/works\/OL[0-9]+W$/.test(workKey)) {
      const workRes = await fetch(`https://openlibrary.org${workKey}.json`, {
        signal,
        headers: { Accept: 'application/json' },
      });
      if (workRes.ok) {
        const work = (await workRes.json()) as {
          description?: string | { value?: string };
        };
        const workDesc = extractDesc(work);
        if (workDesc) return workDesc;
      }
    }
  } catch {
    // Non-fatal fallback
  }
  return undefined;
}

const STATUS_ROUTES: Record<BookStatus, '/wishlist' | '/tbr' | '/reading' | '/done'> = {
  'To-Buy': '/wishlist',
  TBR: '/tbr',
  Reading: '/reading',
  Done: '/done',
};

function candidateKey(c: CatalogSearchCandidate) {
  return c.id || c.isbn13 || c.isbn || c.title;
}

function candidateIsbn(candidate: CatalogSearchCandidate) {
  return candidate.isbn13 || candidate.isbn || candidate.isbn10 || '';
}

function formatTasteContext(profile: DiscoveryTasteSummary | null): string | null {
  if (!profile || profile.mode !== 'personalized') return null;
  const genreNames = profile.topGenres.slice(0, 3).map((g) => g.genre);
  if (genreNames.length === 1) {
    return `Based on your ${genreNames[0]} books and popular reads`;
  }
  if (genreNames.length === 2) {
    return `Based on your ${genreNames[0]} & ${genreNames[1]} books`;
  }
  if (genreNames.length >= 3) {
    return `Based on ${genreNames[0]}, ${genreNames[1]} & ${genreNames[2]}`;
  }
  const authorNames = profile.topAuthors.slice(0, 2).map((a) => a.author);
  if (authorNames.length > 0) {
    return `Based on ${authorNames.join(' & ')} on your shelf`;
  }
  return 'Tailored to your library';
}

async function runClientFallbackDiscovery(
  seeds: DiscoveryLibrarySeed[],
  refreshSeed: number,
  signal: AbortSignal
): Promise<DiscoveryResponse> {
  const profile = buildTasteProfile(seeds);
  const exclusionIndex = buildExclusionIndex(seeds);
  const plan = buildRetrievalPlan(profile, refreshSeed);

  type QueryTask = {
    query: string;
    limit: number;
    tag: Omit<DiscoveryCandidateInput, 'candidate'>;
  };

  const tasks: QueryTask[] = [];
  for (const g of plan.genres.slice(0, 2)) {
    tasks.push({ query: g.catalogQuery, limit: 10, tag: { seedGenre: g.genre } });
  }
  for (const author of plan.authors.slice(0, 2)) {
    tasks.push({ query: author, limit: 8, tag: { seedAuthor: author } });
  }
  if (plan.adjacentGenre) {
    tasks.push({
      query: plan.adjacentGenre.catalogQuery,
      limit: 8,
      tag: { seedAdjacentGenre: plan.adjacentGenre.genre },
    });
  }
  for (const pop of plan.popularGenres.slice(0, 1)) {
    tasks.push({
      query: pop.catalogQuery,
      limit: 10,
      tag: { inPopularPool: true, seedGenre: pop.genre },
    });
  }

  const settled = await Promise.allSettled(
    tasks.map(async (task) => {
      const res = await searchCatalog(task.query, task.limit, signal);
      return { res, tag: task.tag };
    })
  );

  const inputs: DiscoveryCandidateInput[] = [];
  const providers = new Set<DiscoveryResponse['providersUsed'][number]>();
  for (const item of settled) {
    if (item.status !== 'fulfilled') continue;
    for (const p of item.value.res.providersUsed) providers.add(p);
    for (const candidate of item.value.res.results) {
      inputs.push({ candidate, ...item.value.tag });
    }
  }

  const ranked = rankDiscoveryCandidates(inputs, profile, exclusionIndex, {
    limit: 10,
    popularLimit: 8,
    refreshSeed,
  });

  return {
    recommendations: ranked.recommendations,
    popular: ranked.popular,
    suggestedGenres: profile.suggestedGenres,
    profile: toTasteSummary(profile),
    providersUsed: [...providers],
    generatedAt: new Date().toISOString(),
  };
}

export default function DiscoveryScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { books, ready, refresh } = useLibrary();
  const [searchOpen, setSearchOpen] = useState(true);
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchResults, setSearchResults] = useState<CatalogSearchCandidate[]>(
    []
  );
  const [popular, setPopular] = useState<DiscoveryRecommendation[]>([]);
  const [recommendations, setRecommendations] = useState<
    DiscoveryRecommendation[]
  >([]);
  const [suggestedGenres, setSuggestedGenres] = useState<string[]>(
    CURATED_GENRES.slice(0, 8)
  );
  const [tasteProfile, setTasteProfile] =
    useState<DiscoveryTasteSummary | null>(null);
  const [refreshSeed, setRefreshSeed] = useState(0);
  const [loadingBrowse, setLoadingBrowse] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [selected, setSelected] = useState<DiscoverySelectableBook | null>(
    null
  );
  const [editIsbn, setEditIsbn] = useState('');
  const [enriching, setEnriching] = useState(false);
  const [saving, setSaving] = useState(false);
  const browseAbortRef = useRef<AbortController | null>(null);
  const searchAbortRef = useRef<AbortController | null>(null);
  const enrichAbortRef = useRef<AbortController | null>(null);

  const activeBooks = useMemo(
    () => books.filter((book) => !book.deleted),
    [books]
  );

  const librarySeeds = useMemo<DiscoveryLibrarySeed[]>(
    () =>
      activeBooks.map((book) => ({
        isbn: book.ISBN,
        title: book.Title,
        author: book.Author,
        genre: book.Genre,
        status: book.Status,
        startDate: book.StartDate,
        endDate: book.EndDate,
        dateAdded: book.DateAdded,
      })),
    [activeBooks]
  );

  const librarySeedsRef = useRef(librarySeeds);
  librarySeedsRef.current = librarySeeds;

  const localTasteProfile = useMemo(
    () => buildTasteProfile(librarySeeds),
    [librarySeeds]
  );

  const exclusionIndex = useMemo(
    () => buildExclusionIndex(librarySeeds),
    [librarySeeds]
  );

  // Re-fetch discovery automatically when top library taste signals change,
  // not on every single inline Wishlist save.
  const tasteKey = useMemo(() => {
    const topGenres = localTasteProfile.genres
      .slice(0, 3)
      .map((g) => g.genre)
      .join(',');
    const topAuthors = localTasteProfile.authors
      .slice(0, 3)
      .map((a) => a.normalizedKey)
      .join(',');
    return `${localTasteProfile.mode}|${topGenres}|${topAuthors}`;
  }, [localTasteProfile]);

  const localByGenre = useMemo(() => {
    const map = new Map<
      string,
      { covers: ReturnType<typeof coverSources>; count: number }
    >();
    for (const group of groupBooksByGenre(activeBooks)) {
      map.set(group.name, {
        covers: coverSources(group.books),
        count: group.books.length,
      });
    }
    return map;
  }, [activeBooks]);

  const adjacentSourceByGenre = useMemo(() => {
    const map = new Map<string, string>();
    for (const adj of localTasteProfile.adjacentGenres) {
      map.set(adj.genre, adj.sourceGenre);
    }
    return map;
  }, [localTasteProfile]);

  // Immediately hide any recommendation/popular book once added to library or wishlist.
  const visibleRecommendations = useMemo(
    () =>
      recommendations.filter(
        (candidate) => !isBookInLibrary(candidate, exclusionIndex)
      ),
    [recommendations, exclusionIndex]
  );

  const visiblePopular = useMemo(
    () =>
      popular.filter(
        (candidate) => !isBookInLibrary(candidate, exclusionIndex)
      ),
    [popular, exclusionIndex]
  );

  const cleanedEditIsbn = useMemo(
    () => cleanIsbnString(editIsbn),
    [editIsbn]
  );
  const alreadyOwned = useMemo(() => {
    if (!selected) return undefined;
    const isbn = cleanedEditIsbn || candidateIsbn(selected);
    if (!isbn) return undefined;
    return activeBooks.find((book) => book.ISBN === isbn);
  }, [activeBooks, selected, cleanedEditIsbn]);

  const loadBrowse = useCallback(
    async (seedOverride?: number) => {
      browseAbortRef.current?.abort();
      const controller = new AbortController();
      browseAbortRef.current = controller;

      const effectiveSeed = seedOverride ?? refreshSeed;
      const seeds = librarySeedsRef.current;

      setLoadingBrowse(true);
      setSearchError(null);
      try {
        let response: DiscoveryResponse;
        try {
          response = await fetchDiscovery(
            {
              books: seeds,
              limit: 10,
              popularLimit: 8,
              refreshSeed: effectiveSeed,
            },
            controller.signal
          );
        } catch (error) {
          if (
            error instanceof ApiError &&
            (error.status === 404 || error.status === 405)
          ) {
            response = await runClientFallbackDiscovery(
              seeds,
              effectiveSeed,
              controller.signal
            );
          } else {
            throw error;
          }
        }

        if (controller.signal.aborted) return;
        setRecommendations(response.recommendations);
        setPopular(response.popular);
        setTasteProfile(response.profile);
        if (response.suggestedGenres.length > 0) {
          setSuggestedGenres(response.suggestedGenres.slice(0, 8));
        }
      } catch (error) {
        if (error instanceof Error && error.name === 'AbortError') return;
        setSearchError(
          error instanceof ApiError
            ? error.message
            : error instanceof Error
              ? error.message
              : 'Could not load discovery.'
        );
      } finally {
        if (!controller.signal.aborted) {
          setLoadingBrowse(false);
        }
      }
    },
    [refreshSeed]
  );

  const runSearch = useCallback(async (raw: string) => {
    const q = raw.trim();
    if (q.length < 2) {
      setSearchResults([]);
      setSearchError(null);
      return;
    }

    searchAbortRef.current?.abort();
    const controller = new AbortController();
    searchAbortRef.current = controller;

    setSearching(true);
    setSearchError(null);
    setSelected(null);
    try {
      const response = await searchCatalog(q, 16, controller.signal);
      if (controller.signal.aborted) return;
      setSearchResults(response.results);
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') return;
      setSearchError(
        error instanceof ApiError
          ? error.message
          : error instanceof Error
            ? error.message
            : 'Catalog search failed.'
      );
      setSearchResults([]);
    } finally {
      if (!controller.signal.aborted) {
        setSearching(false);
      }
    }
  }, []);

  useEffect(() => {
    if (!ready) return;
    void loadBrowse();
    return () => browseAbortRef.current?.abort();
  }, [ready, tasteKey, loadBrowse]);

  useEffect(() => {
    if (!searchOpen) return;
    const q = query.trim();
    if (q.length < 2) {
      setSearchResults([]);
      return;
    }
    const timer = setTimeout(() => {
      void runSearch(q);
    }, 350);
    return () => clearTimeout(timer);
  }, [query, searchOpen, runSearch]);

  useEffect(() => {
    return () => {
      browseAbortRef.current?.abort();
      searchAbortRef.current?.abort();
      enrichAbortRef.current?.abort();
    };
  }, []);

  function toggleSearch() {
    setSearchOpen((open) => {
      if (open) {
        setQuery('');
        setSearchResults([]);
        setSearchError(null);
        setSelected(null);
      }
      return !open;
    });
  }

  function openGenre(genre: string) {
    setSearchOpen(true);
    setSelected(null);
    setQuery(genre);
    void runSearch(genre);
  }

  function triggerFreshPicks() {
    const nextSeed = refreshSeed + 1;
    setRefreshSeed(nextSeed);
    return loadBrowse(nextSeed);
  }

  function closeSelected() {
    enrichAbortRef.current?.abort();
    setEnriching(false);
    setSelected(null);
  }

  async function selectCandidate(candidate: DiscoverySelectableBook) {
    enrichAbortRef.current?.abort();
    const controller = new AbortController();
    enrichAbortRef.current = controller;

    setSelected(candidate);
    setEditIsbn(candidateIsbn(candidate));

    const needsEnrich =
      !candidate.description ||
      !candidate.coverUrl ||
      !candidate.genre ||
      !candidateIsbn(candidate) ||
      candidate.missingFields.length > 0;

    if (!needsEnrich) {
      setEnriching(false);
      return;
    }

    setEnriching(true);
    try {
      let enriched: CatalogSearchCandidate = candidate;
      try {
        enriched = await enrichCatalogCandidate(candidate, controller.signal);
      } catch (error) {
        if (error instanceof Error && error.name === 'AbortError') return;
        // Fall through to lightweight client synopsis lookup
      }

      if (controller.signal.aborted) return;

      if (!enriched.description) {
        const fallbackDesc = await fetchClientOpenLibrarySynopsis(
          enriched,
          controller.signal
        );
        if (controller.signal.aborted) return;
        if (fallbackDesc) {
          enriched = {
            ...enriched,
            description: fallbackDesc,
            missingFields: enriched.missingFields.filter(
              (f) => f !== 'description'
            ),
          };
        }
      }

      setSelected((current) =>
        current && candidateKey(current) === candidateKey(candidate)
          ? { ...enriched, reason: current.reason }
          : current
      );
      setEditIsbn((prev) => prev || candidateIsbn(enriched));
    } finally {
      if (!controller.signal.aborted) {
        setEnriching(false);
      }
    }
  }

  async function saveSelectedWithStatus(status: BookStatus) {
    if (!selected) return;

    const isbn = cleanedEditIsbn || candidateIsbn(selected);
    if (!isbn || !isCompleteIsbn(isbn)) {
      Alert.alert(
        'ISBN required',
        `Every book in Maktaba needs an ISBN-10 or ISBN-13 before it can join ${STATUS_META[status].label}.`
      );
      return;
    }

    if (activeBooks.some((book) => book.ISBN === isbn)) {
      Alert.alert(
        'Already in library',
        `ISBN ${isbn} is already in your library.`
      );
      return;
    }

    const today = localToday();
    setSaving(true);
    try {
      await createLocalBook(isbn, {
        Title: selected.title,
        Author: selected.author || selected.authors?.join(', ') || '',
        Genre: selected.genre,
        Description: selected.description,
        Thumbnail: selected.coverUrl,
        Status: status,
        ...(status === 'Reading' ? { StartDate: today } : {}),
        ...(status === 'Done' ? { EndDate: today } : {}),
      });
      await refresh();
      const title = selected.title;
      closeSelected();
      Alert.alert(
        'Saved',
        `“${title}” added to ${STATUS_META[status].label}.`,
        [
          {
            text: `View ${STATUS_META[status].label}`,
            onPress: () => router.push(STATUS_ROUTES[status]),
          },
          { text: 'OK', style: 'cancel' },
        ]
      );
    } catch (error) {
      Alert.alert(
        'Could not save',
        error instanceof ApiError
          ? error.message
          : error instanceof Error
            ? error.message
            : 'Save failed.'
      );
    } finally {
      setSaving(false);
    }
  }

  const showSearchMode = searchOpen && query.trim().length > 0;
  const tasteContext = useMemo(
    () => formatTasteContext(tasteProfile),
    [tasteProfile]
  );

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={{
        paddingTop: insets.top + 12,
        paddingBottom: insets.bottom + 100,
      }}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            setRefreshing(true);
            const task = showSearchMode
              ? runSearch(query)
              : triggerFreshPicks();
            void task.finally(() => setRefreshing(false));
          }}
          tintColor={ACCENT}
          colors={[ACCENT]}
        />
      }>
      <View style={styles.headerPad}>
        <ScreenHeader
          title="Discovery"
          searchOpen={searchOpen}
          searchQuery={query}
          searchPlaceholder="Search by ISBN, title, or author…"
          onToggleSearch={toggleSearch}
          onChangeQuery={(value) => {
            setQuery(value);
            setSelected(null);
          }}
          onSubmitSearch={() => void runSearch(query)}
        />
      </View>

      {searchError && showSearchMode ? (
        <Text style={[styles.error, styles.pad]}>{searchError}</Text>
      ) : null}

      {selected ? (
        <View style={[styles.pad, styles.reviewWrap]}>
          <View style={styles.reviewHeader}>
            <Text style={styles.reviewLabel}>Add to Wishlist</Text>
            <Pressable onPress={() => setSelected(null)} hitSlop={8}>
              <Text style={styles.linkText}>Back to results</Text>
            </Pressable>
          </View>

          <View style={styles.reviewCard}>
            {selected.coverUrl ? (
              <Image
                source={{ uri: selected.coverUrl }}
                style={styles.reviewCover}
                resizeMode="cover"
              />
            ) : (
              <View style={[styles.reviewCover, styles.coverPlaceholder]}>
                <Text style={styles.coverPlaceholderText}>No cover</Text>
              </View>
            )}
            <View style={styles.reviewMeta}>
              <Text style={styles.reviewTitle} numberOfLines={3}>
                {selected.title}
              </Text>
              <Text style={styles.reviewAuthor} numberOfLines={2}>
                {selected.author ||
                  selected.authors?.join(', ') ||
                  'Unknown author'}
              </Text>
              {selected.genre ? (
                <Text style={styles.mutedSmall}>{selected.genre}</Text>
              ) : null}
              {selected.reason ? (
                <Text style={styles.reasonTag}>{selected.reason}</Text>
              ) : null}
              {enriching ? (
                <View style={styles.enrichRow}>
                  <ActivityIndicator size="small" color={ACCENT} />
                  <Text style={styles.mutedSmall}>Fetching details…</Text>
                </View>
              ) : null}
            </View>
          </View>

          {selected.description ? (
            <Text style={styles.descriptionPreview} numberOfLines={4}>
              {selected.description}
            </Text>
          ) : null}

          <Text style={styles.fieldLabel}>ISBN</Text>
          <TextInput
            value={editIsbn}
            onChangeText={setEditIsbn}
            placeholder="ISBN-10 or ISBN-13"
            placeholderTextColor={MUTED}
            autoCapitalize="characters"
            autoCorrect={false}
            style={styles.input}
          />

          {alreadyOwned ? (
            <View style={styles.noticeBanner}>
              <Text style={styles.noticeText}>
                Already in Maktaba as {STATUS_META[alreadyOwned.Status].label}.
              </Text>
              <Pressable
                onPress={() => router.push(`/books/${alreadyOwned.ISBN}`)}>
                <Text style={styles.linkText}>Open existing</Text>
              </Pressable>
            </View>
          ) : null}

          <Pressable
            accessibilityRole="button"
            onPress={() => void addSelectedToWishlist()}
            disabled={saving || Boolean(alreadyOwned)}
            style={({ pressed }) => [
              styles.primaryBtn,
              (pressed || saving) && styles.pressed,
              (saving || alreadyOwned) && styles.primaryBtnDisabled,
            ]}>
            {saving ? (
              <ActivityIndicator color={ON_ACCENT} />
            ) : (
              <Text style={styles.primaryBtnText}>
                Add to {STATUS_META['To-Buy'].label}
              </Text>
            )}
          </Pressable>
        </View>
      ) : showSearchMode ? (
        <View style={styles.pad}>
          {searching ? (
            <View style={styles.inlineLoading}>
              <ActivityIndicator color={ACCENT} />
              <Text style={styles.muted}>Searching catalog…</Text>
            </View>
          ) : searchResults.length === 0 ? (
            <Text style={styles.muted}>No catalog matches.</Text>
          ) : (
            searchResults.map((candidate) => (
              <CatalogRow
                key={candidateKey(candidate)}
                candidate={candidate}
                onAdd={() => void selectCandidate(candidate)}
                onPress={() => void selectCandidate(candidate)}
              />
            ))
          )}
        </View>
      ) : (
        <>
          {loadingBrowse ? (
            <View style={styles.inlineLoading}>
              <ActivityIndicator color={ACCENT} />
              <Text style={styles.muted}>Finding books for your shelf…</Text>
            </View>
          ) : null}

          {!loadingBrowse && searchError ? (
            <Pressable
              onPress={() => void loadBrowse()}
              style={[styles.errorBanner, styles.pad]}>
              <Text style={styles.error}>{searchError}</Text>
              <Text style={styles.muted}>Tap to retry</Text>
            </Pressable>
          ) : null}

          {visibleRecommendations.length > 0 ? (
            <Section
              title={
                tasteProfile?.mode === 'personalized'
                  ? 'Recommended for you'
                  : 'Top picks'
              }
              trailing={
                <Pressable
                  accessibilityRole="button"
                  hitSlop={8}
                  onPress={() => void triggerFreshPicks()}>
                  <Text style={styles.linkText}>Refresh</Text>
                </Pressable>
              }>
              {tasteContext ? (
                <Text style={[styles.sectionContext, styles.pad]}>
                  {tasteContext}
                </Text>
              ) : null}
              <View style={styles.pad}>
                {visibleRecommendations.map((candidate) => (
                  <CatalogRow
                    key={candidateKey(candidate)}
                    candidate={candidate}
                    reason={candidate.reason}
                    onAdd={() => void selectCandidate(candidate)}
                    onPress={() => void selectCandidate(candidate)}
                  />
                ))}
              </View>
            </Section>
          ) : null}

          {visiblePopular.length > 0 ? (
            <Section title="Popular books">
              <View style={styles.pad}>
                {visiblePopular.map((candidate) => (
                  <CatalogRow
                    key={candidateKey(candidate)}
                    candidate={candidate}
                    reason={candidate.reason}
                    onAdd={() => void selectCandidate(candidate)}
                    onPress={() => void selectCandidate(candidate)}
                  />
                ))}
              </View>
            </Section>
          ) : null}

          <Section title="Explore genres">
            <View style={styles.pad}>
              {suggestedGenres.map((genre) => {
                const local = localByGenre.get(genre);
                const covers = local?.covers ?? [];
                const relatedFrom = adjacentSourceByGenre.get(genre);
                const hint = local
                  ? `${local.count} ${local.count === 1 ? 'book' : 'books'} on your shelf`
                  : relatedFrom
                    ? `Related to ${relatedFrom}`
                    : 'Browse catalog';

                return (
                  <Pressable
                    key={genre}
                    accessibilityRole="button"
                    onPress={() => openGenre(genre)}
                    style={({ pressed }) => [
                      styles.listCard,
                      pressed && styles.pressed,
                    ]}>
                    <CoverStack
                      covers={
                        covers.length > 0
                          ? covers
                          : [{ key: genre, uri: null }]
                      }
                      max={3}
                      size="md"
                    />
                    <View style={styles.listMeta}>
                      <Text style={styles.listName}>{genre}</Text>
                      <Text style={styles.listHint}>{hint}</Text>
                    </View>
                    <SymbolView
                      name={{
                        ios: 'chevron.right',
                        android: 'chevron_right',
                        web: 'chevron_right',
                      }}
                      tintColor={MUTED}
                      size={18}
                    />
                  </Pressable>
                );
              })}
            </View>
          </Section>
        </>
      )}
    </ScrollView>
  );
}

function CatalogRow({
  candidate,
  reason,
  onAdd,
  onPress,
}: {
  candidate: CatalogSearchCandidate;
  reason?: string;
  onAdd: () => void;
  onPress: () => void;
}) {
  const isbn = candidateIsbn(candidate);
  const ratingText =
    typeof candidate.averageRating === 'number' && candidate.averageRating > 0
      ? `${candidate.averageRating.toFixed(1)}★`
      : null;

  const subtitle = reason
    ? [reason, ratingText].filter(Boolean).join(' · ')
    : [isbn ? `ISBN ${isbn}` : null, candidate.genre, ratingText]
        .filter(Boolean)
        .join(' · ');

  return (
    <BookRow
      title={candidate.title}
      author={candidate.author || candidate.authors?.join(', ')}
      coverUrl={candidate.coverUrl}
      subtitle={subtitle || undefined}
      onPress={onPress}
      trailing={
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Add ${candidate.title} to Wishlist`}
          hitSlop={8}
          onPress={onAdd}
          style={({ pressed }) => [styles.addBtn, pressed && styles.pressed]}>
          <SymbolView
            name={{
              ios: 'plus',
              android: 'add',
              web: 'add',
            }}
            tintColor={ON_ACCENT}
            size={18}
          />
        </Pressable>
      }
    />
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: PAPER,
  },
  headerPad: {
    paddingHorizontal: 20,
  },
  pad: {
    paddingHorizontal: 20,
  },
  inlineLoading: {
    alignItems: 'center',
    gap: 10,
    paddingVertical: 28,
  },
  sectionContext: {
    fontSize: 13,
    color: MUTED,
    marginTop: -8,
    marginBottom: 12,
    lineHeight: 18,
  },
  muted: {
    fontSize: 15,
    color: MUTED,
    lineHeight: 22,
  },
  mutedSmall: {
    fontSize: 13,
    color: MUTED,
    lineHeight: 18,
  },
  reasonTag: {
    fontSize: 12,
    fontWeight: '600',
    color: ACCENT,
    marginTop: 2,
  },
  descriptionPreview: {
    fontSize: 14,
    color: MUTED,
    lineHeight: 20,
  },
  error: {
    fontSize: 14,
    color: '#8B3A3A',
    marginBottom: 4,
  },
  errorBanner: {
    backgroundColor: '#FDF5F5',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E5C4C4',
    padding: 14,
    marginBottom: 16,
  },
  listCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: CARD,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: BORDER,
    padding: 14,
    marginBottom: 10,
    shadowColor: '#2C2416',
    shadowOpacity: 0.05,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 1,
  },
  listMeta: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  listName: {
    fontSize: 16,
    fontWeight: '600',
    color: INK,
  },
  listHint: {
    fontSize: 13,
    color: MUTED,
  },
  addBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: ACCENT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.9,
  },
  reviewWrap: {
    gap: 12,
    marginBottom: 16,
  },
  reviewHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  reviewLabel: {
    fontSize: 18,
    fontWeight: '700',
    color: INK,
  },
  linkText: {
    fontSize: 14,
    fontWeight: '600',
    color: ACCENT,
  },
  reviewCard: {
    flexDirection: 'row',
    gap: 14,
    backgroundColor: CARD,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: BORDER,
    padding: 14,
  },
  reviewCover: {
    width: 72,
    height: 108,
    borderRadius: 8,
    backgroundColor: BORDER,
  },
  coverPlaceholder: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 8,
  },
  coverPlaceholderText: {
    fontSize: 11,
    color: MUTED,
    textAlign: 'center',
  },
  reviewMeta: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  reviewTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: INK,
  },
  reviewAuthor: {
    fontSize: 15,
    color: MUTED,
  },
  enrichRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 4,
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: MUTED,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  input: {
    backgroundColor: CARD,
    borderWidth: 1,
    borderColor: BORDER,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
    color: INK,
  },
  noticeBanner: {
    backgroundColor: '#F7F3EA',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: BORDER,
    padding: 12,
    gap: 8,
  },
  noticeText: {
    fontSize: 14,
    color: INK,
    lineHeight: 20,
  },
  primaryBtn: {
    backgroundColor: ACCENT,
    borderRadius: 14,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  primaryBtnDisabled: {
    opacity: 0.55,
  },
  primaryBtnText: {
    color: ON_ACCENT,
    fontSize: 16,
    fontWeight: '700',
  },
});
