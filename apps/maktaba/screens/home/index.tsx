import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Image,
  Pressable,
  ScrollView as HorizontalScroll,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import {
  RefreshControl,
  ScrollView,
} from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useLibrary, usePendingQueue } from '@/components/library-provider';
import { BookRow } from '@/components/ui/book-row';
import {
  ReorderableList,
  type ReorderScroller,
} from '@/components/ui/reorderable-list';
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
import { getTbrOrder, saveTbrOrder } from '@/lib/tbr-order';
import {
  bookMatchesQuery,
  bookOrderKey,
  booksWaitingToStart,
  booksWithStatus,
} from '@/lib/shelf';

export default function HomeScreen() {
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const router = useRouter();
  const { books, ready, syncNow } = useLibrary();
  const { status } = usePendingQueue();
  const [refreshing, setRefreshing] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [tbrOrder, setTbrOrder] = useState<string[] | null>(null);
  const tbrOrderRef = useRef(tbrOrder);
  tbrOrderRef.current = tbrOrder;
  const [scrollLocked, setScrollLocked] = useState(false);
  const scrollRef = useRef<ReorderScroller | null>(null);
  const scrollMetrics = useRef({ y: 0, max: 0 });
  const contentHeight = useRef(0);
  const viewportHeight = useRef(0);
  const draggingRef = useRef(false);
  const pendingCount = status.pendingCount;

  useEffect(() => {
    let live = true;
    getTbrOrder()
      .then((order) => {
        if (live) setTbrOrder(order);
      })
      .catch(() => {
        if (live) setTbrOrder([]);
      });
    return () => {
      live = false;
    };
  }, []);

  const readingBooks = useMemo(
    () => booksWithStatus(books, 'Reading'),
    [books]
  );
  const nextBooks = useMemo(
    () => booksWaitingToStart(books, tbrOrder ?? []),
    [books, tbrOrder]
  );

  const searchResults = useMemo(() => {
    if (!query.trim()) return [];
    return [...readingBooks, ...nextBooks].filter((book) =>
      bookMatchesQuery(book, query)
    );
  }, [readingBooks, nextBooks, query]);

  async function handleRefresh() {
    setRefreshing(true);
    try {
      await syncNow();
    } finally {
      setRefreshing(false);
    }
  }

  function toggleSearch() {
    setSearchOpen((open) => {
      if (open) setQuery('');
      return !open;
    });
  }

  const showSearchResults = searchOpen && query.trim().length > 0;
  const edgeTop = insets.top + 36;
  const edgeBottom =
    windowHeight - (Math.max(insets.bottom, 12) + 4) - 56 - 24;

  function syncScrollMax() {
    scrollMetrics.current.max = Math.max(
      0,
      contentHeight.current - viewportHeight.current
    );
  }

  async function handleReorder(keys: string[]) {
    const previous = tbrOrderRef.current ?? [];
    const unchanged =
      previous.length === keys.length &&
      previous.every((key, index) => key === keys[index]);
    if (unchanged) return;
    tbrOrderRef.current = keys;
    setTbrOrder(keys);
    try {
      await saveTbrOrder(keys);
    } catch {
      tbrOrderRef.current = previous;
      setTbrOrder(previous);
      Alert.alert('Could not save order', 'The new Next order was not saved.');
    }
  }

  return (
    <ScrollView
      ref={(node) => {
        scrollRef.current = node;
      }}
      scrollEnabled={!scrollLocked}
      style={styles.root}
      contentContainerStyle={[
        styles.content,
        {
          paddingTop: insets.top + 12,
          paddingBottom: insets.bottom + 100,
        },
      ]}
      keyboardShouldPersistTaps="handled"
      yieldsToContinuousGestures
      scrollEventThrottle={16}
      onScroll={(event) => {
        if (draggingRef.current) return;
        scrollMetrics.current.y = event.nativeEvent.contentOffset.y;
      }}
      onLayout={(event) => {
        viewportHeight.current = event.nativeEvent.layout.height;
        syncScrollMax();
      }}
      onContentSizeChange={(_width, height) => {
        contentHeight.current = height;
        syncScrollMax();
      }}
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
          title="Books"
          searchOpen={searchOpen}
          searchQuery={query}
          searchPlaceholder="Search reading & next…"
          onToggleSearch={toggleSearch}
          onChangeQuery={setQuery}
        />
      </View>

      {status.lastError && pendingCount === 0 ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => void handleRefresh()}
          style={({ pressed }) => [
            styles.errorBanner,
            pressed && styles.cardPressed,
          ]}>
          <Text style={styles.errorBannerTitle}>Couldn’t sync library</Text>
          <Text style={styles.errorBannerHint}>
            {status.lastError} · Tap to retry
          </Text>
        </Pressable>
      ) : null}

      {pendingCount > 0 ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/pending')}
          style={({ pressed }) => [
            styles.pendingBanner,
            pressed && styles.cardPressed,
          ]}>
          <Text style={styles.pendingBannerTitle}>
            {pendingCount} change{pendingCount === 1 ? '' : 's'} waiting to sync
          </Text>
          <Text style={styles.pendingBannerHint}>Tap to review the queue</Text>
        </Pressable>
      ) : null}

      {showSearchResults ? (
        <View style={styles.listPad}>
          {searchResults.length === 0 ? (
            <Text style={styles.empty}>No books match your search.</Text>
          ) : (
            searchResults.map((book) => (
              <BookRow
                key={book.ISBN ?? book.id ?? book.Title}
                title={book.Title}
                author={book.Author}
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
          <Section title="Reading">
            {!ready || (status.syncing && books.length === 0) ? (
              <Text style={[styles.empty, styles.sectionPad]}>
                Loading your library…
              </Text>
            ) : readingBooks.length === 0 ? (
              <Text style={[styles.empty, styles.sectionPad]}>
                No book in progress
              </Text>
            ) : (
              <View>
                <HorizontalScroll
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.carousel}>
                  {readingBooks.map((book) => {
                    const coverUri = book.coverUrl ?? book.Thumbnail;
                    return (
                      <Pressable
                        key={book.ISBN ?? book.id ?? book.Title}
                        accessibilityRole="button"
                        onPress={() => {
                          if (book.ISBN) router.push(`/books/${book.ISBN}`);
                        }}
                        style={({ pressed }) => [
                          styles.coverCard,
                          pressed && styles.cardPressed,
                        ]}>
                        {coverUri ? (
                          <Image
                            source={{ uri: coverUri }}
                            style={styles.heroCover}
                            resizeMode="cover"
                          />
                        ) : (
                          <View style={[styles.heroCover, styles.coverPlaceholder]}>
                            <Text style={styles.coverPlaceholderText}>Book</Text>
                          </View>
                        )}
                        <Text style={styles.coverTitle} numberOfLines={2}>
                          {book.Title}
                        </Text>
                      </Pressable>
                    );
                  })}
                </HorizontalScroll>
                <View style={styles.shelf} />
              </View>
            )}
          </Section>

          <Section title="Next">
            <View style={styles.listPad}>
              {!ready || tbrOrder === null ? (
                <Text style={styles.empty}>Loading your library…</Text>
              ) : nextBooks.length === 0 ? (
                <Text style={styles.empty}>
                  Your next-up shelf is empty. Add a title from Discovery.
                </Text>
              ) : (
                <ReorderableList
                  items={nextBooks}
                  keyExtractor={bookOrderKey}
                  labelExtractor={(book) => book.Title}
                  scrollRef={scrollRef}
                  scrollMetrics={scrollMetrics}
                  draggingRef={draggingRef}
                  edgeTop={edgeTop}
                  edgeBottom={edgeBottom}
                  onDraggingChange={setScrollLocked}
                  onPress={(book) => {
                    if (book.ISBN) router.push(`/books/${book.ISBN}`);
                  }}
                  onReorder={(keys) => {
                    void handleReorder(keys);
                  }}
                  renderItem={(book) => (
                    <BookRow
                      title={book.Title}
                      author={book.Author || 'Unknown author'}
                      coverUrl={book.coverUrl ?? book.Thumbnail}
                      style={styles.nextRow}
                    />
                  )}
                />
              )}
            </View>
          </Section>
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: PAPER,
  },
  content: {
    flexGrow: 1,
  },
  headerPad: {
    paddingHorizontal: 20,
  },
  sectionPad: {
    paddingHorizontal: 20,
  },
  listPad: {
    paddingHorizontal: 20,
  },
  nextRow: {
    marginBottom: 0,
  },
  errorBanner: {
    backgroundColor: '#FDF5F5',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E5C4C4',
    padding: 14,
    marginHorizontal: 20,
    marginBottom: 16,
    borderLeftWidth: 4,
    borderLeftColor: '#8B3A3A',
  },
  errorBannerTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: '#8B3A3A',
    marginBottom: 4,
  },
  errorBannerHint: {
    fontSize: 13,
    color: MUTED,
  },
  pendingBanner: {
    backgroundColor: CARD,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: BORDER,
    padding: 14,
    marginHorizontal: 20,
    marginBottom: 16,
    borderLeftWidth: 4,
    borderLeftColor: MUTED,
  },
  pendingBannerTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: INK,
    marginBottom: 4,
  },
  pendingBannerHint: {
    fontSize: 14,
    color: MUTED,
  },
  carousel: {
    paddingHorizontal: 20,
    gap: 14,
    paddingBottom: 8,
  },
  coverCard: {
    width: 120,
  },
  heroCover: {
    width: 120,
    height: 180,
    borderRadius: 10,
    backgroundColor: CARD,
    borderWidth: 1,
    borderColor: BORDER,
  },
  coverPlaceholder: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  coverPlaceholderText: {
    fontSize: 11,
    fontWeight: '600',
    color: MUTED,
    textTransform: 'uppercase',
  },
  coverTitle: {
    marginTop: 8,
    fontSize: 13,
    fontWeight: '600',
    color: INK,
    lineHeight: 17,
  },
  shelf: {
    marginHorizontal: 20,
    height: 8,
    borderRadius: 4,
    backgroundColor: BORDER,
    marginTop: -2,
    marginBottom: 4,
    shadowColor: '#2C2416',
    shadowOpacity: 0.08,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
  },
  empty: {
    fontSize: 15,
    color: MUTED,
    lineHeight: 22,
  },
  cardPressed: {
    opacity: 0.92,
  },
});
