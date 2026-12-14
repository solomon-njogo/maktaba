import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SymbolView } from 'expo-symbols';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { DiscoverySelectableBook } from '@/components/discovery-book-modal';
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
import { ApiError, fetchDiscovery, searchCatalog } from '@/lib/api/books';
import {
  buildExclusionIndex,
  buildRetrievalPlan,
  buildTasteProfile,
  isBookInLibrary,
  rankDiscoveryCandidates,
  toTasteSummary,
  type DiscoveryCandidateInput,
} from '@/lib/discovery-engine';
import {
  candidateIsbn,
  candidateKey,
  setDiscoverySelection,
} from '@/lib/discovery-selection';
import { CURATED_GENRES } from '@/lib/genres';
import { coverSources, groupBooksByGenre } from '@/lib/shelf';
import type {
  CatalogSearchCandidate,
  DiscoveryLibrarySeed,
  DiscoveryRecommendation,
  DiscoveryResponse,
  DiscoveryTasteSummary,
} from '@/types/books';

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
  const { books, ready } = useLibrary();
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
  const browseAbortRef = useRef<AbortController | null>(null);
  const searchAbortRef = useRef<AbortController | null>(null);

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

  const visibleSearchResults = useMemo(
    () =>
      searchResults.filter(
        (candidate) => !isBookInLibrary(candidate, exclusionIndex)
      ),
    [searchResults, exclusionIndex]
  );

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
    };
  }, []);

  function toggleSearch() {
    setSearchOpen((open) => {
      if (open) {
        setQuery('');
        setSearchResults([]);
        setSearchError(null);
      }
      return !open;
    });
  }

  function openGenre(genre: string) {
    setSearchOpen(true);
    setQuery(genre);
    void runSearch(genre);
  }

  function triggerFreshPicks() {
    const nextSeed = refreshSeed + 1;
    setRefreshSeed(nextSeed);
    return loadBrowse(nextSeed);
  }

  function openCandidate(candidate: DiscoverySelectableBook) {
    setDiscoverySelection(candidate);
    router.push('/discovery-preview');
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
          onChangeQuery={setQuery}
          onSubmitSearch={() => void runSearch(query)}
        />
      </View>

      {searchError && showSearchMode ? (
        <Text style={[styles.error, styles.pad]}>{searchError}</Text>
      ) : null}

      {showSearchMode ? (
        <View style={styles.pad}>
          {searching ? (
            <View style={styles.inlineLoading}>
              <ActivityIndicator color={ACCENT} />
              <Text style={styles.muted}>Searching catalog…</Text>
            </View>
          ) : visibleSearchResults.length === 0 ? (
            <Text style={styles.muted}>
              {searchResults.length > 0
                ? 'All matching books are already in your library.'
                : 'No catalog matches.'}
            </Text>
          ) : (
            visibleSearchResults.map((candidate) => (
              <CatalogRow
                key={candidateKey(candidate)}
                candidate={candidate}
                onAdd={() => openCandidate(candidate)}
                onPress={() => openCandidate(candidate)}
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
                    onAdd={() => openCandidate(candidate)}
                    onPress={() => openCandidate(candidate)}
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
                    onAdd={() => openCandidate(candidate)}
                    onPress={() => openCandidate(candidate)}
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
  linkText: {
    fontSize: 14,
    fontWeight: '600',
    color: ACCENT,
  },
});
