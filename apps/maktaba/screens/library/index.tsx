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
import { theme } from '@/constants/design-system';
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

const { color, type, space, radius, presets, STATUS_COLORS } = theme;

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
      <View style={[styles.root, { paddingBottom: insets.bottom + 168 }]}>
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
            placeholderTextColor={color.muted}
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
            <ActivityIndicator color={color.accent} />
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
                tintColor={color.accent}
                colors={[color.accent]}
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
                tintColor={color.accent}
                colors={[color.accent]}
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
        paddingBottom: insets.bottom + 168,
      }}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        <RefreshControl
          refreshing={refreshing || status.syncing}
          onRefresh={() => void handleRefresh()}
          tintColor={color.accent}
          colors={[color.accent]}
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
          <ActivityIndicator color={color.accent} />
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
    ...presets.surface.screen,
  },
  header: {
    paddingHorizontal: space.gutter,
    gap: space.md,
  },
  headerPad: {
    paddingHorizontal: space.gutter,
  },
  bannerPad: {
    marginHorizontal: space.gutter,
    marginBottom: space.md,
  },
  listPad: {
    paddingHorizontal: space.gutter,
  },
  shelfTitle: {
    fontSize: 28,
    fontWeight: '700',
    color: color.ink,
  },
  description: {
    ...type.secondary,
  },
  chipRow: {
    flexDirection: 'row',
    gap: space.sm,
    paddingVertical: space.xs,
  },
  chip: {
    ...presets.control.secondary,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: space.row,
    paddingVertical: space.sm,
    borderRadius: 20,
  },
  chipActive: {
    ...presets.control.primary,
    borderColor: color.accent,
  },
  chipLabel: {
    ...type.label,
    color: color.ink,
  },
  chipLabelActive: {
    color: color.onAccent,
  },
  chipCount: {
    ...type.caption,
    fontWeight: '500',
  },
  chipCountActive: {
    color: 'rgba(255,255,255,0.85)',
  },
  search: {
    ...presets.control.field,
  },
  statusRow: {
    paddingHorizontal: space.gutter,
    paddingBottom: space.xs,
  },
  listContent: {
    paddingHorizontal: space.gutter,
    paddingTop: space.sm,
  },
  statusPill: {
    paddingHorizontal: 10,
    paddingVertical: space.xs,
    borderRadius: radius.chip,
    backgroundColor: color.paper,
    borderWidth: 1,
    borderColor: color.border,
  },
  statusText: {
    ...type.caption,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    gap: space.md,
  },
  centeredInline: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 48,
    gap: space.md,
  },
  emptyScroll: {
    flex: 1,
  },
  emptyScrollContent: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    gap: space.md,
  },
  muted: {
    ...type.secondary,
  },
  empty: {
    ...type.secondary,
  },
  syncErrorRow: {
    ...presets.surface.card,
    borderRadius: radius.control,
    paddingHorizontal: space.md,
    paddingVertical: 10,
  },
  syncErrorText: {
    ...type.label,
    color: color.ink,
    lineHeight: 18,
  },
});
