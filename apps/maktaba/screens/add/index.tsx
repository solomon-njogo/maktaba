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
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { GenrePicker } from '@/components/genre-picker';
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
import {
  ApiError,
  enrichCatalogCandidate,
  lookupBook,
  searchCatalog,
} from '@/lib/api/books';
import {
  cleanIsbnString,
  isCompleteIsbn,
  isLookupReadyIsbn,
  normalizeToIsbn13,
} from '@/lib/isbn';
import {
  createLocalBook,
  updateLocalBook,
} from '@/lib/offline/books-repository';
import type { LocalBook } from '@/lib/offline/types';
import { STATUS_META, statusMovePatch } from '@/lib/status';
import type {
  BookStatus,
  CatalogSearchCandidate,
  FormattedBookResponse,
} from '@/types/books';

type AddMode = 'search' | 'isbn';

const STATUS_CHOICES: BookStatus[] = ['To-Buy', 'TBR', 'Reading', 'Done'];
const ISBN_STATUS_CHOICES: BookStatus[] = ['TBR', 'Reading', 'Done', 'To-Buy'];

function normalizeLooseTitle(title: string): string {
  return title
    .toLowerCase()
    .split(':')[0]
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function findMatchingLibraryBook(
  books: LocalBook[],
  candidate: { isbn?: string; isbn13?: string; isbn10?: string; title?: string; author?: string }
): LocalBook | undefined {
  const candidateIsbn13 =
    candidate.isbn13 ??
    (candidate.isbn ? normalizeToIsbn13(candidate.isbn) : null) ??
    (candidate.isbn10 ? normalizeToIsbn13(candidate.isbn10) : null);
  const candidateClean = candidate.isbn ? cleanIsbnString(candidate.isbn) : '';

  for (const b of books) {
    if (b.deleted) continue;
    const bookIsbn = b.ISBN ? cleanIsbnString(b.ISBN) : '';
    if (!bookIsbn) continue;
    if (candidateClean && bookIsbn === candidateClean) return b;
    if (candidateIsbn13 && normalizeToIsbn13(bookIsbn) === candidateIsbn13) {
      return b;
    }
  }

  const normTitle = candidate.title ? normalizeLooseTitle(candidate.title) : '';
  const normAuthor = (candidate.author ?? '').toLowerCase().trim();
  if (!normTitle) return undefined;

  return books.find((b) => {
    if (b.deleted) return false;
    if (normalizeLooseTitle(b.Title) !== normTitle) return false;
    if (!normAuthor || !b.Author) return true;
    const bLast = b.Author.toLowerCase().trim().split(/\s+/).pop() ?? '';
    const cLast = normAuthor.split(/\s+/).pop() ?? '';
    return Boolean(bLast && cLast && bLast === cLast);
  });
}

function firstParam(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] ?? '';
  return value ?? '';
}

export default function AddScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const params = useLocalSearchParams<{ q?: string; isbn?: string }>();
  const paramQ = firstParam(params.q);
  const paramIsbn = firstParam(params.isbn);
  const { books, refresh } = useLibrary();
  const canScan = useCameraAvailable();

  const [mode, setMode] = useState<AddMode>(paramIsbn ? 'isbn' : 'search');

  // --- Global catalog search state ---
  const [searchQuery, setSearchQuery] = useState(paramQ);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchResults, setSearchResults] = useState<CatalogSearchCandidate[]>(
    []
  );
  const [hasSearched, setHasSearched] = useState(false);
  const searchAbortRef = useRef<AbortController | null>(null);
  const bootstrappedParams = useRef(false);

  // Selected search candidate review/edit state
  const [selected, setSelected] = useState<CatalogSearchCandidate | null>(null);
  const [enriching, setEnriching] = useState(false);
  const [candTitle, setCandTitle] = useState('');
  const [candAuthor, setCandAuthor] = useState('');
  const [candIsbn, setCandIsbn] = useState('');
  const [candGenre, setCandGenre] = useState('');
  const [candDescription, setCandDescription] = useState('');
  const [candCover, setCandCover] = useState('');
  const [candStatus, setCandStatus] = useState<BookStatus>('To-Buy');
  const [savingCandidate, setSavingCandidate] = useState(false);

  // --- ISBN / Scan state ---
  const [isbnRaw, setIsbnRaw] = useState(paramIsbn);
  const [lookupResult, setLookupResult] =
    useState<FormattedBookResponse | null>(null);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [lookingUp, setLookingUp] = useState(false);
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [genre, setGenre] = useState('');
  const [description, setDescription] = useState('');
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

  // If the scanned/looked-up ISBN isn't on the shelf yet, check whether it matches a To-Buy entry by title/author
  const matchingToBuy = useMemo(() => {
    if (inLibrary || !cleanedIsbn) return undefined;
    const matchTitle = title.trim() || lookupResult?.Title;
    if (!matchTitle) return undefined;
    const match = findMatchingLibraryBook(books, {
      title: matchTitle,
      author: author.trim() || lookupResult?.Author,
    });
    if (match && match.Status === 'To-Buy' && match.ISBN !== cleanedIsbn) {
      return match;
    }
    return undefined;
  }, [books, inLibrary, cleanedIsbn, title, author, lookupResult]);

  const cleanedCandIsbn = useMemo(() => cleanIsbnString(candIsbn), [candIsbn]);
  const candInLibrary = useMemo(() => {
    if (!selected) return undefined;
    return findMatchingLibraryBook(books, {
      isbn: cleanedCandIsbn || selected.isbn,
      isbn13: selected.isbn13,
      isbn10: selected.isbn10,
      title: candTitle || selected.title,
      author: candAuthor || selected.author,
    });
  }, [books, selected, cleanedCandIsbn, candTitle, candAuthor]);

  async function handleSearch() {
    const q = searchQuery.trim();
    if (q.length < 2) {
      Alert.alert('Search query', 'Enter at least 2 characters to search.');
      return;
    }

    searchAbortRef.current?.abort();
    const controller = new AbortController();
    searchAbortRef.current = controller;

    setSearching(true);
    setSearchError(null);
    setSelected(null);
    setHasSearched(true);
    try {
      const response = await searchCatalog(q, 12, controller.signal);
      setSearchResults(response.results);
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') return;
      setSearchError(
        error instanceof ApiError
          ? error.message
          : error instanceof Error
            ? error.message
            : 'Catalog search failed.'
      );
      setSearchResults([]);
    } finally {
      setSearching(false);
    }
  }

  async function handleSelectCandidate(candidate: CatalogSearchCandidate) {
    setSelected(candidate);
    setCandTitle(candidate.title);
    setCandAuthor(candidate.author);
    setCandIsbn(candidate.isbn ?? '');
    setCandGenre(candidate.genre ?? '');
    setCandDescription(candidate.description ?? '');
    setCandCover(candidate.coverUrl ?? '');
    setCandStatus('To-Buy');

    if (candidate.missingFields.length > 0) {
      setEnriching(true);
      try {
        const enriched = await enrichCatalogCandidate(candidate);
        setSelected((current) =>
          current?.id === candidate.id ? enriched : current
        );
        setCandDescription((prev) => prev || enriched.description || '');
        setCandGenre((prev) => prev || enriched.genre || '');
        setCandCover((prev) => prev || enriched.coverUrl || '');
        setCandIsbn((prev) => prev || enriched.isbn || '');
      } catch {
        // Non-fatal: user can still edit and save with Stage-1 metadata
      } finally {
        setEnriching(false);
      }
    }
  }

  async function handleSaveCandidate() {
    if (!selected) return;
    if (!candTitle.trim()) {
      Alert.alert('Title required', 'Enter a title before saving.');
      return;
    }
    if (!cleanedCandIsbn || !isCompleteIsbn(cleanedCandIsbn)) {
      Alert.alert(
        'ISBN required',
        'Every book in Maktaba needs an ISBN-10 or ISBN-13. Enter one manually or pick another edition.'
      );
      return;
    }
    if (books.some((b) => !b.deleted && b.ISBN === cleanedCandIsbn)) {
      Alert.alert(
        'Already in library',
        `ISBN ${cleanedCandIsbn} is already in your library.`
      );
      return;
    }

    setSavingCandidate(true);
    try {
      await createLocalBook(cleanedCandIsbn, {
        Title: candTitle.trim(),
        Author: candAuthor.trim(),
        Genre: candGenre.trim() || undefined,
        Description: candDescription.trim() || undefined,
        Thumbnail: candCover.trim() || undefined,
        Status: candStatus,
      });
      await refresh();
      const savedIsbn = cleanedCandIsbn;
      const savedTitle = candTitle.trim();
      setSelected(null);
      Alert.alert(
        'Saved',
        `“${savedTitle}” added to ${STATUS_META[candStatus].label}.`,
        [
          {
            text: 'View',
            onPress: () => router.push(`/books/${savedIsbn}`),
          },
          { text: 'OK', style: 'cancel' },
        ]
      );
    } catch (error) {
      Alert.alert(
        'Could not save',
        error instanceof ApiError ? error.message : 'Save failed.'
      );
    } finally {
      setSavingCandidate(false);
    }
  }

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
      setGenre(book.Genre ?? '');
      setDescription(book.Description ?? '');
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
      setGenre('');
      setDescription('');
    } finally {
      setLookingUp(false);
    }
  }

  useEffect(() => {
    if (bootstrappedParams.current) return;
    if (!paramQ && !paramIsbn) return;
    bootstrappedParams.current = true;

    if (paramIsbn && isLookupReadyIsbn(cleanIsbnString(paramIsbn))) {
      setMode('isbn');
      void (async () => {
        setLookingUp(true);
        setLookupError(null);
        try {
          const book = await lookupBook(cleanIsbnString(paramIsbn));
          setLookupResult(book);
          setTitle(book.Title);
          setAuthor(book.Author);
          setGenre(book.Genre ?? '');
          setDescription(book.Description ?? '');
        } catch (error) {
          setLookupError(
            error instanceof ApiError
              ? error.message
              : error instanceof Error
                ? error.message
                : 'Lookup failed.'
          );
        } finally {
          setLookingUp(false);
        }
      })();
      return;
    }

    if (paramQ.trim().length >= 2) {
      setMode('search');
      void (async () => {
        searchAbortRef.current?.abort();
        const controller = new AbortController();
        searchAbortRef.current = controller;
        setSearching(true);
        setSearchError(null);
        setHasSearched(true);
        try {
          const response = await searchCatalog(
            paramQ.trim(),
            12,
            controller.signal
          );
          setSearchResults(response.results);
        } catch (error) {
          if (error instanceof Error && error.name === 'AbortError') return;
          setSearchError(
            error instanceof ApiError
              ? error.message
              : error instanceof Error
                ? error.message
                : 'Catalog search failed.'
          );
          setSearchResults([]);
        } finally {
          setSearching(false);
        }
      })();
    }
  }, [paramQ, paramIsbn]);

  async function handleConvertToBuy() {
    if (!matchingToBuy?.ISBN || !cleanedIsbn) return;
    setSaving(true);
    try {
      const nextStatus: BookStatus = status === 'To-Buy' ? 'TBR' : status;
      const patch = {
        ...statusMovePatch(matchingToBuy, nextStatus),
        ISBN: cleanedIsbn,
        ...(lookupResult?.coverUrl ? { Thumbnail: lookupResult.coverUrl } : {}),
      };
      await updateLocalBook(matchingToBuy.ISBN, patch);
      await refresh();
      const targetIsbn = cleanedIsbn;
      setIsbnRaw('');
      setLookupResult(null);
      setTitle('');
      setAuthor('');
      setGenre('');
      setDescription('');
      Alert.alert(
        'Moved to shelf',
        `Updated “${matchingToBuy.Title}” to ISBN ${targetIsbn} (${STATUS_META[nextStatus].label}).`,
        [
          {
            text: 'View',
            onPress: () => router.push(`/books/${targetIsbn}`),
          },
          { text: 'OK', style: 'cancel' },
        ]
      );
    } catch (error) {
      Alert.alert(
        'Could not update',
        error instanceof ApiError ? error.message : 'Update failed.'
      );
    } finally {
      setSaving(false);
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
        ...(genre.trim() ? { Genre: genre.trim() } : {}),
        ...(description.trim() ? { Description: description.trim() } : {}),
        ...(lookupResult?.coverUrl ? { Thumbnail: lookupResult.coverUrl } : {}),
      };
      await createLocalBook(cleanedIsbn, extras);
      await refresh();
      const savedIsbn = cleanedIsbn;
      const savedTitle = title.trim() || 'Book';
      Alert.alert('Added', `${savedTitle} is in your library.`, [
        {
          text: 'View',
          onPress: () => router.push(`/books/${savedIsbn}`),
        },
        { text: 'OK', style: 'cancel' },
      ]);
      setIsbnRaw('');
      setLookupResult(null);
      setLookupError(null);
      setTitle('');
      setAuthor('');
      setGenre('');
      setDescription('');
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
        <View style={styles.modeBar}>
          <Pressable
            onPress={() => setMode('search')}
            style={[
              styles.modeTab,
              mode === 'search' && styles.modeTabActive,
            ]}>
            <Text
              style={[
                styles.modeTabText,
                mode === 'search' && styles.modeTabTextActive,
              ]}>
              Search Catalog
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setMode('isbn')}
            style={[styles.modeTab, mode === 'isbn' && styles.modeTabActive]}>
            <Text
              style={[
                styles.modeTabText,
                mode === 'isbn' && styles.modeTabTextActive,
              ]}>
              ISBN / Scan
            </Text>
          </Pressable>
        </View>

        {mode === 'search' ? (
          <>
            <Text style={styles.lead}>
              Search by ISBN, title, author, or topic across global catalogs to
              decide what to add to Wishlist.
            </Text>

            <View style={styles.searchRow}>
              <TextInput
                value={searchQuery}
                onChangeText={setSearchQuery}
                onSubmitEditing={() => void handleSearch()}
                placeholder="e.g. Dune, Frank Herbert, or ISBN…"
                placeholderTextColor={MUTED}
                returnKeyType="search"
                style={[styles.input, styles.searchInput]}
              />
              <Pressable
                onPress={() => void handleSearch()}
                disabled={searching || searchQuery.trim().length < 2}
                style={({ pressed }) => [
                  styles.searchBtn,
                  (pressed || searching) && styles.buttonPressed,
                  searchQuery.trim().length < 2 && styles.buttonDisabled,
                ]}>
                {searching ? (
                  <ActivityIndicator color={CARD} size="small" />
                ) : (
                  <Text style={styles.searchBtnText}>Search</Text>
                )}
              </Pressable>
            </View>

            {searchError ? (
              <Text style={styles.error}>{searchError}</Text>
            ) : null}

            {selected ? (
              <View style={styles.reviewCard}>
                <View style={styles.reviewHeader}>
                  <Text style={styles.foundLabel}>Review before saving</Text>
                  <Pressable onPress={() => setSelected(null)}>
                    <Text style={styles.linkText}>Back to results</Text>
                  </Pressable>
                </View>

                <View style={styles.reviewTop}>
                  {candCover ? (
                    <Image
                      source={{ uri: candCover }}
                      style={styles.reviewCover}
                      resizeMode="cover"
                    />
                  ) : (
                    <View style={[styles.reviewCover, styles.coverPlaceholder]}>
                      <Text style={styles.coverPlaceholderText}>No cover</Text>
                    </View>
                  )}
                  <View style={styles.reviewMeta}>
                    <Text style={styles.foundTitle} numberOfLines={2}>
                      {candTitle || selected.title}
                    </Text>
                    <Text style={styles.foundAuthor} numberOfLines={2}>
                      {candAuthor || selected.author || 'Unknown author'}
                    </Text>
                    {selected.publishYear ? (
                      <Text style={styles.smallMuted}>
                        {selected.publishYear}
                        {selected.publisher ? ` · ${selected.publisher}` : ''}
                      </Text>
                    ) : null}
                    <Text style={styles.smallMuted}>
                      Sources: {selected.sources.join(', ')}
                    </Text>
                    {enriching ? (
                      <View style={styles.enrichRow}>
                        <ActivityIndicator size="small" color={ACCENT} />
                        <Text style={styles.smallMuted}>
                          Fetching synopsis & details…
                        </Text>
                      </View>
                    ) : null}
                  </View>
                </View>

                {candInLibrary ? (
                  <View style={styles.noticeBanner}>
                    <Text style={styles.noticeText}>
                      Already in Maktaba as {STATUS_META[candInLibrary.Status].label}{' '}
                      (ISBN {candInLibrary.ISBN}).
                    </Text>
                    {candInLibrary.ISBN ? (
                      <Pressable
                        onPress={() =>
                          router.push(`/books/${candInLibrary.ISBN}`)
                        }>
                        <Text style={styles.linkText}>Open existing</Text>
                      </Pressable>
                    ) : null}
                  </View>
                ) : null}

                <Text style={styles.label}>Title</Text>
                <TextInput
                  value={candTitle}
                  onChangeText={setCandTitle}
                  style={styles.input}
                  placeholderTextColor={MUTED}
                />

                <Text style={styles.label}>Author</Text>
                <TextInput
                  value={candAuthor}
                  onChangeText={setCandAuthor}
                  style={styles.input}
                  placeholderTextColor={MUTED}
                />

                <Text style={styles.label}>
                  ISBN {selected.isbn ? '(auto-picked — override on purchase)' : '(required)'}
                </Text>
                <TextInput
                  value={candIsbn}
                  onChangeText={setCandIsbn}
                  placeholder="Enter 10 or 13 digit ISBN"
                  placeholderTextColor={MUTED}
                  autoCapitalize="characters"
                  autoCorrect={false}
                  style={styles.input}
                />

                <Text style={styles.label}>Genre</Text>
                <GenrePicker value={candGenre} onChange={setCandGenre} />

                <Text style={styles.label}>Synopsis / Description</Text>
                <TextInput
                  value={candDescription}
                  onChangeText={setCandDescription}
                  placeholder="Book synopsis or notes…"
                  placeholderTextColor={MUTED}
                  multiline
                  numberOfLines={4}
                  textAlignVertical="top"
                  style={[styles.input, styles.textArea]}
                />

                <Text style={styles.label}>Status</Text>
                <View style={styles.statusRow}>
                  {STATUS_CHOICES.map((value) => {
                    const active = candStatus === value;
                    return (
                      <Pressable
                        key={value}
                        onPress={() => setCandStatus(value)}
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

                <Pressable
                  onPress={() => void handleSaveCandidate()}
                  disabled={savingCandidate || !cleanedCandIsbn}
                  style={({ pressed }) => [
                    styles.button,
                    styles.buttonPrimary,
                    (pressed || savingCandidate) && styles.buttonPressed,
                    !cleanedCandIsbn && styles.buttonDisabled,
                  ]}>
                  {savingCandidate ? (
                    <ActivityIndicator color={CARD} />
                  ) : (
                    <Text style={styles.buttonPrimaryText}>
                      Add to {STATUS_META[candStatus].label}
                    </Text>
                  )}
                </Pressable>
              </View>
            ) : (
              <>
                {hasSearched && !searching && searchResults.length === 0 && !searchError ? (
                  <Text style={styles.hint}>
                    No books found for “{searchQuery.trim()}”. Try another title
                    or author.
                  </Text>
                ) : null}

                {searchResults.map((item) => {
                  const existing = findMatchingLibraryBook(books, item);
                  return (
                    <Pressable
                      key={item.id}
                      onPress={() => void handleSelectCandidate(item)}
                      style={({ pressed }) => [
                        styles.resultCard,
                        pressed && styles.buttonPressed,
                      ]}>
                      {item.coverUrl ? (
                        <Image
                          source={{ uri: item.coverUrl }}
                          style={styles.resultCover}
                          resizeMode="cover"
                        />
                      ) : (
                        <View
                          style={[styles.resultCover, styles.coverPlaceholder]}>
                          <Text style={styles.coverPlaceholderText}>Book</Text>
                        </View>
                      )}
                      <View style={styles.resultBody}>
                        <Text style={styles.resultTitle} numberOfLines={2}>
                          {item.title}
                        </Text>
                        <Text style={styles.resultAuthor} numberOfLines={1}>
                          {item.author || 'Unknown author'}
                          {item.publishYear ? ` · ${item.publishYear}` : ''}
                        </Text>

                        <View style={styles.badgeRow}>
                          {item.genre ? (
                            <View style={styles.metaBadge}>
                              <Text style={styles.metaBadgeText}>
                                {item.genre}
                              </Text>
                            </View>
                          ) : null}
                          {item.isbn ? (
                            <View style={styles.metaBadge}>
                              <Text style={styles.metaBadgeText}>
                                ISBN {item.isbn}
                              </Text>
                            </View>
                          ) : (
                            <View style={styles.warnBadge}>
                              <Text style={styles.warnBadgeText}>No ISBN</Text>
                            </View>
                          )}
                          {existing ? (
                            <View style={styles.inLibBadge}>
                              <Text style={styles.inLibBadgeText}>
                                {existing.Status === 'To-Buy'
                                  ? 'In Wishlist'
                                  : 'On Shelf'}
                              </Text>
                            </View>
                          ) : null}
                        </View>

                        {item.description ? (
                          <Text style={styles.resultDesc} numberOfLines={3}>
                            {item.description}
                          </Text>
                        ) : (
                          <Text style={styles.smallMuted}>
                            Tap to inspect & load synopsis
                          </Text>
                        )}
                      </View>
                    </Pressable>
                  );
                })}
              </>
            )}
          </>
        ) : (
          <>
            <Text style={styles.lead}>
              Scan or paste an ISBN to look it up, or enter details manually
              when offline.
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
              <Text style={styles.hint}>
                This ISBN is already in your library.
              </Text>
            ) : null}

            {matchingToBuy ? (
              <View style={styles.noticeBanner}>
                <Text style={styles.noticeText}>
                  Matches “{matchingToBuy.Title}” in Wishlist (ISBN{' '}
                  {matchingToBuy.ISBN}). Override its ISBN and move it to your
                  shelf?
                </Text>
                <Pressable
                  onPress={() => void handleConvertToBuy()}
                  disabled={saving}
                  style={[styles.button, styles.buttonPrimary]}>
                  <Text style={styles.buttonPrimaryText}>
                    Update Wishlist ISBN & Move to Shelf
                  </Text>
                </Pressable>
              </View>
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

            <Text style={styles.label}>Genre</Text>
            <GenrePicker value={genre} onChange={setGenre} />

            <Text style={styles.label}>Synopsis / Description</Text>
            <TextInput
              value={description}
              onChangeText={setDescription}
              placeholder="Optional synopsis or notes"
              placeholderTextColor={MUTED}
              multiline
              numberOfLines={3}
              textAlignVertical="top"
              style={[styles.input, styles.textArea]}
            />

            <Text style={styles.label}>Status</Text>
            <View style={styles.statusRow}>
              {ISBN_STATUS_CHOICES.map((value) => {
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
          </>
        )}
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
  modeBar: {
    flexDirection: 'row',
    backgroundColor: CARD,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: BORDER,
    padding: 4,
    gap: 4,
    marginBottom: 4,
  },
  modeTab: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: 'center',
  },
  modeTabActive: {
    backgroundColor: ACCENT,
  },
  modeTabText: {
    fontSize: 14,
    fontWeight: '600',
    color: INK,
  },
  modeTabTextActive: {
    color: CARD,
  },
  searchRow: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
  },
  searchInput: {
    flex: 1,
  },
  searchBtn: {
    backgroundColor: ACCENT,
    borderRadius: 10,
    paddingHorizontal: 16,
    paddingVertical: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchBtnText: {
    color: CARD,
    fontSize: 15,
    fontWeight: '600',
  },
  lead: {
    fontSize: 15,
    color: MUTED,
    lineHeight: 22,
    marginBottom: 4,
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
    minHeight: 88,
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
  resultCard: {
    flexDirection: 'row',
    gap: 12,
    backgroundColor: CARD,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: BORDER,
    padding: 12,
    marginTop: 6,
  },
  resultCover: {
    width: 64,
    height: 96,
    borderRadius: 6,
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
  resultBody: {
    flex: 1,
    gap: 4,
  },
  resultTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: INK,
  },
  resultAuthor: {
    fontSize: 13,
    color: MUTED,
  },
  resultDesc: {
    fontSize: 13,
    color: INK,
    lineHeight: 18,
    marginTop: 2,
  },
  badgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 2,
  },
  metaBadge: {
    backgroundColor: PAPER,
    borderWidth: 1,
    borderColor: BORDER,
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  metaBadgeText: {
    fontSize: 11,
    fontWeight: '600',
    color: INK,
  },
  warnBadge: {
    backgroundColor: '#FFF3E0',
    borderWidth: 1,
    borderColor: '#E0B070',
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  warnBadgeText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#8B4513',
  },
  inLibBadge: {
    backgroundColor: ACCENT,
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  inLibBadgeText: {
    fontSize: 11,
    fontWeight: '600',
    color: CARD,
  },
  reviewCard: {
    backgroundColor: CARD,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: BORDER,
    padding: 16,
    gap: 6,
    marginTop: 4,
  },
  reviewHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  reviewTop: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 4,
  },
  reviewCover: {
    width: 78,
    height: 116,
    borderRadius: 8,
    backgroundColor: PAPER,
  },
  reviewMeta: {
    flex: 1,
    gap: 4,
  },
  enrichRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 4,
  },
  linkText: {
    fontSize: 13,
    fontWeight: '600',
    color: ACCENT,
  },
  noticeBanner: {
    backgroundColor: PAPER,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: BORDER,
    padding: 12,
    gap: 6,
    marginVertical: 4,
  },
  noticeText: {
    fontSize: 13,
    color: INK,
    lineHeight: 18,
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
    marginBottom: 4,
  },
  foundTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: INK,
    marginBottom: 2,
  },
  foundAuthor: {
    fontSize: 15,
    color: MUTED,
  },
  smallMuted: {
    fontSize: 12,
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
