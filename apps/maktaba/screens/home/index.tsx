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
import { SymbolView } from 'expo-symbols';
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
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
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

  const coverWidth = Math.min(Math.round(windowWidth * 0.62), 280);
  const coverHeight = Math.round(coverWidth * 1.52);
  const carouselSidePad = Math.max(
    20,
    Math.round((windowWidth - coverWidth) / 2)
  );
  const coverGap = 18;
  const snapInterval = coverWidth + coverGap;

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

  function openBook(isbn?: string | null) {
    if (isbn) router.push(`/books/${isbn}`);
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
          title="Reading"
          searchOpen={searchOpen}
          searchQuery={query}
          searchPlaceholder="Search reading & next…"
          onToggleSearch={toggleSearch}
          onChangeQuery={setQuery}
          trailing={
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Finished books"
              hitSlop={12}
              onPress={() => router.push('/done')}
              style={({ pressed }) => [
                styles.headerIcon,
                pressed && styles.cardPressed,
              ]}>
              <SymbolView
                name={{
                  ios: 'checkmark',
                  android: 'check',
                  web: 'check',
                }}
                tintColor={ACCENT}
                size={22}
              />
            </Pressable>
          }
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
                onPress={() => openBook(book.ISBN)}
              />
            ))
          )}
        </View>
      ) : (
        <>
          <View style={styles.heroBlock}>
            {!ready || (status.syncing && books.length === 0) ? (
              <Text style={[styles.empty, styles.sectionPad]}>
                Loading your library…
              </Text>
            ) : readingBooks.length === 0 ? (
              <Text style={[styles.empty, styles.sectionPad]}>
                No book in progress — start one from Read Later.
              </Text>
            ) : (
              <HorizontalScroll
                horizontal
                showsHorizontalScrollIndicator={false}
                decelerationRate="fast"
                snapToInterval={snapInterval}
                snapToAlignment="start"
                disableIntervalMomentum
                contentContainerStyle={{
                  paddingHorizontal: carouselSidePad,
                  gap: coverGap,
                  paddingVertical: 8,
                }}>
                {readingBooks.map((book) => {
                  const coverUri = book.coverUrl ?? book.Thumbnail;
                  return (
                    <Pressable
                      key={book.ISBN ?? book.id ?? book.Title}
                      accessibilityRole="button"
                      accessibilityLabel={book.Title}
                      onPress={() => openBook(book.ISBN)}
                      style={({ pressed }) => [
                        styles.coverCard,
                        { width: coverWidth },
                        pressed && styles.cardPressed,
                      ]}>
                      {coverUri ? (
                        <Image
                          source={{ uri: coverUri }}
                          style={[
                            styles.heroCover,
                            { width: coverWidth, height: coverHeight },
                          ]}
                          resizeMode="cover"
                        />
                      ) : (
                        <View
                          style={[
                            styles.heroCover,
                            styles.coverPlaceholder,
                            { width: coverWidth, height: coverHeight },
                          ]}>
                          <Text style={styles.coverPlaceholderText}>
                            {book.Title}
                          </Text>
                        </View>
                      )}
                    </Pressable>
                  );
                })}
              </HorizontalScroll>
            )}
          </View>

          <View style={styles.readLater}>
            <View style={styles.readLaterHeader}>
              <SymbolView
                name={{
                  ios: 'list.bullet',
                  android: 'format_list_bulleted',
                  web: 'format_list_bulleted',
                }}
                tintColor={MUTED}
                size={14}
              />
              <Text style={styles.readLaterTitle}>Read Later</Text>
            </View>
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
                    />
                  )}
                />
              )}
            </View>
          </View>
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
  headerIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionPad: {
    paddingHorizontal: 20,
  },
  listPad: {
    paddingHorizontal: 20,
  },
  heroBlock: {
    marginTop: 8,
    marginBottom: 28,
  },
  readLater: {
    marginTop: 4,
  },
  readLaterHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 20,
    marginBottom: 4,
  },
  readLaterTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: MUTED,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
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
  coverCard: {
    // Soft floating cover shadow
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 10 },
    elevation: 8,
  },
  heroCover: {
    borderRadius: 18,
    backgroundColor: CARD,
  },
  coverPlaceholder: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
    borderWidth: 1,
    borderColor: BORDER,
  },
  coverPlaceholderText: {
    fontSize: 16,
    fontWeight: '600',
    color: MUTED,
    textAlign: 'center',
  },
  empty: {
    fontSize: 15,
    color: MUTED,
    lineHeight: 22,
  },
  cardPressed: {
    opacity: 0.9,
    transform: [{ scale: 0.985 }],
  },
});
