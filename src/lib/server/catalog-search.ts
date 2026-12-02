import { filterRawGenres, mapRawGenresToCurated } from "@/lib/genres";
import { cleanIsbnString, isCompleteIsbn, normalizeToIsbn13 } from "@/lib/isbn";
import type {
  CatalogProviderId,
  CatalogSearchCandidate,
  CatalogSearchResponse,
  GoogleBooksResponse,
  GoogleBooksVolumeInfo,
  MissingCatalogField,
} from "@/types/books";
import { HttpError } from "./http-error";

const SEARCH_TIMEOUT_MS = 5_000;
const ENRICH_TIMEOUT_MS = 4_500;
const DEFAULT_LIMIT = 12;
const MAX_LIMIT = 20;

const CATALOG_HEADERS = {
  Accept: "application/json",
  "User-Agent": "Maktaba/1.0 (https://github.com/solomon-njogo/maktaba)",
};

export interface ProviderCandidate {
  source: CatalogProviderId;
  providerId?: string;
  title: string;
  authors: string[];
  isbn13?: string;
  isbn10?: string;
  description?: string;
  rawGenres: string[];
  coverUrl?: string;
  publishYear?: string;
  publisher?: string;
  openLibraryWorkKey?: string;
}

export interface CatalogProviderAdapter {
  readonly id: CatalogProviderId;
  readonly alwaysOn: boolean;
  isEnabled(): boolean;
  search(query: string, limit: number): Promise<ProviderCandidate[]>;
}

const DESCRIPTION_PRIORITY: CatalogProviderId[] = [
  "google-books",
  "hardcover",
  "isbndb",
  "big-book",
  "open-library",
];

const GENRE_PRIORITY: CatalogProviderId[] = [
  "google-books",
  "hardcover",
  "isbndb",
  "open-library",
  "big-book",
];

const COVER_PRIORITY: CatalogProviderId[] = [
  "hardcover",
  "google-books",
  "isbndb",
  "big-book",
  "open-library",
];

const ISBN_PRIORITY: CatalogProviderId[] = [
  "isbndb",
  "open-library",
  "google-books",
  "hardcover",
  "big-book",
];

function toHttpsUrl(value: string): string {
  return value.replace(/^http:\/\//i, "https://");
}

/** Detect a complete ISBN-10/13 in free-text catalog search input. */
export function catalogIsbnFromQuery(raw: string): string | null {
  const cleaned = cleanIsbnString(raw.trim());
  return isCompleteIsbn(cleaned) ? cleaned : null;
}

function cleanDescription(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const text = raw
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
  return text || undefined;
}

function extractYear(raw?: string | number): string | undefined {
  if (typeof raw === "number" && Number.isFinite(raw)) return String(raw);
  if (typeof raw !== "string") return undefined;
  const match = raw.match(/\b(1[0-9]{3}|20[0-9]{2})\b/);
  return match?.[1];
}

function googleBooksCover(info: GoogleBooksVolumeInfo): string | undefined {
  const links = info.imageLinks;
  if (!links) return undefined;
  const url =
    links.extraLarge ??
    links.large ??
    links.medium ??
    links.small ??
    links.thumbnail ??
    links.smallThumbnail;
  return url ? toHttpsUrl(url) : undefined;
}

function extractGoogleIsbns(info: GoogleBooksVolumeInfo): {
  isbn13?: string;
  isbn10?: string;
} {
  let isbn13: string | undefined;
  let isbn10: string | undefined;
  for (const id of info.industryIdentifiers ?? []) {
    const cleaned = cleanIsbnString(id.identifier ?? "");
    if (!isCompleteIsbn(cleaned)) continue;
    if (cleaned.length === 13 && !isbn13) isbn13 = cleaned;
    if (cleaned.length === 10 && !isbn10) isbn10 = cleaned;
  }
  if (!isbn13 && isbn10) {
    isbn13 = normalizeToIsbn13(isbn10) ?? undefined;
  }
  return { isbn13, isbn10 };
}

function pickBestIsbnsFromList(rawList?: string[]): {
  isbn13?: string;
  isbn10?: string;
} {
  let isbn13: string | undefined;
  let isbn10: string | undefined;
  for (const raw of rawList ?? []) {
    const cleaned = cleanIsbnString(raw);
    if (!isCompleteIsbn(cleaned)) continue;
    if (cleaned.length === 13 && !isbn13) isbn13 = cleaned;
    if (cleaned.length === 10 && !isbn10) isbn10 = cleaned;
    if (isbn13 && isbn10) break;
  }
  if (!isbn13 && isbn10) {
    isbn13 = normalizeToIsbn13(isbn10) ?? undefined;
  }
  return { isbn13, isbn10 };
}

async function fetchJsonSafe(
  url: string,
  source: string,
  init: RequestInit = {},
  timeoutMs = SEARCH_TIMEOUT_MS
): Promise<unknown | null> {
  try {
    const response = await fetch(url, {
      ...init,
      headers: {
        ...CATALOG_HEADERS,
        ...init.headers,
      },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) {
      console.warn(`${source} responded with status ${response.status}`);
      return null;
    }
    return await response.json();
  } catch (error: unknown) {
    console.warn(
      `${source} request failed${error instanceof Error ? `: ${error.message}` : ""}`
    );
    return null;
  }
}

export const googleBooksAdapter: CatalogProviderAdapter = {
  id: "google-books",
  alwaysOn: true,
  isEnabled: () => true,
  async search(query: string, limit: number): Promise<ProviderCandidate[]> {
    const isbn = catalogIsbnFromQuery(query);
    const params = new URLSearchParams({
      q: isbn ? `isbn:${isbn}` : query,
      maxResults: String(Math.min(limit, 20)),
      printType: "books",
    });
    const apiKey = process.env.GOOGLE_BOOKS_API_KEY?.trim();
    if (apiKey) {
      params.set("key", apiKey);
    }
    const url = `https://www.googleapis.com/books/v1/volumes?${params.toString()}`;
    const data = (await fetchJsonSafe(
      url,
      "Google Books"
    )) as GoogleBooksResponse | null;
    if (!data?.items?.length) return [];

    const out: ProviderCandidate[] = [];
    for (const item of data.items) {
      const info = item.volumeInfo;
      const title = info?.title?.trim();
      if (!title || !info) continue;
      const { isbn13, isbn10 } = extractGoogleIsbns(info);
      out.push({
        source: "google-books",
        providerId: item.id,
        title,
        authors: (info.authors ?? []).map((a) => a.trim()).filter(Boolean),
        isbn13,
        isbn10,
        description: cleanDescription(info.description),
        rawGenres: filterRawGenres(info.categories ?? []),
        coverUrl: googleBooksCover(info),
        publishYear: extractYear(info.publishedDate),
        publisher: info.publisher?.trim() || undefined,
      });
    }
    return out;
  },
};

type OpenLibrarySearchDoc = {
  key?: string;
  title?: string;
  author_name?: string[];
  isbn?: string[];
  cover_i?: number;
  subject?: string[];
  first_publish_year?: number;
  publisher?: string[];
};

type OpenLibrarySearchResponse = {
  docs?: OpenLibrarySearchDoc[];
};

export const openLibraryAdapter: CatalogProviderAdapter = {
  id: "open-library",
  alwaysOn: true,
  isEnabled: () => true,
  async search(query: string, limit: number): Promise<ProviderCandidate[]> {
    const isbn = catalogIsbnFromQuery(query);
    const params = new URLSearchParams({
      limit: String(Math.min(limit, 20)),
      fields:
        "key,title,author_name,isbn,cover_i,subject,first_publish_year,publisher",
    });
    if (isbn) {
      params.set("isbn", isbn);
    } else {
      params.set("q", query);
    }
    const url = `https://openlibrary.org/search.json?${params.toString()}`;
    const data = (await fetchJsonSafe(
      url,
      "Open Library"
    )) as OpenLibrarySearchResponse | null;
    if (!data?.docs?.length) return [];

    const out: ProviderCandidate[] = [];
    for (const doc of data.docs) {
      const title = doc.title?.trim();
      if (!title) continue;
      const { isbn13, isbn10 } = pickBestIsbnsFromList(doc.isbn);
      const coverUrl =
        typeof doc.cover_i === "number"
          ? `https://covers.openlibrary.org/b/id/${doc.cover_i}-L.jpg`
          : isbn13
            ? `https://covers.openlibrary.org/b/isbn/${isbn13}-L.jpg`
            : undefined;
      out.push({
        source: "open-library",
        providerId: doc.key,
        title,
        authors: (doc.author_name ?? []).map((a) => a.trim()).filter(Boolean),
        isbn13,
        isbn10,
        rawGenres: filterRawGenres((doc.subject ?? []).slice(0, 12)),
        coverUrl,
        publishYear: extractYear(doc.first_publish_year),
        publisher: doc.publisher?.[0]?.trim() || undefined,
        openLibraryWorkKey: doc.key?.startsWith("/works/") ? doc.key : undefined,
      });
    }
    return out;
  },
};

export const hardcoverAdapter: CatalogProviderAdapter = {
  id: "hardcover",
  alwaysOn: false,
  isEnabled: () => Boolean(process.env.HARDCOVER_API_KEY?.trim()),
  async search(query: string, limit: number): Promise<ProviderCandidate[]> {
    const token = process.env.HARDCOVER_API_KEY?.trim();
    if (!token) return [];
    const isbn = catalogIsbnFromQuery(query);
    const gql = {
      query: `query SearchBooks($q: String!, $perPage: Int!) {
        search(query: $q, query_type: "Book", per_page: $perPage, page: 1) {
          results
        }
      }`,
      variables: { q: isbn ?? query, perPage: Math.min(limit, 12) },
    };
    const data = (await fetchJsonSafe(
      "https://api.hardcover.app/v1/graphql",
      "Hardcover",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: token.startsWith("Bearer ") ? token : `Bearer ${token}`,
        },
        body: JSON.stringify(gql),
      }
    )) as {
      data?: {
        search?: {
          results?: {
            hits?: Array<{
              document?: {
                id?: string | number;
                title?: string;
                author_names?: string[];
                description?: string;
                genres?: string[];
                isbns?: string[];
                image?: { url?: string };
                release_year?: number;
              };
            }>;
          };
        };
      };
    } | null;

    const hits = data?.data?.search?.results?.hits ?? [];
    const out: ProviderCandidate[] = [];
    for (const hit of hits) {
      const doc = hit.document;
      const title = doc?.title?.trim();
      if (!title || !doc) continue;
      const { isbn13, isbn10 } = pickBestIsbnsFromList(doc.isbns);
      out.push({
        source: "hardcover",
        providerId: doc.id !== undefined ? String(doc.id) : undefined,
        title,
        authors: (doc.author_names ?? []).map((a) => a.trim()).filter(Boolean),
        isbn13,
        isbn10,
        description: cleanDescription(doc.description),
        rawGenres: filterRawGenres(doc.genres ?? []),
        coverUrl: doc.image?.url ? toHttpsUrl(doc.image.url) : undefined,
        publishYear: extractYear(doc.release_year),
      });
    }
    return out;
  },
};

export const isbnDbAdapter: CatalogProviderAdapter = {
  id: "isbndb",
  alwaysOn: false,
  isEnabled: () => Boolean(process.env.ISBNDB_API_KEY?.trim()),
  async search(query: string, limit: number): Promise<ProviderCandidate[]> {
    const apiKey = process.env.ISBNDB_API_KEY?.trim();
    if (!apiKey) return [];
    const isbn = catalogIsbnFromQuery(query);
    const term = isbn ?? query.trim();
    const url = `https://api2.isbndb.com/books/${encodeURIComponent(term)}?pageSize=${Math.min(limit, 15)}`;
    const data = (await fetchJsonSafe(url, "ISBNdb", {
      headers: { Authorization: apiKey },
    })) as {
      books?: Array<{
        title?: string;
        authors?: string[];
        isbn13?: string;
        isbn?: string;
        synopsis?: string;
        overview?: string;
        subjects?: string[];
        image?: string;
        date_published?: string;
        publisher?: string;
      }>;
    } | null;

    const out: ProviderCandidate[] = [];
    for (const item of data?.books ?? []) {
      const title = item.title?.trim();
      if (!title) continue;
      const { isbn13, isbn10 } = pickBestIsbnsFromList(
        [item.isbn13, item.isbn].filter(Boolean) as string[]
      );
      out.push({
        source: "isbndb",
        providerId: isbn13 ?? isbn10,
        title,
        authors: (item.authors ?? []).map((a) => a.trim()).filter(Boolean),
        isbn13,
        isbn10,
        description: cleanDescription(item.synopsis ?? item.overview),
        rawGenres: filterRawGenres(item.subjects ?? []),
        coverUrl: item.image ? toHttpsUrl(item.image) : undefined,
        publishYear: extractYear(item.date_published),
        publisher: item.publisher?.trim() || undefined,
      });
    }
    return out;
  },
};

export const bigBookAdapter: CatalogProviderAdapter = {
  id: "big-book",
  alwaysOn: false,
  isEnabled: () => Boolean(process.env.BIG_BOOK_API_KEY?.trim()),
  async search(query: string, limit: number): Promise<ProviderCandidate[]> {
    const apiKey = process.env.BIG_BOOK_API_KEY?.trim();
    if (!apiKey) return [];
    const isbn = catalogIsbnFromQuery(query);
    const params = new URLSearchParams({
      query: isbn ?? query,
      number: String(Math.min(limit, 12)),
    });
    const url = `https://api.bigbookapi.com/search-books?${params.toString()}`;
    const data = (await fetchJsonSafe(url, "Big Book API", {
      headers: { "x-api-key": apiKey },
    })) as {
      books?: Array<
        Array<{
          id?: number;
          title?: string;
          image?: string;
          authors?: Array<{ name?: string }>;
        }>
      >;
    } | null;

    const out: ProviderCandidate[] = [];
    for (const group of data?.books ?? []) {
      const item = group?.[0];
      const title = item?.title?.trim();
      if (!title || !item) continue;
      out.push({
        source: "big-book",
        providerId: item.id !== undefined ? String(item.id) : undefined,
        title,
        authors: (item.authors ?? [])
          .map((a) => a.name?.trim() ?? "")
          .filter(Boolean),
        rawGenres: [],
        coverUrl: item.image ? toHttpsUrl(item.image) : undefined,
      });
    }
    return out;
  },
};

const ALL_ADAPTERS: CatalogProviderAdapter[] = [
  googleBooksAdapter,
  openLibraryAdapter,
  hardcoverAdapter,
  isbnDbAdapter,
  bigBookAdapter,
];

function normalizeTitleForMatch(title: string): string {
  return title
    .toLowerCase()
    .split(":")[0]
    .replace(/\([^)]*\)/g, " ")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeAuthorLastName(authors: string[]): string {
  const first = authors[0]?.trim().toLowerCase() ?? "";
  if (!first) return "";
  const parts = first.replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter(Boolean);
  return parts[parts.length - 1] ?? "";
}

function titleAuthorKey(title: string, authors: string[]): string | null {
  const normTitle = normalizeTitleForMatch(title);
  const lastAuthor = normalizeAuthorLastName(authors);
  if (!normTitle || !lastAuthor) return null;
  return `${normTitle}::${lastAuthor}`;
}

function pickByPriority<T>(
  items: ProviderCandidate[],
  priority: CatalogProviderId[],
  getter: (item: ProviderCandidate) => T | undefined
): T | undefined {
  for (const source of priority) {
    for (const item of items) {
      if (item.source !== source) continue;
      const value = getter(item);
      if (value !== undefined) return value;
    }
  }
  for (const item of items) {
    const value = getter(item);
    if (value !== undefined) return value;
  }
  return undefined;
}

function computeMissingFields(candidate: {
  description?: string;
  coverUrl?: string;
  isbn?: string;
}): MissingCatalogField[] {
  const missing: MissingCatalogField[] = [];
  if (!candidate.description) missing.push("description");
  if (!candidate.coverUrl) missing.push("cover");
  if (!candidate.isbn) missing.push("isbn");
  return missing;
}

/**
 * Deduplicate and field-merge candidates across providers.
 * - Primary merge key: normalized ISBN-13 (with ISBN-10 converted to ISBN-13)
 * - Fallback merge key: normalized base title + first author's last name
 */
export function mergeProviderCandidates(
  candidates: ProviderCandidate[],
  limit = DEFAULT_LIMIT
): CatalogSearchCandidate[] {
  const groups: ProviderCandidate[][] = [];
  const byIsbn13 = new Map<string, number>();
  const byTitleAuthor = new Map<string, number>();

  for (const item of candidates) {
    const isbn13 =
      item.isbn13 ?? (item.isbn10 ? normalizeToIsbn13(item.isbn10) ?? undefined : undefined);
    const taKey = titleAuthorKey(item.title, item.authors);

    let groupIndex: number | undefined;
    if (isbn13 && byIsbn13.has(isbn13)) {
      groupIndex = byIsbn13.get(isbn13);
    } else if (taKey && byTitleAuthor.has(taKey)) {
      groupIndex = byTitleAuthor.get(taKey);
    }

    if (groupIndex === undefined) {
      groupIndex = groups.length;
      groups.push([item]);
    } else {
      groups[groupIndex].push(item);
    }

    if (isbn13 && !byIsbn13.has(isbn13)) byIsbn13.set(isbn13, groupIndex);
    if (taKey && !byTitleAuthor.has(taKey)) byTitleAuthor.set(taKey, groupIndex);
  }

  const merged: CatalogSearchCandidate[] = groups.map((group, idx) => {
    const sources: CatalogProviderId[] = [];
    for (const item of group) {
      if (!sources.includes(item.source)) sources.push(item.source);
    }

    const title =
      pickByPriority(group, DESCRIPTION_PRIORITY, (i) => i.title) ??
      group[0].title;
    const authors =
      pickByPriority(group, DESCRIPTION_PRIORITY, (i) =>
        i.authors.length > 0 ? i.authors : undefined
      ) ?? [];
    const isbn13 = pickByPriority(group, ISBN_PRIORITY, (i) => i.isbn13);
    const isbn10 = pickByPriority(group, ISBN_PRIORITY, (i) => i.isbn10);
    const isbn = isbn13 ?? isbn10;
    const description = pickByPriority(
      group,
      DESCRIPTION_PRIORITY,
      (i) => i.description
    );
    const coverUrl = pickByPriority(group, COVER_PRIORITY, (i) => i.coverUrl);
    const publishYear = pickByPriority(
      group,
      DESCRIPTION_PRIORITY,
      (i) => i.publishYear
    );
    const publisher = pickByPriority(
      group,
      DESCRIPTION_PRIORITY,
      (i) => i.publisher
    );
    const openLibraryWorkKey = group.find((i) => i.openLibraryWorkKey)
      ?.openLibraryWorkKey;

    // Collect raw genres in provider priority order so BISAC categories rank ahead of OL subjects.
    const orderedRawGenres: string[] = [];
    for (const source of GENRE_PRIORITY) {
      for (const item of group) {
        if (item.source === source && item.rawGenres.length > 0) {
          orderedRawGenres.push(...item.rawGenres);
        }
      }
    }
    const rawGenres = filterRawGenres(orderedRawGenres);
    const genre = mapRawGenresToCurated(rawGenres);

    const stableId =
      isbn13 ??
      isbn10 ??
      group[0].providerId ??
      `candidate-${idx}-${normalizeTitleForMatch(title)}`;

    return {
      id: stableId,
      title,
      authors,
      author: authors.join(", "),
      isbn13,
      isbn10,
      isbn,
      description,
      rawGenres,
      genre,
      coverUrl,
      publishYear,
      publisher,
      sources,
      openLibraryWorkKey,
      missingFields: computeMissingFields({ description, coverUrl, isbn }),
    };
  });

  // Prefer richer, multi-source hits with print ISBNs while preserving search relevance order.
  return merged.slice(0, Math.min(Math.max(limit, 1), MAX_LIMIT));
}

export async function searchGlobalCatalog(
  rawQuery: string,
  rawLimit?: number,
  adapters: CatalogProviderAdapter[] = ALL_ADAPTERS
): Promise<CatalogSearchResponse> {
  const query = rawQuery.trim();
  if (query.length < 2) {
    throw new HttpError(400, "Enter at least 2 characters to search.");
  }

  const isbn = catalogIsbnFromQuery(query);
  const providerQuery = isbn ?? query;

  const limit = Math.min(
    Math.max(rawLimit && Number.isFinite(rawLimit) ? Math.floor(rawLimit) : DEFAULT_LIMIT, 1),
    MAX_LIMIT
  );

  const activeAdapters = adapters.filter((adapter) => adapter.isEnabled());
  const settled = await Promise.allSettled(
    activeAdapters.map((adapter) => adapter.search(providerQuery, limit))
  );

  const allCandidates: ProviderCandidate[] = [];
  const providersUsed: CatalogProviderId[] = [];
  for (let i = 0; i < settled.length; i += 1) {
    const result = settled[i];
    if (result.status === "fulfilled" && result.value.length > 0) {
      providersUsed.push(activeAdapters[i].id);
      allCandidates.push(...result.value);
    }
  }

  return {
    query,
    results: mergeProviderCandidates(allCandidates, limit),
    providersUsed,
  };
}

type OpenLibraryWorkResponse = {
  description?: string | { value?: string };
  subjects?: string[];
  covers?: number[];
};

async function fetchOpenLibraryWorkEnrichment(
  workKey: string
): Promise<{ description?: string; rawGenres?: string[]; coverUrl?: string } | null> {
  if (!/^\/works\/OL[0-9]+W$/.test(workKey)) return null;
  const url = `https://openlibrary.org${workKey}.json`;
  const data = (await fetchJsonSafe(
    url,
    "Open Library Works",
    {},
    ENRICH_TIMEOUT_MS
  )) as OpenLibraryWorkResponse | null;
  if (!data) return null;

  const rawDesc =
    typeof data.description === "string"
      ? data.description
      : typeof data.description?.value === "string"
        ? data.description.value
        : undefined;
  const coverId = data.covers?.find((id) => typeof id === "number" && id > 0);
  return {
    description: cleanDescription(rawDesc),
    rawGenres: filterRawGenres((data.subjects ?? []).slice(0, 12)),
    coverUrl: coverId
      ? `https://covers.openlibrary.org/b/id/${coverId}-L.jpg`
      : undefined,
  };
}

async function fetchGoogleByIsbnEnrichment(
  isbn: string
): Promise<ProviderCandidate | null> {
  const params = new URLSearchParams({ q: `isbn:${isbn}` });
  const apiKey = process.env.GOOGLE_BOOKS_API_KEY?.trim();
  if (apiKey) params.set("key", apiKey);
  const url = `https://www.googleapis.com/books/v1/volumes?${params.toString()}`;
  const data = (await fetchJsonSafe(
    url,
    "Google Books Enrich",
    {},
    ENRICH_TIMEOUT_MS
  )) as GoogleBooksResponse | null;
  const info = data?.items?.find((i) => i.volumeInfo?.title)?.volumeInfo;
  if (!info?.title) return null;
  const { isbn13, isbn10 } = extractGoogleIsbns(info);
  return {
    source: "google-books",
    title: info.title.trim(),
    authors: (info.authors ?? []).map((a) => a.trim()).filter(Boolean),
    isbn13,
    isbn10,
    description: cleanDescription(info.description),
    rawGenres: filterRawGenres(info.categories ?? []),
    coverUrl: googleBooksCover(info),
    publishYear: extractYear(info.publishedDate),
    publisher: info.publisher?.trim() || undefined,
  };
}

/**
 * Stage-2 targeted enrichment called when the user selects a search result
 * that is missing description, cover, or ISBN.
 */
export async function enrichCatalogCandidate(
  candidate: CatalogSearchCandidate
): Promise<CatalogSearchCandidate> {
  const needsDescription = !candidate.description;
  const needsCover = !candidate.coverUrl;
  const needsGenre = !candidate.genre;
  if (!needsDescription && !needsCover && !needsGenre) {
    return {
      ...candidate,
      missingFields: computeMissingFields(candidate),
    };
  }

  let description = candidate.description;
  let coverUrl = candidate.coverUrl;
  let rawGenres = [...candidate.rawGenres];
  let genre = candidate.genre;
  const sources = [...candidate.sources];

  const isbn = candidate.isbn13 ?? candidate.isbn10 ?? candidate.isbn;
  const tasks: Promise<void>[] = [];

  if (isbn && (needsDescription || needsCover || needsGenre)) {
    tasks.push(
      fetchGoogleByIsbnEnrichment(isbn).then((enriched) => {
        if (!enriched) return;
        if (!sources.includes("google-books")) sources.push("google-books");
        if (!description && enriched.description) {
          description = enriched.description;
        }
        if (!coverUrl && enriched.coverUrl) {
          coverUrl = enriched.coverUrl;
        }
        if (enriched.rawGenres.length > 0) {
          rawGenres = filterRawGenres([...enriched.rawGenres, ...rawGenres]);
        }
      })
    );
  }

  if (candidate.openLibraryWorkKey && (needsDescription || needsCover || needsGenre)) {
    tasks.push(
      fetchOpenLibraryWorkEnrichment(candidate.openLibraryWorkKey).then(
        (work) => {
          if (!work) return;
          if (!sources.includes("open-library")) sources.push("open-library");
          if (!description && work.description) {
            description = work.description;
          }
          if (!coverUrl && work.coverUrl) {
            coverUrl = work.coverUrl;
          }
          if (work.rawGenres && work.rawGenres.length > 0) {
            rawGenres = filterRawGenres([...rawGenres, ...work.rawGenres]);
          }
        }
      )
    );
  }

  await Promise.allSettled(tasks);

  if (!genre && rawGenres.length > 0) {
    genre = mapRawGenresToCurated(rawGenres);
  }

  if (!coverUrl && isbn) {
    coverUrl = `https://covers.openlibrary.org/b/isbn/${isbn}-L.jpg`;
  }

  return {
    ...candidate,
    description,
    coverUrl,
    rawGenres,
    genre,
    sources,
    missingFields: computeMissingFields({
      description,
      coverUrl,
      isbn: candidate.isbn,
    }),
  };
}
