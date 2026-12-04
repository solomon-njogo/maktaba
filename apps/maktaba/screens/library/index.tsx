import { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useLibrary, type LibraryFilters } from '@/components/library-provider';
import { BookRow } from '@/components/ui/book-row';
import { ReadlistRow } from '@/components/ui/readlist-row';
import { ScreenHeader } from '@/components/ui/screen-header';
import { Section } from '@/components/ui/section';
import { StatusShelfCard } from '@/components/ui/status-shelf-card';
import {
  ACCENT,
  BORDER,
  CARD,
  INK,
  MUTED,
  ON_ACCENT,
  PAPER,
  STATUS_COLORS,
} from '@/constants/MaktabaPalette';
import type { LocalBook } from '@/lib/offline/types';
import {
  bookMatchesQuery,
  booksWithStatus,
  coverSources,
  groupBooksByGenre,
  libraryViewCounts,
  libraryViewForFilters,
  libraryViews,
} from '@/lib/shelf';

type Props = {
  title?: string;
  description?: string;
  filters?: LibraryFilters;
  /** When true (default for tab), show Status / Readlists / Wishlist overview. */
  overview?: boolean;
};

export default function LibraryScreen({
  title = 'Library',
  description = 'Every book in your catalog.',
  filters,
  overview,
}: Props) {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { books: allBooks, ready, status, syncNow } = useLibrary();
  const { books } = useLibrary(filters);
  const [query, setQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const isOverview = overview ?? !filters;

  async function handleRefresh() {
    setRefreshing(true);
    try {
      await syncNow();
    } finally {
      setRefreshing(false);
    }
  }

  const counts = useMemo(() => libraryViewCounts(allBooks), [allBooks]);
  const activeView = libraryViewForFilters(filters);
  const visibleBooks = useMemo(
    () => books.filter((book) => bookMatchesQuery(book, query)),
    [books, query]
  );

  const readingBooks = useMemo(
    () => booksWithStatus(allBooks, 'Reading'),
    [allBooks]
  );
  const tbrBooks = useMemo(() => booksWithStatus(allBooks, 'TBR'), [allBooks]);
  const doneBooks = useMemo(() => booksWithStatus(allBooks, 'Done'), [allBooks]);
  const wishlist = useMemo(
    () => booksWithStatus(allBooks, 'To-Buy'),
    [allBooks]
  );
  const readlists = useMemo(() => groupBooksByGenre(allBooks), [allBooks]);

  const overviewSearchResults = useMemo(() => {
    if (!query.trim()) return [];
    return allBooks.filter(
      (book) => !book.deleted && bookMatchesQuery(book, query)
    );
  }, [allBooks, query]);

  function emptyMessage() {
    if (query.trim()) {
      return 'No books match your search.';
    }
    if (filters?.borrowed === 'Yes') {
      return 'No borrowed books right now.';
    }
    if (filters?.status === 'TBR') {
      return 'Your TBR shelf is empty.';
    }
    if (filters?.status === 'Reading') {
      return 'Nothing in progress — pick a book from TBR.';
    }
    if (filters?.status === 'Done') {
      return 'No finished books yet.';
    }
    if (filters?.status === 'To-Buy') {
      return 'No titles on your wishlist.';
    }
    return 'Your library is empty. Tap + to add a book.';
  }

  function toggleSearch() {
    setSearchOpen((open) => {
      if (open) setQuery('');
      return !open;
    });
  }

  function openGenreSearch(genre: string) {
    setSearchOpen(true);
    setQuery(genre);
  }

  const showOverviewSearch = isOverview && searchOpen && query.trim().length > 0;

  if (!isOverview) {
    return (
      <View style={[styles.root, { paddingBottom: insets.bottom + 16 }]}>
        <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
          {title ? <Text style={styles.shelfTitle}>{title}</Text> : null}
          <Text style={styles.description}>{description}</Text>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipRow}>
            {libraryViews.map((view) => {
              const active = activeView === view.key;
              return (
                <Pressable
                  key={view.key}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  onPress={() => router.push(view.href)}
                  style={[styles.chip, active && styles.chipActive]}>
                  <Text
                    style={[styles.chipLabel, active && styles.chipLabelActive]}>
                    {view.label}
                  </Text>
                  {ready ? (
                    <Text
                      style={[
                        styles.chipCount,
                        active && styles.chipCountActive,
                      ]}>
                      {counts[view.key]}
                    </Text>
                  ) : null}
                </Pressable>
              );
            })}
          </ScrollView>

          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search title, author, ISBN…"
            placeholderTextColor={MUTED}
            autoCapitalize="none"
            autoCorrect={false}
            clearButtonMode="while-editing"
            style={styles.search}
          />

          {status.lastError ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => void handleRefresh()}
              style={styles.syncErrorRow}>
              <Text style={styles.syncErrorText}>
                Sync error: {status.lastError} · Tap to retry
              </Text>
            </Pressable>
          ) : null}
        </View>

        {!ready || (status.syncing && allBooks.length === 0) ? (
          <View style={styles.centered}>
            <ActivityIndicator color={ACCENT} />
            <Text style={styles.muted}>Loading library…</Text>
          </View>
        ) : visibleBooks.length === 0 ? (
          <ScrollView
            style={styles.emptyScroll}
            contentContainerStyle={styles.emptyScrollContent}
            refreshControl={
              <RefreshControl
                refreshing={refreshing || status.syncing}
                onRefresh={() => void handleRefresh()}
                tintColor={ACCENT}
                colors={[ACCENT]}
              />
            }>
            <Text style={styles.empty}>{emptyMessage()}</Text>
          </ScrollView>
        ) : (
          <FlatList
            data={visibleBooks}
            keyExtractor={(item) => item.ISBN ?? item.id ?? item.Title}
            contentContainerStyle={styles.listContent}
            keyboardShouldPersistTaps="handled"
            refreshControl={
              <RefreshControl
                refreshing={refreshing || status.syncing}
                onRefresh={() => void handleRefresh()}
                tintColor={ACCENT}
                colors={[ACCENT]}
              />
            }
            renderItem={({ item }) => <ShelfBookRow book={item} />}
          />
        )}
      </View>
    );
  }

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
          refreshing={refreshing || status.syncing}
          onRefresh={() => void handleRefresh()}
          tintColor={ACCENT}
          colors={[ACCENT]}
        />
      }>
      <View style={styles.headerPad}>
        <ScreenHeader
          title="Library"
          searchOpen={searchOpen}
          searchQuery={query}
          searchPlaceholder="Search title, author, ISBN…"
          onToggleSearch={toggleSearch}
          onChangeQuery={setQuery}
        />
      </View>

      {status.lastError ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => void handleRefresh()}
          style={[styles.syncErrorRow, styles.bannerPad]}>
          <Text style={styles.syncErrorText}>
            Sync error: {status.lastError} · Tap to retry
          </Text>
        </Pressable>
      ) : null}

      {!ready || (status.syncing && allBooks.length === 0) ? (
        <View style={styles.centeredInline}>
          <ActivityIndicator color={ACCENT} />
          <Text style={styles.muted}>Loading library…</Text>
        </View>
      ) : showOverviewSearch ? (
        <View style={styles.listPad}>
          {overviewSearchResults.length === 0 ? (
            <Text style={styles.empty}>No books match your search.</Text>
          ) : (
            overviewSearchResults.map((book) => (
              <BookRow
                key={book.ISBN ?? book.id ?? book.Title}
                title={book.Title}
                author={book.Author || 'Unknown author'}
                coverUrl={book.coverUrl ?? book.Thumbnail}
                subtitle={book.Status}
                onPress={() => {
                  if (book.ISBN) router.push(`/books/${book.ISBN}`);
                }}
              />
            ))
          )}
        </View>
      ) : (
        <>
          <Section title="Status">
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.statusRow}>
              <StatusShelfCard
                label="Reading"
                count={counts.reading}
                covers={coverSources(readingBooks)}
                onPress={() => router.push('/reading')}
              />
              <StatusShelfCard
                label="Next"
                count={counts.tbr}
                covers={coverSources(tbrBooks)}
                onPress={() => router.push('/tbr')}
              />
              <StatusShelfCard
                label="Completed"
                count={counts.done}
                covers={coverSources(doneBooks)}
                onPress={() => router.push('/done')}
              />
            </ScrollView>
          </Section>

          {readlists.length > 0 ? (
            <Section title="Readlists">
              <View style={styles.listPad}>
                {readlists.map((group) => (
                  <ReadlistRow
                    key={group.name}
                    name={group.name}
                    count={group.books.length}
                    covers={coverSources(group.books)}
                    titles={group.books.slice(0, 3).map((b) => b.Title)}
                    onPress={() => openGenreSearch(group.name)}
                  />
                ))}
              </View>
            </Section>
          ) : null}

          <Section title="Wishlist">
            <View style={styles.listPad}>
              {wishlist.length === 0 ? (
                <Text style={styles.empty}>
                  Nothing on your wishlist yet.
                </Text>
              ) : (
                wishlist.map((book) => (
                  <BookRow
                    key={book.ISBN ?? book.id ?? book.Title}
                    title={book.Title}
                    author={book.Author || 'Unknown author'}
                    coverUrl={book.coverUrl ?? book.Thumbnail}
                    onPress={() => {
                      if (book.ISBN) router.push(`/books/${book.ISBN}`);
                    }}
                  />
                ))
              )}
            </View>
          </Section>
        </>
      )}
    </ScrollView>
  );
}

function ShelfBookRow({ book }: { book: LocalBook }) {
  const router = useRouter();
  const statusColor =
    STATUS_COLORS[book.Status as keyof typeof STATUS_COLORS] ?? null;

  return (
    <BookRow
      title={book.Title}
      author={book.Author || 'Unknown author'}
      coverUrl={book.coverUrl ?? book.Thumbnail}
      onPress={() => {
        if (book.ISBN) router.push(`/books/${book.ISBN}`);
      }}
      trailing={
        <View
          style={[
            styles.statusPill,
            statusColor
              ? { backgroundColor: statusColor.background, borderColor: 'transparent' }
              : null,
          ]}>
          <Text
            style={[
              styles.statusText,
              statusColor ? { color: statusColor.foreground } : null,
            ]}>
            {book.Status}
          </Text>
        </View>
      }
    />
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: PAPER,
  },
  header: {
    paddingHorizontal: 20,
    gap: 12,
  },
  headerPad: {
    paddingHorizontal: 20,
  },
  bannerPad: {
    marginHorizontal: 20,
    marginBottom: 12,
  },
  listPad: {
    paddingHorizontal: 20,
  },
  shelfTitle: {
    fontSize: 28,
    fontWeight: '700',
    color: INK,
  },
  description: {
    fontSize: 15,
    color: MUTED,
    lineHeight: 22,
  },
  chipRow: {
    flexDirection: 'row',
    gap: 8,
    paddingVertical: 4,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: BORDER,
    backgroundColor: CARD,
  },
  chipActive: {
    backgroundColor: ACCENT,
    borderColor: ACCENT,
  },
  chipLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: INK,
  },
  chipLabelActive: {
    color: ON_ACCENT,
  },
  chipCount: {
    fontSize: 12,
    fontWeight: '500',
    color: MUTED,
  },
  chipCountActive: {
    color: 'rgba(255,255,255,0.85)',
  },
  search: {
    backgroundColor: CARD,
    borderWidth: 1,
    borderColor: BORDER,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
    color: INK,
  },
  statusRow: {
    paddingHorizontal: 20,
    paddingBottom: 4,
  },
  listContent: {
    paddingHorizontal: 20,
    paddingTop: 8,
  },
  statusPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: PAPER,
    borderWidth: 1,
    borderColor: BORDER,
  },
  statusText: {
    fontSize: 12,
    fontWeight: '600',
    color: MUTED,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    gap: 12,
  },
  centeredInline: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 48,
    gap: 12,
  },
  emptyScroll: {
    flex: 1,
  },
  emptyScrollContent: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    gap: 12,
  },
  muted: {
    fontSize: 15,
    color: MUTED,
  },
  empty: {
    fontSize: 15,
    color: MUTED,
    lineHeight: 22,
  },
  syncErrorRow: {
    backgroundColor: '#FDF5F5',
    borderWidth: 1,
    borderColor: '#E5C4C4',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  syncErrorText: {
    fontSize: 13,
    color: '#8B3A3A',
    lineHeight: 18,
  },
});
