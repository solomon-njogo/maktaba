import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import {
  filterBooks,
  listLocalBooks,
} from "@/lib/offline/books-repository";
import { subscribeLibrary } from "@/lib/offline/events";
import type { LocalBook } from "@/lib/offline/types";

export type LibraryFilters = {
  status?: string;
  borrowed?: string;
};

type LibraryContextValue = {
  books: LocalBook[];
  ready: boolean;
  refresh: () => Promise<void>;
  bookByIsbn: (isbn: string) => LocalBook | undefined;
};

const LibraryContext = createContext<LibraryContextValue>({
  books: [],
  ready: false,
  refresh: async () => {},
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
    refresh: context.refresh,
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

export function LibraryProvider({ children }: { children: ReactNode }) {
  const [books, setBooks] = useState<LocalBook[]>([]);
  const [ready, setReady] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const next = await listLocalBooks();
      setBooks(next);
    } catch {
      setBooks([]);
    } finally {
      setReady(true);
    }
  }, []);

  useEffect(() => {
    void refresh();
    void import("@/lib/offline/sync").then((mod) => mod.startOfflineSync());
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
    () => ({ books, ready, refresh, bookByIsbn }),
    [books, ready, refresh, bookByIsbn]
  );

  return (
    <LibraryContext.Provider value={value}>{children}</LibraryContext.Provider>
  );
}