import { useMemo, useState } from 'react';
import {
  Image,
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
import { brandAssets, colors, fonts, spacing } from '@/constants/theme';

const MONTHS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];

export default function StatsScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { books } = useLibrary();

  const currentYear = new Date().getFullYear();
  const [scope, setScope] = useState<'year' | 'all'>('year');

  const activeBooks = useMemo(
    () => books.filter((b) => !b.deleted),
    [books]
  );

  const stats = useMemo(() => {
    const yearStr = String(currentYear);
    let owned = 0;
    let read = 0;
    let pages = 0;
    let rereads = 0;
    const monthly = Array.from({ length: 12 }, () => 0);

    const shelfCounts = {
      unread: 0,
      reading: 0,
      finished: 0,
      dnf: 0,
      wishlist: 0,
    };

    for (const book of activeBooks) {
      if (book.Status !== 'To-Buy') owned += 1;

      if (book.Status === 'TBR') shelfCounts.unread += 1;
      else if (book.Status === 'Reading') shelfCounts.reading += 1;
      else if (book.Status === 'Done') shelfCounts.finished += 1;
      else if (book.Status === 'DNF') shelfCounts.dnf += 1;
      else if (book.Status === 'To-Buy') shelfCounts.wishlist += 1;

      const endYearMatches = !book.EndDate || book.EndDate.startsWith(yearStr);
      if (book.Status === 'Done' && (scope === 'all' || endYearMatches)) {
        read += 1;
        pages += book.TotalPages ?? book.CurrentPage ?? 0;
        if (book.EndDate) {
          const monthIdx = parseInt(book.EndDate.slice(5, 7), 10) - 1;
          if (monthIdx >= 0 && monthIdx < 12) {
            monthly[monthIdx] += 1;
          }
        }
      } else if (book.Status === 'Reading' && scope === 'year') {
        pages += book.CurrentPage ?? 0;
      }

      if (scope === 'all') {
        rereads += book.RereadCount ?? 0;
      } else {
        const yearRereads = (book.RereadDates ?? []).filter((d) =>
          d.startsWith(yearStr)
        ).length;
        rereads += yearRereads;
      }
    }

    const maxMonth = Math.max(1, ...monthly);
    const totalShelf = Math.max(1, activeBooks.length);

    const mostReread = activeBooks
      .filter((b) => (b.RereadCount ?? 0) > 0)
      .sort((a, b) => (b.RereadCount ?? 0) - (a.RereadCount ?? 0))
      .slice(0, 6);

    return {
      owned,
      read,
      pages,
      rereads,
      monthly,
      maxMonth,
      shelfCounts,
      totalShelf,
      mostReread,
    };
  }, [activeBooks, currentYear, scope]);

  return (
    <View style={styles.root}>
      {/* Header with Arch Emblem */}
      <View style={[styles.header, { paddingTop: insets.top + 10 }]}>
        <View style={styles.headerTop}>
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
          <Image
            source={brandAssets.archEmblem}
            style={styles.archIcon}
            resizeMode="contain"
          />
        </View>
        <View style={styles.titleRow}>
          <Text style={styles.title}>Reading Stats</Text>
          <View style={styles.scopeToggle}>
            <Pressable
              onPress={() => setScope('year')}
              style={[styles.scopeBtn, scope === 'year' && styles.scopeBtnActive]}>
              <Text
                style={[
                  styles.scopeText,
                  scope === 'year' && styles.scopeTextActive,
                ]}>
                {currentYear}
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setScope('all')}
              style={[styles.scopeBtn, scope === 'all' && styles.scopeBtnActive]}>
              <Text
                style={[
                  styles.scopeText,
                  scope === 'all' && styles.scopeTextActive,
                ]}>
                All Time
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
      <Hairline />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: 40 + insets.bottom },
        ]}>
        {/* 2x2 Hairline Metrics */}
        <View style={styles.grid}>
          <View style={styles.gridRow}>
            <View style={styles.metricCell}>
              <Text style={styles.metricLabel}>BOOKS OWNED</Text>
              <Text style={styles.metricValue}>{stats.owned}</Text>
            </View>
            <Hairline vertical />
            <View style={styles.metricCell}>
              <Text style={styles.metricLabel}>BOOKS READ</Text>
              <Text style={styles.metricValue}>{stats.read}</Text>
            </View>
          </View>
          <Hairline />
          <View style={styles.gridRow}>
            <View style={styles.metricCell}>
              <Text style={styles.metricLabel}>PAGES READ</Text>
              <Text style={styles.metricValue}>
                {stats.pages.toLocaleString()}
              </Text>
            </View>
            <Hairline vertical />
            <View style={styles.metricCell}>
              <Text style={styles.metricLabel}>REREADS</Text>
              <Text style={styles.metricValue}>{stats.rereads}</Text>
            </View>
          </View>
        </View>

        {/* 12-Month Bar Chart */}
        <View style={styles.section}>
          <Text style={styles.sectionKicker}>MONTHLY COMPLETIONS</Text>
          <View style={styles.chartCard}>
            <View style={styles.barsRow}>
              {stats.monthly.map((count, idx) => {
                const heightPct = Math.max(4, Math.round((count / stats.maxMonth) * 84));
                return (
                  <View key={MONTHS[idx]} style={styles.barCol}>
                    <Text style={styles.barCount}>{count > 0 ? count : ''}</Text>
                    <View
                      style={[
                        styles.barFill,
                        {
                          height: count > 0 ? heightPct : 2,
                          backgroundColor:
                            count > 0 ? colors.cobalt : colors.hairline,
                        },
                      ]}
                    />
                    <Text style={styles.barLabel}>{MONTHS[idx]}</Text>
                  </View>
                );
              })}
            </View>
          </View>
        </View>

        {/* SHELF BREAKDOWN Segmented Bar */}
        <View style={styles.section}>
          <Text style={styles.sectionKicker}>SHELF BREAKDOWN</Text>
          <View style={styles.segmentedBar}>
            {stats.shelfCounts.finished > 0 ? (
              <View
                style={{
                  flex: stats.shelfCounts.finished,
                  backgroundColor: colors.ink,
                }}
              />
            ) : null}
            {stats.shelfCounts.reading > 0 ? (
              <View
                style={{
                  flex: stats.shelfCounts.reading,
                  backgroundColor: colors.cobalt,
                }}
              />
            ) : null}
            {stats.shelfCounts.unread > 0 ? (
              <View
                style={{
                  flex: stats.shelfCounts.unread,
                  backgroundColor: '#A3A3A3',
                }}
              />
            ) : null}
            {stats.shelfCounts.dnf > 0 ? (
              <View
                style={{
                  flex: stats.shelfCounts.dnf,
                  backgroundColor: '#D4D4D4',
                }}
              />
            ) : null}
            {stats.shelfCounts.wishlist > 0 ? (
              <View
                style={{
                  flex: stats.shelfCounts.wishlist,
                  backgroundColor: colors.surface,
                }}
              />
            ) : null}
          </View>
          <View style={styles.legendRow}>
            <Text style={styles.legendItem}>FINISHED {stats.shelfCounts.finished}</Text>
            <Text style={styles.legendItem}>READING {stats.shelfCounts.reading}</Text>
            <Text style={styles.legendItem}>UNREAD {stats.shelfCounts.unread}</Text>
            <Text style={styles.legendItem}>DNF {stats.shelfCounts.dnf}</Text>
            <Text style={styles.legendItem}>WISHLIST {stats.shelfCounts.wishlist}</Text>
          </View>
        </View>

        {/* MOST REREAD */}
        <View style={styles.section}>
          <Text style={styles.sectionKicker}>MOST REREAD</Text>
          {stats.mostReread.length === 0 ? (
            <View style={styles.emptyBox}>
              <Text style={styles.emptyText}>
                Log a reread from any Book Detail sheet to track your favorites.
              </Text>
            </View>
          ) : (
            stats.mostReread.map((book, idx) => (
              <View key={book.ISBN ?? book.Title}>
                {idx > 0 ? <Hairline /> : null}
                <Pressable
                  onPress={() => book.ISBN && router.push(`/books/${book.ISBN}`)}
                  style={({ pressed }) => [styles.rereadRow, pressed && styles.pressed]}>
                  <BookCover
                    uri={book.coverUrl ?? book.Thumbnail}
                    title={book.Title}
                    author={book.Author}
                    width={42}
                    height={63}
                  />
                  <View style={styles.rereadMeta}>
                    <Text style={styles.rereadTitle} numberOfLines={1}>
                      {book.Title}
                    </Text>
                    <Text style={styles.rereadAuthor} numberOfLines={1}>
                      {book.Author}
                    </Text>
                  </View>
                  <StatusPill
                    label={`${(book.RereadCount ?? 0) + 1}x`}
                    variant="cobalt"
                  />
                </Pressable>
              </View>
            ))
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
    paddingBottom: 14,
    gap: 10,
  },
  headerTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  backText: {
    fontFamily: fonts.sansMedium,
    fontSize: 14,
    color: colors.ink,
  },
  archIcon: {
    width: 32,
    height: 32,
  },
  titleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  title: {
    fontFamily: fonts.serifBold,
    fontSize: 28,
    color: colors.ink,
  },
  scopeToggle: {
    flexDirection: 'row',
    borderWidth: 1,
    borderColor: colors.hairline,
  },
  scopeBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: colors.background,
  },
  scopeBtnActive: {
    backgroundColor: colors.ink,
  },
  scopeText: {
    fontFamily: fonts.monoMedium,
    fontSize: 11,
    color: colors.muted,
  },
  scopeTextActive: {
    color: colors.onInk,
  },
  scroll: {
    flex: 1,
  },
  content: {
    padding: spacing.md,
    gap: 24,
  },
  grid: {
    borderWidth: 1,
    borderColor: colors.hairline,
  },
  gridRow: {
    flexDirection: 'row',
  },
  metricCell: {
    flex: 1,
    padding: 16,
    gap: 6,
  },
  metricLabel: {
    fontFamily: fonts.monoMedium,
    fontSize: 10,
    letterSpacing: 0.8,
    color: colors.muted,
  },
  metricValue: {
    fontFamily: fonts.monoSemiBold,
    fontSize: 26,
    color: colors.ink,
  },
  section: {
    gap: 10,
  },
  sectionKicker: {
    fontFamily: fonts.monoMedium,
    fontSize: 11,
    letterSpacing: 1,
    color: colors.muted,
  },
  chartCard: {
    borderWidth: 1,
    borderColor: colors.hairline,
    backgroundColor: colors.surface,
    padding: 14,
  },
  barsRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    height: 120,
    gap: 4,
  },
  barCol: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 4,
  },
  barCount: {
    fontFamily: fonts.monoRegular,
    fontSize: 9,
    color: colors.muted,
  },
  barFill: {
    width: '65%',
  },
  barLabel: {
    fontFamily: fonts.monoMedium,
    fontSize: 10,
    color: colors.muted,
  },
  segmentedBar: {
    flexDirection: 'row',
    height: 14,
    borderWidth: 1,
    borderColor: colors.hairline,
    overflow: 'hidden',
  },
  legendRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  legendItem: {
    fontFamily: fonts.monoRegular,
    fontSize: 10,
    color: colors.muted,
  },
  emptyBox: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.hairline,
    padding: 14,
  },
  emptyText: {
    fontFamily: fonts.sansRegular,
    fontSize: 13,
    color: colors.muted,
  },
  rereadRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
  },
  rereadMeta: {
    flex: 1,
    gap: 2,
  },
  rereadTitle: {
    fontFamily: fonts.serifSemiBold,
    fontSize: 16,
    color: colors.ink,
  },
  rereadAuthor: {
    fontFamily: fonts.sansRegular,
    fontSize: 12,
    color: colors.muted,
  },
  pressed: {
    opacity: 0.72,
  },
});
