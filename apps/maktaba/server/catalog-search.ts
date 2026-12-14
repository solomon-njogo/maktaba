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
  averageRating?: number;
  ratingsCount?: number;
  readingLogCount?: number;
  editionCount?: number;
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

export function cleanDescription(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const text = raw
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    // Strip Open Library reference-style link definitions like `[1]: https://...`
    .replace(/^\s*\[\d+\]:\s*\S+.*$/gm, "")
    // Convert markdown links `[label](url)` and `[label][1]` to plain text `label`
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/\[([^\]]+)\]\[\d+\]/g, "$1")
    // Strip markdown bold/italic wrappers and horizontal rules
    .replace(/^\s*[-_*]{3,}\s*$/gm, "")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/__([^_]+)__/g, "$1")
    .replace(/(^|\s)\*([^*\n]+)\*(?=\s|[.,!?;:]|$)/g, "$1$2")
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

export async function fetchJsonSafe(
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
        averageRating:
          typeof info.averageRating === "number" && Number.isFinite(info.averageRating)
            ? info.averageRating
            : undefined,
        ratingsCount:
          typeof info.ratingsCount === "number" && Number.isFinite(info.ratingsCount)
            ? info.ratingsCount
            : undefined,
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
  ratings_average?: number;
  ratings_count?: number;
  readinglog_count?: number;
  want_to_read_count?: number;
  edition_count?: number;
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
        "key,title,author_name,isbn,cover_i,subject,first_publish_year,publisher,ratings_average,ratings_count,readinglog_count,edition_count",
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
        averageRating:
          typeof doc.ratings_average === "number" &&
          Number.isFinite(doc.ratings_average)
            ? doc.ratings_average
            : undefined,
        ratingsCount:
          typeof doc.ratings_count === "number" &&
          Number.isFinite(doc.ratings_count)
            ? doc.ratings_count
            : undefined,
        readingLogCount:
          typeof doc.readinglog_count === "number" &&
          Number.isFinite(doc.readinglog_count)
            ? doc.readinglog_count
            : undefined,
        editionCount:
          typeof doc.edition_count === "number" &&
          Number.isFinite(doc.edition_count)
            ? doc.edition_count
            : undefined,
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
                rating?: number;
                ratings_count?: number;
                users_count?: number;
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
        averageRating:
          typeof doc.rating === "number" && Number.isFinite(doc.rating)
            ? doc.rating
            : undefined,
        ratingsCount:
          typeof doc.ratings_count === "number" &&
          Number.isFinite(doc.ratings_count)
            ? doc.ratings_count
            : undefined,
        readingLogCount:
          typeof doc.users_count === "number" && Number.isFinite(doc.users_count)
            ? doc.users_count
            : undefined,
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

export function normalizeTitleForMatch(title: string): string {
  return title
    .toLowerCase()
    .split(":")[0]
    .replace(/\([^)]*\)/g, " ")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function normalizeAuthorLastName(authors: string[]): string {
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

    // Merge popularity signals across providers:
    // - Use weighted average rating when multiple providers report ratings
    // - Keep the strongest reading log and edition counts
    let ratingWeightedSum = 0;
    let totalRatingsCount = 0;
    let fallbackRating: number | undefined;
    let maxReadingLogCount: number | undefined;
    let maxEditionCount: number | undefined;

    for (const item of group) {
      if (
        typeof item.averageRating === "number" &&
        Number.isFinite(item.averageRating) &&
        item.averageRating > 0
      ) {
        const count =
          typeof item.ratingsCount === "number" &&
          Number.isFinite(item.ratingsCount) &&
          item.ratingsCount > 0
            ? item.ratingsCount
            : 0;
        if (count > 0) {
          ratingWeightedSum += item.averageRating * count;
          totalRatingsCount += count;
        } else if (fallbackRating === undefined) {
          fallbackRating = item.averageRating;
        }
      }
      if (
        typeof item.readingLogCount === "number" &&
        Number.isFinite(item.readingLogCount) &&
        item.readingLogCount > 0
      ) {
        maxReadingLogCount = Math.max(
          maxReadingLogCount ?? 0,
          item.readingLogCount
        );
      }
      if (
        typeof item.editionCount === "number" &&
        Number.isFinite(item.editionCount) &&
        item.editionCount > 0
      ) {
        maxEditionCount = Math.max(maxEditionCount ?? 0, item.editionCount);
      }
    }

    const averageRating =
      totalRatingsCount > 0
        ? Math.round((ratingWeightedSum / totalRatingsCount) * 100) / 100
        : fallbackRating !== undefined
          ? Math.round(fallbackRating * 100) / 100
          : undefined;
    const ratingsCount = totalRatingsCount > 0 ? totalRatingsCount : undefined;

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
      averageRating,
      ratingsCount,
      readingLogCount: maxReadingLogCount,
      editionCount: maxEditionCount,
    };
  });

  // Prefer richer, multi-source hits with print ISBNs while preserving search relevance order.
  return merged.slice(0, Math.max(limit, 1));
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

type OpenLibraryEditionResponse = {
  description?: string | { value?: string };
  works?: Array<{ key?: string }>;
  covers?: number[];
  isbn_13?: string[];
  isbn_10?: string[];
};

async function fetchOpenLibraryByIsbnEnrichment(isbn: string): Promise<{
  description?: string;
  rawGenres?: string[];
  coverUrl?: string;
  workKey?: string;
} | null> {
  const cleaned = cleanIsbnString(isbn);
  if (!isCompleteIsbn(cleaned)) return null;
  const url = `https://openlibrary.org/isbn/${encodeURIComponent(cleaned)}.json`;
  const edition = (await fetchJsonSafe(
    url,
    "Open Library Edition",
    {},
    ENRICH_TIMEOUT_MS
  )) as OpenLibraryEditionResponse | null;
  if (!edition) return null;

  const editionRawDesc =
    typeof edition.description === "string"
      ? edition.description
      : typeof edition.description?.value === "string"
        ? edition.description.value
        : undefined;
  const editionDesc = cleanDescription(editionRawDesc);
  const workKey = edition.works?.find((w) =>
    Boolean(w.key && /^\/works\/OL[0-9]+W$/.test(w.key))
  )?.key;

  const coverId = edition.covers?.find((id) => typeof id === "number" && id > 0);
  const editionCover = coverId
    ? `https://covers.openlibrary.org/b/id/${coverId}-L.jpg`
    : undefined;

  if (workKey) {
    const work = await fetchOpenLibraryWorkEnrichment(workKey);
    return {
      description: work?.description ?? editionDesc,
      rawGenres: work?.rawGenres,
      coverUrl: editionCover ?? work?.coverUrl,
      workKey,
    };
  }

  return {
    description: editionDesc,
    coverUrl: editionCover,
  };
}

async function fetchOpenLibraryByTitleAuthorEnrichment(
  title: string,
  author?: string
): Promise<{
  description?: string;
  rawGenres?: string[];
  coverUrl?: string;
  isbn13?: string;
  isbn10?: string;
  workKey?: string;
} | null> {
  const baseTitle = title.split(":")[0]?.trim();
  if (!baseTitle) return null;
  const params = new URLSearchParams({
    title: baseTitle,
    limit: "3",
    fields: "key,title,author_name,isbn,cover_i,subject",
  });
  if (author?.trim()) {
    params.set("author", author.trim());
  }
  const url = `https://openlibrary.org/search.json?${params.toString()}`;
  const data = (await fetchJsonSafe(
    url,
    "Open Library Title Enrich",
    {},
    ENRICH_TIMEOUT_MS
  )) as OpenLibrarySearchResponse | null;
  const targetTitle = normalizeTitleForMatch(title);
  const targetAuthor = author ? normalizeAuthorLastName([author]) : "";

  const bestDoc = (data?.docs ?? []).find((doc) => {
    if (!doc.title || !doc.key?.startsWith("/works/")) return false;
    const docTitle = normalizeTitleForMatch(doc.title);
    const titleOk =
      docTitle === targetTitle ||
      docTitle.includes(targetTitle) ||
      targetTitle.includes(docTitle);
    if (!titleOk) return false;
    if (!targetAuthor) return true;
    const docLast = normalizeAuthorLastName(doc.author_name ?? []);
    return !docLast || docLast === targetAuthor;
  });

  if (!bestDoc?.key) return null;
  const work = await fetchOpenLibraryWorkEnrichment(bestDoc.key);
  const { isbn13, isbn10 } = pickBestIsbnsFromList(bestDoc.isbn);
  const docCover =
    typeof bestDoc.cover_i === "number"
      ? `https://covers.openlibrary.org/b/id/${bestDoc.cover_i}-L.jpg`
      : undefined;
  return {
    description: work?.description,
    rawGenres: work?.rawGenres ?? filterRawGenres((bestDoc.subject ?? []).slice(0, 12)),
    coverUrl: docCover ?? work?.coverUrl,
    isbn13,
    isbn10,
    workKey: bestDoc.key,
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
  const info =
    data?.items?.find((i) => i.volumeInfo?.title && i.volumeInfo?.description)
      ?.volumeInfo ??
    data?.items?.find((i) => i.volumeInfo?.title)?.volumeInfo;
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

async function fetchGoogleByTitleAuthorEnrichment(
  title: string,
  author?: string
): Promise<ProviderCandidate | null> {
  const cleanTitle = title.split(":")[0]?.replace(/"/g, "").trim();
  if (!cleanTitle) return null;
  const cleanAuthor = author?.replace(/"/g, "").trim();
  const q = cleanAuthor
    ? `intitle:"${cleanTitle}" inauthor:"${cleanAuthor}"`
    : `intitle:"${cleanTitle}"`;
  const params = new URLSearchParams({
    q,
    maxResults: "5",
    printType: "books",
  });
  const apiKey = process.env.GOOGLE_BOOKS_API_KEY?.trim();
  if (apiKey) params.set("key", apiKey);
  const url = `https://www.googleapis.com/books/v1/volumes?${params.toString()}`;
  const data = (await fetchJsonSafe(
    url,
    "Google Books Title Enrich",
    {},
    ENRICH_TIMEOUT_MS
  )) as GoogleBooksResponse | null;
  const targetTitle = normalizeTitleForMatch(title);
  const targetAuthor = author ? normalizeAuthorLastName([author]) : "";

  const matching = (data?.items ?? [])
    .map((item) => item.volumeInfo)
    .filter((info): info is GoogleBooksVolumeInfo => {
      if (!info?.title) return false;
      const candTitle = normalizeTitleForMatch(info.title);
      const titleMatch =
        candTitle === targetTitle ||
        candTitle.includes(targetTitle) ||
        targetTitle.includes(candTitle);
      if (!titleMatch) return false;
      if (!targetAuthor) return true;
      const candLast = normalizeAuthorLastName(info.authors ?? []);
      return !candLast || candLast === targetAuthor;
    });

  const info = matching.find((m) => Boolean(m.description)) ?? matching[0];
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

async function fetchWikipediaBookSummary(
  title: string,
  author?: string
): Promise<string | undefined> {
  const cleanTitle = title.split(":")[0]?.trim();
  if (!cleanTitle || cleanTitle.length < 2) return undefined;

  const query = author?.trim()
    ? `"${cleanTitle}" ${author.trim()} book`
    : `"${cleanTitle}" book`;
  const searchParams = new URLSearchParams({
    action: "query",
    list: "search",
    srsearch: query,
    srlimit: "3",
    format: "json",
  });
  const searchUrl = `https://en.wikipedia.org/w/api.php?${searchParams.toString()}`;
  const searchData = (await fetchJsonSafe(
    searchUrl,
    "Wikipedia Search",
    {},
    ENRICH_TIMEOUT_MS
  )) as {
    query?: {
      search?: Array<{ title?: string; snippet?: string }>;
    };
  } | null;

  const targetTitle = normalizeTitleForMatch(cleanTitle);
  const authorLast = author ? normalizeAuthorLastName([author]) : "";

  const hit = (searchData?.query?.search ?? []).find((entry) => {
    const pageTitle = entry.title?.trim();
    if (!pageTitle) return false;
    const normPage = normalizeTitleForMatch(pageTitle);
    const titleOk =
      normPage === targetTitle ||
      normPage.startsWith(`${targetTitle} `) ||
      targetTitle.startsWith(`${normPage} `);
    if (!titleOk) return false;
    const snippet = (entry.snippet ?? "").toLowerCase();
    const looksLikeBook =
      /\b(book|novel|memoir|biography|non-?fiction|author|written by|published)\b/i.test(
        `${pageTitle} ${snippet}`
      );
    if (!looksLikeBook) return false;
    if (authorLast && !snippet.includes(authorLast) && !pageTitle.toLowerCase().includes(authorLast)) {
      return false;
    }
    return true;
  });

  if (!hit?.title) return undefined;
  const summaryUrl = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(
    hit.title.replace(/\s+/g, "_")
  )}`;
  const summaryData = (await fetchJsonSafe(
    summaryUrl,
    "Wikipedia Summary",
    {},
    ENRICH_TIMEOUT_MS
  )) as { extract?: string; type?: string } | null;

  if (!summaryData?.extract || summaryData.type === "disambiguation") {
    return undefined;
  }
  return cleanDescription(summaryData.extract);
}

/**
 * Stage-2 targeted enrichment called when the user selects a search or discovery
 * book that is missing description, cover, genre, or ISBN.
 * Cascades across Google Books, Open Library (Works & ISBN Editions), optional
 * Hardcover/ISBNdb adapters, and Wikipedia as a last-resort synopsis fallback.
 */
export async function enrichCatalogCandidate(
  candidate: CatalogSearchCandidate
): Promise<CatalogSearchCandidate> {
  const needsDescription = !candidate.description;
  const needsCover = !candidate.coverUrl;
  const needsGenre = !candidate.genre;
  const needsIsbn = !(candidate.isbn13 || candidate.isbn || candidate.isbn10);
  if (!needsDescription && !needsCover && !needsGenre && !needsIsbn) {
    return {
      ...candidate,
      missingFields: computeMissingFields(candidate),
    };
  }

  let description = candidate.description;
  let coverUrl = candidate.coverUrl;
  let rawGenres = [...candidate.rawGenres];
  let genre = candidate.genre;
  let isbn13 = candidate.isbn13;
  let isbn10 = candidate.isbn10;
  let isbn = candidate.isbn ?? isbn13 ?? isbn10;
  let openLibraryWorkKey = candidate.openLibraryWorkKey;
  const sources = [...candidate.sources];

  const primaryAuthor = candidate.authors[0] || candidate.author || undefined;

  const mergeOptionalProvider = (enriched: ProviderCandidate | null) => {
    if (!enriched) return;
    if (!sources.includes(enriched.source)) sources.push(enriched.source);
    if (!description && enriched.description) description = enriched.description;
    if (!coverUrl && enriched.coverUrl) coverUrl = enriched.coverUrl;
    if (!isbn13 && enriched.isbn13) isbn13 = enriched.isbn13;
    if (!isbn10 && enriched.isbn10) isbn10 = enriched.isbn10;
    isbn = isbn ?? isbn13 ?? isbn10;
    if (enriched.rawGenres.length > 0) {
      rawGenres = filterRawGenres([...enriched.rawGenres, ...rawGenres]);
    }
  };

  // Stage 1: Direct ID-based lookups in parallel (Google Books ISBN, Open Library Work/ISBN, optional providers)
  const stage1: Promise<void>[] = [];

  if (isbn) {
    stage1.push(
      fetchGoogleByIsbnEnrichment(isbn).then(mergeOptionalProvider)
    );
  }

  if (openLibraryWorkKey) {
    stage1.push(
      fetchOpenLibraryWorkEnrichment(openLibraryWorkKey).then((work) => {
        if (!work) return;
        if (!sources.includes("open-library")) sources.push("open-library");
        if (!description && work.description) description = work.description;
        if (!coverUrl && work.coverUrl) coverUrl = work.coverUrl;
        if (work.rawGenres && work.rawGenres.length > 0) {
          rawGenres = filterRawGenres([...rawGenres, ...work.rawGenres]);
        }
      })
    );
  } else if (isbn) {
    stage1.push(
      fetchOpenLibraryByIsbnEnrichment(isbn).then((ol) => {
        if (!ol) return;
        if (!sources.includes("open-library")) sources.push("open-library");
        if (!description && ol.description) description = ol.description;
        if (!coverUrl && ol.coverUrl) coverUrl = ol.coverUrl;
        if (!openLibraryWorkKey && ol.workKey) openLibraryWorkKey = ol.workKey;
        if (ol.rawGenres && ol.rawGenres.length > 0) {
          rawGenres = filterRawGenres([...rawGenres, ...ol.rawGenres]);
        }
      })
    );
  }

  if (hardcoverAdapter.isEnabled()) {
    const query = isbn ?? `${candidate.title} ${primaryAuthor ?? ""}`.trim();
    stage1.push(
      hardcoverAdapter.search(query, 3).then((hits) => {
        const best = hits.find((h) => Boolean(h.description)) ?? hits[0] ?? null;
        mergeOptionalProvider(best);
      })
    );
  }

  if (isbn && isbnDbAdapter.isEnabled()) {
    stage1.push(
      isbnDbAdapter.search(isbn, 2).then((hits) => {
        const best = hits.find((h) => Boolean(h.description)) ?? hits[0] ?? null;
        mergeOptionalProvider(best);
      })
    );
  }

  await Promise.allSettled(stage1);

  // Stage 2: Title + Author fallback across Google Books and Open Library if description or ISBN is still missing
  if (!description || !isbn) {
    const stage2: Promise<void>[] = [];
    stage2.push(
      fetchGoogleByTitleAuthorEnrichment(candidate.title, primaryAuthor).then(
        mergeOptionalProvider
      )
    );
    if (!openLibraryWorkKey || !isbn) {
      stage2.push(
        fetchOpenLibraryByTitleAuthorEnrichment(
          candidate.title,
          primaryAuthor
        ).then((ol) => {
          if (!ol) return;
          if (!sources.includes("open-library")) sources.push("open-library");
          if (!description && ol.description) description = ol.description;
          if (!coverUrl && ol.coverUrl) coverUrl = ol.coverUrl;
          if (!isbn13 && ol.isbn13) isbn13 = ol.isbn13;
          if (!isbn10 && ol.isbn10) isbn10 = ol.isbn10;
          isbn = isbn ?? isbn13 ?? isbn10;
          if (!openLibraryWorkKey && ol.workKey) openLibraryWorkKey = ol.workKey;
          if (ol.rawGenres && ol.rawGenres.length > 0) {
            rawGenres = filterRawGenres([...rawGenres, ...ol.rawGenres]);
          }
        })
      );
    }
    await Promise.allSettled(stage2);
  }

  // Stage 3: Wikipedia REST summary as a clean last-resort synopsis fallback
  if (!description) {
    const wikiSummary = await fetchWikipediaBookSummary(
      candidate.title,
      primaryAuthor
    );
    if (wikiSummary) {
      description = wikiSummary;
    }
  }

  if (!genre && rawGenres.length > 0) {
    genre = mapRawGenresToCurated(rawGenres);
  }

  if (!coverUrl && isbn) {
    coverUrl = `https://covers.openlibrary.org/b/isbn/${isbn}-L.jpg`;
  }

  return {
    ...candidate,
    isbn13,
    isbn10,
    isbn,
    openLibraryWorkKey,
    description,
    coverUrl,
    rawGenres,
    genre,
    sources,
    missingFields: computeMissingFields({
      description,
      coverUrl,
      isbn,
    }),
  };
}
