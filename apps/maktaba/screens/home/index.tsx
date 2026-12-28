import { useMemo, useState } from 'react';
import {
  Image,
  Modal,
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

import { useLibrary, usePendingQueue } from '@/components/library-provider';
import { Fab } from '@/components/ui/add-fab';
import { BookCover } from '@/components/ui/book-cover';
import { Hairline } from '@/components/ui/hairline';
import { ProgressBar } from '@/components/ui/progress-bar';
import { StatusPill } from '@/components/ui/status-pill';
import { brandAssets, colors, fonts, spacing } from '@/constants/theme';
import type { LocalBook } from '@/lib/offline/types';
import { updateLocalBook } from '@/lib/offline/books-repository';
import { booksWaitingToStart, booksWithStatus } from '@/lib/shelf';

function bookProgress(book: LocalBook) {
  const current = book.CurrentPage ?? 0;
  const total = book.TotalPages ?? 0;
  const ratio = total > 0 ? Math.min(1, current / total) : 0;
  const pct = total > 0 ? Math.round(ratio * 100) : 0;
  return { current, total, ratio, pct };
}

function formatPageReadout(book: LocalBook): string {
  const { current, total, pct } = bookProgress(book);
  if (total > 0) {
    return `p. ${current} / ${total} · ${pct}%`;
  }
  if (current > 0) {
    return `p. ${current}`;
  }
  return 'p. 0 · set pages';
}

export default function HomeScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { books, ready, syncNow } = useLibrary();
  const { status } = usePendingQueue();

  const [refreshing, setRefreshing] = useState(false);
  const [logTarget, setLogTarget] = useState<LocalBook | null>(null);
  const [pageInput, setPageInput] = useState('');
  const [totalInput, setTotalInput] = useState('');
  const [savingPage, setSavingPage] = useState(false);

  const readingBooks = useMemo(() => booksWithStatus(books, 'Reading'), [books]);
  const upNextBooks = useMemo(() => booksWaitingToStart(books), [books]);

  const currentYear = new Date().getFullYear();
  const yearStats = useMemo(() => {
    const yearPrefix = String(currentYear);
    let booksRead = 0;
    let pagesRead = 0;
    for (const book of books) {
      if (book.deleted) continue;
      if (book.Status === 'Done' && (book.EndDate?.startsWith(yearPrefix) || !book.EndDate)) {
        booksRead += 1;
        pagesRead += book.TotalPages ?? book.CurrentPage ?? 0;
      } else if (book.Status === 'Reading') {
        pagesRead += book.CurrentPage ?? 0;
      }
    }
    return { booksRead, pagesRead };
  }, [books, currentYear]);

  async function handleRefresh() {
    setRefreshing(true);
    try {
      await syncNow();
    } finally {
      setRefreshing(false);
    }
  }

  async function handleBumpTenPages(book: LocalBook) {
    if (!book.ISBN) return;
    const current = book.CurrentPage ?? 0;
    const total = book.TotalPages;
    const next = total && total > 0 ? Math.min(total, current + 10) : current + 10;
    await updateLocalBook(book.ISBN, { CurrentPage: next });
  }

  function openLogPage(book: LocalBook) {
    setLogTarget(book);
    setPageInput(String(book.CurrentPage ?? 0));
    setTotalInput(book.TotalPages ? String(book.TotalPages) : '');
  }

  async function saveLoggedPage() {
    if (!logTarget?.ISBN) return;
    setSavingPage(true);
    try {
      const parsedPage = Math.max(0, parseInt(pageInput.trim() || '0', 10) || 0);
      const parsedTotal = parseInt(totalInput.trim() || '0', 10);
      const validTotal = Number.isFinite(parsedTotal) && parsedTotal > 0 ? parsedTotal : undefined;
      const clampedPage = validTotal ? Math.min(parsedPage, validTotal) : parsedPage;
      await updateLocalBook(logTarget.ISBN, {
        CurrentPage: clampedPage,
        ...(validTotal ? { TotalPages: validTotal } : {}),
      });
      setLogTarget(null);
    } finally {
      setSavingPage(false);
    }
  }

  const heroBook = readingBooks.length === 1 ? readingBooks[0] : null;
  const latestNote = useMemo(() => {
    if (!heroBook?.Notes?.length) return null;
    const sorted = [...heroBook.Notes].sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    );
    return sorted[0];
  }, [heroBook]);

  return (
    <View style={styles.root}>
      {/* Editorial Top Bar */}
      <View style={[styles.header, { paddingTop: insets.top + 10 }]}>
        <View style={styles.wordmarkWrap}>
          <Image
            source={brandAssets.wordmark}
            style={styles.wordmark}
            resizeMode="contain"
            accessibilityLabel="Maktaba"
          />
        </View>
        <View style={styles.headerActions}>
          {status.pendingCount > 0 ? (
            <Pressable
              onPress={() => router.push('/pending')}
              style={({ pressed }) => [styles.pendingPill, pressed && styles.pressed]}>
              <Text style={styles.pendingText}>{status.pendingCount} SYNC</Text>
            </Pressable>
          ) : null}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Reading Stats"
            onPress={() => router.push('/stats')}
            style={({ pressed }) => [styles.statsButton, pressed && styles.pressed]}>
            <SymbolView
              name={{ ios: 'chart.bar', android: 'bar_chart', web: 'bar_chart' }}
              tintColor={colors.ink}
              size={18}
            />
            <Text style={styles.statsLabel}>STATS</Text>
          </Pressable>
        </View>
      </View>
      <Hairline />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: 100 + insets.bottom },
        ]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={colors.cobalt}
          />
        }>
        {!ready ? (
          <View style={styles.emptyWrap}>
            <Text style={styles.monoMuted}>LOADING LIBRARY…</Text>
          </View>
        ) : readingBooks.length === 0 ? (
          /* 0-BOOK EMPTY STATE */
          <View style={styles.emptyWrap}>
            <Image
              source={brandAssets.archEmblem}
              style={styles.emptyArch}
              resizeMode="contain"
            />
            <Text style={styles.emptyTitle}>Nothing on the nightstand</Text>
            <Text style={styles.emptySubtitle}>
              Select an unread title from your shelf or scan an ISBN to begin reading.
            </Text>
            <View style={styles.emptyActions}>
              <Pressable
                onPress={() => router.push('/tbr')}
                style={({ pressed }) => [styles.primaryInkBtn, pressed && styles.pressed]}>
                <Text style={styles.primaryInkBtnText}>Pick from Unread</Text>
              </Pressable>
              <Pressable
                onPress={() => router.push('/add?scan=1')}
                style={({ pressed }) => [styles.outlineBtn, pressed && styles.pressed]}>
                <Text style={styles.outlineBtnText}>Scan New Book</Text>
              </Pressable>
            </View>
          </View>
        ) : heroBook ? (
          /* ADAPTIVE 1-BOOK HERO STATE */
          <View style={styles.heroSection}>
            <Text style={styles.sectionKicker}>CURRENTLY READING</Text>
            <Pressable
              onPress={() => heroBook.ISBN && router.push(`/books/${heroBook.ISBN}`)}
              style={({ pressed }) => [styles.heroRow, pressed && styles.pressed]}>
              <BookCover
                uri={heroBook.coverUrl ?? heroBook.Thumbnail}
                title={heroBook.Title}
                author={heroBook.Author}
                width={126}
                height={188}
              />
              <View style={styles.heroMeta}>
                <Text style={styles.heroTitle} numberOfLines={3}>
                  {heroBook.Title}
                </Text>
                <Text style={styles.heroAuthor} numberOfLines={2}>
                  {heroBook.Author || 'Unknown Author'}
                </Text>
                <View style={styles.heroBadges}>
                  {heroBook.Format ? <StatusPill label={heroBook.Format.toUpperCase()} /> : null}
                  {heroBook.Borrowed === 'Yes' ? (
                    <StatusPill label="LENT" variant="cobalt" />
                  ) : null}
                </View>
              </View>
            </Pressable>

            <View style={styles.heroProgressBlock}>
              <ProgressBar progress={bookProgress(heroBook).ratio} height={4} />
              <View style={styles.progressMetaRow}>
                <Text style={styles.monoReadout}>{formatPageReadout(heroBook)}</Text>
                {heroBook.StartDate ? (
                  <Text style={styles.monoMuted}>STARTED {heroBook.StartDate.slice(0, 10)}</Text>
                ) : null}
              </View>
            </View>

            <View style={styles.heroActionsRow}>
              <Pressable
                onPress={() => void handleBumpTenPages(heroBook)}
                style={({ pressed }) => [styles.actionBtnCobalt, pressed && styles.pressed]}>
                <Text style={styles.actionBtnCobaltText}>+10p</Text>
              </Pressable>
              <Pressable
                onPress={() => openLogPage(heroBook)}
                style={({ pressed }) => [styles.actionBtnOutline, pressed && styles.pressed]}>
                <Text style={styles.actionBtnOutlineText}>Log Page</Text>
              </Pressable>
              <Pressable
                onPress={() =>
                  heroBook.ISBN &&
                  router.push(`/add-note?isbn=${encodeURIComponent(heroBook.ISBN)}`)
                }
                style={({ pressed }) => [styles.actionBtnOutline, pressed && styles.pressed]}>
                <Text style={styles.actionBtnOutlineText}>+ Note</Text>
              </Pressable>
            </View>

            <Hairline style={styles.sectionDivider} />

            {/* LATEST NOTE EXCERPT */}
            <View style={styles.latestNoteBlock}>
              <View style={styles.latestNoteHeader}>
                <Text style={styles.sectionKicker}>LATEST NOTE</Text>
                {latestNote?.page !== undefined ? (
                  <Text style={styles.monoMuted}>p. {latestNote.page}</Text>
                ) : null}
              </View>
              {latestNote ? (
                <Pressable
                  onPress={() =>
                    heroBook.ISBN && router.push(`/books/${heroBook.ISBN}`)
                  }
                  style={({ pressed }) => [styles.noteExcerptBox, pressed && styles.pressed]}>
                  <Text
                    style={
                      latestNote.type === 'quote'
                        ? styles.quoteExcerptText
                        : styles.noteExcerptText
                    }
                    numberOfLines={3}>
                    {latestNote.type === 'quote' ? `“${latestNote.content}”` : latestNote.content}
                  </Text>
                </Pressable>
              ) : (
                <Pressable
                  onPress={() =>
                    heroBook.ISBN &&
                    router.push(`/add-note?isbn=${encodeURIComponent(heroBook.ISBN)}`)
                  }
                  style={({ pressed }) => [styles.emptyNoteBox, pressed && styles.pressed]}>
                  <Text style={styles.emptyNoteText}>
                    Capture a passage or margin note →
                  </Text>
                </Pressable>
              )}
            </View>
          </View>
        ) : (
          /* MULTI-BOOK LIST (2+ BOOKS) */
          <View style={styles.multiSection}>
            <View style={styles.multiHeader}>
              <Text style={styles.sectionKicker}>
                CURRENTLY READING ({readingBooks.length})
              </Text>
            </View>
            {readingBooks.map((book, idx) => (
              <View key={book.ISBN ?? book.Title}>
                {idx > 0 ? <Hairline /> : null}
                <View style={styles.multiRow}>
                  <Pressable
                    onPress={() => book.ISBN && router.push(`/books/${book.ISBN}`)}
                    style={({ pressed }) => [styles.multiMain, pressed && styles.pressed]}>
                    <BookCover
                      uri={book.coverUrl ?? book.Thumbnail}
                      title={book.Title}
                      author={book.Author}
                      width={64}
                      height={96}
                    />
                    <View style={styles.multiInfo}>
                      <Text style={styles.multiTitle} numberOfLines={2}>
                        {book.Title}
                      </Text>
                      <Text style={styles.multiAuthor} numberOfLines={1}>
                        {book.Author || 'Unknown Author'}
                      </Text>
                      <ProgressBar
                        progress={bookProgress(book).ratio}
                        height={3}
                        style={styles.multiProgress}
                      />
                      <Text style={styles.monoReadout}>{formatPageReadout(book)}</Text>
                    </View>
                  </Pressable>

                  <View style={styles.multiActions}>
                    <Pressable
                      onPress={() => void handleBumpTenPages(book)}
                      style={({ pressed }) => [styles.smallCobaltBtn, pressed && styles.pressed]}>
                      <Text style={styles.smallCobaltBtnText}>+10p</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => openLogPage(book)}
                      style={({ pressed }) => [styles.smallOutlineBtn, pressed && styles.pressed]}>
                      <Text style={styles.smallOutlineBtnText}>Log Page</Text>
                    </Pressable>
                  </View>
                </View>
              </View>
            ))}
          </View>
        )}

        {/* UP NEXT UNREAD STRIP */}
        {upNextBooks.length > 0 ? (
          <View style={styles.upNextSection}>
            <Hairline />
            <View style={styles.upNextHeader}>
              <Text style={styles.sectionKicker}>UP NEXT</Text>
              <Pressable onPress={() => router.push('/tbr')}>
                <Text style={styles.cobaltLink}>VIEW ALL ({upNextBooks.length})</Text>
              </Pressable>
            </View>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.upNextStrip}>
              {upNextBooks.slice(0, 10).map((book) => (
                <Pressable
                  key={book.ISBN ?? book.Title}
                  onPress={() => book.ISBN && router.push(`/books/${book.ISBN}`)}
                  style={({ pressed }) => [styles.upNextItem, pressed && styles.pressed]}>
                  <BookCover
                    uri={book.coverUrl ?? book.Thumbnail}
                    title={book.Title}
                    author={book.Author}
                    width={76}
                    height={114}
                  />
                  <Text style={styles.upNextTitle} numberOfLines={2}>
                    {book.Title}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
          </View>
        ) : null}

        {/* MONOSPACE YEAR SUMMARY FOOTER */}
        <Hairline style={styles.footerDivider} />
        <Pressable
          onPress={() => router.push('/stats')}
          style={({ pressed }) => [styles.yearFooter, pressed && styles.pressed]}>
          <Text style={styles.yearFooterText}>
            {currentYear} · {yearStats.booksRead} BOOKS READ · {yearStats.pagesRead.toLocaleString()} PAGES
          </Text>
          <Text style={styles.cobaltLink}>STATS →</Text>
        </Pressable>
      </ScrollView>

      {/* Solid black + FAB pinned on Reading only */}
      <Fab
        onPress={() => router.push('/add')}
        style={[styles.fabPosition, { bottom: 18 }]}
      />

      {/* Log Page Modal */}
      <Modal
        visible={Boolean(logTarget)}
        transparent
        animationType="fade"
        onRequestClose={() => setLogTarget(null)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalKicker}>LOG READING PROGRESS</Text>
            <Text style={styles.modalTitle} numberOfLines={2}>
              {logTarget?.Title}
            </Text>
            <View style={styles.modalFields}>
              <View style={styles.modalField}>
                <Text style={styles.fieldLabel}>CURRENT PAGE</Text>
                <TextInput
                  value={pageInput}
                  onChangeText={setPageInput}
                  keyboardType="number-pad"
                  style={styles.monoInput}
                  autoFocus
                  placeholder="0"
                  placeholderTextColor={colors.subtle}
                />
              </View>
              <View style={styles.modalField}>
                <Text style={styles.fieldLabel}>TOTAL PAGES</Text>
                <TextInput
                  value={totalInput}
                  onChangeText={setTotalInput}
                  keyboardType="number-pad"
                  style={styles.monoInput}
                  placeholder="Optional"
                  placeholderTextColor={colors.subtle}
                />
              </View>
            </View>
            <View style={styles.modalActions}>
              <Pressable
                onPress={() => setLogTarget(null)}
                style={({ pressed }) => [styles.modalCancelBtn, pressed && styles.pressed]}>
                <Text style={styles.modalCancelText}>Cancel</Text>
              </Pressable>
              <Pressable
                disabled={savingPage}
                onPress={() => void saveLoggedPage()}
                style={({ pressed }) => [styles.modalSaveBtn, pressed && styles.pressed]}>
                <Text style={styles.modalSaveText}>
                  {savingPage ? 'Saving…' : 'Save Page'}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingBottom: 12,
    backgroundColor: colors.background,
  },
  wordmarkWrap: {
    width: 148,
    height: 32,
    overflow: 'hidden',
    justifyContent: 'center',
  },
  wordmark: {
    width: 148,
    height: 148,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  pendingPill: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.hairline,
  },
  pendingText: {
    fontFamily: fonts.monoMedium,
    fontSize: 10,
    color: colors.cobalt,
  },
  statsButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: colors.hairline,
    backgroundColor: colors.background,
  },
  statsLabel: {
    fontFamily: fonts.monoMedium,
    fontSize: 11,
    letterSpacing: 0.6,
    color: colors.ink,
  },
  scroll: {
    flex: 1,
  },
  content: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.md,
  },
  sectionKicker: {
    fontFamily: fonts.monoMedium,
    fontSize: 11,
    letterSpacing: 1,
    color: colors.muted,
    textTransform: 'uppercase',
  },
  monoReadout: {
    fontFamily: fonts.monoMedium,
    fontSize: 12,
    color: colors.ink,
  },
  monoMuted: {
    fontFamily: fonts.monoRegular,
    fontSize: 11,
    color: colors.muted,
  },
  cobaltLink: {
    fontFamily: fonts.monoSemiBold,
    fontSize: 11,
    letterSpacing: 0.6,
    color: colors.cobalt,
  },
  emptyWrap: {
    alignItems: 'center',
    paddingVertical: 40,
    paddingHorizontal: spacing.md,
    gap: 14,
  },
  emptyArch: {
    width: 110,
    height: 110,
    marginBottom: 4,
  },
  emptyTitle: {
    fontFamily: fonts.serifBold,
    fontSize: 26,
    lineHeight: 32,
    color: colors.ink,
    textAlign: 'center',
  },
  emptySubtitle: {
    fontFamily: fonts.sansRegular,
    fontSize: 14,
    lineHeight: 20,
    color: colors.muted,
    textAlign: 'center',
    maxWidth: 280,
  },
  emptyActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 8,
  },
  primaryInkBtn: {
    backgroundColor: colors.ink,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  primaryInkBtnText: {
    fontFamily: fonts.sansSemiBold,
    fontSize: 13,
    color: colors.onInk,
  },
  outlineBtn: {
    borderWidth: 1,
    borderColor: colors.ink,
    backgroundColor: colors.background,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  outlineBtnText: {
    fontFamily: fonts.sansSemiBold,
    fontSize: 13,
    color: colors.ink,
  },
  heroSection: {
    gap: 14,
  },
  heroRow: {
    flexDirection: 'row',
    gap: 16,
    alignItems: 'flex-start',
  },
  heroMeta: {
    flex: 1,
    gap: 6,
  },
  heroTitle: {
    fontFamily: fonts.serifBold,
    fontSize: 24,
    lineHeight: 30,
    color: colors.ink,
  },
  heroAuthor: {
    fontFamily: fonts.sansRegular,
    fontSize: 14,
    color: colors.muted,
  },
  heroBadges: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 4,
  },
  heroProgressBlock: {
    gap: 8,
  },
  progressMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  heroActionsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  actionBtnCobalt: {
    backgroundColor: colors.cobalt,
    paddingHorizontal: 16,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionBtnCobaltText: {
    fontFamily: fonts.monoSemiBold,
    fontSize: 13,
    color: colors.onCobalt,
  },
  actionBtnOutline: {
    flex: 1,
    borderWidth: 1,
    borderColor: colors.hairline,
    backgroundColor: colors.surface,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionBtnOutlineText: {
    fontFamily: fonts.sansMedium,
    fontSize: 13,
    color: colors.ink,
  },
  sectionDivider: {
    marginVertical: 4,
  },
  latestNoteBlock: {
    gap: 8,
  },
  latestNoteHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  noteExcerptBox: {
    backgroundColor: colors.surface,
    borderLeftWidth: 2,
    borderLeftColor: colors.cobalt,
    padding: 12,
  },
  noteExcerptText: {
    fontFamily: fonts.sansRegular,
    fontSize: 14,
    lineHeight: 20,
    color: colors.ink,
  },
  quoteExcerptText: {
    fontFamily: fonts.serifRegular,
    fontSize: 15,
    lineHeight: 22,
    color: colors.ink,
  },
  emptyNoteBox: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.hairline,
    padding: 12,
  },
  emptyNoteText: {
    fontFamily: fonts.sansRegular,
    fontSize: 13,
    color: colors.muted,
  },
  multiSection: {
    gap: 4,
  },
  multiHeader: {
    marginBottom: 8,
  },
  multiRow: {
    paddingVertical: 14,
    gap: 10,
  },
  multiMain: {
    flexDirection: 'row',
    gap: 12,
  },
  multiInfo: {
    flex: 1,
    justifyContent: 'space-between',
    gap: 4,
  },
  multiTitle: {
    fontFamily: fonts.serifSemiBold,
    fontSize: 18,
    lineHeight: 23,
    color: colors.ink,
  },
  multiAuthor: {
    fontFamily: fonts.sansRegular,
    fontSize: 13,
    color: colors.muted,
  },
  multiProgress: {
    marginTop: 4,
  },
  multiActions: {
    flexDirection: 'row',
    gap: 8,
    paddingLeft: 76,
  },
  smallCobaltBtn: {
    backgroundColor: colors.cobalt,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  smallCobaltBtnText: {
    fontFamily: fonts.monoSemiBold,
    fontSize: 12,
    color: colors.onCobalt,
  },
  smallOutlineBtn: {
    borderWidth: 1,
    borderColor: colors.hairline,
    backgroundColor: colors.surface,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  smallOutlineBtnText: {
    fontFamily: fonts.sansMedium,
    fontSize: 12,
    color: colors.ink,
  },
  upNextSection: {
    marginTop: 24,
    gap: 12,
  },
  upNextHeader: {
    paddingTop: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  upNextStrip: {
    gap: 12,
    paddingRight: 16,
  },
  upNextItem: {
    width: 76,
    gap: 6,
  },
  upNextTitle: {
    fontFamily: fonts.sansMedium,
    fontSize: 12,
    lineHeight: 16,
    color: colors.ink,
  },
  footerDivider: {
    marginTop: 24,
  },
  yearFooter: {
    paddingVertical: 14,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  yearFooterText: {
    fontFamily: fonts.monoRegular,
    fontSize: 11,
    color: colors.muted,
    letterSpacing: 0.5,
  },
  fabPosition: {
    position: 'absolute',
    right: 16,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  modalCard: {
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.ink,
    padding: spacing.lg,
    gap: 14,
  },
  modalKicker: {
    fontFamily: fonts.monoMedium,
    fontSize: 10,
    letterSpacing: 1,
    color: colors.muted,
  },
  modalTitle: {
    fontFamily: fonts.serifSemiBold,
    fontSize: 20,
    lineHeight: 26,
    color: colors.ink,
  },
  modalFields: {
    flexDirection: 'row',
    gap: 12,
  },
  modalField: {
    flex: 1,
    gap: 6,
  },
  fieldLabel: {
    fontFamily: fonts.monoMedium,
    fontSize: 10,
    letterSpacing: 0.8,
    color: colors.muted,
  },
  monoInput: {
    borderWidth: 1,
    borderColor: colors.hairline,
    backgroundColor: colors.surface,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontFamily: fonts.monoMedium,
    fontSize: 15,
    color: colors.ink,
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: 4,
  },
  modalCancelBtn: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: colors.hairline,
  },
  modalCancelText: {
    fontFamily: fonts.sansMedium,
    fontSize: 13,
    color: colors.ink,
  },
  modalSaveBtn: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: colors.ink,
  },
  modalSaveText: {
    fontFamily: fonts.sansSemiBold,
    fontSize: 13,
    color: colors.onInk,
  },
  pressed: {
    opacity: 0.72,
  },
});
