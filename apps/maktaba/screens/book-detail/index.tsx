import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { SymbolView } from 'expo-symbols';
import { useRouter } from 'expo-router';

import { GenrePicker } from '@/components/genre-picker';
import {
  IsbnBarcodeScanner,
  useCameraAvailable,
} from '@/components/isbn-barcode-scanner';
import { useBook, useLibrary } from '@/components/library-provider';
import {
  ACCENT,
  ACCENT_SOFT,
  BORDER,
  CARD,
  INK,
  MUTED,
  ON_ACCENT,
  PAPER,
} from '@/constants/MaktabaPalette';
import { ApiError } from '@/lib/api/books';
import { cleanIsbnString, isCompleteIsbn } from '@/lib/isbn';
import {
  removeLocalBook,
  updateLocalBook,
} from '@/lib/offline/books-repository';
import { STATUS_META, statusMovePatch } from '@/lib/status';
import type { BookStatus, BorrowedFlag } from '@/types/books';

const STATUS_CHOICES: BookStatus[] = ['TBR', 'Reading', 'Done', 'To-Buy'];
const SHELF_TARGETS: BookStatus[] = ['TBR', 'Reading'];

const SHELF_SEGMENTS: {
  status: BookStatus;
  label: string;
  ios: string;
  android: string;
}[] = [
  {
    status: 'TBR',
    label: 'Up Next',
    ios: 'list.bullet',
    android: 'format_list_bulleted',
  },
  {
    status: 'Reading',
    label: 'Reading',
    ios: 'book',
    android: 'menu_book',
  },
  {
    status: 'Done',
    label: 'Finished',
    ios: 'checkmark',
    android: 'check',
  },
];

const DESCRIPTION_PREVIEW = 220;

type Props = {
  isbn: string;
};

export default function BookDetailScreen({ isbn }: Props) {
  const router = useRouter();
  const { height: windowHeight } = useWindowDimensions();
  const code = cleanIsbnString(isbn);
  const { book, ready, missing } = useBook(code);
  const { refresh } = useLibrary();
  const canScan = useCameraAvailable();

  const [isbnInput, setIsbnInput] = useState(code);
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [genre, setGenre] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<BookStatus>('TBR');
  const [borrowed, setBorrowed] = useState<BorrowedFlag>('No');
  const [borrowedBy, setBorrowedBy] = useState('');
  const [saving, setSaving] = useState(false);
  const [descriptionExpanded, setDescriptionExpanded] = useState(false);
  const [editing, setEditing] = useState(false);

  // "Bought — Move to Shelf" override flow for To-Buy books
  const [boughtOpen, setBoughtOpen] = useState(false);
  const [boughtIsbn, setBoughtIsbn] = useState(code);
  const [boughtStatus, setBoughtStatus] = useState<BookStatus>('TBR');
  const [scanningBought, setScanningBought] = useState(false);

  useEffect(() => {
    if (!book) return;
    const currentIsbn = book.ISBN ?? code;
    setIsbnInput(currentIsbn);
    setBoughtIsbn(currentIsbn);
    setTitle(book.Title);
    setAuthor(book.Author);
    setGenre(book.Genre ?? '');
    setDescription(book.Description ?? '');
    setStatus(book.Status);
    setBorrowed(book.Borrowed ?? 'No');
    setBorrowedBy(book.BorrowedBy ?? '');
  }, [book, code]);

  const coverHeight = Math.round(windowHeight * 0.48);
  const coverUri = book?.coverUrl ?? book?.Thumbnail;
  const descriptionText = (book?.Description ?? description).trim();
  const descriptionNeedsMore = descriptionText.length > DESCRIPTION_PREVIEW;
  const visibleDescription = useMemo(() => {
    if (!descriptionText) return '';
    if (descriptionExpanded || !descriptionNeedsMore) return descriptionText;
    return `${descriptionText.slice(0, DESCRIPTION_PREVIEW).trimEnd()}…`;
  }, [descriptionExpanded, descriptionNeedsMore, descriptionText]);

  async function handleMarkBought() {
    if (!code || !book) return;
    const nextIsbn = cleanIsbnString(boughtIsbn);
    if (!nextIsbn || !isCompleteIsbn(nextIsbn)) {
      Alert.alert('Invalid ISBN', 'Enter or scan a valid ISBN-10 or ISBN-13.');
      return;
    }

    setSaving(true);
    try {
      const patch = {
        ...statusMovePatch(book, boughtStatus),
        ISBN: nextIsbn,
        Genre: genre.trim(),
        Description: description.trim(),
      };
      await updateLocalBook(code, patch);
      await refresh();
      setBoughtOpen(false);
      setScanningBought(false);
      if (nextIsbn !== code) {
        router.replace(`/books/${nextIsbn}`);
      }
      Alert.alert(
        'Moved to shelf',
        `“${book.Title}” is now ${STATUS_META[boughtStatus].label} (ISBN ${nextIsbn}).`
      );
    } catch (error) {
      Alert.alert(
        'Update failed',
        error instanceof ApiError ? error.message : 'Could not move book.'
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleStatusChange(next: BookStatus) {
    if (!code || !book || next === book.Status || saving) return;
    setStatus(next);
    setSaving(true);
    try {
      await updateLocalBook(code, statusMovePatch(book, next));
      await refresh();
    } catch (error) {
      setStatus(book.Status);
      Alert.alert(
        'Update failed',
        error instanceof ApiError ? error.message : 'Could not update status.'
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleSave() {
    if (!code || !book) return;
    if (!title.trim()) {
      Alert.alert('Title required', 'A title is required.');
      return;
    }
    const nextIsbn = cleanIsbnString(isbnInput);
    if (!nextIsbn || !isCompleteIsbn(nextIsbn)) {
      Alert.alert('Invalid ISBN', 'A valid ISBN-10 or ISBN-13 is required.');
      return;
    }
    if (borrowed === 'Yes' && !borrowedBy.trim()) {
      Alert.alert('Borrower', 'Who borrowed this title?');
      return;
    }

    let patch = statusMovePatch(book, status);
    patch = {
      ...patch,
      ...(nextIsbn !== code ? { ISBN: nextIsbn } : {}),
      Title: title.trim(),
      Author: author.trim(),
      Genre: genre.trim(),
      Description: description.trim(),
      Status: status,
      Borrowed: borrowed,
      ...(borrowed === 'Yes'
        ? { BorrowedBy: borrowedBy.trim() }
        : {
            BorrowedBy: undefined,
            BorrowedOn: undefined,
            BorrowedUntil: undefined,
          }),
    };

    setSaving(true);
    try {
      await updateLocalBook(code, patch);
      await refresh();
      if (nextIsbn !== code) {
        router.replace(`/books/${nextIsbn}`);
      }
      setEditing(false);
      Alert.alert('Saved', 'Your changes were saved.');
    } catch (error) {
      Alert.alert(
        'Save failed',
        error instanceof ApiError ? error.message : 'Update failed.'
      );
    } finally {
      setSaving(false);
    }
  }

  function confirmDelete() {
    if (!code || !book) return;
    Alert.alert(
      'Remove book?',
      `Remove “${book.Title}” from your library?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => void handleDelete(),
        },
      ]
    );
  }

  async function handleDelete() {
    if (!code) return;
    setSaving(true);
    try {
      await removeLocalBook(code);
      await refresh();
      router.back();
    } catch (error) {
      Alert.alert(
        'Delete failed',
        error instanceof ApiError ? error.message : 'Could not remove book.'
      );
    } finally {
      setSaving(false);
    }
  }

  if (!ready) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator color={ACCENT} />
        <Text style={styles.muted}>Loading…</Text>
      </View>
    );
  }

  if (missing || !book) {
    return (
      <View style={styles.centered}>
        <Text style={styles.title}>Book not found</Text>
        <Text style={styles.muted}>This ISBN is not in your library.</Text>
        <Pressable onPress={() => router.back()} style={styles.buttonSecondary}>
          <Text style={styles.buttonSecondaryText}>Go back</Text>
        </Pressable>
      </View>
    );
  }

  const activeShelfStatus: BookStatus =
    status === 'To-Buy' ? 'TBR' : status;

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        style={styles.root}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        bounces>
        <View style={[styles.hero, { height: coverHeight }]}>
          {coverUri ? (
            <Image
              source={{ uri: coverUri }}
              style={styles.heroImage}
              resizeMode="cover"
            />
          ) : (
            <View style={[styles.heroImage, styles.heroPlaceholder]}>
              <Text style={styles.heroPlaceholderTitle} numberOfLines={4}>
                {book.Title}
              </Text>
              {book.Author ? (
                <Text style={styles.heroPlaceholderAuthor}>{book.Author}</Text>
              ) : null}
            </View>
          )}
        </View>

        <View style={styles.body}>
          <View style={styles.segmentTrack}>
            {SHELF_SEGMENTS.map((segment) => {
              const active = activeShelfStatus === segment.status;
              return (
                <Pressable
                  key={segment.status}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  disabled={saving}
                  onPress={() => void handleStatusChange(segment.status)}
                  style={[
                    styles.segmentItem,
                    active && styles.segmentItemActive,
                  ]}>
                  <SymbolView
                    name={{
                      ios: segment.ios,
                      android: segment.android,
                      web: segment.android,
                    }}
                    tintColor={active ? ON_ACCENT : MUTED}
                    size={14}
                  />
                  <Text
                    style={[
                      styles.segmentLabel,
                      active && styles.segmentLabelActive,
                    ]}>
                    {segment.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {status === 'To-Buy' ? (
            <Text style={styles.wishlistNote}>
              Currently on Wishlist — pick a shelf above when you buy it, or use
              Move to shelf below.
            </Text>
          ) : null}

          <View style={styles.titleBlock}>
            <Text style={styles.bookTitle}>{book.Title}</Text>
            {book.Author ? (
              <Text style={styles.bookAuthor}>{book.Author}</Text>
            ) : null}
          </View>

          <View style={styles.descriptionBlock}>
            <Text style={styles.descriptionHeading}>Description</Text>
            {descriptionText ? (
              <>
                <Text style={styles.descriptionBody}>{visibleDescription}</Text>
                {descriptionNeedsMore ? (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => setDescriptionExpanded((v) => !v)}
                    hitSlop={8}>
                    <Text style={styles.readMore}>
                      {descriptionExpanded ? 'SHOW LESS' : 'READ MORE'}
                    </Text>
                  </Pressable>
                ) : null}
              </>
            ) : (
              <Text style={styles.descriptionBody}>
                No description yet. Tap Edit details to add one.
              </Text>
            )}
          </View>

          {book.Status === 'To-Buy' ? (
            <View style={styles.boughtCard}>
              <View style={styles.boughtHeader}>
                <Text style={styles.boughtTitle}>Bought this book?</Text>
                <Pressable onPress={() => setBoughtOpen((v) => !v)}>
                  <Text style={styles.linkText}>
                    {boughtOpen ? 'Cancel' : 'Move to shelf'}
                  </Text>
                </Pressable>
              </View>
              <Text style={styles.boughtHint}>
                Scan or enter the physical edition’s ISBN to override the
                auto-picked one while keeping your genre & synopsis.
              </Text>

              {boughtOpen ? (
                <View style={styles.boughtBody}>
                  {scanningBought ? (
                    <IsbnBarcodeScanner
                      onScan={(raw) => {
                        setBoughtIsbn(raw);
                        setScanningBought(false);
                      }}
                      onClose={() => setScanningBought(false)}
                      closeLabel="Hide scanner"
                    />
                  ) : null}

                  <Text style={styles.label}>Physical ISBN</Text>
                  <TextInput
                    value={boughtIsbn}
                    onChangeText={setBoughtIsbn}
                    placeholder="978… or 10-digit ISBN"
                    placeholderTextColor={MUTED}
                    autoCapitalize="characters"
                    autoCorrect={false}
                    style={styles.input}
                  />

                  {canScan ? (
                    <Pressable
                      onPress={() => setScanningBought((v) => !v)}
                      style={[styles.button, styles.buttonSecondary]}>
                      <Text style={styles.buttonSecondaryText}>
                        {scanningBought ? 'Hide scanner' : 'Scan physical ISBN'}
                      </Text>
                    </Pressable>
                  ) : null}

                  <Text style={styles.label}>Shelf status</Text>
                  <View style={styles.statusRow}>
                    {SHELF_TARGETS.map((target) => {
                      const active = boughtStatus === target;
                      return (
                        <Pressable
                          key={target}
                          onPress={() => setBoughtStatus(target)}
                          style={[
                            styles.statusChip,
                            active && styles.statusChipActive,
                          ]}>
                          <Text
                            style={[
                              styles.statusChipText,
                              active && styles.statusChipTextActive,
                            ]}>
                            {STATUS_META[target].label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>

                  <Pressable
                    onPress={() => void handleMarkBought()}
                    disabled={saving}
                    style={({ pressed }) => [
                      styles.button,
                      styles.buttonPrimary,
                      (pressed || saving) && styles.buttonPressed,
                    ]}>
                    {saving ? (
                      <ActivityIndicator color={ON_ACCENT} />
                    ) : (
                      <Text style={styles.buttonPrimaryText}>
                        Confirm purchase & move to shelf
                      </Text>
                    )}
                  </Pressable>
                </View>
              ) : null}
            </View>
          ) : null}

          <Pressable
            accessibilityRole="button"
            onPress={() => setEditing((v) => !v)}
            style={({ pressed }) => [
              styles.editToggle,
              pressed && styles.buttonPressed,
            ]}>
            <Text style={styles.editToggleText}>
              {editing ? 'Hide details' : 'Edit details'}
            </Text>
          </Pressable>

          {editing ? (
            <View style={styles.editBlock}>
              <Text style={styles.label}>ISBN</Text>
              <TextInput
                value={isbnInput}
                onChangeText={setIsbnInput}
                style={styles.input}
                autoCapitalize="characters"
                autoCorrect={false}
                placeholderTextColor={MUTED}
              />

              <Text style={styles.label}>Title</Text>
              <TextInput
                value={title}
                onChangeText={setTitle}
                style={styles.input}
                placeholderTextColor={MUTED}
              />

              <Text style={styles.label}>Author</Text>
              <TextInput
                value={author}
                onChangeText={setAuthor}
                style={styles.input}
                placeholderTextColor={MUTED}
              />

              <Text style={styles.label}>Genre</Text>
              <GenrePicker value={genre} onChange={setGenre} />

              <Text style={styles.label}>Synopsis / Description</Text>
              <TextInput
                value={description}
                onChangeText={setDescription}
                placeholder="Add synopsis or notes…"
                placeholderTextColor={MUTED}
                multiline
                numberOfLines={4}
                textAlignVertical="top"
                style={[styles.input, styles.textArea]}
              />

              <Text style={styles.label}>Status</Text>
              <View style={styles.statusRow}>
                {STATUS_CHOICES.map((value) => {
                  const active = status === value;
                  return (
                    <Pressable
                      key={value}
                      onPress={() => setStatus(value)}
                      style={[
                        styles.statusChip,
                        active && styles.statusChipActive,
                      ]}>
                      <Text
                        style={[
                          styles.statusChipText,
                          active && styles.statusChipTextActive,
                        ]}>
                        {STATUS_META[value].label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <Text style={styles.label}>Borrowed</Text>
              <View style={styles.statusRow}>
                {(['No', 'Yes'] as const).map((value) => {
                  const active = borrowed === value;
                  return (
                    <Pressable
                      key={value}
                      onPress={() => setBorrowed(value)}
                      style={[
                        styles.statusChip,
                        active && styles.statusChipActive,
                      ]}>
                      <Text
                        style={[
                          styles.statusChipText,
                          active && styles.statusChipTextActive,
                        ]}>
                        {value}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {borrowed === 'Yes' ? (
                <>
                  <Text style={styles.label}>Borrowed by</Text>
                  <TextInput
                    value={borrowedBy}
                    onChangeText={setBorrowedBy}
                    style={styles.input}
                    placeholder="Name"
                    placeholderTextColor={MUTED}
                  />
                </>
              ) : null}

              <Pressable
                onPress={() => void handleSave()}
                disabled={saving}
                style={({ pressed }) => [
                  styles.button,
                  styles.buttonPrimary,
                  (pressed || saving) && styles.buttonPressed,
                ]}>
                {saving ? (
                  <ActivityIndicator color={ON_ACCENT} />
                ) : (
                  <Text style={styles.buttonPrimaryText}>Save</Text>
                )}
              </Pressable>

              <Pressable
                onPress={confirmDelete}
                disabled={saving}
                style={({ pressed }) => [
                  styles.button,
                  styles.buttonDanger,
                  pressed && styles.buttonPressed,
                ]}>
                <Text style={styles.buttonDangerText}>Delete</Text>
              </Pressable>
            </View>
          ) : null}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  root: {
    flex: 1,
    backgroundColor: PAPER,
  },
  content: {
    paddingBottom: 40,
  },
  centered: {
    flex: 1,
    backgroundColor: PAPER,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 12,
  },
  hero: {
    width: '100%',
    backgroundColor: CARD,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    overflow: 'hidden',
  },
  heroImage: {
    width: '100%',
    height: '100%',
  },
  heroPlaceholder: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 28,
    gap: 8,
  },
  heroPlaceholderTitle: {
    fontSize: 24,
    fontWeight: '700',
    color: INK,
    textAlign: 'center',
  },
  heroPlaceholderAuthor: {
    fontSize: 16,
    color: MUTED,
    textAlign: 'center',
  },
  body: {
    paddingHorizontal: 20,
    paddingTop: 18,
    gap: 16,
  },
  segmentTrack: {
    flexDirection: 'row',
    backgroundColor: CARD,
    borderRadius: 16,
    padding: 4,
    gap: 4,
  },
  segmentItem: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    borderRadius: 12,
  },
  segmentItemActive: {
    backgroundColor: ACCENT,
  },
  segmentLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: MUTED,
    letterSpacing: 0.2,
  },
  segmentLabelActive: {
    color: ON_ACCENT,
  },
  wishlistNote: {
    fontSize: 13,
    color: MUTED,
    lineHeight: 18,
    backgroundColor: ACCENT_SOFT,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  titleBlock: {
    gap: 4,
  },
  bookTitle: {
    fontSize: 26,
    fontWeight: '700',
    color: INK,
    letterSpacing: -0.4,
  },
  bookAuthor: {
    fontSize: 16,
    color: MUTED,
  },
  descriptionBlock: {
    gap: 8,
  },
  descriptionHeading: {
    fontSize: 18,
    fontWeight: '700',
    color: INK,
  },
  descriptionBody: {
    fontSize: 15,
    lineHeight: 22,
    color: MUTED,
  },
  readMore: {
    marginTop: 4,
    fontSize: 13,
    fontWeight: '700',
    color: ACCENT,
    letterSpacing: 0.8,
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
    color: INK,
  },
  muted: {
    fontSize: 15,
    color: MUTED,
    textAlign: 'center',
  },
  boughtCard: {
    backgroundColor: CARD,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: BORDER,
    padding: 14,
    gap: 6,
  },
  boughtHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  boughtTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: INK,
  },
  boughtHint: {
    fontSize: 13,
    color: MUTED,
    lineHeight: 18,
  },
  boughtBody: {
    marginTop: 6,
    gap: 6,
  },
  linkText: {
    fontSize: 14,
    fontWeight: '600',
    color: ACCENT,
  },
  editToggle: {
    alignSelf: 'flex-start',
    paddingVertical: 6,
  },
  editToggleText: {
    fontSize: 15,
    fontWeight: '600',
    color: ACCENT,
  },
  editBlock: {
    gap: 8,
    paddingBottom: 12,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: MUTED,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginTop: 8,
  },
  input: {
    backgroundColor: CARD,
    borderWidth: 1,
    borderColor: BORDER,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
    color: INK,
  },
  textArea: {
    minHeight: 96,
  },
  statusRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 4,
  },
  statusChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: BORDER,
    backgroundColor: PAPER,
  },
  statusChipActive: {
    backgroundColor: ACCENT,
    borderColor: ACCENT,
  },
  statusChipText: {
    fontSize: 13,
    fontWeight: '600',
    color: INK,
  },
  statusChipTextActive: {
    color: ON_ACCENT,
  },
  button: {
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 12,
  },
  buttonPrimary: {
    backgroundColor: ACCENT,
  },
  buttonSecondary: {
    backgroundColor: CARD,
    borderWidth: 1,
    borderColor: BORDER,
    paddingHorizontal: 24,
    borderRadius: 10,
    paddingVertical: 12,
    marginTop: 8,
  },
  buttonPrimaryText: {
    color: ON_ACCENT,
    fontSize: 16,
    fontWeight: '600',
  },
  buttonSecondaryText: {
    color: INK,
    fontSize: 16,
    fontWeight: '600',
  },
  buttonDanger: {
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: '#C45C4A',
  },
  buttonDangerText: {
    color: '#C45C4A',
    fontSize: 16,
    fontWeight: '600',
  },
  buttonPressed: {
    opacity: 0.85,
  },
});
