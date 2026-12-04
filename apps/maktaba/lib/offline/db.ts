import * as SQLite from "expo-sqlite";

import type { LocalBook, OutboxOp } from "./types";

const DB_NAME = "maktaba";

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;
let txChain: Promise<void> = Promise.resolve();

async function withSerializedTransaction<T>(
  task: (db: SQLite.SQLiteDatabase) => Promise<T>
): Promise<T> {
  const previous = txChain;
  let release!: () => void;
  txChain = new Promise<void>((resolve) => {
    release = resolve;
  });
  await previous;
  try {
    const db = await getDb();
    let result!: T;
    await db.withTransactionAsync(async () => {
      result = await task(db);
    });
    return result;
  } finally {
    release();
  }
}

const SCHEMA = `
  PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS books (
    isbn TEXT PRIMARY KEY NOT NULL,
    data TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS outbox (
    id TEXT PRIMARY KEY NOT NULL,
    created_at INTEGER NOT NULL,
    data TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS outbox_created_at ON outbox (created_at);
  CREATE TABLE IF NOT EXISTS meta (
    key TEXT PRIMARY KEY NOT NULL,
    value TEXT NOT NULL
  );
`;

async function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = (async () => {
      const db = await SQLite.openDatabaseAsync(DB_NAME);
      await db.execAsync(SCHEMA);
      return db;
    })();
  }
  return dbPromise;
}

export function resetDbConnection() {
  dbPromise = null;
}

function parseBook(row: { data: string }): LocalBook {
  return JSON.parse(row.data) as LocalBook;
}

function parseOutbox(row: { data: string }): OutboxOp {
  return JSON.parse(row.data) as OutboxOp;
}

export async function getAllBooks(): Promise<LocalBook[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ data: string }>(
    "SELECT data FROM books"
  );
  return rows.map(parseBook);
}

export async function getBookByIsbn(isbn: string): Promise<LocalBook | undefined> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ data: string }>(
    "SELECT data FROM books WHERE isbn = ?",
    [isbn]
  );
  return row ? parseBook(row) : undefined;
}

export async function putBook(book: LocalBook): Promise<void> {
  if (!book.ISBN) return;
  const db = await getDb();
  await db.runAsync("INSERT OR REPLACE INTO books (isbn, data) VALUES (?, ?)", [
    book.ISBN,
    JSON.stringify(book),
  ]);
}

export async function deleteBookRecord(isbn: string): Promise<void> {
  const db = await getDb();
  await db.runAsync("DELETE FROM books WHERE isbn = ?", [isbn]);
}

export async function commitBookChanges(
  puts: LocalBook[],
  deletes: string[]
): Promise<void> {
  await withSerializedTransaction(async (db) => {
    for (const book of puts) {
      if (!book.ISBN) continue;
      await db.runAsync(
        "INSERT OR REPLACE INTO books (isbn, data) VALUES (?, ?)",
        [book.ISBN, JSON.stringify(book)]
      );
    }
    for (const isbn of deletes) {
      await db.runAsync("DELETE FROM books WHERE isbn = ?", [isbn]);
    }
  });
}

async function readOutboxOrdered(db: SQLite.SQLiteDatabase): Promise<OutboxOp[]> {
  const rows = await db.getAllAsync<{ data: string }>(
    "SELECT data FROM outbox ORDER BY created_at ASC"
  );
  return rows.map(parseOutbox);
}

export async function getOutbox(): Promise<OutboxOp[]> {
  const db = await getDb();
  return readOutboxOrdered(db);
}

export async function getOutboxOp(id: string): Promise<OutboxOp | undefined> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ data: string }>(
    "SELECT data FROM outbox WHERE id = ?",
    [id]
  );
  return row ? parseOutbox(row) : undefined;
}

export async function addOutboxOp(op: OutboxOp): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    "INSERT INTO outbox (id, created_at, data) VALUES (?, ?, ?)",
    [op.id, op.createdAt, JSON.stringify(op)]
  );
}

export async function updateOutboxOp(
  id: string,
  updater: (op: OutboxOp) => OutboxOp | null
): Promise<OutboxOp | undefined> {
  return withSerializedTransaction(async (db) => {
    const row = await db.getFirstAsync<{ data: string; created_at: number }>(
      "SELECT data, created_at FROM outbox WHERE id = ?",
      [id]
    );
    if (!row) return undefined;
    const existing = parseOutbox(row);
    const next = updater(existing);
    if (!next) {
      await db.runAsync("DELETE FROM outbox WHERE id = ?", [id]);
      return undefined;
    }
    await db.runAsync(
      "UPDATE outbox SET created_at = ?, data = ? WHERE id = ?",
      [next.createdAt, JSON.stringify(next), id]
    );
    return next;
  });
}

export async function resetOutboxOpsForRetry(opId?: string): Promise<void> {
  const ops = opId
    ? ([(await getOutboxOp(opId))].filter(Boolean) as OutboxOp[])
    : await getOutbox();
  await withSerializedTransaction(async (db) => {
    for (const op of ops) {
      if (
        opId ||
        op.paused ||
        op.nextRetryAt ||
        op.lastError ||
        op.lastStatus
      ) {
        const next: OutboxOp = {
          ...op,
          paused: false,
          nextRetryAt: undefined,
          lastError: undefined,
          lastStatus: undefined,
        };
        await db.runAsync("UPDATE outbox SET data = ? WHERE id = ?", [
          JSON.stringify(next),
          op.id,
        ]);
      }
    }
  });
}

export async function removeOutboxOp(id: string): Promise<void> {
  const db = await getDb();
  await db.runAsync("DELETE FROM outbox WHERE id = ?", [id]);
}

export async function clearOutbox(): Promise<void> {
  const db = await getDb();
  await db.runAsync("DELETE FROM outbox");
}

export type BookAndOutboxTx = {
  books: {
    get: (isbn: string) => Promise<LocalBook | undefined>;
    getAll: () => Promise<LocalBook[]>;
    put: (book: LocalBook) => Promise<void>;
    delete: (isbn: string) => Promise<void>;
  };
  outbox: {
    get: (id: string) => Promise<OutboxOp | undefined>;
    getAll: () => Promise<OutboxOp[]>;
    put: (op: OutboxOp) => Promise<void>;
    delete: (id: string) => Promise<void>;
  };
  nextCreatedAt: (currentOps: OutboxOp[]) => number;
};

export async function commitBookAndOutbox<T>(
  fn: (tx: BookAndOutboxTx) => Promise<T>
): Promise<T> {
  return withSerializedTransaction(async (db) => {
    const booksCache = new Map<string, LocalBook>();
    const outboxCache = new Map<string, OutboxOp>();

    async function loadBooks(): Promise<LocalBook[]> {
      if (booksCache.size === 0) {
        const rows = await db.getAllAsync<{ isbn: string; data: string }>(
          "SELECT isbn, data FROM books"
        );
        for (const row of rows) {
          booksCache.set(row.isbn, parseBook(row));
        }
      }
      return [...booksCache.values()];
    }

    async function loadOutbox(): Promise<OutboxOp[]> {
      if (outboxCache.size === 0) {
        const ops = await readOutboxOrdered(db);
        for (const op of ops) outboxCache.set(op.id, op);
      }
      return [...outboxCache.values()].sort(
        (a, b) => a.createdAt - b.createdAt
      );
    }

    const tx: BookAndOutboxTx = {
      books: {
        get: async (isbn) => {
          if (booksCache.has(isbn)) return booksCache.get(isbn);
          const row = await db.getFirstAsync<{ data: string }>(
            "SELECT data FROM books WHERE isbn = ?",
            [isbn]
          );
          if (!row) return undefined;
          const book = parseBook(row);
          booksCache.set(isbn, book);
          return book;
        },
        getAll: async () => {
          await loadBooks();
          return [...booksCache.values()];
        },
        put: async (book) => {
          if (!book.ISBN) return;
          booksCache.set(book.ISBN, book);
          await db.runAsync(
            "INSERT OR REPLACE INTO books (isbn, data) VALUES (?, ?)",
            [book.ISBN, JSON.stringify(book)]
          );
        },
        delete: async (isbn) => {
          booksCache.delete(isbn);
          await db.runAsync("DELETE FROM books WHERE isbn = ?", [isbn]);
        },
      },
      outbox: {
        get: async (id) => {
          if (outboxCache.has(id)) return outboxCache.get(id);
          const row = await db.getFirstAsync<{ data: string }>(
            "SELECT data FROM outbox WHERE id = ?",
            [id]
          );
          if (!row) return undefined;
          const op = parseOutbox(row);
          outboxCache.set(id, op);
          return op;
        },
        getAll: loadOutbox,
        put: async (op) => {
          outboxCache.set(op.id, op);
          await db.runAsync(
            "INSERT OR REPLACE INTO outbox (id, created_at, data) VALUES (?, ?, ?)",
            [op.id, op.createdAt, JSON.stringify(op)]
          );
        },
        delete: async (id) => {
          outboxCache.delete(id);
          await db.runAsync("DELETE FROM outbox WHERE id = ?", [id]);
        },
      },
      nextCreatedAt: (currentOps) => {
        const maxCreated = currentOps.reduce(
          (max, op) => (op.createdAt > max ? op.createdAt : max),
          0
        );
        return Math.max(Date.now(), maxCreated + 1);
      },
    };

    return fn(tx);
  });
}

export async function replaceOutboxOrder(ids: string[]): Promise<void> {
  await withSerializedTransaction(async (db) => {
    const current = await readOutboxOrdered(db);
    const byId = new Map(current.map((op) => [op.id, op]));
    const byIsbnQueue = new Map<string, OutboxOp[]>();

    for (const op of current) {
      const list = byIsbnQueue.get(op.isbn) ?? [];
      list.push(op);
      byIsbnQueue.set(op.isbn, list);
    }

    const slotIsbns: string[] = [];
    for (const id of ids) {
      const op = byId.get(id);
      if (!op) continue;
      slotIsbns.push(op.isbn);
      byId.delete(id);
    }
    for (const leftover of byId.values()) {
      slotIsbns.push(leftover.isbn);
    }

    const next: OutboxOp[] = [];
    for (const isbn of slotIsbns) {
      const queue = byIsbnQueue.get(isbn);
      const op = queue?.shift();
      if (op) next.push(op);
    }

    const start = Math.max(1, Date.now() - next.length);
    for (let i = 0; i < next.length; i++) {
      const op = next[i];
      const updated: OutboxOp = {
        ...op,
        queuedAt: op.queuedAt ?? op.createdAt,
        createdAt: start + i,
      };
      await db.runAsync(
        "UPDATE outbox SET created_at = ?, data = ? WHERE id = ?",
        [updated.createdAt, JSON.stringify(updated), op.id]
      );
    }
  });
}

export async function isbnHasOtherOps(isbn: string, exceptId: string): Promise<boolean> {
  const ops = await getOutbox();
  return ops.some((op) => op.isbn === isbn && op.id !== exceptId);
}

export async function pendingIsbnSet(): Promise<Set<string>> {
  const ops = await getOutbox();
  return new Set(ops.map((op) => op.isbn));
}

export async function getMeta(key: string): Promise<string | undefined> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM meta WHERE key = ?",
    [key]
  );
  return row?.value;
}

export async function setMeta(key: string, value: string): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    "INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)",
    [key, value]
  );
}

export async function getLastSyncedAt(): Promise<number | undefined> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM meta WHERE key = ?",
    ["lastSyncedAt"]
  );
  if (!row) return undefined;
  const n = Number(row.value);
  return Number.isFinite(n) ? n : undefined;
}

export async function setLastSyncedAt(value: number): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    "INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)",
    ["lastSyncedAt", String(value)]
  );
}