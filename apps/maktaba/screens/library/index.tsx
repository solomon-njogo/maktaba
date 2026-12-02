import { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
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
import {
  ACCENT,
  BORDER,
  CARD,
  INK,
  MUTED,
  PAPER,
} from '@/constants/MaktabaPalette';
import {
  libraryViewCounts,
  libraryViewForFilters,
  libraryViews,
} from '@/lib/shelf';
import type { LocalBook } from '@/lib/offline/types';

function bookMatchesQuery(book: LocalBook, query: string) {
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (terms.length === 0) return true;

  const haystack = [
    book.Title,
    book.Author,
    book.ISBN,
    book.Genre,
    book.BorrowedBy,
    book.Status,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  return terms.every((term) => haystack.includes(term));
}

type Props = {
  title?: string;
  description?: string;
  filters?: LibraryFilters;
};

export default function LibraryScreen({
  title = 'Library',
  description = 'Every book in your catalog.',
  filters,
}: Props) {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { books: allBooks, ready, status, syncNow } = useLibrary();
  const { books } = useLibrary(filters);
  const [query, setQuery] = useState('');
  const [refreshing, setRefreshing] = useState(false);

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

  const countLabel = ready
    ? `${books.length} ${books.length === 1 ? 'book' : 'books'}`
    : null;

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
      return 'No titles on your to-buy list.';
    }
    return 'Your library is empty. Add a book from the Add tab.';
  }

  return (
    <View style={[styles.root, { paddingBottom: insets.bottom + 16 }]}>
      <View style={styles.header}>
        {title ? <Text style={styles.title}>{title}</Text> : null}
        <Text style={styles.description}>
          {countLabel ? (
            <Text style={styles.countInline}>{countLabel} · </Text>
          ) : null}
          {description}
        </Text>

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
                <Text style={[styles.chipLabel, active && styles.chipLabelActive]}>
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
          renderItem={({ item }) => {
            const coverUri = item.coverUrl ?? item.Thumbnail;
            return (
              <Pressable
                onPress={() => {
                  if (item.ISBN) router.push(`/books/${item.ISBN}`);
                }}
                style={styles.row}>
                {coverUri ? (
                  <Image
                    source={{ uri: coverUri }}
                    style={styles.rowCover}
                    resizeMode="cover"
                  />
                ) : (
                  <View style={[styles.rowCover, styles.coverPlaceholder]}>
                    <Text style={styles.coverPlaceholderText}>Book</Text>
                  </View>
                )}
                <View style={styles.rowText}>
                  <Text style={styles.rowTitle} numberOfLines={2}>
                    {item.Title}
                  </Text>
                  <Text style={styles.rowAuthor} numberOfLines={1}>
                    {item.Author || 'Unknown author'}
                  </Text>
                </View>
                <View style={styles.statusPill}>
                  <Text style={styles.statusText}>{item.Status}</Text>
                </View>
              </Pressable>
            );
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: PAPER,
  },
  header: {
    paddingHorizontal: 20,
    paddingTop: 8,
    gap: 12,
  },
  title: {
    fontSize: 28,
    fontWeight: '700',
    color: INK,
  },
  description: {
    fontSize: 15,
    color: MUTED,
    lineHeight: 22,
  },
  countInline: {
    color: INK,
    fontWeight: '600',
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
    color: CARD,
  },
  chipCount: {
    fontSize: 12,
    fontWeight: '500',
    color: MUTED,
  },
  chipCountActive: {
    color: 'rgba(255,253,248,0.85)',
  },
  search: {
    backgroundColor: CARD,
    borderWidth: 1,
    borderColor: BORDER,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
    color: INK,
  },
  listContent: {
    paddingHorizontal: 20,
    paddingTop: 8,
    gap: 10,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: CARD,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: BORDER,
    padding: 14,
    marginBottom: 10,
  },
  rowCover: {
    width: 44,
    height: 66,
    borderRadius: 6,
    backgroundColor: PAPER,
  },
  coverPlaceholder: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: BORDER,
  },
  coverPlaceholderText: {
    fontSize: 9,
    fontWeight: '600',
    color: MUTED,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  rowText: {
    flex: 1,
    minWidth: 0,
  },
  rowTitle: {
    fontSize: 17,
    fontWeight: '600',
    color: INK,
    marginBottom: 2,
  },
  rowAuthor: {
    fontSize: 14,
    color: MUTED,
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
    fontSize: 16,
    color: MUTED,
    textAlign: 'center',
    lineHeight: 24,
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