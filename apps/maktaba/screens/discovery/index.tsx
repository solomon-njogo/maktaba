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
  searchCatalog,
} from '@/lib/api/books';
import { CURATED_GENRES } from '@/lib/genres';
import { cleanIsbnString, isCompleteIsbn } from '@/lib/isbn';
import { createLocalBook } from '@/lib/offline/books-repository';
import { coverSources, groupBooksByGenre, topLibraryGenres } from '@/lib/shelf';
import { STATUS_META } from '@/lib/status';
import type { CatalogSearchCandidate } from '@/types/books';

const POPULAR_LISTS = CURATED_GENRES.slice(0, 8);
const FALLBACK_POPULAR_QUERY = 'fiction bestseller';

function candidateKey(c: CatalogSearchCandidate) {
  return c.id || c.isbn13 || c.isbn || c.title;
}

function candidateIsbn(candidate: CatalogSearchCandidate) {
  return candidate.isbn13 || candidate.isbn || candidate.isbn10 || '';
}

export default function DiscoveryScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { books, refresh } = useLibrary();
  const [searchOpen, setSearchOpen] = useState(true);
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchResults, setSearchResults] = useState<CatalogSearchCandidate[]>(
    []
  );
  const [popular, setPopular] = useState<CatalogSearchCandidate[]>([]);
  const [recommendations, setRecommendations] = useState<
    CatalogSearchCandidate[]
  >([]);
  const [loadingBrowse, setLoadingBrowse] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [selected, setSelected] = useState<CatalogSearchCandidate | null>(null);
  const [editIsbn, setEditIsbn] = useState('');
  const [enriching, setEnriching] = useState(false);
  const [saving, setSaving] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  const userGenres = useMemo(() => topLibraryGenres(books, 3), [books]);
  const userGenreKey = userGenres.join('|');
  const localByGenre = useMemo(() => {
    const map = new Map<string, ReturnType<typeof coverSources>>();
    for (const group of groupBooksByGenre(books)) {
      map.set(group.name, coverSources(group.books));
    }
    return map;
  }, [books]);

  const cleanedEditIsbn = useMemo(
    () => cleanIsbnString(editIsbn),
    [editIsbn]
  );
  const alreadyOwned = useMemo(() => {
    if (!selected) return undefined;
    const isbn = cleanedEditIsbn || candidateIsbn(selected);
    if (!isbn) return undefined;
    return books.find((book) => !book.deleted && book.ISBN === isbn);
  }, [books, selected, cleanedEditIsbn]);

  const loadBrowse = useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const genres = userGenreKey ? userGenreKey.split('|') : [];

    setLoadingBrowse(true);
    setSearchError(null);
    try {
      const popularQuery = genres[0]
        ? `${genres[0]} novel`
        : FALLBACK_POPULAR_QUERY;
      const popularRes = await searchCatalog(popularQuery, 8, controller.signal);
      setPopular(popularRes.results);

      if (genres.length > 0) {
        const recQuery = genres.slice(0, 2).join(' ');
        const recRes = await searchCatalog(recQuery, 8, controller.signal);
        const popularIds = new Set(popularRes.results.map(candidateKey));
        setRecommendations(
          recRes.results.filter((r) => !popularIds.has(candidateKey(r)))
        );
      } else {
        setRecommendations([]);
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
      setLoadingBrowse(false);
    }
  }, [userGenreKey]);

  const runSearch = useCallback(async (raw: string) => {
    const q = raw.trim();
    if (q.length < 2) {
      setSearchResults([]);
      setSearchError(null);
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setSearching(true);
    setSearchError(null);
    setSelected(null);
    try {
      const response = await searchCatalog(q, 16, controller.signal);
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
      setSearching(false);
    }
  }, []);

  useEffect(() => {
    void loadBrowse();
    return () => abortRef.current?.abort();
  }, [loadBrowse]);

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

  async function selectCandidate(candidate: CatalogSearchCandidate) {
    setSelected(candidate);
    setEditIsbn(candidateIsbn(candidate));

    if (candidate.missingFields.length === 0) return;

    setEnriching(true);
    try {
      const enriched = await enrichCatalogCandidate(candidate);
      setSelected((current) =>
        current && candidateKey(current) === candidateKey(candidate)
          ? enriched
          : current
      );
      setEditIsbn((prev) => prev || candidateIsbn(enriched));
    } catch {
      // Non-fatal: user can still add with Stage-1 metadata.
    } finally {
      setEnriching(false);
    }
  }

  async function addSelectedToWishlist() {
    if (!selected) return;

    const isbn = cleanedEditIsbn || candidateIsbn(selected);
    if (!isbn || !isCompleteIsbn(isbn)) {
      Alert.alert(
        'ISBN required',
        'Every book in Maktaba needs an ISBN-10 or ISBN-13 before it can join Wishlist.'
      );
      return;
    }

    if (books.some((book) => !book.deleted && book.ISBN === isbn)) {
      Alert.alert('Already in library', `ISBN ${isbn} is already in your library.`);
      return;
    }

    setSaving(true);
    try {
      await createLocalBook(isbn, {
        Title: selected.title,
        Author: selected.author || selected.authors?.join(', ') || '',
        Genre: selected.genre,
        Description: selected.description,
        Thumbnail: selected.coverUrl,
        Status: 'To-Buy',
      });
      await refresh();
      const title = selected.title;
      setSelected(null);
      Alert.alert(
        'Saved',
        `“${title}” added to ${STATUS_META['To-Buy'].label}.`,
        [
          {
            text: 'View wishlist',
            onPress: () => router.push('/wishlist'),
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
            void (showSearchMode ? runSearch(query) : loadBrowse()).finally(
              () => setRefreshing(false)
            );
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
              {enriching ? (
                <View style={styles.enrichRow}>
                  <ActivityIndicator size="small" color={ACCENT} />
                  <Text style={styles.mutedSmall}>Fetching details…</Text>
                </View>
              ) : null}
            </View>
          </View>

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
              <Text style={styles.muted}>Finding books…</Text>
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

          {popular.length > 0 ? (
            <Section title="Popular books">
              <View style={styles.pad}>
                {popular.map((candidate) => (
                  <CatalogRow
                    key={candidateKey(candidate)}
                    candidate={candidate}
                    onAdd={() => void selectCandidate(candidate)}
                    onPress={() => void selectCandidate(candidate)}
                  />
                ))}
              </View>
            </Section>
          ) : null}

          <Section title="Popular lists">
            <View style={styles.pad}>
              {POPULAR_LISTS.map((genre) => {
                const covers = localByGenre.get(genre) ?? [];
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
                      <Text style={styles.listHint}>Browse catalog</Text>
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

          {recommendations.length > 0 ? (
            <Section title="Recommendations">
              <View style={styles.pad}>
                {recommendations.map((candidate) => (
                  <CatalogRow
                    key={candidateKey(candidate)}
                    candidate={candidate}
                    onAdd={() => void selectCandidate(candidate)}
                    onPress={() => void selectCandidate(candidate)}
                  />
                ))}
              </View>
            </Section>
          ) : null}
        </>
      )}
    </ScrollView>
  );
}

function CatalogRow({
  candidate,
  onAdd,
  onPress,
}: {
  candidate: CatalogSearchCandidate;
  onAdd: () => void;
  onPress: () => void;
}) {
  const isbn = candidateIsbn(candidate);
  const subtitle = [isbn ? `ISBN ${isbn}` : null, candidate.genre]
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
