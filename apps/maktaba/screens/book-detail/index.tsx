import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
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
import { cleanIsbnString } from '@/lib/isbn';
import {
  removeLocalBook,
  updateLocalBook,
} from '@/lib/offline/books-repository';
import { STATUS_META, statusMovePatch } from '@/lib/status';
import type { BookStatus, BorrowedFlag } from '@/types/books';

const STATUS_CHOICES: BookStatus[] = ['TBR', 'Reading', 'Done', 'To-Buy'];

type Props = {
  isbn: string;
};

export default function BookDetailScreen({ isbn }: Props) {
  const router = useRouter();
  const code = cleanIsbnString(isbn);
  const { book, ready, missing } = useBook(code);
  const { refresh } = useLibrary();

  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [status, setStatus] = useState<BookStatus>('TBR');
  const [borrowed, setBorrowed] = useState<BorrowedFlag>('No');
  const [borrowedBy, setBorrowedBy] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!book) return;
    setTitle(book.Title);
    setAuthor(book.Author);
    setStatus(book.Status);
    setBorrowed(book.Borrowed ?? 'No');
    setBorrowedBy(book.BorrowedBy ?? '');
  }, [book]);

  async function handleSave() {
    if (!code || !book) return;
    if (!title.trim()) {
      Alert.alert('Title required', 'A title is required.');
      return;
    }
    if (borrowed === 'Yes' && !borrowedBy.trim()) {
      Alert.alert('Borrower', 'Who borrowed this title?');
      return;
    }

    let patch = statusMovePatch(book, status);
    patch = {
      ...patch,
      Title: title.trim(),
      Author: author.trim(),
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

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        style={styles.root}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled">
        <Text style={styles.isbn}>ISBN {code}</Text>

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
    marginBottom: 8,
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