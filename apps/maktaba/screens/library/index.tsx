import { useMemo, useState } from 'react';
import {
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { SymbolView } from 'expo-symbols';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useLibrary, type LibraryFilters } from '@/components/library-provider';
import { BookCover } from '@/components/ui/book-cover';
import { Hairline } from '@/components/ui/hairline';
import { ProgressBar } from '@/components/ui/progress-bar';
import { StatusPill } from '@/components/ui/status-pill';
import { colors, fonts, spacing } from '@/constants/theme';
import type { LocalBook } from '@/lib/offline/types';
import { bookMatchesQuery } from '@/lib/shelf';

type ShelfFilterKey = 'all' | 'unread' | 'finished' | 'dnf' | 'wishlist' | 'lent';

const FILTER_PILLS: { key: ShelfFilterKey; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'unread', label: 'Unread' },
  { key: 'finished', label: 'Finished' },
  { key: 'dnf', label: 'DNF' },
  { key: 'wishlist', label: 'Wishlist' },
  { key: 'lent', label: 'Lent Out' },
];

function initialFilterFromProps(filters?: LibraryFilters): ShelfFilterKey {
  if (filters?.borrowed === 'Yes') return 'lent';
  switch (filters?.status) {
    case 'TBR':
      return 'unread';
    case 'Done':
      return 'finished';
    case 'DNF':
      return 'dnf';
    case 'To-Buy':
      return 'wishlist';
    default:
      return 'all';
  }
}

function statusDisplayLabel(book: LocalBook): string {
  switch (book.Status) {
    case 'TBR':
      return 'UNREAD';
    case 'Done':
      return 'FINISHED';
    case 'To-Buy':
      return 'WISHLIST';
    case 'DNF':
      return 'DNF';
    case 'Reading':
      return 'READING';
  }
}

type Props = {
  title?: string;
  description?: string;
  filters?: LibraryFilters;
  overview?: boolean;
};

export default function LibraryScreen({
  title = 'Shelf',
  filters,
}: Props) {
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  const router = useRouter();
  const { books: allBooks, ready, syncNow } = useLibrary();

  const [activeFilter, setActiveFilter] = useState<ShelfFilterKey>(() =>
    initialFilterFromProps(filters)
  );
  const [query, setQuery] = useState('');
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');
  const [refreshing, setRefreshing] = useState(false);

  const activeBooks = useMemo(
    () => allBooks.filter((b) => !b.deleted),
    [allBooks]
  );

  const filteredBooks = useMemo(() => {
    return activeBooks.filter((book) => {
      if (activeFilter === 'unread' && book.Status !== 'TBR') return false;
      if (activeFilter === 'finished' && book.Status !== 'Done') return false;
      if (activeFilter === 'dnf' && book.Status !== 'DNF') return false;
      if (activeFilter === 'wishlist' && book.Status !== 'To-Buy') return false;
      if (activeFilter === 'lent' && book.Borrowed !== 'Yes') return false;
      if (query.trim() && !bookMatchesQuery(book, query)) return false;
      return true;
    });
  }, [activeBooks, activeFilter, query]);

  const lentCount = useMemo(
    () => activeBooks.filter((b) => b.Borrowed === 'Yes').length,
    [activeBooks]
  );

  async function handleRefresh() {
    setRefreshing(true);
    try {
      await syncNow();
    } finally {
      setRefreshing(false);
    }
  }

  const gridColumns = windowWidth >= 600 ? 4 : 3;
  const gridGap = 12;
  const gridItemWidth = Math.floor(
    (windowWidth - spacing.md * 2 - gridGap * (gridColumns - 1)) / gridColumns
  );

  return (
    <View style={styles.root}>
      {/* Header */}
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <View style={styles.headerTop}>
          <View>
            <Text style={styles.title}>{title}</Text>
            <Text style={styles.countMeta}>
              {filteredBooks.length} {filteredBooks.length === 1 ? 'TITLE' : 'TITLES'}
            </Text>
          </View>
          <View style={styles.headerRight}>
            <Pressable
              onPress={() => router.push('/lent')}
              style={({ pressed }) => [styles.lentHeaderBtn, pressed && styles.pressed]}>
              <Text style={styles.lentHeaderText}>
                LENT{lentCount > 0 ? ` (${lentCount})` : ''}
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={viewMode === 'list' ? 'Switch to grid view' : 'Switch to list view'}
              onPress={() => setViewMode((m) => (m === 'list' ? 'grid' : 'list'))}
              style={({ pressed }) => [styles.toggleBtn, pressed && styles.pressed]}>
              <SymbolView
                name={{
                  ios: viewMode === 'list' ? 'square.grid.2x2' : 'list.bullet',
                  android: viewMode === 'list' ? 'grid_view' : 'view_list',
                  web: viewMode === 'list' ? 'grid_view' : 'view_list',
                }}
                tintColor={colors.ink}
                size={18}
              />
            </Pressable>
          </View>
        </View>

        {/* Search Bar */}
        <View style={styles.searchBox}>
          <SymbolView
            name={{ ios: 'magnifyingglass', android: 'search', web: 'search' }}
            tintColor={colors.muted}
            size={16}
          />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search title, author, ISBN, genre…"
            placeholderTextColor={colors.subtle}
            style={styles.searchInput}
            returnKeyType="search"
            clearButtonMode="while-editing"
          />
          {query.length > 0 ? (
            <Pressable onPress={() => setQuery('')}>
              <Text style={styles.clearText}>CLEAR</Text>
            </Pressable>
          ) : null}
        </View>

        {/* Filter Pills */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.pillsRow}>
          {FILTER_PILLS.map((pill) => {
            const active = activeFilter === pill.key;
            return (
              <StatusPill
                key={pill.key}
                label={pill.label}
                variant={active ? 'active' : 'outline'}
                onPress={() => setActiveFilter(pill.key)}
              />
            );
          })}
        </ScrollView>
      </View>

      <Hairline />

      {!ready ? (
        <View style={styles.emptyBox}>
          <Text style={styles.monoMuted}>LOADING CATALOG…</Text>
        </View>
      ) : filteredBooks.length === 0 ? (
        <View style={styles.emptyBox}>
          <Text style={styles.emptyTitle}>No books found</Text>
          <Text style={styles.emptySubtitle}>
            {query.trim()
              ? 'Try another title, author, or ISBN.'
              : 'No titles match this shelf filter yet.'}
          </Text>
          {activeFilter === 'lent' ? (
            <Pressable
              onPress={() => router.push('/lent')}
              style={({ pressed }) => [styles.emptyActionBtn, pressed && styles.pressed]}>
              <Text style={styles.emptyActionText}>View Loan History →</Text>
            </Pressable>
          ) : null}
        </View>
      ) : viewMode === 'list' ? (
        <FlatList
          key="list"
          data={filteredBooks}
          keyExtractor={(item, idx) => item.ISBN ?? `${item.Title}-${idx}`}
          ItemSeparatorComponent={() => <Hairline />}
          contentContainerStyle={[
            styles.listContent,
            { paddingBottom: 32 + insets.bottom },
          ]}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={handleRefresh}
              tintColor={colors.cobalt}
            />
          }
          renderItem={({ item }) => {
            const progress =
              item.TotalPages && item.TotalPages > 0
                ? (item.CurrentPage ?? 0) / item.TotalPages
                : 0;
            return (
              <Pressable
                onPress={() => item.ISBN && router.push(`/books/${item.ISBN}`)}
                style={({ pressed }) => [styles.listRow, pressed && styles.pressed]}>
                <BookCover
                  uri={item.coverUrl ?? item.Thumbnail}
                  title={item.Title}
                  author={item.Author}
                  width={54}
                  height={82}
                />
                <View style={styles.listBody}>
                  <View style={styles.listTitleRow}>
                    <Text style={styles.listTitle} numberOfLines={2}>
                      {item.Title}
                    </Text>
                    {item.Borrowed === 'Yes' ? (
                      <StatusPill label="LENT" variant="cobalt" />
                    ) : null}
                  </View>
                  <Text style={styles.listAuthor} numberOfLines={1}>
                    {item.Author || 'Unknown Author'}
                  </Text>
                  <View style={styles.listMetaRow}>
                    <Text style={styles.monoMeta}>{statusDisplayLabel(item)}</Text>
                    {item.RereadCount && item.RereadCount > 0 ? (
                      <Text style={styles.monoCobalt}>· {item.RereadCount + 1}x</Text>
                    ) : null}
                    {item.ISBN ? (
                      <Text style={styles.monoMeta}>· {item.ISBN}</Text>
                    ) : null}
                  </View>
                  {item.Status === 'Reading' && item.TotalPages ? (
                    <ProgressBar progress={progress} height={2} style={styles.listProgress} />
                  ) : null}
                </View>
              </Pressable>
            );
          }}
        />
      ) : (
        <FlatList
          key={`grid-${gridColumns}`}
          data={filteredBooks}
          numColumns={gridColumns}
          keyExtractor={(item, idx) => item.ISBN ?? `${item.Title}-${idx}`}
          columnWrapperStyle={styles.gridRow}
          contentContainerStyle={[
            styles.gridContent,
            { paddingBottom: 32 + insets.bottom },
          ]}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={handleRefresh}
              tintColor={colors.cobalt}
            />
          }
          renderItem={({ item }) => (
            <Pressable
              onPress={() => item.ISBN && router.push(`/books/${item.ISBN}`)}
              style={({ pressed }) => [
                styles.gridCard,
                { width: gridItemWidth },
                pressed && styles.pressed,
              ]}>
              <View style={styles.gridCoverWrap}>
                <BookCover
                  uri={item.coverUrl ?? item.Thumbnail}
                  title={item.Title}
                  author={item.Author}
                  width={gridItemWidth}
                  height={Math.round(gridItemWidth * 1.48)}
                />
                {item.Borrowed === 'Yes' ? (
                  <View style={styles.gridLentBadge}>
                    <Text style={styles.gridLentText}>LENT</Text>
                  </View>
                ) : null}
              </View>
              <Text style={styles.gridTitle} numberOfLines={2}>
                {item.Title}
              </Text>
              <Text style={styles.gridAuthor} numberOfLines={1}>
                {item.Author}
              </Text>
            </Pressable>
          )}
        />
      )}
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
    backgroundColor: colors.background,
  },
  headerTop: {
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
  countMeta: {
    fontFamily: fonts.monoRegular,
    fontSize: 11,
    color: colors.muted,
    letterSpacing: 0.8,
    marginTop: 2,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  lentHeaderBtn: {
    borderWidth: 1,
    borderColor: colors.hairline,
    backgroundColor: colors.surface,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  lentHeaderText: {
    fontFamily: fonts.monoMedium,
    fontSize: 11,
    color: colors.ink,
  },
  toggleBtn: {
    width: 34,
    height: 34,
    borderWidth: 1,
    borderColor: colors.hairline,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.hairline,
    paddingHorizontal: 12,
    height: 40,
  },
  searchInput: {
    flex: 1,
    fontFamily: fonts.sansRegular,
    fontSize: 14,
    color: colors.ink,
  },
  clearText: {
    fontFamily: fonts.monoMedium,
    fontSize: 10,
    color: colors.cobalt,
  },
  pillsRow: {
    gap: 8,
    paddingRight: 16,
  },
  listContent: {
    paddingHorizontal: spacing.md,
  },
  listRow: {
    flexDirection: 'row',
    gap: 14,
    paddingVertical: 14,
    alignItems: 'flex-start',
  },
  listBody: {
    flex: 1,
    gap: 4,
  },
  listTitleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
  },
  listTitle: {
    flex: 1,
    fontFamily: fonts.serifSemiBold,
    fontSize: 17,
    lineHeight: 22,
    color: colors.ink,
  },
  listAuthor: {
    fontFamily: fonts.sansRegular,
    fontSize: 13,
    color: colors.muted,
  },
  listMetaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 2,
  },
  monoMeta: {
    fontFamily: fonts.monoRegular,
    fontSize: 11,
    color: colors.muted,
  },
  monoCobalt: {
    fontFamily: fonts.monoSemiBold,
    fontSize: 11,
    color: colors.cobalt,
  },
  listProgress: {
    marginTop: 6,
  },
  gridContent: {
    paddingHorizontal: spacing.md,
    paddingTop: 16,
    gap: 18,
  },
  gridRow: {
    gap: 12,
  },
  gridCard: {
    gap: 6,
  },
  gridCoverWrap: {
    position: 'relative',
  },
  gridLentBadge: {
    position: 'absolute',
    top: 6,
    right: 6,
    backgroundColor: colors.cobalt,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  gridLentText: {
    fontFamily: fonts.monoSemiBold,
    fontSize: 9,
    color: colors.onCobalt,
    letterSpacing: 0.5,
  },
  gridTitle: {
    fontFamily: fonts.serifSemiBold,
    fontSize: 13,
    lineHeight: 17,
    color: colors.ink,
  },
  gridAuthor: {
    fontFamily: fonts.sansRegular,
    fontSize: 11,
    color: colors.muted,
  },
  emptyBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
    gap: 10,
  },
  emptyTitle: {
    fontFamily: fonts.serifSemiBold,
    fontSize: 20,
    color: colors.ink,
  },
  emptySubtitle: {
    fontFamily: fonts.sansRegular,
    fontSize: 14,
    color: colors.muted,
    textAlign: 'center',
  },
  emptyActionBtn: {
    marginTop: 8,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderWidth: 1,
    borderColor: colors.hairline,
    backgroundColor: colors.surface,
  },
  emptyActionText: {
    fontFamily: fonts.monoMedium,
    fontSize: 12,
    color: colors.cobalt,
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
