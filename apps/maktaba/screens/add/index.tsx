import { useEffect, useMemo, useRef, useState } from 'react';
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
import { SymbolView } from 'expo-symbols';
import { useLocalSearchParams, useRouter } from 'expo-router';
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
  ON_ACCENT,
  PAPER,
} from '@/constants/MaktabaPalette';
import { ApiError, lookupBook } from '@/lib/api/books';
import {
  appendIsbnToInput,
  debouncedIsbn10Candidate,
  immediateLookupIsbns,
  isLookupReadyIsbn,
  parseIsbnList,
} from '@/lib/isbn';
import { createLocalBook } from '@/lib/offline/books-repository';
import { STATUS_META } from '@/lib/status';
import type { BookStatus, FormattedBookResponse } from '@/types/books';

const LOOKUP_DEBOUNCE_MS = 400;
const LOOKUP_CONCURRENCY = 4;
const STATUS_CHOICES: BookStatus[] = ['TBR', 'Reading', 'Done', 'To-Buy'];

const OFFLINE_LOOKUP_ERROR =
  'Catalog lookup needs a network. Enter the title below, or save the ISBN to look up later.';

type LookupRow = {
  isbn: string;
  status: 'pending' | 'found' | 'inLibrary' | 'error' | 'added';
  book?: FormattedBookResponse;
  error?: string;
};

type AddedResult = {
  isbn: string;
  title: string;
  count?: number;
};

function firstParam(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] ?? '';
  return value ?? '';
}

function isOnline() {
  return typeof navigator !== 'undefined' && typeof navigator.onLine === 'boolean'
    ? navigator.onLine
    : true;
}

export default function AddScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const params = useLocalSearchParams<{ isbn?: string; scan?: string }>();
  const paramIsbn = firstParam(params.isbn);
  const wantScan = firstParam(params.scan) === '1';
  const { books, refresh } = useLibrary();
  const canScan = useCameraAvailable();

  const [raw, setRaw] = useState(paramIsbn);
  const [bulkMode, setBulkMode] = useState(false);
  const [rows, setRows] = useState<Record<string, LookupRow>>({});
  const [manualOpen, setManualOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [genre, setGenre] = useState('');
  const [status, setStatus] = useState<BookStatus>('TBR');
  const [saving, setSaving] = useState(false);
  const [addingIsbn, setAddingIsbn] = useState<string | null>(null);
  const [scanning, setScanning] = useState(
    Boolean(canScan && !paramIsbn)
  );
  const [scanHint, setScanHint] = useState<string | null>(null);
  const [added, setAdded] = useState<AddedResult | null>(null);

  const booksRef = useRef(books);
  booksRef.current = books;
  const rowsRef = useRef(rows);
  rowsRef.current = rows;
  const generationRef = useRef(0);
  const inflightRef = useRef(new Set<string>());
  const cacheRef = useRef(new Map<string, LookupRow>());
  const activeRef = useRef(0);
  const waitersRef = useRef<Array<() => void>>([]);
  const bootstrappedScan = useRef(Boolean(canScan && !paramIsbn));

  const displayIsbns = useMemo(() => {
    const all = parseIsbnList(raw).filter(isLookupReadyIsbn);
    if (bulkMode) return all;
    return all.slice(0, 1);
  }, [raw, bulkMode]);

  const isBulk = bulkMode && displayIsbns.length > 1;
  const singleIsbn = displayIsbns.length === 1 ? displayIsbns[0] : undefined;
  const singleRow = singleIsbn ? rows[singleIsbn] : undefined;
  const alreadyInLibrary = Boolean(
    singleRow?.status === 'inLibrary' || singleRow?.status === 'added'
  );
  const addableIsbns = displayIsbns.filter(
    (isbn) => rows[isbn]?.status === 'found'
  );
  const lookingUp =
    displayIsbns.some((isbn) => !rows[isbn] || rows[isbn].status === 'pending') ||
    Boolean(debouncedIsbn10Candidate(raw) && !isBulk);

  function resetForm(opts?: { resumeScan?: boolean }) {
    generationRef.current += 1;
    inflightRef.current.clear();
    cacheRef.current.clear();
    setRaw('');
    setRows({});
    setManualOpen(false);
    setTitle('');
    setAuthor('');
    setGenre('');
    setStatus('TBR');
    setSaving(false);
    setAddingIsbn(null);
    setScanning(Boolean(opts?.resumeScan && canScan));
    setScanHint(null);
  }

  function startAnother() {
    setAdded(null);
    setBulkMode(false);
    resetForm({ resumeScan: true });
  }

  function openScanner() {
    setScanHint(null);
    setScanning(true);
  }

  function leaveScanner() {
    setScanning(false);
  }

  function acquireSlot() {
    return new Promise<void>((resolve) => {
      if (activeRef.current < LOOKUP_CONCURRENCY) {
        activeRef.current += 1;
        resolve();
        return;
      }
      waitersRef.current.push(() => {
        activeRef.current += 1;
        resolve();
      });
    });
  }

  function releaseSlot() {
    activeRef.current = Math.max(0, activeRef.current - 1);
    const next = waitersRef.current.shift();
    if (next) next();
  }

  async function runLookup(isbn: string, gen: number) {
    if (gen !== generationRef.current) return;

    const current = rowsRef.current[isbn];
    if (current && current.status !== 'pending') return;

    const cached = cacheRef.current.get(isbn);
    if (cached && cached.status !== 'pending') {
      setRows((prev) => ({ ...prev, [isbn]: cached }));
      return;
    }

    if (inflightRef.current.has(isbn)) return;
    inflightRef.current.add(isbn);
    setRows((prev) => ({
      ...prev,
      [isbn]:
        prev[isbn]?.status === 'added'
          ? prev[isbn]
          : { isbn, status: 'pending' },
    }));

    await acquireSlot();
    try {
      if (gen !== generationRef.current) return;

      const local = booksRef.current.find(
        (book) => book.ISBN === isbn && !book.deleted
      );
      if (local) {
        const row: LookupRow = {
          isbn,
          status: 'inLibrary',
          book: { ...local, inLibrary: true },
        };
        cacheRef.current.set(isbn, row);
        setRows((prev) =>
          prev[isbn]?.status === 'added' ? prev : { ...prev, [isbn]: row }
        );
        return;
      }

      if (!isOnline()) {
        const row: LookupRow = {
          isbn,
          status: 'error',
          error: OFFLINE_LOOKUP_ERROR,
        };
        cacheRef.current.set(isbn, row);
        setRows((prev) =>
          prev[isbn]?.status === 'added' ? prev : { ...prev, [isbn]: row }
        );
        return;
      }

      const book = await lookupBook(isbn);
      if (gen !== generationRef.current) return;
      const row: LookupRow = book.inLibrary
        ? { isbn, status: 'inLibrary', book }
        : { isbn, status: 'found', book };
      cacheRef.current.set(isbn, row);
      setRows((prev) =>
        prev[isbn]?.status === 'added' ? prev : { ...prev, [isbn]: row }
      );
    } catch (error) {
      if (gen !== generationRef.current) return;
      const row: LookupRow = {
        isbn,
        status: 'error',
        error: error instanceof ApiError ? error.message : 'Lookup failed.',
      };
      cacheRef.current.set(isbn, row);
      setRows((prev) =>
        prev[isbn]?.status === 'added' ? prev : { ...prev, [isbn]: row }
      );
    } finally {
      inflightRef.current.delete(isbn);
      releaseSlot();
    }
  }

  useEffect(() => {
    if (added) return;
    const gen = generationRef.current;
    const source = bulkMode ? raw : (parseIsbnList(raw)[0] ?? raw);
    const immediate = immediateLookupIsbns(source).slice(
      0,
      bulkMode ? undefined : 1
    );
    const delayed = bulkMode
      ? debouncedIsbn10Candidate(raw)
      : debouncedIsbn10Candidate(source);
    const keep = new Set(
      (bulkMode
        ? parseIsbnList(raw)
        : parseIsbnList(raw).slice(0, 1)
      ).filter(isLookupReadyIsbn)
    );

    setRows((prev) => {
      const next: Record<string, LookupRow> = {};
      let changed = Object.keys(prev).length !== keep.size;
      for (const isbn of keep) {
        if (prev[isbn]) {
          next[isbn] = prev[isbn];
        } else {
          next[isbn] = { isbn, status: 'pending' };
          changed = true;
        }
      }
      for (const key of Object.keys(prev)) {
        if (!keep.has(key)) changed = true;
      }
      return changed ? next : prev;
    });

    for (const isbn of immediate) {
      void runLookup(isbn, gen);
    }

    if (!delayed || (!bulkMode && keep.size > 0)) return;
    const timer = setTimeout(() => {
      void runLookup(delayed, gen);
    }, LOOKUP_DEBOUNCE_MS);
    return () => clearTimeout(timer);
    // runLookup reads only refs
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [raw, bulkMode, added]);

  useEffect(() => {
    if (!singleIsbn || isBulk) return;
    if (singleRow?.status === 'found' && singleRow.book) {
      setTitle(singleRow.book.Title);
      setAuthor(singleRow.book.Author);
      setGenre(singleRow.book.Genre ?? '');
      setStatus(singleRow.book.Status);
    }
    if (singleRow?.status === 'error') {
      setManualOpen(true);
    }
  }, [singleIsbn, singleRow?.status, singleRow?.book, isBulk]);

  useEffect(() => {
    if (isBulk) setManualOpen(false);
  }, [isBulk]);

  useEffect(() => {
    if (bootstrappedScan.current) return;
    if (!canScan) return;
    // Deep-link /add?scan=1 or first time camera becomes available with no ISBN.
    if (wantScan || !paramIsbn) {
      bootstrappedScan.current = true;
      setScanning(true);
    }
  }, [wantScan, canScan, paramIsbn]);

  function finishAdded(isbn: string, bookTitle: string, count?: number) {
    setAdded({ isbn, title: bookTitle, count });
    resetForm();
  }

  function markAdded(isbn: string, book?: FormattedBookResponse) {
    const row: LookupRow = { isbn, status: 'added', book };
    cacheRef.current.set(isbn, row);
    setRows((prev) => ({ ...prev, [isbn]: row }));
  }

  async function handleSavePreview() {
    if (!singleRow?.book?.ISBN && !singleIsbn) return;
    setSaving(true);
    try {
      const isbn = singleRow?.book?.ISBN || singleIsbn!;
      const saved = await createLocalBook(isbn, {
        Title: singleRow?.book?.Title,
        Author: singleRow?.book?.Author,
        Genre: singleRow?.book?.Genre,
        Status: status,
        ...(singleRow?.book?.Description
          ? { Description: singleRow.book.Description }
          : {}),
        ...(singleRow?.book?.coverUrl || singleRow?.book?.Thumbnail
          ? {
              Thumbnail:
                singleRow.book.coverUrl ?? singleRow.book.Thumbnail ?? undefined,
            }
          : {}),
      });
      await refresh();
      finishAdded(saved.ISBN || isbn, saved.Title);
    } catch (error) {
      Alert.alert(
        'Could not add',
        error instanceof ApiError ? error.message : 'Could not add book.'
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveIsbnOnly() {
    if (!singleIsbn) return;
    setSaving(true);
    try {
      const saved = await createLocalBook(singleIsbn, { Status: status });
      await refresh();
      finishAdded(
        saved.ISBN || singleIsbn,
        saved.Title || saved.ISBN || singleIsbn
      );
    } catch (error) {
      Alert.alert(
        'Could not add',
        error instanceof ApiError ? error.message : 'Could not add book.'
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveManual() {
    if (!singleIsbn || !title.trim()) {
      Alert.alert('Title required', 'Enter a title before saving.');
      return;
    }
    setSaving(true);
    try {
      const saved = await createLocalBook(singleIsbn, {
        Title: title.trim(),
        Author: author.trim(),
        Genre: genre.trim(),
        Status: status,
      });
      await refresh();
      finishAdded(saved.ISBN || singleIsbn, saved.Title);
    } catch (error) {
      Alert.alert(
        'Could not add',
        error instanceof ApiError ? error.message : 'Could not add book.'
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleAddOne(isbn: string) {
    const row = rowsRef.current[isbn];
    if (!row || row.status === 'inLibrary' || row.status === 'added') return;
    setAddingIsbn(isbn);
    try {
      if (row.status === 'found' && row.book) {
        await createLocalBook(row.book.ISBN || isbn, {
          Title: row.book.Title,
          Author: row.book.Author,
          Genre: row.book.Genre,
          Status: row.book.Status,
          ...(row.book.Description
            ? { Description: row.book.Description }
            : {}),
          ...(row.book.coverUrl || row.book.Thumbnail
            ? {
                Thumbnail: row.book.coverUrl ?? row.book.Thumbnail ?? undefined,
              }
            : {}),
        });
        markAdded(isbn, row.book);
        await refresh();
        return;
      }
      if (row.status === 'error') {
        await createLocalBook(isbn);
        markAdded(isbn);
        await refresh();
      }
    } catch (error) {
      Alert.alert(
        'Could not add',
        error instanceof ApiError ? error.message : 'Could not add book.'
      );
    } finally {
      setAddingIsbn(null);
    }
  }

  async function handleAddAll() {
    const targets = displayIsbns.filter(
      (isbn) => rowsRef.current[isbn]?.status === 'found'
    );
    if (targets.length === 0) return;
    setSaving(true);
    let addedCount = 0;
    let failed = 0;
    const skipped = displayIsbns.filter(
      (isbn) =>
        rowsRef.current[isbn]?.status === 'inLibrary' ||
        rowsRef.current[isbn]?.status === 'added'
    ).length;
    let lastIsbn = '';
    let lastTitle = '';
    try {
      for (const isbn of targets) {
        const row = rowsRef.current[isbn];
        if (row?.status !== 'found' || !row.book) continue;
        try {
          const saved = await createLocalBook(row.book.ISBN || isbn, {
            Title: row.book.Title,
            Author: row.book.Author,
            Genre: row.book.Genre,
            Status: row.book.Status,
          });
          markAdded(isbn, row.book);
          addedCount += 1;
          lastIsbn = saved.ISBN || isbn;
          lastTitle = saved.Title;
        } catch {
          failed += 1;
        }
      }
      await refresh();
      if (addedCount > 0) {
        const bits = [
          `Added ${addedCount} ${addedCount === 1 ? 'book' : 'books'}`,
        ];
        if (skipped) bits.push(`${skipped} already in library`);
        if (failed) bits.push(`${failed} failed`);
        if (addedCount === 1 && lastIsbn) {
          finishAdded(lastIsbn, lastTitle, 1);
        } else {
          finishAdded(lastIsbn || targets[0], lastTitle || 'Books', addedCount);
          setBulkMode(false);
        }
        if (failed || skipped) {
          Alert.alert('Batch complete', bits.join(' · '));
        }
      } else if (failed) {
        Alert.alert('Could not add', 'None of the books could be saved.');
      }
    } finally {
      setSaving(false);
    }
  }

  function enableBulk() {
    setBulkMode(true);
    setManualOpen(false);
  }

  function disableBulk() {
    const first = parseIsbnList(raw)[0] ?? '';
    setRaw(first);
    setBulkMode(false);
  }

  function handleRawChange(value: string) {
    if (!bulkMode && parseIsbnList(value).length > 1) {
      setBulkMode(true);
    }
    setRaw(value);
  }

  function handleScanned(isbn: string) {
    setScanHint(null);
    if (bulkMode) {
      setRaw((prev) => {
        const next = appendIsbnToInput(prev, isbn);
        if (next === prev) {
          setScanHint('Already scanned');
          return prev;
        }
        setScanHint(`Scanned ${isbn}`);
        return next;
      });
      return;
    }
    setRaw(isbn);
    setScanHint(`Scanned ${isbn}`);
    setScanning(false);
  }

  const isBulkAction = isBulk || (bulkMode && displayIsbns.length > 0);
  const hasSaveActions =
    !scanning &&
    (isBulkAction ||
      manualOpen ||
      (singleRow?.status === 'found' && !alreadyInLibrary) ||
      Boolean(
        singleIsbn &&
          !alreadyInLibrary &&
          singleRow?.status !== 'pending' &&
          !lookingUp
      ));

  if (added) {
    return (
      <View style={[styles.root, { paddingBottom: insets.bottom + 24 }]}>
        <View style={styles.successBlock}>
          <Text style={styles.successEyebrow}>
            {added.count && added.count > 1 ? 'Added to library' : 'Added'}
          </Text>
          <Text style={styles.successTitle}>
            {added.count && added.count > 1
              ? `${added.count} books are on the shelf.`
              : `${added.title} is on the shelf.`}
          </Text>
        </View>
        <View style={styles.successActions}>
          {!(added.count && added.count > 1) ? (
            <Pressable
              onPress={() => router.replace(`/books/${added.isbn}`)}
              style={({ pressed }) => [
                styles.button,
                styles.buttonPrimary,
                pressed && styles.buttonPressed,
              ]}>
              <Text style={styles.buttonPrimaryText}>Open book</Text>
            </Pressable>
          ) : null}
          <Pressable
            onPress={startAnother}
            style={({ pressed }) => [
              styles.button,
              styles.buttonSecondary,
              pressed && styles.buttonPressed,
            ]}>
            <Text style={styles.buttonSecondaryText}>Add another</Text>
          </Pressable>
          <Pressable
            onPress={() => router.replace('/library')}
            style={({ pressed }) => [
              styles.button,
              styles.buttonGhost,
              pressed && styles.buttonPressed,
            ]}>
            <Text style={styles.buttonGhostText}>Go to library</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        style={styles.root}
        contentContainerStyle={[
          styles.content,
          {
            paddingBottom:
              insets.bottom + (hasSaveActions ? 120 : 28),
          },
        ]}
        keyboardShouldPersistTaps="handled">
        <Text style={styles.lead}>
          {scanning
            ? bulkMode
              ? 'Keep pointing at barcodes. Tap Done when you are finished.'
              : 'Raise your phone to a barcode.'
            : bulkMode
              ? 'Paste several ISBNs, or switch back to the camera anytime.'
              : singleIsbn && canScan
                ? 'Confirm below, or scan a different book.'
                : canScan
                  ? 'Type an ISBN, or switch back to the camera.'
                  : 'Type or paste an ISBN. Details look up automatically when online.'}
        </Text>

        {scanning ? (
          <>
            <IsbnBarcodeScanner
              onScan={handleScanned}
              onClose={leaveScanner}
              closeLabel={
                bulkMode
                  ? displayIsbns.length > 0
                    ? 'Done'
                    : 'Type ISBNs instead'
                  : 'Type ISBN instead'
              }
              onInvalid={() => setScanHint('Not an ISBN barcode')}
            />
            <View style={styles.scanMeta}>
              {bulkMode ? (
                <Pressable onPress={disableBulk} hitSlop={8}>
                  <Text style={styles.linkText}>One at a time</Text>
                </Pressable>
              ) : (
                <Pressable
                  onPress={() => {
                    enableBulk();
                    setScanHint(null);
                  }}
                  hitSlop={8}>
                  <Text style={styles.linkText}>Scan several</Text>
                </Pressable>
              )}
              {displayIsbns.length > 0 ? (
                <Text style={styles.hint}>
                  {displayIsbns.length === 1
                    ? '1 scanned'
                    : `${displayIsbns.length} scanned`}
                </Text>
              ) : null}
            </View>
            {scanHint ? <Text style={styles.hint}>{scanHint}</Text> : null}
          </>
        ) : (
          <View style={styles.fieldBlock}>
            {canScan ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                  bulkMode ? 'Scan barcodes' : 'Scan barcode'
                }
                onPress={openScanner}
                style={({ pressed }) => [
                  styles.scanReturn,
                  pressed && styles.buttonPressed,
                ]}>
                <SymbolView
                  name={{
                    ios: 'barcode.viewfinder',
                    android: 'qr_code_scanner',
                    web: 'qr_code_scanner',
                  }}
                  tintColor={ACCENT}
                  size={20}
                />
                <Text style={styles.scanReturnText}>
                  {bulkMode ? 'Back to scanner' : 'Scan barcode instead'}
                </Text>
              </Pressable>
            ) : null}

            <View style={styles.fieldHeader}>
              <Text style={styles.label}>{bulkMode ? 'ISBNs' : 'ISBN'}</Text>
              <Pressable
                onPress={bulkMode ? disableBulk : enableBulk}
                hitSlop={8}>
                <Text style={styles.linkText}>
                  {bulkMode ? 'One at a time' : 'Add several'}
                </Text>
              </Pressable>
            </View>

            {bulkMode ? (
              <TextInput
                value={raw}
                onChangeText={handleRawChange}
                placeholder={'9780143127741\n9780143127742'}
                placeholderTextColor={MUTED}
                autoCapitalize="characters"
                autoCorrect={false}
                multiline
                textAlignVertical="top"
                style={[styles.input, styles.bulkInput]}
                autoFocus={!canScan}
              />
            ) : (
              <TextInput
                value={raw}
                onChangeText={handleRawChange}
                placeholder="978… or 10-digit ISBN"
                placeholderTextColor={MUTED}
                autoCapitalize="characters"
                autoCorrect={false}
                keyboardType="default"
                returnKeyType="done"
                style={styles.input}
                autoFocus={!canScan || Boolean(paramIsbn)}
              />
            )}

            {lookingUp ? (
              <View style={styles.lookingUpRow}>
                <ActivityIndicator size="small" color={ACCENT} />
                <Text style={styles.hint}>Looking up…</Text>
              </View>
            ) : null}
            {scanHint && !lookingUp ? (
              <Text style={styles.hint}>{scanHint}</Text>
            ) : null}
          </View>
        )}

        {!scanning && isBulkAction ? (
          <View style={styles.batchList}>
            {displayIsbns.map((isbn) => (
              <LookupResultRow
                key={isbn}
                row={rows[isbn] ?? { isbn, status: 'pending' }}
                busy={addingIsbn === isbn || saving}
                onAdd={() => void handleAddOne(isbn)}
                onOpen={() => router.push(`/books/${isbn}`)}
              />
            ))}
          </View>
        ) : null}

        {!scanning && !isBulkAction ? (
          <>
            {singleRow?.status === 'error' ? (
              <Text style={styles.error}>{singleRow.error}</Text>
            ) : null}

            {singleRow?.status === 'pending' || (singleIsbn && !singleRow) ? (
              <View style={styles.previewCard}>
                <ActivityIndicator color={ACCENT} />
                <Text style={styles.hint}>Looking up this ISBN…</Text>
              </View>
            ) : null}

            {singleRow?.book &&
            (singleRow.status === 'found' ||
              singleRow.status === 'inLibrary' ||
              singleRow.status === 'added') ? (
              <View style={styles.previewCard}>
                <View style={styles.previewTop}>
                  {singleRow.book.coverUrl || singleRow.book.Thumbnail ? (
                    <Image
                      source={{
                        uri:
                          singleRow.book.coverUrl ??
                          singleRow.book.Thumbnail ??
                          undefined,
                      }}
                      style={styles.previewCover}
                      resizeMode="cover"
                    />
                  ) : (
                    <View style={[styles.previewCover, styles.coverPlaceholder]}>
                      <Text style={styles.coverPlaceholderText}>Book</Text>
                    </View>
                  )}
                  <View style={styles.previewMeta}>
                    <Text style={styles.previewTitle} numberOfLines={3}>
                      {singleRow.book.Title || singleIsbn}
                    </Text>
                    <Text style={styles.previewAuthor} numberOfLines={2}>
                      {singleRow.book.Author || 'Unknown author'}
                    </Text>
                    {alreadyInLibrary ? (
                      <Text style={styles.hint}>Already in your library.</Text>
                    ) : null}
                  </View>
                </View>

                {alreadyInLibrary && singleIsbn ? (
                  <Pressable
                    onPress={() => router.push(`/books/${singleIsbn}`)}
                    style={({ pressed }) => [
                      styles.button,
                      styles.buttonSecondary,
                      pressed && styles.buttonPressed,
                    ]}>
                    <Text style={styles.buttonSecondaryText}>Open book</Text>
                  </Pressable>
                ) : null}
              </View>
            ) : null}

            {manualOpen && singleIsbn && !alreadyInLibrary ? (
              <View style={styles.manualBlock}>
                <Text style={styles.hint}>
                  Enter details now. They sync when you are back online.
                </Text>
                <Text style={styles.label}>Title</Text>
                <TextInput
                  value={title}
                  onChangeText={setTitle}
                  placeholder="Book title"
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
                <Text style={styles.label}>Genre</Text>
                <TextInput
                  value={genre}
                  onChangeText={setGenre}
                  placeholder="Genre"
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
              </View>
            ) : null}

            {!manualOpen &&
            singleIsbn &&
            singleRow?.status === 'found' &&
            !alreadyInLibrary ? (
              <Pressable onPress={() => setManualOpen(true)} hitSlop={8}>
                <Text style={styles.linkText}>Edit details before saving</Text>
              </Pressable>
            ) : null}

            {!manualOpen &&
            singleIsbn &&
            singleRow?.status === 'found' &&
            !alreadyInLibrary ? (
              <>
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
              </>
            ) : null}
          </>
        ) : null}

        {!scanning ? (
          <Pressable
            onPress={() => router.push('/discovery')}
            style={styles.discoveryLink}
            hitSlop={8}>
            <Text style={styles.linkText}>
              Looking for a title instead? Search Discovery
            </Text>
          </Pressable>
        ) : null}
      </ScrollView>

      {hasSaveActions ? (
        <View
          style={[
            styles.footer,
            { paddingBottom: Math.max(insets.bottom, 12) },
          ]}>
          {isBulkAction ? (
            <Pressable
              onPress={() => void handleAddAll()}
              disabled={saving || addableIsbns.length === 0}
              style={({ pressed }) => [
                styles.button,
                styles.buttonPrimary,
                (pressed || saving) && styles.buttonPressed,
                addableIsbns.length === 0 && styles.buttonDisabled,
              ]}>
              {saving ? (
                <ActivityIndicator color={ON_ACCENT} />
              ) : (
                <Text style={styles.buttonPrimaryText}>
                  {addableIsbns.length > 0
                    ? `Add all (${addableIsbns.length})`
                    : 'Add all'}
                </Text>
              )}
            </Pressable>
          ) : manualOpen ? (
            <View style={styles.footerStack}>
              <Pressable
                onPress={() => void handleSaveManual()}
                disabled={
                  !singleIsbn || !title.trim() || alreadyInLibrary || saving
                }
                style={({ pressed }) => [
                  styles.button,
                  styles.buttonPrimary,
                  (pressed || saving) && styles.buttonPressed,
                  (!singleIsbn || !title.trim() || alreadyInLibrary) &&
                    styles.buttonDisabled,
                ]}>
                {saving ? (
                  <ActivityIndicator color={ON_ACCENT} />
                ) : (
                  <Text style={styles.buttonPrimaryText}>Save to library</Text>
                )}
              </Pressable>
              {singleRow?.status === 'error' ? (
                <Pressable
                  onPress={() => void handleSaveIsbnOnly()}
                  disabled={!singleIsbn || alreadyInLibrary || saving}
                  style={({ pressed }) => [
                    styles.button,
                    styles.buttonGhost,
                    pressed && styles.buttonPressed,
                  ]}>
                  <Text style={styles.buttonGhostText}>Save ISBN only</Text>
                </Pressable>
              ) : null}
            </View>
          ) : singleRow?.status === 'found' && !alreadyInLibrary ? (
            <Pressable
              onPress={() => void handleSavePreview()}
              disabled={saving}
              style={({ pressed }) => [
                styles.button,
                styles.buttonPrimary,
                (pressed || saving) && styles.buttonPressed,
              ]}>
              {saving ? (
                <ActivityIndicator color={ON_ACCENT} />
              ) : (
                <Text style={styles.buttonPrimaryText}>Save to library</Text>
              )}
            </Pressable>
          ) : (
            <Pressable
              onPress={() => void handleSaveIsbnOnly()}
              disabled={saving}
              style={({ pressed }) => [
                styles.button,
                styles.buttonSecondary,
                (pressed || saving) && styles.buttonPressed,
              ]}>
              {saving ? (
                <ActivityIndicator color={INK} />
              ) : (
                <Text style={styles.buttonSecondaryText}>Save ISBN only</Text>
              )}
            </Pressable>
          )}
        </View>
      ) : null}
    </KeyboardAvoidingView>
  );
}

function LookupResultRow({
  row,
  busy,
  onAdd,
  onOpen,
}: {
  row: LookupRow;
  busy: boolean;
  onAdd: () => void;
  onOpen: () => void;
}) {
  const cover = row.book?.coverUrl ?? row.book?.Thumbnail;

  return (
    <View style={styles.batchRow}>
      <View style={styles.batchCoverWrap}>
        {row.status === 'pending' ? (
          <ActivityIndicator size="small" color={ACCENT} />
        ) : cover ? (
          <Image
            source={{ uri: cover }}
            style={styles.batchCover}
            resizeMode="cover"
          />
        ) : (
          <Text style={styles.coverPlaceholderText}>ISBN</Text>
        )}
      </View>
      <View style={styles.batchBody}>
        <Text style={styles.batchTitle} numberOfLines={1}>
          {row.book?.Title || row.isbn}
        </Text>
        {row.status === 'pending' ? (
          <Text style={styles.smallMuted}>Looking up…</Text>
        ) : row.status === 'inLibrary' || row.status === 'added' ? (
          <Text style={styles.smallMuted}>
            {row.status === 'added' ? 'Added' : 'Already in the library'}
          </Text>
        ) : row.status === 'error' ? (
          <Text style={styles.error} numberOfLines={2}>
            {row.error ?? 'Lookup failed.'}
          </Text>
        ) : (
          <Text style={styles.smallMuted} numberOfLines={1}>
            {row.book?.Author}
          </Text>
        )}
      </View>
      {row.status === 'found' ? (
        <Pressable
          onPress={onAdd}
          disabled={busy}
          style={({ pressed }) => [
            styles.miniButton,
            styles.buttonPrimary,
            (pressed || busy) && styles.buttonPressed,
          ]}>
          <Text style={styles.miniButtonPrimaryText}>
            {busy ? '…' : 'Add'}
          </Text>
        </Pressable>
      ) : row.status === 'error' ? (
        <Pressable
          onPress={onAdd}
          disabled={busy}
          style={({ pressed }) => [
            styles.miniButton,
            styles.buttonSecondary,
            (pressed || busy) && styles.buttonPressed,
          ]}>
          <Text style={styles.miniButtonSecondaryText}>
            {busy ? '…' : 'Save'}
          </Text>
        </Pressable>
      ) : row.status === 'inLibrary' || row.status === 'added' ? (
        <Pressable onPress={onOpen} hitSlop={8}>
          <Text style={styles.linkText}>Open</Text>
        </Pressable>
      ) : null}
    </View>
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
    paddingTop: 12,
    gap: 14,
  },
  lead: {
    fontSize: 15,
    color: MUTED,
    lineHeight: 22,
  },
  scanReturn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: CARD,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: BORDER,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  scanReturnText: {
    color: ACCENT,
    fontSize: 15,
    fontWeight: '600',
  },
  scanMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  fieldBlock: {
    gap: 8,
  },
  fieldHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: MUTED,
    letterSpacing: 0.2,
  },
  input: {
    backgroundColor: CARD,
    borderWidth: 1,
    borderColor: BORDER,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 14,
    fontSize: 17,
    color: INK,
  },
  bulkInput: {
    minHeight: 120,
    lineHeight: 24,
  },
  lookingUpRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  linkText: {
    fontSize: 14,
    fontWeight: '600',
    color: ACCENT,
  },
  hint: {
    fontSize: 14,
    color: MUTED,
  },
  error: {
    fontSize: 14,
    color: '#8B4513',
  },
  smallMuted: {
    fontSize: 12,
    color: MUTED,
  },
  previewCard: {
    backgroundColor: CARD,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: BORDER,
    padding: 14,
    gap: 12,
  },
  previewTop: {
    flexDirection: 'row',
    gap: 12,
  },
  previewCover: {
    width: 72,
    height: 108,
    borderRadius: 8,
    backgroundColor: PAPER,
  },
  coverPlaceholder: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: BORDER,
  },
  coverPlaceholderText: {
    fontSize: 11,
    color: MUTED,
  },
  previewMeta: {
    flex: 1,
    gap: 4,
    justifyContent: 'center',
  },
  previewTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: INK,
  },
  previewAuthor: {
    fontSize: 14,
    color: MUTED,
  },
  manualBlock: {
    gap: 8,
  },
  statusRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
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
    color: ON_ACCENT,
  },
  batchList: {
    gap: 8,
  },
  batchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: CARD,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: BORDER,
    padding: 10,
  },
  batchCoverWrap: {
    width: 40,
    height: 60,
    borderRadius: 6,
    backgroundColor: PAPER,
    borderWidth: 1,
    borderColor: BORDER,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  batchCover: {
    width: '100%',
    height: '100%',
  },
  batchBody: {
    flex: 1,
    gap: 2,
  },
  batchTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: INK,
  },
  miniButton: {
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  miniButtonPrimaryText: {
    color: ON_ACCENT,
    fontSize: 13,
    fontWeight: '700',
  },
  miniButtonSecondaryText: {
    color: INK,
    fontSize: 13,
    fontWeight: '700',
  },
  discoveryLink: {
    marginTop: 4,
    marginBottom: 8,
  },
  footer: {
    borderTopWidth: 1,
    borderTopColor: BORDER,
    backgroundColor: PAPER,
    paddingHorizontal: 20,
    paddingTop: 12,
  },
  footerStack: {
    gap: 8,
  },
  button: {
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  buttonPrimary: {
    backgroundColor: ACCENT,
  },
  buttonSecondary: {
    backgroundColor: CARD,
    borderWidth: 1,
    borderColor: BORDER,
  },
  buttonGhost: {
    backgroundColor: 'transparent',
  },
  buttonPrimaryText: {
    color: ON_ACCENT,
    fontSize: 16,
    fontWeight: '700',
  },
  buttonSecondaryText: {
    color: INK,
    fontSize: 16,
    fontWeight: '600',
  },
  buttonGhostText: {
    color: MUTED,
    fontSize: 15,
    fontWeight: '600',
  },
  buttonPressed: {
    opacity: 0.88,
  },
  buttonDisabled: {
    opacity: 0.45,
  },
  successBlock: {
    paddingHorizontal: 20,
    paddingTop: 28,
    gap: 8,
  },
  successEyebrow: {
    fontSize: 13,
    fontWeight: '600',
    color: MUTED,
  },
  successTitle: {
    fontSize: 28,
    fontWeight: '700',
    color: INK,
    letterSpacing: -0.4,
    lineHeight: 34,
  },
  successActions: {
    paddingHorizontal: 20,
    paddingTop: 24,
    gap: 10,
  },
});
