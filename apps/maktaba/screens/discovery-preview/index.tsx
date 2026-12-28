import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';

import {
  DiscoveryBookModal,
  type DiscoverySelectableBook,
} from '@/components/discovery-book-modal';
import { useLibrary } from '@/components/library-provider';
import { ACCENT, PAPER } from '@/constants/MaktabaPalette';
import { ApiError, enrichCatalogCandidate } from '@/lib/api/books';
import {
  buildExclusionIndex,
  isBookInLibrary,
} from '@/lib/discovery-engine';
import {
  candidateIsbn,
  candidateKey,
  clearDiscoverySelection,
  getDiscoverySelection,
} from '@/lib/discovery-selection';
import { cleanIsbnString, isCompleteIsbn, normalizeToIsbn13 } from '@/lib/isbn';
import { createLocalBook } from '@/lib/offline/books-repository';
import { localToday, STATUS_META } from '@/lib/status';
import type { BookStatus, CatalogSearchCandidate } from '@/types/books';

const STATUS_ROUTES: Record<
  BookStatus,
  '/wishlist' | '/tbr' | '/reading' | '/done' | '/library'
> = {
  'To-Buy': '/wishlist',
  TBR: '/tbr',
  Reading: '/reading',
  Done: '/done',
  DNF: '/library',
};

function cleanClientDescription(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const text = raw
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/^\s*\[\d+\]:\s*\S+.*$/gm, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\[([^\]]+)\]\[\d+\]/g, '$1')
    .replace(/^\s*[-_*]{3,}\s*$/gm, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/(^|\s)\*([^*\n]+)\*(?=\s|[.,!?;:]|$)/g, '$1$2')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
  return text || undefined;
}

async function fetchClientOpenLibrarySynopsis(
  candidate: CatalogSearchCandidate,
  signal: AbortSignal
): Promise<string | undefined> {
  const extractDesc = (data: { description?: string | { value?: string } }) =>
    cleanClientDescription(
      typeof data.description === 'string'
        ? data.description
        : data.description?.value
    );

  try {
    let workKey = candidate.openLibraryWorkKey;
    const isbn = candidateIsbn(candidate);

    if (!workKey && isbn) {
      const edRes = await fetch(
        `https://openlibrary.org/isbn/${encodeURIComponent(isbn)}.json`,
        { signal, headers: { Accept: 'application/json' } }
      );
      if (edRes.ok) {
        const ed = (await edRes.json()) as {
          description?: string | { value?: string };
          works?: Array<{ key?: string }>;
        };
        const edDesc = extractDesc(ed);
        workKey = ed.works?.find((w) =>
          Boolean(w.key && /^\/works\/OL[0-9]+W$/.test(w.key))
        )?.key;
        if (edDesc && !workKey) return edDesc;
      }
    }

    if (workKey && /^\/works\/OL[0-9]+W$/.test(workKey)) {
      const workRes = await fetch(`https://openlibrary.org${workKey}.json`, {
        signal,
        headers: { Accept: 'application/json' },
      });
      if (workRes.ok) {
        const work = (await workRes.json()) as {
          description?: string | { value?: string };
        };
        const workDesc = extractDesc(work);
        if (workDesc) return workDesc;
      }
    }
  } catch {
    // Non-fatal fallback
  }
  return undefined;
}

export default function DiscoveryPreviewScreen() {
  const router = useRouter();
  const { books, refresh } = useLibrary();
  const enrichAbortRef = useRef<AbortController | null>(null);
  const opened = useRef(getDiscoverySelection());

  const [selected, setSelected] = useState<DiscoverySelectableBook | null>(
    () => opened.current
  );
  const [editIsbn, setEditIsbn] = useState(() =>
    opened.current ? candidateIsbn(opened.current) : ''
  );
  const [enriching, setEnriching] = useState(false);
  const [saving, setSaving] = useState(false);

  const activeBooks = useMemo(
    () => books.filter((book) => !book.deleted),
    [books]
  );

  const cleanedEditIsbn = useMemo(
    () => cleanIsbnString(editIsbn),
    [editIsbn]
  );

  const alreadyOwned = useMemo(() => {
    if (!selected) return undefined;
    const rawIsbn = cleanedEditIsbn || candidateIsbn(selected);
    const targetIsbn13 =
      rawIsbn && isCompleteIsbn(rawIsbn) ? normalizeToIsbn13(rawIsbn) : null;

    for (const book of activeBooks) {
      const bookIsbn = cleanIsbnString(book.ISBN ?? '');
      if (rawIsbn && bookIsbn && bookIsbn === rawIsbn) return book;
      if (
        targetIsbn13 &&
        bookIsbn &&
        isCompleteIsbn(bookIsbn) &&
        normalizeToIsbn13(bookIsbn) === targetIsbn13
      ) {
        return book;
      }
      const singleIndex = buildExclusionIndex([
        {
          isbn: book.ISBN,
          title: book.Title,
          author: book.Author,
          genre: book.Genre,
          status: book.Status,
        },
      ]);
      if (isBookInLibrary(selected, singleIndex)) return book;
    }
    return undefined;
  }, [activeBooks, selected, cleanedEditIsbn]);

  useEffect(() => {
    if (selected) return;
    clearDiscoverySelection();
    if (router.canGoBack()) router.back();
    else router.replace('/discovery');
  }, [router, selected]);

  useEffect(() => {
    const initial = opened.current;
    if (!initial) return;

    const controller = new AbortController();
    enrichAbortRef.current = controller;

    const needsEnrich =
      !initial.description ||
      !initial.coverUrl ||
      !initial.genre ||
      !candidateIsbn(initial) ||
      initial.missingFields.length > 0;

    if (!needsEnrich) return () => controller.abort();

    setEnriching(true);
    void (async () => {
      try {
        let enriched: CatalogSearchCandidate = initial;
        try {
          enriched = await enrichCatalogCandidate(initial, controller.signal);
        } catch (error) {
          if (error instanceof Error && error.name === 'AbortError') return;
        }

        if (controller.signal.aborted) return;

        if (!enriched.description) {
          const fallbackDesc = await fetchClientOpenLibrarySynopsis(
            enriched,
            controller.signal
          );
          if (controller.signal.aborted) return;
          if (fallbackDesc) {
            enriched = {
              ...enriched,
              description: fallbackDesc,
              missingFields: enriched.missingFields.filter(
                (field) => field !== 'description'
              ),
            };
          }
        }

        setSelected((current) =>
          current && candidateKey(current) === candidateKey(initial)
            ? { ...enriched, reason: current.reason }
            : current
        );
        setEditIsbn((prev) => prev || candidateIsbn(enriched));
      } finally {
        if (!controller.signal.aborted) setEnriching(false);
      }
    })();

    return () => controller.abort();
  }, []);

  useEffect(() => {
    return () => {
      enrichAbortRef.current?.abort();
      clearDiscoverySelection();
    };
  }, []);

  function handleClose() {
    clearDiscoverySelection();
    if (router.canGoBack()) router.back();
    else router.replace('/discovery');
  }

  async function handleSave(status: BookStatus) {
    if (!selected) return;

    const isbn = cleanedEditIsbn || candidateIsbn(selected);
    if (!isbn || !isCompleteIsbn(isbn)) {
      Alert.alert(
        'ISBN required',
        `Every book in Maktaba needs an ISBN-10 or ISBN-13 before it can join ${STATUS_META[status].label}.`
      );
      return;
    }

    if (alreadyOwned) {
      Alert.alert(
        'Already in library',
        `“${alreadyOwned.Title}” is already in your library.`
      );
      return;
    }

    const today = localToday();
    setSaving(true);
    try {
      await createLocalBook(isbn, {
        Title: selected.title,
        Author: selected.author || selected.authors?.join(', ') || '',
        Genre: selected.genre,
        Description: selected.description,
        Thumbnail: selected.coverUrl,
        Status: status,
        ...(status === 'Reading' ? { StartDate: today } : {}),
        ...(status === 'Done' ? { EndDate: today } : {}),
      });
      await refresh();
      const title = selected.title;
      clearDiscoverySelection();
      Alert.alert(
        'Saved',
        `“${title}” added to ${STATUS_META[status].label}.`,
        [
          {
            text: `View ${STATUS_META[status].label}`,
            onPress: () => router.replace(STATUS_ROUTES[status]),
          },
          {
            text: 'OK',
            style: 'cancel',
            onPress: handleClose,
          },
        ]
      );
    } catch (error) {
      Alert.alert(
        'Could not save',
        error instanceof ApiError
          ? error.message
          : error instanceof Error
            ? error.message
            : 'Save failed.'
      );
    } finally {
      setSaving(false);
    }
  }

  if (!selected) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator color={ACCENT} />
      </View>
    );
  }

  return (
    <DiscoveryBookModal
      book={selected}
      enriching={enriching}
      saving={saving}
      editIsbn={editIsbn}
      onChangeIsbn={setEditIsbn}
      alreadyOwned={alreadyOwned}
      onClose={handleClose}
      onSave={(status) => void handleSave(status)}
      onOpenExisting={(isbn) => router.replace(`/books/${isbn}`)}
    />
  );
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: PAPER,
  },
});
