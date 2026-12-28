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
import { SymbolView } from 'expo-symbols';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  IsbnBarcodeScanner,
  useCameraAvailable,
} from '@/components/isbn-barcode-scanner';
import { useLibrary } from '@/components/library-provider';
import { BookCover } from '@/components/ui/book-cover';
import { Hairline } from '@/components/ui/hairline';
import { StatusPill } from '@/components/ui/status-pill';
import { colors, fonts, spacing } from '@/constants/theme';
import { lookupBook } from '@/lib/api/books';
import {
  pickCoverImageFromGallery,
  pickImageAndExtractIsbn,
} from '@/lib/gallery-isbn';
import { cleanIsbnString, isLookupReadyIsbn } from '@/lib/isbn';
import { createLocalBook } from '@/lib/offline/books-repository';
import type { BookFormat, BookStatus, FormattedBookResponse } from '@/types/books';

const STATUS_CHOICES: { value: BookStatus; label: string }[] = [
  { value: 'TBR', label: 'Unread' },
  { value: 'Reading', label: 'Reading' },
  { value: 'Done', label: 'Finished' },
  { value: 'DNF', label: 'DNF' },
  { value: 'To-Buy', label: 'Wishlist' },
];

const FORMAT_CHOICES: BookFormat[] = [
  'Hardcover',
  'Paperback',
  'Ebook',
  'Audiobook',
];

function firstParam(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] ?? '';
  return value ?? '';
}

export default function AddScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const params = useLocalSearchParams<{ isbn?: string; scan?: string }>();
  const paramIsbn = firstParam(params.isbn);
  const canScan = useCameraAvailable();
  const { refresh } = useLibrary();

  const [tab, setTab] = useState<'scan' | 'manual'>(
    paramIsbn ? 'manual' : canScan ? 'scan' : 'manual'
  );
  const [isbn, setIsbn] = useState(paramIsbn);
  const [lookingUp, setLookingUp] = useState(false);
  const [lookupNotice, setLookupNotice] = useState<string | null>(null);
  const [foundPreview, setFoundPreview] = useState<FormattedBookResponse | null>(null);

  // Manual Entry state
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [totalPages, setTotalPages] = useState('');
  const [coverUri, setCoverUri] = useState('');
  const [status, setStatus] = useState<BookStatus>('TBR');
  const [format, setFormat] = useState<BookFormat>('Paperback');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);

  async function runIsbnLookup(rawIsbn: string) {
    const cleaned = cleanIsbnString(rawIsbn);
    setIsbn(cleaned);
    if (!isLookupReadyIsbn(cleaned)) {
      setLookupNotice('Enter a valid 10- or 13-digit ISBN.');
      return;
    }
    setLookingUp(true);
    setLookupNotice(null);
    setFoundPreview(null);
    try {
      const book = await lookupBook(cleaned);
      setFoundPreview(book);
      setTitle(book.Title || '');
      setAuthor(book.Author || '');
      setCoverUri(book.coverUrl || book.Thumbnail || '');
      setDescription(book.Description || '');
      if (book.TotalPages) setTotalPages(String(book.TotalPages));
    } catch {
      setLookupNotice(
        'Could not reach catalog lookup. Switch to Manual Entry to save offline.'
      );
    } finally {
      setLookingUp(false);
    }
  }

  useEffect(() => {
    if (paramIsbn) {
      void runIsbnLookup(paramIsbn);
    }
  }, [paramIsbn]);

  async function handleGalleryIsbn() {
    const res = await pickImageAndExtractIsbn();
    if (res.status === 'cancelled') return;
    if (res.status === 'permission-denied') {
      Alert.alert('Permission needed', 'Allow photo library access to read ISBNs from a photo.');
      return;
    }
    if (res.status === 'found') {
      await runIsbnLookup(res.isbn);
      return;
    }
    setLookupNotice(res.reason);
    if (!coverUri) {
      setCoverUri(res.imageUri);
    }
    setTab('manual');
  }

  async function handlePickCover() {
    const uri = await pickCoverImageFromGallery();
    if (uri) setCoverUri(uri);
  }

  async function handleSavePreview() {
    if (!foundPreview?.ISBN) return;
    setSaving(true);
    try {
      await createLocalBook(foundPreview.ISBN, {
        Title: foundPreview.Title,
        Author: foundPreview.Author,
        Description: foundPreview.Description,
        Thumbnail: foundPreview.coverUrl ?? foundPreview.Thumbnail,
        Genre: foundPreview.Genre,
        TotalPages: foundPreview.TotalPages,
        Status: status,
        Format: format,
      });
      await refresh();
      router.back();
    } catch (err) {
      Alert.alert('Could not save', err instanceof Error ? err.message : 'Try again.');
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveManual() {
    if (!title.trim()) {
      Alert.alert('Title required', 'Enter a book title before saving.');
      return;
    }
    setSaving(true);
    try {
      const cleanedIsbn = cleanIsbnString(isbn);
      const effectiveIsbn = cleanedIsbn || `LOCAL-${Date.now()}`;
      const pages = parseInt(totalPages.trim(), 10);
      await createLocalBook(effectiveIsbn, {
        Title: title.trim(),
        Author: author.trim(),
        Thumbnail: coverUri.trim() || undefined,
        Description: description.trim() || undefined,
        TotalPages: Number.isFinite(pages) && pages > 0 ? pages : undefined,
        Status: status,
        Format: format,
      });
      await refresh();
      router.back();
    } catch (err) {
      Alert.alert('Could not save', err instanceof Error ? err.message : 'Try again.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      {/* Modal Header */}
      <View style={[styles.header, { paddingTop: Math.max(insets.top, 14) }]}>
        <Pressable onPress={() => router.back()} style={({ pressed }) => [pressed && styles.pressed]}>
          <Text style={styles.cancelText}>Cancel</Text>
        </Pressable>
        <Text style={styles.headerTitle}>Add Book</Text>
        <View style={styles.headerSpacer} />
      </View>
      <Hairline />

      {/* Mode Tabs: Scan ISBN / Manual Entry */}
      <View style={styles.tabBar}>
        <Pressable
          onPress={() => setTab('scan')}
          style={[styles.tabItem, tab === 'scan' && styles.tabItemActive]}>
          <Text style={[styles.tabText, tab === 'scan' && styles.tabTextActive]}>
            Scan ISBN
          </Text>
        </Pressable>
        <Pressable
          onPress={() => setTab('manual')}
          style={[styles.tabItem, tab === 'manual' && styles.tabItemActive]}>
          <Text style={[styles.tabText, tab === 'manual' && styles.tabTextActive]}>
            Manual Entry
          </Text>
        </Pressable>
      </View>
      <Hairline />

      {tab === 'scan' ? (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={[
            styles.scanContent,
            { paddingBottom: 32 + insets.bottom },
          ]}>
          {canScan ? (
            <IsbnBarcodeScanner
              onScan={(code) => void runIsbnLookup(code)}
              onClose={() => setTab('manual')}
              closeLabel="Manual Entry"
            />
          ) : (
            <View style={styles.noCameraBox}>
              <Text style={styles.noCameraText}>
                Live camera barcode scanning is available on iOS and Android.
              </Text>
            </View>
          )}

          {/* Upload Photo from Gallery */}
          <Pressable
            onPress={() => void handleGalleryIsbn()}
            style={({ pressed }) => [styles.galleryBtn, pressed && styles.pressed]}>
            <SymbolView
              name={{ ios: 'photo', android: 'photo_library', web: 'photo_library' }}
              tintColor={colors.ink}
              size={18}
            />
            <Text style={styles.galleryBtnText}>Upload Photo from Gallery</Text>
          </Pressable>

          {/* Direct ISBN Input */}
          <View style={styles.isbnLookupRow}>
            <TextInput
              value={isbn}
              onChangeText={setIsbn}
              placeholder="Or type ISBN-10 / ISBN-13"
              placeholderTextColor={colors.subtle}
              keyboardType="default"
              autoCapitalize="characters"
              style={styles.isbnInput}
              returnKeyType="search"
              onSubmitEditing={() => void runIsbnLookup(isbn)}
            />
            <Pressable
              disabled={lookingUp}
              onPress={() => void runIsbnLookup(isbn)}
              style={({ pressed }) => [styles.lookupBtn, pressed && styles.pressed]}>
              {lookingUp ? (
                <ActivityIndicator color={colors.onCobalt} size="small" />
              ) : (
                <Text style={styles.lookupBtnText}>Lookup</Text>
              )}
            </Pressable>
          </View>

          {lookupNotice ? (
            <View style={styles.noticeBox}>
              <Text style={styles.noticeText}>{lookupNotice}</Text>
            </View>
          ) : null}

          {foundPreview ? (
            <View style={styles.previewCard}>
              <View style={styles.previewRow}>
                <BookCover
                  uri={foundPreview.coverUrl ?? foundPreview.Thumbnail}
                  title={foundPreview.Title}
                  author={foundPreview.Author}
                  width={68}
                  height={102}
                />
                <View style={styles.previewMeta}>
                  <Text style={styles.previewTitle} numberOfLines={2}>
                    {foundPreview.Title}
                  </Text>
                  <Text style={styles.previewAuthor}>{foundPreview.Author}</Text>
                  <Text style={styles.monoMeta}>ISBN {foundPreview.ISBN}</Text>
                </View>
              </View>
              <View style={styles.previewActions}>
                <Pressable
                  onPress={() => setTab('manual')}
                  style={({ pressed }) => [styles.outlineBtn, pressed && styles.pressed]}>
                  <Text style={styles.outlineBtnText}>Edit Details</Text>
                </Pressable>
                <Pressable
                  disabled={saving}
                  onPress={() => void handleSavePreview()}
                  style={({ pressed }) => [styles.saveBtn, pressed && styles.pressed]}>
                  <Text style={styles.saveBtnText}>
                    {saving ? 'Saving…' : 'Save Book'}
                  </Text>
                </Pressable>
              </View>
            </View>
          ) : null}
        </ScrollView>
      ) : (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={[
            styles.manualContent,
            { paddingBottom: 40 + insets.bottom },
          ]}
          keyboardShouldPersistTaps="handled">
          {lookupNotice ? (
            <View style={styles.noticeBox}>
              <Text style={styles.noticeText}>{lookupNotice}</Text>
            </View>
          ) : null}

          {/* Cover Picker */}
          <View style={styles.coverPickerRow}>
            <BookCover
              uri={coverUri || undefined}
              title={title || 'Untitled'}
              author={author || undefined}
              width={72}
              height={108}
            />
            <View style={styles.coverPickerActions}>
              <Text style={styles.fieldLabel}>COVER IMAGE</Text>
              <Pressable
                onPress={() => void handlePickCover()}
                style={({ pressed }) => [styles.outlineBtnSmall, pressed && styles.pressed]}>
                <Text style={styles.outlineBtnText}>Choose Cover Photo</Text>
              </Pressable>
              <TextInput
                value={coverUri}
                onChangeText={setCoverUri}
                placeholder="Or paste cover URL"
                placeholderTextColor={colors.subtle}
                style={styles.smallInput}
                autoCapitalize="none"
              />
            </View>
          </View>

          <View style={styles.field}>
            <Text style={styles.fieldLabel}>TITLE *</Text>
            <TextInput
              value={title}
              onChangeText={setTitle}
              placeholder="Book title"
              placeholderTextColor={colors.subtle}
              style={styles.input}
            />
          </View>

          <View style={styles.field}>
            <Text style={styles.fieldLabel}>AUTHOR</Text>
            <TextInput
              value={author}
              onChangeText={setAuthor}
              placeholder="Author name"
              placeholderTextColor={colors.subtle}
              style={styles.input}
            />
          </View>

          <View style={styles.twoCol}>
            <View style={[styles.field, styles.half]}>
              <Text style={styles.fieldLabel}>TOTAL PAGES</Text>
              <TextInput
                value={totalPages}
                onChangeText={setTotalPages}
                placeholder="e.g. 320"
                placeholderTextColor={colors.subtle}
                keyboardType="number-pad"
                style={styles.monoInput}
              />
            </View>
            <View style={[styles.field, styles.half]}>
              <Text style={styles.fieldLabel}>ISBN (OPTIONAL)</Text>
              <TextInput
                value={isbn}
                onChangeText={setIsbn}
                placeholder="978…"
                placeholderTextColor={colors.subtle}
                autoCapitalize="characters"
                style={styles.monoInput}
              />
            </View>
          </View>

          <View style={styles.field}>
            <Text style={styles.fieldLabel}>STATUS</Text>
            <View style={styles.pillsWrap}>
              {STATUS_CHOICES.map((choice) => (
                <StatusPill
                  key={choice.value}
                  label={choice.label}
                  variant={status === choice.value ? 'active' : 'outline'}
                  onPress={() => setStatus(choice.value)}
                />
              ))}
            </View>
          </View>

          <View style={styles.field}>
            <Text style={styles.fieldLabel}>FORMAT</Text>
            <View style={styles.pillsWrap}>
              {FORMAT_CHOICES.map((choice) => (
                <StatusPill
                  key={choice}
                  label={choice}
                  variant={format === choice ? 'cobalt' : 'outline'}
                  onPress={() => setFormat(choice)}
                />
              ))}
            </View>
          </View>

          <Pressable
            disabled={saving}
            onPress={() => void handleSaveManual()}
            style={({ pressed }) => [styles.saveBtnFull, pressed && styles.pressed]}>
            <Text style={styles.saveBtnText}>
              {saving ? 'Saving…' : 'Save Book'}
            </Text>
          </Pressable>
        </ScrollView>
      )}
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
    color: colors.cobalt,
  },
  headerTitle: {
    fontFamily: fonts.serifSemiBold,
    fontSize: 19,
    color: colors.ink,
  },
  headerSpacer: {
    width: 48,
  },
  tabBar: {
    flexDirection: 'row',
  },
  tabItem: {
    flex: 1,
    paddingVertical: 12,
    alignItems: 'center',
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabItemActive: {
    borderBottomColor: colors.cobalt,
  },
  tabText: {
    fontFamily: fonts.monoMedium,
    fontSize: 12,
    letterSpacing: 0.6,
    color: colors.muted,
    textTransform: 'uppercase',
  },
  tabTextActive: {
    color: colors.cobalt,
  },
  scroll: {
    flex: 1,
  },
  scanContent: {
    padding: spacing.md,
    gap: 14,
  },
  noCameraBox: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.hairline,
    padding: spacing.lg,
    alignItems: 'center',
  },
  noCameraText: {
    fontFamily: fonts.sansRegular,
    fontSize: 13,
    color: colors.muted,
    textAlign: 'center',
  },
  galleryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: colors.ink,
    backgroundColor: colors.background,
    paddingVertical: 12,
  },
  galleryBtnText: {
    fontFamily: fonts.sansSemiBold,
    fontSize: 14,
    color: colors.ink,
  },
  isbnLookupRow: {
    flexDirection: 'row',
    gap: 8,
  },
  isbnInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: colors.hairline,
    backgroundColor: colors.surface,
    paddingHorizontal: 12,
    height: 42,
    fontFamily: fonts.monoMedium,
    fontSize: 14,
    color: colors.ink,
  },
  lookupBtn: {
    backgroundColor: colors.cobalt,
    paddingHorizontal: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  lookupBtnText: {
    fontFamily: fonts.monoSemiBold,
    fontSize: 12,
    color: colors.onCobalt,
  },
  noticeBox: {
    backgroundColor: colors.surface,
    borderLeftWidth: 2,
    borderLeftColor: colors.cobalt,
    padding: 12,
  },
  noticeText: {
    fontFamily: fonts.sansRegular,
    fontSize: 13,
    lineHeight: 18,
    color: colors.ink,
  },
  previewCard: {
    borderWidth: 1,
    borderColor: colors.hairline,
    backgroundColor: colors.surface,
    padding: 14,
    gap: 12,
  },
  previewRow: {
    flexDirection: 'row',
    gap: 12,
  },
  previewMeta: {
    flex: 1,
    gap: 4,
  },
  previewTitle: {
    fontFamily: fonts.serifSemiBold,
    fontSize: 17,
    color: colors.ink,
  },
  previewAuthor: {
    fontFamily: fonts.sansRegular,
    fontSize: 13,
    color: colors.muted,
  },
  monoMeta: {
    fontFamily: fonts.monoRegular,
    fontSize: 11,
    color: colors.muted,
  },
  previewActions: {
    flexDirection: 'row',
    gap: 8,
  },
  outlineBtn: {
    flex: 1,
    borderWidth: 1,
    borderColor: colors.hairline,
    backgroundColor: colors.background,
    paddingVertical: 11,
    alignItems: 'center',
  },
  outlineBtnSmall: {
    borderWidth: 1,
    borderColor: colors.ink,
    backgroundColor: colors.background,
    paddingVertical: 8,
    paddingHorizontal: 12,
    alignSelf: 'flex-start',
  },
  outlineBtnText: {
    fontFamily: fonts.sansMedium,
    fontSize: 13,
    color: colors.ink,
  },
  saveBtn: {
    flex: 1,
    backgroundColor: colors.ink,
    paddingVertical: 11,
    alignItems: 'center',
  },
  saveBtnFull: {
    backgroundColor: colors.ink,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 8,
  },
  saveBtnText: {
    fontFamily: fonts.sansSemiBold,
    fontSize: 14,
    color: colors.onInk,
  },
  manualContent: {
    padding: spacing.md,
    gap: 16,
  },
  coverPickerRow: {
    flexDirection: 'row',
    gap: 14,
    alignItems: 'flex-start',
  },
  coverPickerActions: {
    flex: 1,
    gap: 8,
  },
  field: {
    gap: 6,
  },
  fieldLabel: {
    fontFamily: fonts.monoMedium,
    fontSize: 10,
    letterSpacing: 0.8,
    color: colors.muted,
  },
  input: {
    borderWidth: 1,
    borderColor: colors.hairline,
    backgroundColor: colors.surface,
    paddingHorizontal: 12,
    height: 42,
    fontFamily: fonts.sansRegular,
    fontSize: 15,
    color: colors.ink,
  },
  smallInput: {
    borderWidth: 1,
    borderColor: colors.hairline,
    backgroundColor: colors.surface,
    paddingHorizontal: 10,
    height: 36,
    fontFamily: fonts.monoRegular,
    fontSize: 12,
    color: colors.ink,
  },
  monoInput: {
    borderWidth: 1,
    borderColor: colors.hairline,
    backgroundColor: colors.surface,
    paddingHorizontal: 12,
    height: 42,
    fontFamily: fonts.monoMedium,
    fontSize: 14,
    color: colors.ink,
  },
  twoCol: {
    flexDirection: 'row',
    gap: 12,
  },
  half: {
    flex: 1,
  },
  pillsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  pressed: {
    opacity: 0.72,
  },
});
