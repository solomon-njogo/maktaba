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
  PAPER,
} from '@/constants/MaktabaPalette';
import { ApiError, searchCatalog } from '@/lib/api/books';
import { CURATED_GENRES } from '@/lib/genres';
import { coverSources, groupBooksByGenre, topLibraryGenres } from '@/lib/shelf';
import type { CatalogSearchCandidate } from '@/types/books';

const POPULAR_LISTS = CURATED_GENRES.slice(0, 8);
const FALLBACK_POPULAR_QUERY = 'fiction bestseller';

function candidateKey(c: CatalogSearchCandidate) {
  return c.id || c.isbn13 || c.isbn || c.title;
}

function addHrefForCandidate(candidate: CatalogSearchCandidate) {
  const isbn = candidate.isbn13 || candidate.isbn || candidate.isbn10;
  if (isbn) {
    return { pathname: '/add' as const, params: { isbn } };
  }
  return {
    pathname: '/add' as const,
    params: { q: candidate.title },
  };
}

export default function DiscoveryScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { books } = useLibrary();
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
      }
      return !open;
    });
  }

  function openGenre(genre: string) {
    setSearchOpen(true);
    setQuery(genre);
    void runSearch(genre);
  }

  function quickAdd(candidate: CatalogSearchCandidate) {
    router.push(addHrefForCandidate(candidate));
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
          ) : searchResults.length === 0 ? (
            <Text style={styles.muted}>No catalog matches.</Text>
          ) : (
            searchResults.map((candidate) => (
              <CatalogRow
                key={candidateKey(candidate)}
                candidate={candidate}
                onAdd={() => quickAdd(candidate)}
                onPress={() => quickAdd(candidate)}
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
                    onAdd={() => quickAdd(candidate)}
                    onPress={() => quickAdd(candidate)}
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
                    onAdd={() => quickAdd(candidate)}
                    onPress={() => quickAdd(candidate)}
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
  const isbn = candidate.isbn13 || candidate.isbn || candidate.isbn10;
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
          accessibilityLabel={`Add ${candidate.title}`}
          hitSlop={8}
          onPress={onAdd}
          style={({ pressed }) => [styles.addBtn, pressed && styles.pressed]}>
          <SymbolView
            name={{
              ios: 'plus',
              android: 'add',
              web: 'add',
            }}
            tintColor={CARD}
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
});
