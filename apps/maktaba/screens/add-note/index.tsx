import { useMemo, useState } from 'react';
import {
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
import * as ImagePicker from 'expo-image-picker';
import { SymbolView } from 'expo-symbols';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useBook } from '@/components/library-provider';
import { BookCover } from '@/components/ui/book-cover';
import { Hairline } from '@/components/ui/hairline';
import { colors, fonts, spacing } from '@/constants/theme';
import { updateLocalBook } from '@/lib/offline/books-repository';
import type { BookNote } from '@/types/books';

function firstParam(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] ?? '';
  return value ?? '';
}

export default function AddNoteScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const params = useLocalSearchParams<{ isbn?: string }>();
  const isbn = firstParam(params.isbn);
  const { book } = useBook(isbn);

  const [type, setType] = useState<'note' | 'quote'>('note');
  const [pageInput, setPageInput] = useState(() =>
    book?.CurrentPage ? String(book.CurrentPage) : ''
  );
  const [content, setContent] = useState('');
  const [saving, setSaving] = useState(false);

  const timestamp = useMemo(() => {
    const now = new Date();
    return `${now.toISOString().slice(0, 10)} · ${now.toTimeString().slice(0, 5)}`;
  }, []);

  async function handleScanPage() {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert(
        'Permission needed',
        'Allow photo access to capture a book page.'
      );
      return;
    }
    const picked = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.8,
    });
    if (picked.canceled || !picked.assets?.length) return;
    Alert.alert(
      'Page OCR unavailable offline',
      'On-device OCR is not bundled yet. Type or paste the passage below.'
    );
  }

  async function handleSave() {
    if (!book?.ISBN) {
      router.back();
      return;
    }
    const trimmed = content.trim();
    if (!trimmed) {
      Alert.alert('Empty note', 'Write a note or quote before saving.');
      return;
    }
    setSaving(true);
    try {
      const parsedPage = parseInt(pageInput.trim(), 10);
      const nextNote: BookNote = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        type,
        page: Number.isFinite(parsedPage) && parsedPage >= 0 ? parsedPage : undefined,
        content: trimmed,
        createdAt: new Date().toISOString(),
      };
      const existing = book.Notes ?? [];
      await updateLocalBook(book.ISBN, {
        Notes: [...existing, nextNote],
      });
      router.back();
    } finally {
      setSaving(false);
    }
  }

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      {/* Modal Header: Cancel / Save */}
      <View style={[styles.header, { paddingTop: Math.max(insets.top, 14) }]}>
        <Pressable onPress={() => router.back()}>
          <Text style={styles.cancelText}>Cancel</Text>
        </Pressable>
        <Text style={styles.headerTitle}>Add Entry</Text>
        <Pressable disabled={saving} onPress={() => void handleSave()}>
          <Text style={styles.saveText}>{saving ? 'Saving…' : 'Save'}</Text>
        </Pressable>
      </View>
      <Hairline />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled">
        {/* Book Context + Editable p. X pill */}
        {book ? (
          <View style={styles.contextRow}>
            <BookCover
              uri={book.coverUrl ?? book.Thumbnail}
              title={book.Title}
              author={book.Author}
              width={40}
              height={60}
            />
            <View style={styles.contextMeta}>
              <Text style={styles.contextTitle} numberOfLines={1}>
                {book.Title}
              </Text>
              <Text style={styles.contextAuthor} numberOfLines={1}>
                {book.Author}
              </Text>
            </View>
            <View style={styles.pagePill}>
              <Text style={styles.pagePrefix}>p.</Text>
              <TextInput
                value={pageInput}
                onChangeText={setPageInput}
                keyboardType="number-pad"
                placeholder="—"
                placeholderTextColor={colors.subtle}
                style={styles.pageInput}
              />
            </View>
          </View>
        ) : null}

        {/* Note / Quote Toggle */}
        <View style={styles.toggleRow}>
          <Pressable
            onPress={() => setType('note')}
            style={[styles.toggleBtn, type === 'note' && styles.toggleBtnActive]}>
            <Text style={[styles.toggleText, type === 'note' && styles.toggleTextActive]}>
              Note
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setType('quote')}
            style={[styles.toggleBtn, type === 'quote' && styles.toggleBtnActive]}>
            <Text style={[styles.toggleText, type === 'quote' && styles.toggleTextActive]}>
              Quote
            </Text>
          </Pressable>
        </View>

        {/* Editor */}
        <TextInput
          value={content}
          onChangeText={setContent}
          multiline
          autoFocus
          placeholder={
            type === 'quote'
              ? 'Transcribe a passage from the book…'
              : 'Write your margin note or reflection…'
          }
          placeholderTextColor={colors.subtle}
          style={[
            styles.editor,
            type === 'quote' && styles.quoteEditor,
          ]}
          textAlignVertical="top"
        />
      </ScrollView>

      {/* Keyboard Bar: Scan Page + Timestamp */}
      <Hairline />
      <View
        style={[
          styles.keyboardBar,
          { paddingBottom: Math.max(insets.bottom, 10) },
        ]}>
        <Pressable
          onPress={() => void handleScanPage()}
          style={({ pressed }) => [styles.scanPageBtn, pressed && styles.pressed]}>
          <SymbolView
            name={{ ios: 'doc.text.viewfinder', android: 'document_scanner', web: 'document_scanner' }}
            tintColor={colors.cobalt}
            size={16}
          />
          <Text style={styles.scanPageText}>Scan Page</Text>
        </Pressable>
        <Text style={styles.timestampText}>{timestamp}</Text>
      </View>
    </KeyboardAvoidingView>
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
  },
  cancelText: {
    fontFamily: fonts.sansMedium,
    fontSize: 15,
    color: colors.muted,
  },
  headerTitle: {
    fontFamily: fonts.serifSemiBold,
    fontSize: 18,
    color: colors.ink,
  },
  saveText: {
    fontFamily: fonts.sansSemiBold,
    fontSize: 15,
    color: colors.cobalt,
  },
  scroll: {
    flex: 1,
  },
  content: {
    padding: spacing.md,
    gap: 16,
  },
  contextRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.hairline,
    padding: 10,
  },
  contextMeta: {
    flex: 1,
    gap: 2,
  },
  contextTitle: {
    fontFamily: fonts.serifSemiBold,
    fontSize: 15,
    color: colors.ink,
  },
  contextAuthor: {
    fontFamily: fonts.sansRegular,
    fontSize: 12,
    color: colors.muted,
  },
  pagePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderColor: colors.hairline,
    backgroundColor: colors.background,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  pagePrefix: {
    fontFamily: fonts.monoMedium,
    fontSize: 12,
    color: colors.muted,
  },
  pageInput: {
    minWidth: 34,
    fontFamily: fonts.monoSemiBold,
    fontSize: 13,
    color: colors.ink,
    padding: 0,
  },
  toggleRow: {
    flexDirection: 'row',
    borderWidth: 1,
    borderColor: colors.hairline,
  },
  toggleBtn: {
    flex: 1,
    paddingVertical: 9,
    alignItems: 'center',
    backgroundColor: colors.background,
  },
  toggleBtnActive: {
    backgroundColor: colors.ink,
  },
  toggleText: {
    fontFamily: fonts.monoMedium,
    fontSize: 12,
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    color: colors.muted,
  },
  toggleTextActive: {
    color: colors.onInk,
  },
  editor: {
    minHeight: 220,
    fontFamily: fonts.sansRegular,
    fontSize: 16,
    lineHeight: 24,
    color: colors.ink,
  },
  quoteEditor: {
    fontFamily: fonts.serifRegular,
    fontSize: 18,
    lineHeight: 27,
  },
  keyboardBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingTop: 10,
    backgroundColor: colors.surface,
  },
  scanPageBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
  },
  scanPageText: {
    fontFamily: fonts.monoMedium,
    fontSize: 12,
    color: colors.cobalt,
  },
  timestampText: {
    fontFamily: fonts.monoRegular,
    fontSize: 11,
    color: colors.muted,
  },
  pressed: {
    opacity: 0.72,
  },
});
