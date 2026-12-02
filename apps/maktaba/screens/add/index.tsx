import { useMemo, useState } from 'react';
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
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  IsbnBarcodeScanner,
  useCameraAvailable,
} from '@/components/isbn-barcode-scanner';
import { useLibrary } from '@/components/library-provider';
import {
  ACCENT,
  BORDER,
  CARD,
  INK,
  MUTED,
  PAPER,
} from '@/constants/MaktabaPalette';
import { ApiError, lookupBook } from '@/lib/api/books';
import { cleanIsbnString, isLookupReadyIsbn } from '@/lib/isbn';
import { createLocalBook } from '@/lib/offline/books-repository';
import { STATUS_META } from '@/lib/status';
import type { BookStatus, FormattedBookResponse } from '@/types/books';

const STATUS_CHOICES: BookStatus[] = ['TBR', 'Reading', 'Done', 'To-Buy'];

export default function AddScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { books, refresh } = useLibrary();
  const canScan = useCameraAvailable();

  const [isbnRaw, setIsbnRaw] = useState('');
  const [lookupResult, setLookupResult] = useState<FormattedBookResponse | null>(
    null
  );
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [lookingUp, setLookingUp] = useState(false);
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [status, setStatus] = useState<BookStatus>('TBR');
  const [saving, setSaving] = useState(false);
  const [scanning, setScanning] = useState(false);

  const cleanedIsbn = useMemo(() => cleanIsbnString(isbnRaw), [isbnRaw]);
  const canLookup = isLookupReadyIsbn(cleanedIsbn);
  const inLibrary = useMemo(
    () =>
      Boolean(
        cleanedIsbn &&
          books.some((b) => b.ISBN === cleanedIsbn && !b.deleted)
      ),
    [books, cleanedIsbn]
  );

  async function handleLookup() {
    if (!canLookup) {
      Alert.alert('Invalid ISBN', 'Enter a complete ISBN-10 or ISBN-13.');
      return;
    }
    if (inLibrary) {
      Alert.alert('Already in library', 'This ISBN is already on your shelf.');
      return;
    }

    setLookingUp(true);
    setLookupError(null);
    setLookupResult(null);
    try {
      const book = await lookupBook(cleanedIsbn);
      setLookupResult(book);
      setTitle(book.Title);
      setAuthor(book.Author);
    } catch (error) {
      const message =
        error instanceof ApiError
          ? error.message
          : error instanceof Error
            ? error.message
            : 'Lookup failed.';
      setLookupError(message);
      setTitle('');
      setAuthor('');
    } finally {
      setLookingUp(false);
    }
  }

  async function handleAdd() {
    if (!cleanedIsbn) {
      Alert.alert('ISBN required', 'Paste or type an ISBN first.');
      return;
    }
    if (!isLookupReadyIsbn(cleanedIsbn) && !title.trim()) {
      Alert.alert('Title required', 'Enter a title when lookup is unavailable.');
      return;
    }
    if (inLibrary) {
      Alert.alert('Already in library', 'This ISBN is already on your shelf.');
      return;
    }

    setSaving(true);
    try {
      const extras = {
        Status: status,
        ...(title.trim() ? { Title: title.trim() } : {}),
        ...(author.trim() ? { Author: author.trim() } : {}),
      };
      await createLocalBook(cleanedIsbn, extras);
      await refresh();
      Alert.alert('Added', `${title.trim() || 'Book'} is in your library.`, [
        {
          text: 'View',
          onPress: () => router.push(`/books/${cleanedIsbn}`),
        },
        { text: 'OK', style: 'cancel' },
      ]);
      setIsbnRaw('');
      setLookupResult(null);
      setLookupError(null);
      setTitle('');
      setAuthor('');
      setStatus('TBR');
    } catch (error) {
      Alert.alert(
        'Could not add',
        error instanceof ApiError ? error.message : 'Save failed.'
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        style={styles.root}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: insets.bottom + 24 },
        ]}
        keyboardShouldPersistTaps="handled">
        <Text style={styles.lead}>
          Scan or paste an ISBN to look it up, or enter details manually when
          offline.
        </Text>

        {scanning ? (
          <IsbnBarcodeScanner
            onScan={(raw) => {
              setIsbnRaw(raw);
              setScanning(false);
            }}
            onClose={() => setScanning(false)}
          />
        ) : null}

        <Text style={styles.label}>ISBN</Text>
        <TextInput
          value={isbnRaw}
          onChangeText={setIsbnRaw}
          placeholder="978… or 10-digit ISBN"
          placeholderTextColor={MUTED}
          autoCapitalize="characters"
          autoCorrect={false}
          keyboardType="default"
          style={styles.input}
        />

        <View style={styles.rowActions}>
          {canScan ? (
            <Pressable
              onPress={() => setScanning((v) => !v)}
              style={({ pressed }) => [
                styles.button,
                styles.buttonSecondary,
                styles.rowButton,
                pressed && styles.buttonPressed,
              ]}>
              <Text style={styles.buttonSecondaryText}>
                {scanning ? 'Hide scanner' : 'Scan'}
              </Text>
            </Pressable>
          ) : null}
          <Pressable
            onPress={() => void handleLookup()}
            disabled={!canLookup || lookingUp || inLibrary}
            style={({ pressed }) => [
              styles.button,
              styles.buttonSecondary,
              styles.rowButton,
              (pressed || !canLookup || inLibrary) && styles.buttonPressed,
              (!canLookup || inLibrary) && styles.buttonDisabled,
            ]}>
            {lookingUp ? (
              <ActivityIndicator color={INK} />
            ) : (
              <Text style={styles.buttonSecondaryText}>Look up</Text>
            )}
          </Pressable>
        </View>

        {inLibrary ? (
          <Text style={styles.hint}>This ISBN is already in your library.</Text>
        ) : null}

        {lookupResult ? (
          <View style={styles.foundCard}>
            <Text style={styles.foundLabel}>Found</Text>
            <Text style={styles.foundTitle}>{lookupResult.Title}</Text>
            <Text style={styles.foundAuthor}>{lookupResult.Author}</Text>
          </View>
        ) : null}

        {lookupError ? (
          <Text style={styles.error}>{lookupError}</Text>
        ) : null}

        <Text style={styles.label}>Title</Text>
        <TextInput
          value={title}
          onChangeText={setTitle}
          placeholder="Book title (required if lookup fails)"
          placeholderTextColor={MUTED}
          style={styles.input}
        />
        <Text style={styles.label}>Author</Text>
        <TextInput
          value={author}
          onChangeText={setAuthor}
          placeholder="Author"
          placeholderTextColor={MUTED}
          style={styles.input}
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

        <Pressable
          onPress={() => void handleAdd()}
          disabled={saving || !cleanedIsbn || inLibrary}
          style={({ pressed }) => [
            styles.button,
            styles.buttonPrimary,
            (pressed || saving) && styles.buttonPressed,
            (!cleanedIsbn || inLibrary) && styles.buttonDisabled,
          ]}>
          {saving ? (
            <ActivityIndicator color={CARD} />
          ) : (
            <Text style={styles.buttonPrimaryText}>Add to library</Text>
          )}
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
    paddingHorizontal: 20,
    paddingTop: 8,
    gap: 8,
  },
  lead: {
    fontSize: 15,
    color: MUTED,
    lineHeight: 22,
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
  rowActions: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 8,
  },
  rowButton: {
    flex: 1,
    marginTop: 0,
  },
  button: {
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 8,
  },
  buttonPrimary: {
    backgroundColor: ACCENT,
  },
  buttonSecondary: {
    backgroundColor: CARD,
    borderWidth: 1,
    borderColor: BORDER,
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
  buttonPressed: {
    opacity: 0.85,
  },
  buttonDisabled: {
    opacity: 0.45,
  },
  foundCard: {
    backgroundColor: CARD,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: BORDER,
    padding: 16,
    marginTop: 8,
  },
  foundLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: MUTED,
    textTransform: 'uppercase',
    marginBottom: 6,
  },
  foundTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: INK,
    marginBottom: 4,
  },
  foundAuthor: {
    fontSize: 15,
    color: MUTED,
  },
  error: {
    fontSize: 14,
    color: '#8B4513',
    marginTop: 4,
  },
  hint: {
    fontSize: 14,
    color: MUTED,
    fontStyle: 'italic',
  },
  statusRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 4,
    marginBottom: 8,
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
});