import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SymbolView } from 'expo-symbols';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  ACCENT,
  BORDER,
  CARD,
  INK,
  MUTED,
  PAPER,
} from '@/constants/MaktabaPalette';
import { cleanIsbnString, isCompleteIsbn } from '@/lib/isbn';
import { STATUS_META } from '@/lib/status';
import type { LocalBook } from '@/lib/offline/types';
import type { BookStatus, CatalogSearchCandidate } from '@/types/books';

export type DiscoverySelectableBook = CatalogSearchCandidate & {
  reason?: string;
};

type Props = {
  book: DiscoverySelectableBook | null;
  enriching: boolean;
  saving: boolean;
  editIsbn: string;
  onChangeIsbn: (value: string) => void;
  alreadyOwned?: LocalBook;
  onClose: () => void;
  onSave: (status: BookStatus) => void;
  onOpenExisting: (isbn: string) => void;
};

const STATUS_TABS: Array<{
  status: BookStatus;
  shortLabel: string;
  icon: { ios: string; android: string; web: string };
}> = [
  {
    status: 'To-Buy',
    shortLabel: 'WISHLIST',
    icon: { ios: 'bookmark', android: 'bookmark', web: 'bookmark' },
  },
  {
    status: 'TBR',
    shortLabel: 'UP NEXT',
    icon: {
      ios: 'list.bullet',
      android: 'format_list_bulleted',
      web: 'format_list_bulleted',
    },
  },
  {
    status: 'Reading',
    shortLabel: 'READING',
    icon: { ios: 'book', android: 'menu_book', web: 'menu_book' },
  },
  {
    status: 'Done',
    shortLabel: 'DONE',
    icon: { ios: 'checkmark', android: 'check', web: 'check' },
  },
];

const DESCRIPTION_COLLAPSE_CHARS = 190;

function saveCtaLabel(status: BookStatus): string {
  switch (status) {
    case 'To-Buy':
      return `Add to ${STATUS_META['To-Buy'].label}`;
    case 'TBR':
      return 'Add to TBR';
    case 'Reading':
      return 'Start Reading';
    case 'Done':
      return 'Mark as Done';
  }
}

function truncatedPreview(text: string, limit: number): string {
  if (text.length <= limit) return text;
  const slice = text.slice(0, limit);
  const lastSpace = slice.lastIndexOf(' ');
  const cut = lastSpace > limit * 0.65 ? slice.slice(0, lastSpace) : slice;
  return cut.replace(/[.,;:\-\s]+$/, '');
}

export function DiscoveryBookModal({
  book,
  enriching,
  saving,
  editIsbn,
  onChangeIsbn,
  alreadyOwned,
  onClose,
  onSave,
  onOpenExisting,
}: Props) {
  const insets = useSafeAreaInsets();
  const [targetStatus, setTargetStatus] = useState<BookStatus>('To-Buy');
  const [descExpanded, setDescExpanded] = useState(false);
  const [showIsbnEditor, setShowIsbnEditor] = useState(false);

  const bookKey = book?.id ?? book?.isbn13 ?? book?.isbn ?? book?.title ?? '';

  useEffect(() => {
    setTargetStatus('To-Buy');
    setDescExpanded(false);
    setShowIsbnEditor(false);
  }, [bookKey]);

  const cleanedIsbn = useMemo(() => cleanIsbnString(editIsbn), [editIsbn]);
  const hasValidIsbn = Boolean(cleanedIsbn && isCompleteIsbn(cleanedIsbn));
  const isbnEditorVisible = showIsbnEditor || !hasValidIsbn;

  const activePillStatus: BookStatus = alreadyOwned
    ? alreadyOwned.Status
    : targetStatus;

  const description = book?.description?.trim() ?? '';
  const canExpandDesc = description.length > DESCRIPTION_COLLAPSE_CHARS;
  const previewText = useMemo(
    () =>
      canExpandDesc
        ? truncatedPreview(description, DESCRIPTION_COLLAPSE_CHARS)
        : description,
    [canExpandDesc, description]
  );

  const metaLine = useMemo(() => {
    if (!book) return '';
    return [
      book.genre,
      book.publishYear,
      typeof book.averageRating === 'number' && book.averageRating > 0
        ? `${book.averageRating.toFixed(1)}★`
        : null,
    ]
      .filter(Boolean)
      .join(' · ');
  }, [book]);

  return (
    <Modal
      visible={Boolean(book)}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.modalRoot}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {book ? (
          <ScrollView
            style={styles.scroll}
            contentContainerStyle={{
              paddingBottom: Math.max(insets.bottom, 24) + 24,
            }}
            bounces={false}
            keyboardShouldPersistTaps="handled">
            {/* Full-bleed Hero Cover */}
            <View style={styles.heroWrap}>
              {book.coverUrl ? (
                <Image
                  source={{ uri: book.coverUrl }}
                  style={styles.heroCover}
                  resizeMode="cover"
                />
              ) : (
                <View style={styles.heroPlaceholder}>
                  <SymbolView
                    name={{
                      ios: 'book.closed',
                      android: 'menu_book',
                      web: 'menu_book',
                    }}
                    tintColor={MUTED}
                    size={42}
                  />
                  <Text style={styles.heroPlaceholderTitle} numberOfLines={3}>
                    {book.title}
                  </Text>
                  {book.author || book.authors?.length ? (
                    <Text
                      style={styles.heroPlaceholderAuthor}
                      numberOfLines={1}>
                      {book.author || book.authors.join(', ')}
                    </Text>
                  ) : null}
                </View>
              )}

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close book preview"
                onPress={onClose}
                hitSlop={10}
                style={({ pressed }) => [
                  styles.closeBtn,
                  { top: Platform.OS === 'android' ? insets.top + 12 : 16 },
                  pressed && styles.pressed,
                ]}>
                <SymbolView
                  name={{
                    ios: 'xmark',
                    android: 'close',
                    web: 'close',
                  }}
                  tintColor={INK}
                  size={18}
                />
              </Pressable>
            </View>

            {/* Sheet Body */}
            <View style={styles.body}>
              {/* Segmented Status Pill Bar */}
              <View style={styles.pillBar} accessibilityRole="tablist">
                {STATUS_TABS.map((tab) => {
                  const active = activePillStatus === tab.status;
                  return (
                    <Pressable
                      key={tab.status}
                      accessibilityRole="tab"
                      accessibilityState={{ selected: active }}
                      disabled={Boolean(alreadyOwned)}
                      onPress={() => setTargetStatus(tab.status)}
                      style={({ pressed }) => [
                        styles.pillSegment,
                        active && styles.pillSegmentActive,
                        pressed && !alreadyOwned && styles.pressed,
                      ]}>
                      <SymbolView
                        name={tab.icon as never}
                        tintColor={active ? CARD : INK}
                        size={17}
                      />
                      <Text
                        style={[
                          styles.pillLabel,
                          active && styles.pillLabelActive,
                        ]}
                        numberOfLines={1}>
                        {tab.shortLabel}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {/* Title & Author Header */}
              <View style={styles.titleBlock}>
                <Text style={styles.title}>{book.title}</Text>
                <Text style={styles.author}>
                  {book.author || book.authors?.join(', ') || 'Unknown author'}
                </Text>
                {metaLine ? <Text style={styles.meta}>{metaLine}</Text> : null}
                {book.reason ? (
                  <View style={styles.reasonPill}>
                    <Text style={styles.reasonPillText}>{book.reason}</Text>
                  </View>
                ) : null}
              </View>

              {/* Description / Synopsis */}
              <View style={styles.descriptionBlock}>
                <Text style={styles.sectionHeading}>Description</Text>
                {description ? (
                  descExpanded || !canExpandDesc ? (
                    <View style={styles.descriptionTextWrap}>
                      <Text style={styles.descriptionText}>{description}</Text>
                      {canExpandDesc ? (
                        <Pressable
                          accessibilityRole="button"
                          onPress={() => setDescExpanded(false)}
                          hitSlop={8}
                          style={styles.toggleInlineBtn}>
                          <Text style={styles.readMoreText}>SHOW LESS</Text>
                        </Pressable>
                      ) : null}
                    </View>
                  ) : (
                    <Text style={styles.descriptionText}>
                      {previewText}…{' '}
                      <Text
                        accessibilityRole="button"
                        onPress={() => setDescExpanded(true)}
                        style={styles.readMoreText}>
                        READ MORE
                      </Text>
                    </Text>
                  )
                ) : enriching ? (
                  <View style={styles.enrichRow}>
                    <ActivityIndicator size="small" color={ACCENT} />
                    <Text style={styles.mutedSmall}>Fetching synopsis…</Text>
                  </View>
                ) : (
                  <Text style={styles.mutedSmall}>
                    No synopsis available from catalog sources yet.
                  </Text>
                )}
              </View>

              {/* Save / Library Status Action */}
              {alreadyOwned ? (
                <View style={styles.actionBlock}>
                  <View style={styles.noticeBanner}>
                    <Text style={styles.noticeText}>
                      Already in Maktaba as{' '}
                      {STATUS_META[alreadyOwned.Status].label}.
                    </Text>
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => {
                      if (alreadyOwned.ISBN) {
                        onOpenExisting(alreadyOwned.ISBN);
                      }
                    }}
                    style={({ pressed }) => [
                      styles.primaryBtn,
                      pressed && styles.pressed,
                    ]}>
                    <Text style={styles.primaryBtnText}>Open in Library</Text>
                  </Pressable>
                </View>
              ) : (
                <View style={styles.actionBlock}>
                  {isbnEditorVisible ? (
                    <View style={styles.isbnEditorWrap}>
                      <View style={styles.isbnLabelRow}>
                        <Text style={styles.fieldLabel}>ISBN</Text>
                        {!hasValidIsbn ? (
                          <Text style={styles.isbnHint}>
                            Required to save
                          </Text>
                        ) : null}
                      </View>
                      <TextInput
                        value={editIsbn}
                        onChangeText={onChangeIsbn}
                        placeholder="ISBN-10 or ISBN-13"
                        placeholderTextColor={MUTED}
                        autoCapitalize="characters"
                        autoCorrect={false}
                        style={styles.input}
                      />
                    </View>
                  ) : (
                    <View style={styles.isbnSummaryRow}>
                      <Text style={styles.mutedSmall}>
                        ISBN {cleanedIsbn}
                      </Text>
                      <Pressable
                        accessibilityRole="button"
                        hitSlop={8}
                        onPress={() => setShowIsbnEditor(true)}>
                        <Text style={styles.linkText}>Edit</Text>
                      </Pressable>
                    </View>
                  )}

                  <Pressable
                    accessibilityRole="button"
                    onPress={() => onSave(targetStatus)}
                    disabled={saving}
                    style={({ pressed }) => [
                      styles.primaryBtn,
                      (pressed || saving) && styles.pressed,
                      saving && styles.primaryBtnDisabled,
                    ]}>
                    {saving ? (
                      <ActivityIndicator color={CARD} />
                    ) : (
                      <Text style={styles.primaryBtnText}>
                        {saveCtaLabel(targetStatus)}
                      </Text>
                    )}
                  </Pressable>
                </View>
              )}
            </View>
          </ScrollView>
        ) : null}
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalRoot: {
    flex: 1,
    backgroundColor: CARD,
  },
  scroll: {
    flex: 1,
    backgroundColor: CARD,
  },
  heroWrap: {
    width: '100%',
    height: 360,
    backgroundColor: PAPER,
    position: 'relative',
    overflow: 'hidden',
  },
  heroCover: {
    width: '100%',
    height: '100%',
  },
  heroPlaceholder: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    gap: 10,
    backgroundColor: PAPER,
    borderBottomWidth: 1,
    borderBottomColor: BORDER,
  },
  heroPlaceholderTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: INK,
    textAlign: 'center',
  },
  heroPlaceholderAuthor: {
    fontSize: 15,
    color: MUTED,
    textAlign: 'center',
  },
  closeBtn: {
    position: 'absolute',
    right: 16,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255, 253, 248, 0.92)',
    borderWidth: 1,
    borderColor: BORDER,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#2C2416',
    shadowOpacity: 0.12,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
  body: {
    paddingHorizontal: 22,
    paddingTop: 20,
    gap: 20,
    backgroundColor: CARD,
  },
  pillBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: PAPER,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: BORDER,
    padding: 4,
    gap: 4,
  },
  pillSegment: {
    flex: 1,
    minHeight: 54,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 4,
    paddingVertical: 8,
  },
  pillSegmentActive: {
    backgroundColor: ACCENT,
  },
  pillLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.5,
    color: INK,
  },
  pillLabelActive: {
    color: CARD,
  },
  titleBlock: {
    gap: 4,
  },
  title: {
    fontSize: 23,
    fontWeight: '700',
    color: INK,
    letterSpacing: -0.3,
    lineHeight: 29,
  },
  author: {
    fontSize: 16,
    color: MUTED,
    lineHeight: 22,
  },
  meta: {
    fontSize: 13,
    color: MUTED,
    marginTop: 2,
  },
  reasonPill: {
    alignSelf: 'flex-start',
    marginTop: 6,
    backgroundColor: PAPER,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: BORDER,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  reasonPillText: {
    fontSize: 12,
    fontWeight: '600',
    color: ACCENT,
  },
  descriptionBlock: {
    gap: 8,
  },
  sectionHeading: {
    fontSize: 17,
    fontWeight: '700',
    color: INK,
  },
  descriptionTextWrap: {
    gap: 6,
  },
  descriptionText: {
    fontSize: 15,
    color: MUTED,
    lineHeight: 23,
  },
  readMoreText: {
    fontSize: 13,
    fontWeight: '700',
    color: ACCENT,
    letterSpacing: 0.4,
  },
  toggleInlineBtn: {
    alignSelf: 'flex-start',
    paddingVertical: 2,
  },
  enrichRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 4,
  },
  mutedSmall: {
    fontSize: 13,
    color: MUTED,
    lineHeight: 19,
  },
  actionBlock: {
    gap: 12,
    paddingTop: 4,
  },
  isbnEditorWrap: {
    gap: 6,
  },
  isbnLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: MUTED,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  isbnHint: {
    fontSize: 12,
    color: MUTED,
  },
  isbnSummaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 2,
  },
  linkText: {
    fontSize: 13,
    fontWeight: '600',
    color: ACCENT,
  },
  input: {
    backgroundColor: PAPER,
    borderWidth: 1,
    borderColor: BORDER,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
    color: INK,
  },
  noticeBanner: {
    backgroundColor: PAPER,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: BORDER,
    padding: 12,
  },
  noticeText: {
    fontSize: 14,
    color: INK,
    lineHeight: 20,
  },
  primaryBtn: {
    backgroundColor: ACCENT,
    borderRadius: 14,
    minHeight: 50,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  primaryBtnDisabled: {
    opacity: 0.55,
  },
  primaryBtnText: {
    color: CARD,
    fontSize: 16,
    fontWeight: '700',
  },
  pressed: {
    opacity: 0.88,
  },
});
