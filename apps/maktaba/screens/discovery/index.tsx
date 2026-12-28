import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SymbolView } from 'expo-symbols';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useLibrary } from '@/components/library-provider';
import { BookCover } from '@/components/ui/book-cover';
import { Hairline } from '@/components/ui/hairline';
import { StatusPill } from '@/components/ui/status-pill';
import { colors, fonts, spacing } from '@/constants/theme';
import { fetchDiscovery, searchCatalog } from '@/lib/api/books';
import {
  buildExclusionIndex,
  buildRetrievalPlan,
  buildTasteProfile,
  isBookInLibrary,
  rankDiscoveryCandidates,
  toTasteSummary,
  type DiscoveryCandidateInput,
} from '@/lib/discovery-engine';
import { candidateIsbn, candidateKey } from '@/lib/discovery-selection';
import {
  addDismissedDiscoveryKey,
  getCachedDiscovery,
  getDismissedDiscoveryKeys,
  setCachedDiscovery,
} from '@/lib/offline/app-meta';
import { createLocalBook } from '@/lib/offline/books-repository';
import type {
  CatalogSearchCandidate,
  DiscoveryLibrarySeed,
  DiscoveryRecommendation,
  DiscoveryResponse,
} from '@/types/books';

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
    limit: 16,
    popularLimit: 8,
    refreshSeed,
  });

  return {
    recommendations: ranked.recommendations,
    popular: ranked.popular,
    suggestedGenres: [],
    profile: toTasteSummary(profile),
    providersUsed: Array.from(providers),
    generatedAt: new Date().toISOString(),
  };
}

export default function DiscoveryScreen() {
  const insets = useSafeAreaInsets();
  const { books, refresh } = useLibrary();

  const [prompt, setPrompt] = useState('');
  const [searchResults, setSearchResults] = useState<CatalogSearchCandidate[] | null>(null);
  const [searching, setSearching] = useState(false);

  const [data, setData] = useState<DiscoveryResponse | null>(null);
  const [dismissed, setDismissed] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [addingKey, setAddingKey] = useState<string | null>(null);
  const [refreshSeed, setRefreshSeed] = useState(0);
  const [offlineNote, setOfflineNote] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const seeds = useMemo<DiscoveryLibrarySeed[]>(
    () =>
      books
        .filter((b) => !b.deleted)
        .map((b) => ({
          isbn: b.ISBN,
          title: b.Title,
          author: b.Author,
          genre: b.Genre,
          status: b.Status,
          startDate: b.StartDate,
          endDate: b.EndDate,
          dateAdded: b.DateAdded,
        })),
    [books]
  );

  const exclusionIndex = useMemo(() => buildExclusionIndex(seeds), [seeds]);

  const radarAuthors = useMemo(() => {
    const counts = new Map<string, number>();
    for (const b of books) {
      if (b.deleted || !b.Author?.trim()) continue;
      const name = b.Author.trim();
      counts.set(name, (counts.get(name) ?? 0) + 1);
    }
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([name, count]) => ({ name, count }));
  }, [books]);

  const loadDiscovery = useCallback(
    async (seedValue: number, isRefresh = false) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setOfflineNote(null);

      try {
        let res: DiscoveryResponse;
        try {
          res = await fetchDiscovery(
            { books: seeds, limit: 16, popularLimit: 8, refreshSeed: seedValue },
            controller.signal
          );
        } catch {
          res = await runClientFallbackDiscovery(seeds, seedValue, controller.signal);
        }
        if (controller.signal.aborted) return;
        setData(res);
        await setCachedDiscovery(res);
      } catch {
        if (!controller.signal.aborted) {
          setOfflineNote('Showing cached picks — connect to refresh.');
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [seeds]
  );

  useEffect(() => {
    let live = true;
    void (async () => {
      const [cached, dismissedKeys] = await Promise.all([
        getCachedDiscovery(),
        getDismissedDiscoveryKeys(),
      ]);
      if (!live) return;
      setDismissed(dismissedKeys);
      if (cached) {
        setData(cached);
      }
      void loadDiscovery(0);
    })();
    return () => {
      live = false;
      abortRef.current?.abort();
    };
  }, [loadDiscovery]);

  async function handlePromptSearch(queryOverride?: string) {
    const q = (queryOverride ?? prompt).trim();
    if (!q) {
      setSearchResults(null);
      return;
    }
    setSearching(true);
    setOfflineNote(null);
    try {
      const res = await searchCatalog(q, 12);
      setSearchResults(res.results);
    } catch {
      setOfflineNote('Search requires a network connection.');
    } finally {
      setSearching(false);
    }
  }

  async function handleDismiss(pick: DiscoveryRecommendation) {
    const isbn = candidateIsbn(pick);
    const key = isbn || candidateKey(pick);
    const next = await addDismissedDiscoveryKey(key);
    setDismissed(next);
  }

  async function handleAddWishlist(item: CatalogSearchCandidate) {
    const key = candidateKey(item);
    const isbn = candidateIsbn(item) || `DISC-${Date.now()}`;
    setAddingKey(key);
    try {
      await createLocalBook(isbn, {
        Title: item.title,
        Author: item.author,
        Description: item.description,
        Thumbnail: item.coverUrl,
        Genre: item.genre,
        Status: 'To-Buy',
      });
      await refresh();
    } catch (err) {
      Alert.alert('Could not add', err instanceof Error ? err.message : 'Try again.');
    } finally {
      setAddingKey(null);
    }
  }

  const visiblePicks = useMemo(() => {
    const list = data?.recommendations ?? [];
    const dismissedSet = new Set(dismissed);
    return list.filter((pick) => {
      const isbn = candidateIsbn(pick);
      const key = candidateKey(pick);
      if (dismissedSet.has(key) || (isbn && dismissedSet.has(isbn))) return false;
      if (isBookInLibrary(pick, exclusionIndex)) return false;
      return true;
    });
  }, [data?.recommendations, dismissed, exclusionIndex]);

  return (
    <View style={styles.root}>
      {/* Header */}
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <View style={styles.headerRow}>
          <View>
            <Text style={styles.title}>Discover</Text>
            <Text style={styles.subtitle}>SHELF-SEEDED & OFFLINE-CACHED</Text>
          </View>
          <Pressable
            onPress={() => {
              const nextSeed = refreshSeed + 1;
              setRefreshSeed(nextSeed);
              void loadDiscovery(nextSeed, true);
            }}
            style={({ pressed }) => [styles.refreshBtn, pressed && styles.pressed]}>
            <Text style={styles.refreshBtnText}>Refresh</Text>
          </Pressable>
        </View>

        {/* Prompt Bar */}
        <View style={styles.promptBar}>
          <SymbolView
            name={{ ios: 'sparkles', android: 'explore', web: 'explore' }}
            tintColor={colors.cobalt}
            size={16}
          />
          <TextInput
            value={prompt}
            onChangeText={(text) => {
              setPrompt(text);
              if (!text.trim()) setSearchResults(null);
            }}
            placeholder="Search author, series, or topic…"
            placeholderTextColor={colors.subtle}
            style={styles.promptInput}
            returnKeyType="search"
            onSubmitEditing={() => void handlePromptSearch()}
          />
          {searching ? (
            <ActivityIndicator size="small" color={colors.cobalt} />
          ) : prompt.trim().length > 0 ? (
            <Pressable onPress={() => void handlePromptSearch()}>
              <Text style={styles.goText}>GO</Text>
            </Pressable>
          ) : null}
        </View>
      </View>
      <Hairline />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: 36 + insets.bottom },
        ]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              const nextSeed = refreshSeed + 1;
              setRefreshSeed(nextSeed);
              void loadDiscovery(nextSeed, true);
            }}
            tintColor={colors.cobalt}
          />
        }>
        {offlineNote ? (
          <View style={styles.noticeBox}>
            <Text style={styles.noticeText}>{offlineNote}</Text>
          </View>
        ) : null}

        {/* Search Results (when prompt submitted) */}
        {searchResults ? (
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionKicker}>
                SEARCH RESULTS ({searchResults.length})
              </Text>
              <Pressable
                onPress={() => {
                  setPrompt('');
                  setSearchResults(null);
                }}>
                <Text style={styles.clearLink}>CLEAR</Text>
              </Pressable>
            </View>
            {searchResults.map((item, idx) => {
              const key = candidateKey(item);
              const inLib = isBookInLibrary(item, exclusionIndex);
              return (
                <View key={key}>
                  {idx > 0 ? <Hairline /> : null}
                  <View style={styles.pickRow}>
                    <BookCover
                      uri={item.coverUrl}
                      title={item.title}
                      author={item.author}
                      width={56}
                      height={84}
                    />
                    <View style={styles.pickMeta}>
                      <Text style={styles.pickTitle} numberOfLines={2}>
                        {item.title}
                      </Text>
                      <Text style={styles.pickAuthor} numberOfLines={1}>
                        {item.author}
                      </Text>
                      <View style={styles.pickActions}>
                        <Pressable
                          disabled={inLib || addingKey === key}
                          onPress={() => void handleAddWishlist(item)}
                          style={({ pressed }) => [
                            inLib ? styles.addedBtn : styles.wishlistBtn,
                            pressed && styles.pressed,
                          ]}>
                          <Text
                            style={
                              inLib ? styles.addedBtnText : styles.wishlistBtnText
                            }>
                            {inLib
                              ? 'On Shelf'
                              : addingKey === key
                                ? 'Adding…'
                                : '+ Wishlist'}
                          </Text>
                        </Pressable>
                      </View>
                    </View>
                  </View>
                </View>
              );
            })}
            <Hairline style={styles.sectionDivider} />
          </View>
        ) : null}

        {/* Series & Author Radar */}
        {radarAuthors.length > 0 ? (
          <View style={styles.section}>
            <Text style={styles.sectionKicker}>SERIES & AUTHOR RADAR</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.radarStrip}>
              {radarAuthors.map((author) => (
                <StatusPill
                  key={author.name}
                  label={`${author.name} (${author.count})`}
                  variant="outline"
                  onPress={() => {
                    setPrompt(author.name);
                    void handlePromptSearch(author.name);
                  }}
                />
              ))}
            </ScrollView>
          </View>
        ) : null}

        <Hairline style={styles.sectionDivider} />

        {/* Shelf-Seeded Picks */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionKicker}>SHELF-SEEDED PICKS</Text>
            {data?.generatedAt ? (
              <Text style={styles.monoMuted}>
                CACHED {data.generatedAt.slice(0, 10)}
              </Text>
            ) : null}
          </View>

          {loading && visiblePicks.length === 0 ? (
            <View style={styles.loadingBox}>
              <ActivityIndicator color={colors.cobalt} />
              <Text style={styles.monoMuted}>CURATING FROM YOUR SHELF…</Text>
            </View>
          ) : visiblePicks.length === 0 ? (
            <View style={styles.emptyBox}>
              <Text style={styles.emptyText}>
                Add a few books to your shelf or tap Refresh to load recommendations.
              </Text>
            </View>
          ) : (
            visiblePicks.map((pick, idx) => {
              const key = candidateKey(pick);
              return (
                <View key={key}>
                  {idx > 0 ? <Hairline /> : null}
                  <View style={styles.pickRow}>
                    <BookCover
                      uri={pick.coverUrl}
                      title={pick.title}
                      author={pick.author}
                      width={60}
                      height={90}
                    />
                    <View style={styles.pickMeta}>
                      <View style={styles.pickTopRow}>
                        <Text style={styles.pickTitle} numberOfLines={2}>
                          {pick.title}
                        </Text>
                        <Pressable
                          accessibilityLabel="Dismiss recommendation"
                          onPress={() => void handleDismiss(pick)}
                          style={({ pressed }) => [styles.dismissBtn, pressed && styles.pressed]}>
                          <Text style={styles.dismissText}>×</Text>
                        </Pressable>
                      </View>
                      <Text style={styles.pickAuthor} numberOfLines={1}>
                        {pick.author}
                      </Text>
                      {pick.reason ? (
                        <Text style={styles.reasonText} numberOfLines={2}>
                          {pick.reason}
                        </Text>
                      ) : null}
                      <View style={styles.pickActions}>
                        <Pressable
                          disabled={addingKey === key}
                          onPress={() => void handleAddWishlist(pick)}
                          style={({ pressed }) => [
                            styles.wishlistBtn,
                            pressed && styles.pressed,
                          ]}>
                          <Text style={styles.wishlistBtnText}>
                            {addingKey === key ? 'Adding…' : '+ Wishlist'}
                          </Text>
                        </Pressable>
                      </View>
                    </View>
                  </View>
                </View>
              );
            })
          )}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    paddingHorizontal: spacing.md,
    paddingBottom: 12,
    gap: 12,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
  },
  title: {
    fontFamily: fonts.serifBold,
    fontSize: 30,
    lineHeight: 34,
    color: colors.ink,
  },
  subtitle: {
    fontFamily: fonts.monoRegular,
    fontSize: 10,
    letterSpacing: 0.8,
    color: colors.muted,
    marginTop: 2,
  },
  refreshBtn: {
    borderWidth: 1,
    borderColor: colors.ink,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  refreshBtnText: {
    fontFamily: fonts.monoMedium,
    fontSize: 11,
    color: colors.ink,
  },
  promptBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.hairline,
    paddingHorizontal: 12,
    height: 42,
  },
  promptInput: {
    flex: 1,
    fontFamily: fonts.sansRegular,
    fontSize: 14,
    color: colors.ink,
  },
  goText: {
    fontFamily: fonts.monoSemiBold,
    fontSize: 11,
    color: colors.cobalt,
  },
  scroll: {
    flex: 1,
  },
  content: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.md,
    gap: 16,
  },
  noticeBox: {
    backgroundColor: colors.surface,
    borderLeftWidth: 2,
    borderLeftColor: colors.cobalt,
    padding: 10,
  },
  noticeText: {
    fontFamily: fonts.sansRegular,
    fontSize: 12,
    color: colors.ink,
  },
  section: {
    gap: 10,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sectionKicker: {
    fontFamily: fonts.monoMedium,
    fontSize: 11,
    letterSpacing: 1,
    color: colors.muted,
  },
  clearLink: {
    fontFamily: fonts.monoSemiBold,
    fontSize: 11,
    color: colors.cobalt,
  },
  radarStrip: {
    gap: 8,
    paddingRight: 16,
  },
  sectionDivider: {
    marginVertical: 4,
  },
  loadingBox: {
    paddingVertical: 32,
    alignItems: 'center',
    gap: 10,
  },
  emptyBox: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.hairline,
    padding: spacing.lg,
  },
  emptyText: {
    fontFamily: fonts.sansRegular,
    fontSize: 13,
    lineHeight: 19,
    color: colors.muted,
    textAlign: 'center',
  },
  pickRow: {
    flexDirection: 'row',
    gap: 12,
    paddingVertical: 14,
  },
  pickMeta: {
    flex: 1,
    gap: 4,
  },
  pickTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
  },
  pickTitle: {
    flex: 1,
    fontFamily: fonts.serifSemiBold,
    fontSize: 17,
    lineHeight: 22,
    color: colors.ink,
  },
  dismissBtn: {
    width: 26,
    height: 26,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.hairline,
  },
  dismissText: {
    fontFamily: fonts.monoRegular,
    fontSize: 16,
    lineHeight: 18,
    color: colors.muted,
  },
  pickAuthor: {
    fontFamily: fonts.sansRegular,
    fontSize: 13,
    color: colors.muted,
  },
  reasonText: {
    fontFamily: fonts.sansRegular,
    fontSize: 12,
    lineHeight: 17,
    color: colors.ink,
  },
  pickActions: {
    flexDirection: 'row',
    marginTop: 6,
  },
  wishlistBtn: {
    backgroundColor: colors.ink,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  wishlistBtnText: {
    fontFamily: fonts.monoSemiBold,
    fontSize: 11,
    color: colors.onInk,
  },
  addedBtn: {
    borderWidth: 1,
    borderColor: colors.hairline,
    backgroundColor: colors.surface,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  addedBtnText: {
    fontFamily: fonts.monoMedium,
    fontSize: 11,
    color: colors.muted,
  },
  monoMuted: {
    fontFamily: fonts.monoRegular,
    fontSize: 11,
    color: colors.muted,
  },
  pressed: {
    opacity: 0.72,
  },
});
