import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import {
  filterBooks,
  listLocalBooks,
} from "@/lib/offline/books-repository";
import { getLastSyncedAt, getOutbox } from "@/lib/offline/db";
import { subscribeLibrary } from "@/lib/offline/events";
import { buildSyncSnapshot } from "@/lib/offline/sync";
import type { LocalBook, OutboxOp, SyncStatus } from "@/lib/offline/types";

export type LibraryFilters = {
  status?: string;
  borrowed?: string;
};

type LibraryContextValue = {
  books: LocalBook[];
  outbox: OutboxOp[];
  ready: boolean;
  status: SyncStatus;
  refresh: () => Promise<void>;
  syncNow: () => Promise<void>;
  bookByIsbn: (isbn: string) => LocalBook | undefined;
};

const idleStatus: SyncStatus = {
  online: true,
  syncing: false,
  pendingCount: 0,
};

const LibraryContext = createContext<LibraryContextValue>({
  books: [],
  outbox: [],
  ready: false,
  status: idleStatus,
  refresh: async () => {},
  syncNow: async () => {},
  bookByIsbn: () => undefined,
});

export function useLibrary(filters?: LibraryFilters) {
  const context = useContext(LibraryContext);
  const books = useMemo(
    () => filterBooks(context.books, filters),
    [context.books, filters?.status, filters?.borrowed]
  );
  return {
    books,
    ready: context.ready,
    status: context.status,
    refresh: context.refresh,
    syncNow: context.syncNow,
  };
}

export function useBook(isbn: string | undefined) {
  const context = useContext(LibraryContext);
  const cleaned = isbn?.trim();
  const book = cleaned ? context.bookByIsbn(cleaned) : undefined;
  return {
    book,
    ready: context.ready,
    missing: Boolean(cleaned) && context.ready && !book,
  };
}

export function usePendingQueue() {
  const context = useContext(LibraryContext);
  return {
    ops: context.outbox,
    ready: context.ready,
    status: context.status,
    refresh: context.refresh,
    bookFor: (isbn: string) =>
      context.books.find((book) => book.ISBN === isbn),
  };
}

export function LibraryProvider({ children }: { children: ReactNode }) {
  const [books, setBooks] = useState<LocalBook[]>([]);
  const [outbox, setOutbox] = useState<OutboxOp[]>([]);
  const [ready, setReady] = useState(false);
  const [status, setStatus] = useState<SyncStatus>(idleStatus);
  const refreshSeqRef = useRef(0);

  const refresh = useCallback(async () => {
    const seq = ++refreshSeqRef.current;
    try {
      const [nextBooks, ops, lastSyncedAt] = await Promise.all([
        listLocalBooks(),
        getOutbox(),
        getLastSyncedAt(),
      ]);
      if (seq !== refreshSeqRef.current) return;
      setBooks(nextBooks);
      setOutbox(ops);
      setStatus(buildSyncSnapshot(ops, lastSyncedAt));
    } catch {
      if (seq !== refreshSeqRef.current) return;
      setBooks([]);
      setOutbox([]);
      setStatus((current) => ({
        ...current,
        online: true,
      }));
    } finally {
      if (seq === refreshSeqRef.current) {
        setReady(true);
      }
    }
  }, []);

  const syncNow = useCallback(async () => {
    const mod = await import("@/lib/offline/sync");
    await mod.hydrateLibrary();
    await refresh();
  }, [refresh]);

  useEffect(() => {
    void refresh();
    void import("@/lib/offline/sync")
      .then((mod) => mod.startOfflineSync())
      .catch((error) => {
        console.warn("Failed to start offline sync:", error);
      });
    return subscribeLibrary(() => {
      void refresh();
    });
  }, [refresh]);

  const bookByIsbn = useCallback(
    (isbn: string) =>
      books.find((book) => book.ISBN === isbn && !book.deleted),
    [books]
  );

  const value = useMemo(
    () => ({ books, outbox, ready, status, refresh, syncNow, bookByIsbn }),
    [books, outbox, ready, status, refresh, syncNow, bookByIsbn]
  );

  return (
    <LibraryContext.Provider value={value}>{children}</LibraryContext.Provider>
  );
}