import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SymbolView } from 'expo-symbols';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useBook, useLibrary } from '@/components/library-provider';
import { BookCover } from '@/components/ui/book-cover';
import { Hairline } from '@/components/ui/hairline';
import { ProgressBar } from '@/components/ui/progress-bar';
import { StatusPill } from '@/components/ui/status-pill';
import { colors, fonts, spacing } from '@/constants/theme';
import { cleanIsbnString } from '@/lib/isbn';
import {
  removeLocalBook,
  updateLocalBook,
} from '@/lib/offline/books-repository';
import { localToday, statusMovePatch } from '@/lib/status';
import type { BookFormat, BookStatus } from '@/types/books';

const STATUS_OPTIONS: { value: BookStatus; label: string }[] = [
  { value: 'TBR', label: 'Unread' },
  { value: 'Reading', label: 'Reading' },
  { value: 'Done', label: 'Finished' },
  { value: 'DNF', label: 'DNF' },
  { value: 'To-Buy', label: 'Wishlist' },
];

const FORMAT_OPTIONS: BookFormat[] = [
  'Hardcover',
  'Paperback',
  'Ebook',
  'Audiobook',
];

const DESCRIPTION_PREVIEW = 180;

type Props = {
  isbn: string;
};

export default function BookDetailScreen({ isbn }: Props) {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const code = cleanIsbnString(isbn);
  const { book, ready, missing } = useBook(code);
  const { refresh } = useLibrary();

  const [descExpanded, setDescExpanded] = useState(false);
  const [pageModalOpen, setPageModalOpen] = useState(false);
  const [pageInput, setPageInput] = useState('');
  const [totalInput, setTotalInput] = useState('');
  const [loanModalOpen, setLoanModalOpen] = useState(false);
  const [borrowerInput, setBorrowerInput] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!book) return;
    setPageInput(String(book.CurrentPage ?? 0));
    setTotalInput(book.TotalPages ? String(book.TotalPages) : '');
    setBorrowerInput(book.BorrowedBy ?? '');
  }, [book]);

  const sortedNotes = useMemo(() => {
    if (!book?.Notes?.length) return [];
    return [...book.Notes].sort((a, b) => {
      const pageA = a.page ?? Number.MAX_SAFE_INTEGER;
      const pageB = b.page ?? Number.MAX_SAFE_INTEGER;
      if (pageA !== pageB) return pageA - pageB;
      return a.createdAt.localeCompare(b.createdAt);
    });
  }, [book?.Notes]);

  if (!ready) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.cobalt} />
      </View>
    );
  }

  if (missing || !book) {
    return (
      <View style={styles.center}>
        <Text style={styles.missingTitle}>Book not found</Text>
        <Pressable onPress={() => router.back()} style={styles.outlineBtn}>
          <Text style={styles.outlineBtnText}>Close</Text>
        </Pressable>
      </View>
    );
  }

  const currentIsbn = book.ISBN ?? code;
  const current = book.CurrentPage ?? 0;
  const total = book.TotalPages ?? 0;
  const ratio = total > 0 ? Math.min(1, current / total) : 0;
  const pct = total > 0 ? Math.round(ratio * 100) : 0;
  const desc = book.Description?.trim() ?? '';
  const descTruncated = desc.length > DESCRIPTION_PREVIEW && !descExpanded;
  const totalReads = (book.RereadCount ?? 0) + (book.Status === 'Done' ? 1 : 0);

  async function handleStatusChange(next: BookStatus) {
    if (!book || next === book.Status) return;
    const patch = statusMovePatch(book, next);
    if (next === 'Done' && book.TotalPages && !book.CurrentPage) {
      patch.CurrentPage = book.TotalPages;
    }
    await updateLocalBook(currentIsbn, patch);
  }

  async function handleFormatChange(next: BookFormat) {
    await updateLocalBook(currentIsbn, { Format: next });
  }

  async function handleSavePage() {
    setSaving(true);
    try {
      const parsedPage = Math.max(0, parseInt(pageInput.trim() || '0', 10) || 0);
      const parsedTotal = parseInt(totalInput.trim() || '0', 10);
      const validTotal =
        Number.isFinite(parsedTotal) && parsedTotal > 0 ? parsedTotal : undefined;
      const clampedPage = validTotal ? Math.min(parsedPage, validTotal) : parsedPage;
      await updateLocalBook(currentIsbn, {
        CurrentPage: clampedPage,
        ...(validTotal ? { TotalPages: validTotal } : {}),
      });
      setPageModalOpen(false);
    } finally {
      setSaving(false);
    }
  }

  async function handleLogReread() {
    const nextCount = (book?.RereadCount ?? 0) + 1;
    const nextDates = [...(book?.RereadDates ?? []), localToday()];
    await updateLocalBook(currentIsbn, {
      RereadCount: nextCount,
      RereadDates: nextDates,
      Status: 'Reading',
      CurrentPage: 0,
      StartDate: localToday(),
    });
  }

  async function handleToggleLoan() {
    if (book?.Borrowed === 'Yes') {
      await updateLocalBook(currentIsbn, { Borrowed: 'No' });
      return;
    }
    setLoanModalOpen(true);
  }

  async function handleConfirmLoan() {
    if (!borrowerInput.trim()) {
      Alert.alert('Borrower required', 'Enter who borrowed this book.');
      return;
    }
    await updateLocalBook(currentIsbn, {
      Borrowed: 'Yes',
      BorrowedBy: borrowerInput.trim(),
      BorrowedOn: localToday(),
    });
    setLoanModalOpen(false);
  }

  async function handleDeleteNote(noteId: string) {
    const remaining = (book?.Notes ?? []).filter((n) => n.id !== noteId);
    await updateLocalBook(currentIsbn, { Notes: remaining });
  }

  function confirmDeleteBook() {
    Alert.alert(
      'Remove book',
      `Remove “${book?.Title}” from your shelf?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: async () => {
            await removeLocalBook(currentIsbn);
            await refresh();
            router.back();
          },
        },
      ]
    );
  }

  return (
    <View style={styles.root}>
      {/* Sheet Top Bar */}
      <View style={styles.topBar}>
        <Pressable
          onPress={() => router.back()}
          style={({ pressed }) => [styles.closeBtn, pressed && styles.pressed]}>
          <SymbolView
            name={{ ios: 'xmark', android: 'close', web: 'close' }}
            tintColor={colors.ink}
            size={18}
          />
        </Pressable>
        <Text style={styles.topBarIsbn}>
          {book.ISBN ? `ISBN ${book.ISBN}` : 'LOCAL ENTRY'}
        </Text>
        <Pressable
          onPress={confirmDeleteBook}
          style={({ pressed }) => [styles.closeBtn, pressed && styles.pressed]}>
          <SymbolView
            name={{ ios: 'trash', android: 'delete', web: 'delete' }}
            tintColor={colors.muted}
            size={17}
          />
        </Pressable>
      </View>
      <Hairline />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: 40 + insets.bottom },
        ]}>
        {/* Cover & Header Metadata */}
        <View style={styles.heroRow}>
          <BookCover
            uri={book.coverUrl ?? book.Thumbnail}
            title={book.Title}
            author={book.Author}
            width={112}
            height={168}
          />
          <View style={styles.heroMeta}>
            <Text style={styles.title}>{book.Title}</Text>
            <Text style={styles.author}>{book.Author || 'Unknown Author'}</Text>
            <View style={styles.metaBadges}>
              {book.Genre ? <StatusPill label={book.Genre} /> : null}
              {totalReads > 1 ? (
                <StatusPill label={`${totalReads}x READ`} variant="ink" />
              ) : null}
              {book.Borrowed === 'Yes' ? (
                <StatusPill label="LENT" variant="cobalt" />
              ) : null}
            </View>
            {book.DateAdded ? (
              <Text style={styles.monoMuted}>ADDED {book.DateAdded.slice(0, 10)}</Text>
            ) : null}
          </View>
        </View>

        {/* Progress Bar + Update Page */}
        <View style={styles.progressCard}>
          <View style={styles.progressHeader}>
            <Text style={styles.sectionKicker}>READING PROGRESS</Text>
            <Text style={styles.monoReadout}>
              {total > 0 ? `p. ${current} / ${total} · ${pct}%` : `p. ${current}`}
            </Text>
          </View>
          <ProgressBar progress={ratio} height={4} />
          <View style={styles.progressActions}>
            <Pressable
              onPress={() => setPageModalOpen(true)}
              style={({ pressed }) => [styles.cobaltBtn, pressed && styles.pressed]}>
              <Text style={styles.cobaltBtnText}>Update Page</Text>
            </Pressable>
            <Pressable
              onPress={() => void handleLogReread()}
              style={({ pressed }) => [styles.outlineBtn, pressed && styles.pressed]}>
              <Text style={styles.outlineBtnText}>
                {book.RereadCount ? `Reread (${book.RereadCount + 1}x)` : '+ Log Reread'}
              </Text>
            </Pressable>
          </View>
        </View>

        {/* Status & Format */}
        <View style={styles.section}>
          <Text style={styles.sectionKicker}>SHELF STATUS</Text>
          <View style={styles.pillsRow}>
            {STATUS_OPTIONS.map((opt) => (
              <StatusPill
                key={opt.value}
                label={opt.label}
                variant={book.Status === opt.value ? 'active' : 'outline'}
                onPress={() => void handleStatusChange(opt.value)}
              />
            ))}
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionKicker}>FORMAT</Text>
          <View style={styles.pillsRow}>
            {FORMAT_OPTIONS.map((fmt) => (
              <StatusPill
                key={fmt}
                label={fmt}
                variant={book.Format === fmt ? 'cobalt' : 'outline'}
                onPress={() => void handleFormatChange(fmt)}
              />
            ))}
          </View>
        </View>

        {/* Collapsible DESCRIPTION */}
        {desc ? (
          <View style={styles.section}>
            <Hairline style={styles.divider} />
            <Text style={styles.sectionKicker}>DESCRIPTION</Text>
            <Text style={styles.descriptionText}>
              {descTruncated ? `${desc.slice(0, DESCRIPTION_PREVIEW)}…` : desc}
            </Text>
            {desc.length > DESCRIPTION_PREVIEW ? (
              <Pressable onPress={() => setDescExpanded((e) => !e)}>
                <Text style={styles.cobaltLink}>
                  {descExpanded ? 'Show less' : 'Read more'}
                </Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}

        {/* Loan Toggle / Borrower Info */}
        <View style={styles.section}>
          <Hairline style={styles.divider} />
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionKicker}>LOAN STATUS</Text>
            <Pressable
              onPress={() => void handleToggleLoan()}
              style={({ pressed }) => [styles.smallBtn, pressed && styles.pressed]}>
              <Text style={styles.smallBtnText}>
                {book.Borrowed === 'Yes' ? 'Mark Returned' : 'Lend Out'}
              </Text>
            </Pressable>
          </View>
          {book.Borrowed === 'Yes' ? (
            <View style={styles.loanBanner}>
              <Text style={styles.loanBorrower}>
                Lent to {book.BorrowedBy || 'Unknown'}
              </Text>
              {book.BorrowedOn ? (
                <Text style={styles.monoMuted}>SINCE {book.BorrowedOn.slice(0, 10)}</Text>
              ) : null}
            </View>
          ) : (
            <Text style={styles.mutedBody}>On your shelf — not currently lent out.</Text>
          )}
        </View>

        {/* Chronological Page-Anchored NOTES & QUOTES */}
        <View style={styles.section}>
          <Hairline style={styles.divider} />
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionKicker}>
              NOTES & QUOTES ({sortedNotes.length})
            </Text>
            <Pressable
              onPress={() =>
                router.push(`/add-note?isbn=${encodeURIComponent(currentIsbn)}`)
              }
              style={({ pressed }) => [styles.cobaltSmallBtn, pressed && styles.pressed]}>
              <Text style={styles.cobaltSmallBtnText}>+ Add Note</Text>
            </Pressable>
          </View>

          {sortedNotes.length === 0 ? (
            <View style={styles.emptyNotes}>
              <Text style={styles.mutedBody}>
                No notes or quotes yet. Anchor your first thought to a page number.
              </Text>
            </View>
          ) : (
            <View style={styles.notesList}>
              {sortedNotes.map((note) => (
                <View key={note.id} style={styles.noteCard}>
                  <View style={styles.noteTopRow}>
                    <View style={styles.noteBadges}>
                      <StatusPill
                        label={note.type === 'quote' ? 'QUOTE' : 'NOTE'}
                        variant={note.type === 'quote' ? 'ink' : 'default'}
                      />
                      {note.page !== undefined ? (
                        <Text style={styles.monoReadout}>p. {note.page}</Text>
                      ) : null}
                    </View>
                    <Pressable onPress={() => void handleDeleteNote(note.id)}>
                      <Text style={styles.monoMuted}>DELETE</Text>
                    </Pressable>
                  </View>
                  <Text
                    style={
                      note.type === 'quote' ? styles.quoteBody : styles.noteBody
                    }>
                    {note.type === 'quote' ? `“${note.content}”` : note.content}
                  </Text>
                  <Text style={styles.monoMuted}>{note.createdAt.slice(0, 10)}</Text>
                </View>
              ))}
            </View>
          )}
        </View>
      </ScrollView>

      {/* Update Page Modal */}
      <Modal
        visible={pageModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setPageModalOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.sectionKicker}>UPDATE PAGE</Text>
            <View style={styles.modalInputs}>
              <View style={styles.modalField}>
                <Text style={styles.fieldLabel}>CURRENT PAGE</Text>
                <TextInput
                  value={pageInput}
                  onChangeText={setPageInput}
                  keyboardType="number-pad"
                  style={styles.monoInput}
                  autoFocus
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
                onPress={() => setPageModalOpen(false)}
                style={styles.outlineBtn}>
                <Text style={styles.outlineBtnText}>Cancel</Text>
              </Pressable>
              <Pressable
                disabled={saving}
                onPress={() => void handleSavePage()}
                style={styles.inkBtn}>
                <Text style={styles.inkBtnText}>{saving ? 'Saving…' : 'Save'}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Lend Out Modal */}
      <Modal
        visible={loanModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setLoanModalOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.sectionKicker}>LEND BOOK</Text>
            <Text style={styles.fieldLabel}>BORROWER NAME</Text>
            <TextInput
              value={borrowerInput}
              onChangeText={setBorrowerInput}
              placeholder="Who has this book?"
              placeholderTextColor={colors.subtle}
              style={styles.textInput}
              autoFocus
            />
            <View style={styles.modalActions}>
              <Pressable
                onPress={() => setLoanModalOpen(false)}
                style={styles.outlineBtn}>
                <Text style={styles.outlineBtnText}>Cancel</Text>
              </Pressable>
              <Pressable onPress={() => void handleConfirmLoan()} style={styles.inkBtn}>
                <Text style={styles.inkBtnText}>Confirm Loan</Text>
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
  center: {
    flex: 1,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
  },
  missingTitle: {
    fontFamily: fonts.serifSemiBold,
    fontSize: 20,
    color: colors.ink,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
  },
  closeBtn: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topBarIsbn: {
    fontFamily: fonts.monoRegular,
    fontSize: 11,
    color: colors.muted,
    letterSpacing: 0.6,
  },
  scroll: {
    flex: 1,
  },
  content: {
    padding: spacing.md,
    gap: 20,
  },
  heroRow: {
    flexDirection: 'row',
    gap: 16,
  },
  heroMeta: {
    flex: 1,
    gap: 6,
  },
  title: {
    fontFamily: fonts.serifBold,
    fontSize: 22,
    lineHeight: 28,
    color: colors.ink,
  },
  author: {
    fontFamily: fonts.sansRegular,
    fontSize: 14,
    color: colors.muted,
  },
  metaBadges: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 4,
  },
  progressCard: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.hairline,
    padding: 14,
    gap: 10,
  },
  progressHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  progressActions: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 4,
  },
  cobaltBtn: {
    flex: 1,
    backgroundColor: colors.cobalt,
    paddingVertical: 10,
    alignItems: 'center',
  },
  cobaltBtnText: {
    fontFamily: fonts.sansSemiBold,
    fontSize: 13,
    color: colors.onCobalt,
  },
  outlineBtn: {
    flex: 1,
    borderWidth: 1,
    borderColor: colors.hairline,
    backgroundColor: colors.background,
    paddingVertical: 10,
    paddingHorizontal: 12,
    alignItems: 'center',
  },
  outlineBtnText: {
    fontFamily: fonts.sansMedium,
    fontSize: 13,
    color: colors.ink,
  },
  inkBtn: {
    flex: 1,
    backgroundColor: colors.ink,
    paddingVertical: 10,
    paddingHorizontal: 12,
    alignItems: 'center',
  },
  inkBtnText: {
    fontFamily: fonts.sansSemiBold,
    fontSize: 13,
    color: colors.onInk,
  },
  section: {
    gap: 10,
  },
  divider: {
    marginBottom: 6,
  },
  sectionKicker: {
    fontFamily: fonts.monoMedium,
    fontSize: 11,
    letterSpacing: 1,
    color: colors.muted,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  pillsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  descriptionText: {
    fontFamily: fonts.sansRegular,
    fontSize: 14,
    lineHeight: 22,
    color: colors.ink,
  },
  cobaltLink: {
    fontFamily: fonts.monoSemiBold,
    fontSize: 12,
    color: colors.cobalt,
  },
  smallBtn: {
    borderWidth: 1,
    borderColor: colors.ink,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  smallBtnText: {
    fontFamily: fonts.monoMedium,
    fontSize: 11,
    color: colors.ink,
  },
  cobaltSmallBtn: {
    backgroundColor: colors.cobalt,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  cobaltSmallBtnText: {
    fontFamily: fonts.monoSemiBold,
    fontSize: 11,
    color: colors.onCobalt,
  },
  loanBanner: {
    backgroundColor: colors.surface,
    borderLeftWidth: 2,
    borderLeftColor: colors.cobalt,
    padding: 12,
    gap: 4,
  },
  loanBorrower: {
    fontFamily: fonts.sansSemiBold,
    fontSize: 14,
    color: colors.ink,
  },
  mutedBody: {
    fontFamily: fonts.sansRegular,
    fontSize: 13,
    color: colors.muted,
  },
  emptyNotes: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.hairline,
    padding: 14,
  },
  notesList: {
    gap: 10,
  },
  noteCard: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.hairline,
    padding: 12,
    gap: 8,
  },
  noteTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  noteBadges: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  noteBody: {
    fontFamily: fonts.sansRegular,
    fontSize: 14,
    lineHeight: 21,
    color: colors.ink,
  },
  quoteBody: {
    fontFamily: fonts.serifRegular,
    fontSize: 16,
    lineHeight: 23,
    color: colors.ink,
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
    gap: 12,
  },
  modalInputs: {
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
  textInput: {
    borderWidth: 1,
    borderColor: colors.hairline,
    backgroundColor: colors.surface,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontFamily: fonts.sansRegular,
    fontSize: 15,
    color: colors.ink,
  },
  modalActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  pressed: {
    opacity: 0.72,
  },
});
