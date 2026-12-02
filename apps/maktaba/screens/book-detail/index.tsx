import { useEffect, useState } from 'react';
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
  View,
} from 'react-native';
import { useRouter } from 'expo-router';

import { GenrePicker } from '@/components/genre-picker';
import {
  IsbnBarcodeScanner,
  useCameraAvailable,
} from '@/components/isbn-barcode-scanner';
import { useBook, useLibrary } from '@/components/library-provider';
import {
  ACCENT,
  BORDER,
  CARD,
  INK,
  MUTED,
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

type Props = {
  isbn: string;
};

export default function BookDetailScreen({ isbn }: Props) {
  const router = useRouter();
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
        <Text style={styles.muted}>
          This ISBN is not in your library.
        </Text>
        <Pressable onPress={() => router.back()} style={styles.buttonSecondary}>
          <Text style={styles.buttonSecondaryText}>Go back</Text>
        </Pressable>
      </View>
    );
  }

  const coverUri = book.coverUrl ?? book.Thumbnail;

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        style={styles.root}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled">
        <View style={styles.headerRow}>
          {coverUri ? (
            <Image
              source={{ uri: coverUri }}
              style={styles.cover}
              resizeMode="cover"
            />
          ) : null}
          <View style={styles.headerMeta}>
            <Text style={styles.headerTitle} numberOfLines={3}>
              {book.Title}
            </Text>
            {book.Author ? (
              <Text style={styles.headerAuthor}>{book.Author}</Text>
            ) : null}
            <Text style={styles.isbn}>ISBN {code}</Text>
          </View>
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
                    <ActivityIndicator color={CARD} />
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
                style={[styles.statusChip, active && styles.statusChipActive]}>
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
                style={[styles.statusChip, active && styles.statusChipActive]}>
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
            <ActivityIndicator color={CARD} />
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
    padding: 20,
    paddingBottom: 40,
    gap: 8,
  },
  centered: {
    flex: 1,
    backgroundColor: PAPER,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 12,
  },
  headerRow: {
    flexDirection: 'row',
    gap: 14,
    marginBottom: 8,
  },
  cover: {
    width: 72,
    height: 108,
    borderRadius: 8,
    backgroundColor: CARD,
  },
  headerMeta: {
    flex: 1,
    justifyContent: 'center',
    gap: 4,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: INK,
  },
  headerAuthor: {
    fontSize: 15,
    color: MUTED,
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
  isbn: {
    fontSize: 13,
    color: MUTED,
  },
  boughtCard: {
    backgroundColor: CARD,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: BORDER,
    padding: 14,
    gap: 6,
    marginBottom: 6,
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
    backgroundColor: CARD,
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
    color: CARD,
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
    color: CARD,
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
