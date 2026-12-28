import { useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SymbolView } from 'expo-symbols';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useLibrary } from '@/components/library-provider';
import { BookCover } from '@/components/ui/book-cover';
import { Hairline } from '@/components/ui/hairline';
import { StatusPill } from '@/components/ui/status-pill';
import { colors, fonts, spacing } from '@/constants/theme';
import { updateLocalBook } from '@/lib/offline/books-repository';
import type { LocalBook } from '@/lib/offline/types';

function daysSince(dateStr?: string): number {
  if (!dateStr) return 0;
  const parsed = Date.parse(dateStr.slice(0, 10));
  if (!Number.isFinite(parsed)) return 0;
  const diff = Math.floor((Date.now() - parsed) / (1000 * 60 * 60 * 24));
  return Math.max(0, diff);
}

export default function LentOutScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { books } = useLibrary();
  const [returningIsbn, setReturningIsbn] = useState<string | null>(null);

  const activeLoans = useMemo(
    () => books.filter((b) => !b.deleted && b.Borrowed === 'Yes'),
    [books]
  );

  const oldestDays = useMemo(() => {
    let max = 0;
    for (const book of activeLoans) {
      const d = daysSince(book.BorrowedOn);
      if (d > max) max = d;
    }
    return max;
  }, [activeLoans]);

  const recentlyReturned = useMemo(() => {
    const items: Array<{
      id: string;
      isbn?: string;
      title: string;
      borrower: string;
      borrowedOn: string;
      returnedOn: string;
    }> = [];
    for (const book of books) {
      if (book.deleted || !book.LoanHistory?.length) continue;
      for (const entry of book.LoanHistory) {
        items.push({
          id: entry.id,
          isbn: book.ISBN,
          title: book.Title,
          borrower: entry.borrower,
          borrowedOn: entry.borrowedOn,
          returnedOn: entry.returnedOn,
        });
      }
    }
    return items.sort((a, b) => b.returnedOn.localeCompare(a.returnedOn));
  }, [books]);

  async function handleReturn(book: LocalBook) {
    if (!book.ISBN) return;
    setReturningIsbn(book.ISBN);
    try {
      await updateLocalBook(book.ISBN, { Borrowed: 'No' });
    } finally {
      setReturningIsbn(null);
    }
  }

  return (
    <View style={styles.root}>
      <View style={[styles.header, { paddingTop: insets.top + 10 }]}>
        <Pressable
          onPress={() => router.back()}
          style={({ pressed }) => [styles.backBtn, pressed && styles.pressed]}>
          <SymbolView
            name={{ ios: 'chevron.left', android: 'arrow_back', web: 'arrow_back' }}
            tintColor={colors.ink}
            size={20}
          />
          <Text style={styles.backText}>Back</Text>
        </Pressable>
        <Text style={styles.title}>Lent Out</Text>
      </View>
      <Hairline />

      {/* Summary Strip */}
      <View style={styles.summaryStrip}>
        <View style={styles.summaryCell}>
          <Text style={styles.summaryLabel}>ACTIVE LOANS</Text>
          <Text style={styles.summaryValue}>{activeLoans.length}</Text>
        </View>
        <Hairline vertical />
        <View style={styles.summaryCell}>
          <Text style={styles.summaryLabel}>OLDEST LOAN</Text>
          <Text style={styles.summaryValue}>{oldestDays}d</Text>
        </View>
      </View>
      <Hairline />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: 36 + insets.bottom },
        ]}>
        <Text style={styles.sectionKicker}>CURRENTLY LENT OUT</Text>
        {activeLoans.length === 0 ? (
          <View style={styles.emptyBox}>
            <Text style={styles.emptyText}>All your books are on the shelf.</Text>
          </View>
        ) : (
          <View style={styles.list}>
            {activeLoans.map((book, idx) => {
              const days = daysSince(book.BorrowedOn);
              const isReturning = returningIsbn === book.ISBN;
              return (
                <View key={book.ISBN ?? book.Title}>
                  {idx > 0 ? <Hairline /> : null}
                  <View style={styles.loanRow}>
                    <Pressable
                      onPress={() => book.ISBN && router.push(`/books/${book.ISBN}`)}
                      style={({ pressed }) => [styles.loanInfo, pressed && styles.pressed]}>
                      <BookCover
                        uri={book.coverUrl ?? book.Thumbnail}
                        title={book.Title}
                        author={book.Author}
                        width={48}
                        height={72}
                      />
                      <View style={styles.loanMeta}>
                        <Text style={styles.bookTitle} numberOfLines={2}>
                          {book.Title}
                        </Text>
                        <Text style={styles.borrowerText}>
                          To {book.BorrowedBy || 'Unknown'}
                        </Text>
                        <Text style={styles.monoMeta}>
                          {book.BorrowedOn ? `OUT ${book.BorrowedOn.slice(0, 10)} · ` : ''}
                          {days}d
                        </Text>
                      </View>
                    </Pressable>
                    <Pressable
                      disabled={isReturning}
                      onPress={() => void handleReturn(book)}
                      style={({ pressed }) => [styles.returnBtn, pressed && styles.pressed]}>
                      <Text style={styles.returnBtnText}>
                        {isReturning ? '…' : 'Return'}
                      </Text>
                    </Pressable>
                  </View>
                </View>
              );
            })}
          </View>
        )}

        {recentlyReturned.length > 0 ? (
          <View style={styles.historySection}>
            <Hairline style={styles.historyDivider} />
            <Text style={styles.sectionKicker}>RECENTLY RETURNED</Text>
            {recentlyReturned.map((item, idx) => (
              <View key={item.id}>
                {idx > 0 ? <Hairline /> : null}
                <Pressable
                  onPress={() => item.isbn && router.push(`/books/${item.isbn}`)}
                  style={({ pressed }) => [styles.historyRow, pressed && styles.pressed]}>
                  <View style={styles.historyLeft}>
                    <Text style={styles.historyTitle} numberOfLines={1}>
                      {item.title}
                    </Text>
                    <Text style={styles.historyBorrower}>
                      {item.borrower}
                    </Text>
                  </View>
                  <StatusPill label={`RET ${item.returnedOn.slice(0, 10)}`} variant="outline" />
                </Pressable>
              </View>
            ))}
          </View>
        ) : null}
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
    gap: 8,
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
  },
  backText: {
    fontFamily: fonts.sansMedium,
    fontSize: 14,
    color: colors.ink,
  },
  title: {
    fontFamily: fonts.serifBold,
    fontSize: 28,
    color: colors.ink,
  },
  summaryStrip: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
  },
  summaryCell: {
    flex: 1,
    paddingVertical: 14,
    paddingHorizontal: spacing.md,
    gap: 4,
  },
  summaryLabel: {
    fontFamily: fonts.monoMedium,
    fontSize: 10,
    letterSpacing: 0.8,
    color: colors.muted,
  },
  summaryValue: {
    fontFamily: fonts.monoSemiBold,
    fontSize: 22,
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
    marginBottom: 8,
  },
  list: {
    marginBottom: 16,
  },
  loanRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 14,
  },
  loanInfo: {
    flex: 1,
    flexDirection: 'row',
    gap: 12,
    alignItems: 'center',
  },
  loanMeta: {
    flex: 1,
    gap: 3,
  },
  bookTitle: {
    fontFamily: fonts.serifSemiBold,
    fontSize: 16,
    lineHeight: 20,
    color: colors.ink,
  },
  borrowerText: {
    fontFamily: fonts.sansMedium,
    fontSize: 13,
    color: colors.ink,
  },
  monoMeta: {
    fontFamily: fonts.monoRegular,
    fontSize: 11,
    color: colors.muted,
  },
  returnBtn: {
    borderWidth: 1,
    borderColor: colors.ink,
    backgroundColor: colors.ink,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  returnBtnText: {
    fontFamily: fonts.monoSemiBold,
    fontSize: 12,
    color: colors.onInk,
  },
  emptyBox: {
    paddingVertical: 24,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.hairline,
    alignItems: 'center',
    marginBottom: 16,
  },
  emptyText: {
    fontFamily: fonts.sansRegular,
    fontSize: 14,
    color: colors.muted,
  },
  historySection: {
    marginTop: 8,
  },
  historyDivider: {
    marginBottom: 16,
  },
  historyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 12,
  },
  historyLeft: {
    flex: 1,
    gap: 2,
  },
  historyTitle: {
    fontFamily: fonts.serifSemiBold,
    fontSize: 15,
    color: colors.ink,
  },
  historyBorrower: {
    fontFamily: fonts.sansRegular,
    fontSize: 12,
    color: colors.muted,
  },
  pressed: {
    opacity: 0.72,
  },
});
