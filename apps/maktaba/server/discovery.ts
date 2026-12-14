import {
  buildExclusionIndex,
  buildRetrievalPlan,
  buildTasteProfile,
  rankDiscoveryCandidates,
  toTasteSummary,
  type DiscoveryCandidateInput,
  type DiscoveryRetrievalPlan,
} from "@/lib/discovery-engine";
import { filterRawGenres } from "@/lib/genres";
import { cleanIsbnString, isCompleteIsbn, normalizeToIsbn13 } from "@/lib/isbn";
import type {
  BookStatus,
  CatalogProviderId,
  DiscoveryLibrarySeed,
  DiscoveryRequest,
  DiscoveryResponse,
  FormattedBookResponse,
} from "@/types/books";

import { listBooks } from "./book.service";
import {
  fetchJsonSafe,
  googleBooksAdapter,
  hardcoverAdapter,
  mergeProviderCandidates,
  type CatalogProviderAdapter,
  type ProviderCandidate,
} from "./catalog-search";
import { HttpError } from "./http-error";

const DISCOVERY_TIMEOUT_MS = 6_500;
const TRENDING_CACHE_TTL_MS = 10 * 60_000;
const MAX_LIBRARY_SEEDS = 2_000;
const VALID_STATUSES = new Set<BookStatus>([
  "Reading",
  "Done",
  "TBR",
  "To-Buy",
]);

let trendingCache: { at: number; items: ProviderCandidate[] } | null = null;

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
  edition_count?: number;
};

type OpenLibrarySearchResponse = {
  docs?: OpenLibrarySearchDoc[];
};

type OpenLibraryTrendingWork = {
  key?: string;
  title?: string;
  author_name?: string[];
  cover_i?: number;
  first_publish_year?: number;
  edition_count?: number;
  editions?: {
    docs?: Array<{
      isbn?: string[];
      availability?: {
        isbn?: string;
      };
    }>;
  };
};

type OpenLibraryTrendingResponse = {
  works?: OpenLibraryTrendingWork[];
};

function pickIsbns(rawList?: string[]): { isbn13?: string; isbn10?: string } {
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

function mapOpenLibraryDoc(doc: OpenLibrarySearchDoc): ProviderCandidate | null {
  const title = doc.title?.trim();
  if (!title) return null;
  const { isbn13, isbn10 } = pickIsbns(doc.isbn);
  const coverUrl =
    typeof doc.cover_i === "number"
      ? `https://covers.openlibrary.org/b/id/${doc.cover_i}-L.jpg`
      : isbn13
        ? `https://covers.openlibrary.org/b/isbn/${isbn13}-L.jpg`
        : undefined;
  return {
    source: "open-library",
    providerId: doc.key,
    title,
    authors: (doc.author_name ?? []).map((a) => a.trim()).filter(Boolean),
    isbn13,
    isbn10,
    rawGenres: filterRawGenres((doc.subject ?? []).slice(0, 14)),
    coverUrl,
    publishYear:
      typeof doc.first_publish_year === "number" &&
      Number.isFinite(doc.first_publish_year)
        ? String(doc.first_publish_year)
        : undefined,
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
  };
}

async function fetchOpenLibraryPopular(options: {
  q?: string;
  author?: string;
  limit: number;
  page?: number;
}): Promise<ProviderCandidate[]> {
  const params = new URLSearchParams({
    sort: "readinglog",
    limit: String(Math.min(Math.max(options.limit, 1), 24)),
    fields:
      "key,title,author_name,isbn,cover_i,subject,first_publish_year,publisher,ratings_average,ratings_count,readinglog_count,edition_count",
  });
  if (options.q) params.set("q", options.q);
  if (options.author) params.set("author", options.author);
  if (options.page && options.page > 1) params.set("page", String(options.page));

  const url = `https://openlibrary.org/search.json?${params.toString()}`;
  const data = (await fetchJsonSafe(
    url,
    "Open Library Discovery",
    {},
    DISCOVERY_TIMEOUT_MS
  )) as OpenLibrarySearchResponse | null;
  if (!data?.docs?.length) return [];

  const out: ProviderCandidate[] = [];
  for (const doc of data.docs) {
    const mapped = mapOpenLibraryDoc(doc);
    if (mapped) out.push(mapped);
  }
  return out;
}

async function fetchOpenLibraryTrending(
  limit = 18
): Promise<ProviderCandidate[]> {
  if (
    trendingCache &&
    Date.now() - trendingCache.at < TRENDING_CACHE_TTL_MS &&
    trendingCache.items.length > 0
  ) {
    return trendingCache.items.slice(0, limit);
  }

  const url = `https://openlibrary.org/trending/monthly.json?limit=${Math.min(Math.max(limit, 1), 30)}`;
  const data = (await fetchJsonSafe(
    url,
    "Open Library Trending",
    {},
    DISCOVERY_TIMEOUT_MS
  )) as OpenLibraryTrendingResponse | null;
  if (!data?.works?.length) return [];

  const out: ProviderCandidate[] = [];
  for (const work of data.works) {
    const title = work.title?.trim();
    if (!title) continue;
    const editionIsbns: string[] = [];
    for (const ed of work.editions?.docs ?? []) {
      if (ed.availability?.isbn) editionIsbns.push(ed.availability.isbn);
      if (Array.isArray(ed.isbn)) editionIsbns.push(...ed.isbn);
    }
    const { isbn13, isbn10 } = pickIsbns(editionIsbns);
    const coverUrl =
      typeof work.cover_i === "number"
        ? `https://covers.openlibrary.org/b/id/${work.cover_i}-L.jpg`
        : isbn13
          ? `https://covers.openlibrary.org/b/isbn/${isbn13}-L.jpg`
          : undefined;
    out.push({
      source: "open-library",
      providerId: work.key,
      title,
      authors: (work.author_name ?? []).map((a) => a.trim()).filter(Boolean),
      isbn13,
      isbn10,
      rawGenres: [],
      coverUrl,
      publishYear:
        typeof work.first_publish_year === "number" &&
        Number.isFinite(work.first_publish_year)
          ? String(work.first_publish_year)
          : undefined,
      openLibraryWorkKey: work.key?.startsWith("/works/")
        ? work.key
        : undefined,
      editionCount:
        typeof work.edition_count === "number" &&
        Number.isFinite(work.edition_count)
          ? work.edition_count
          : undefined,
    });
  }

  if (out.length > 0) {
    trendingCache = { at: Date.now(), items: out };
  }
  return out.slice(0, limit);
}

const SUPPLEMENTARY_ADAPTERS: CatalogProviderAdapter[] = [
  googleBooksAdapter,
  hardcoverAdapter,
];

async function fetchSupplementaryCatalog(
  query: string,
  limit: number
): Promise<ProviderCandidate[]> {
  const enabled = SUPPLEMENTARY_ADAPTERS.filter((adapter) =>
    adapter.isEnabled()
  );
  if (enabled.length === 0) return [];
  const settled = await Promise.allSettled(
    enabled.map((adapter) => adapter.search(query, limit))
  );
  const out: ProviderCandidate[] = [];
  for (const res of settled) {
    if (res.status === "fulfilled" && res.value.length > 0) {
      out.push(...res.value);
    }
  }
  return out;
}

export interface DiscoveryChannelFetchResult {
  inputs: DiscoveryCandidateInput[];
  providersUsed: CatalogProviderId[];
}

async function fetchLiveDiscoveryChannels(
  plan: DiscoveryRetrievalPlan,
  refreshSeed: number
): Promise<DiscoveryChannelFetchResult> {
  type TaggedTask = Promise<{
    raw: ProviderCandidate[];
    tag: Omit<DiscoveryCandidateInput, "candidate">;
  }>;

  const page = refreshSeed > 0 ? (refreshSeed % 2) + 1 : 1;
  const tasks: TaggedTask[] = [];

  // 1. Trending popular books right now
  tasks.push(
    fetchOpenLibraryTrending(18).then((raw) => ({
      raw,
      tag: { inTrendingPool: true, inPopularPool: true },
    }))
  );

  // 2. Top library genres (Open Library popular-sorted + Google Books / Hardcover)
  for (const genreSeed of plan.genres) {
    tasks.push(
      Promise.allSettled([
        fetchOpenLibraryPopular({
          q: genreSeed.openLibraryQuery,
          limit: 12,
          page,
        }),
        fetchSupplementaryCatalog(genreSeed.catalogQuery, 8),
      ]).then((settled) => {
        const raw: ProviderCandidate[] = [];
        for (const r of settled) {
          if (r.status === "fulfilled") raw.push(...r.value);
        }
        return { raw, tag: { seedGenre: genreSeed.genre } };
      })
    );
  }

  // 3. Favorite library authors (other popular works by authors the user already reads)
  for (const author of plan.authors) {
    const safeAuthor = author.replace(/"/g, "").trim();
    if (!safeAuthor) continue;
    tasks.push(
      Promise.allSettled([
        fetchOpenLibraryPopular({
          q: `author:"${safeAuthor}" language:eng`,
          limit: 8,
        }),
        fetchSupplementaryCatalog(`inauthor:"${safeAuthor}"`, 6),
      ]).then((settled) => {
        const raw: ProviderCandidate[] = [];
        for (const r of settled) {
          if (r.status === "fulfilled") raw.push(...r.value);
        }
        return { raw, tag: { seedAuthor: author } };
      })
    );
  }

  // 4. Adjacent genre for serendipitous discovery
  if (plan.adjacentGenre) {
    const adj = plan.adjacentGenre;
    tasks.push(
      fetchOpenLibraryPopular({
        q: adj.openLibraryQuery,
        limit: 10,
        page,
      }).then((raw) => ({
        raw,
        tag: { seedAdjacentGenre: adj.genre },
      }))
    );
  }

  // 5. Broad popular genres so the Popular section stays rich even on cold-start or narrow shelves
  const coveredGenres = new Set(plan.genres.map((g) => g.genre));
  for (const popGenre of plan.popularGenres) {
    if (coveredGenres.has(popGenre.genre) && plan.genres.length >= 2) continue;
    tasks.push(
      Promise.allSettled([
        fetchOpenLibraryPopular({
          q: popGenre.openLibraryQuery,
          limit: 10,
          page,
        }),
        fetchSupplementaryCatalog(popGenre.catalogQuery, 6),
      ]).then((settled) => {
        const raw: ProviderCandidate[] = [];
        for (const r of settled) {
          if (r.status === "fulfilled") raw.push(...r.value);
        }
        return {
          raw,
          tag: { inPopularPool: true, seedGenre: popGenre.genre },
        };
      })
    );
  }

  const settled = await Promise.allSettled(tasks);
  const inputs: DiscoveryCandidateInput[] = [];
  const providersSet = new Set<CatalogProviderId>();

  for (const result of settled) {
    if (result.status !== "fulfilled") continue;
    const { raw, tag } = result.value;
    if (raw.length === 0) continue;
    for (const item of raw) providersSet.add(item.source);
    const merged = mergeProviderCandidates(raw, Math.max(raw.length, 24));
    for (const candidate of merged) {
      inputs.push({ candidate, ...tag });
    }
  }

  return {
    inputs,
    providersUsed: [...providersSet],
  };
}

export function sanitizeLibrarySeeds(raw: unknown): DiscoveryLibrarySeed[] {
  if (!Array.isArray(raw)) {
    throw new HttpError(400, "books must be an array.");
  }
  const seeds: DiscoveryLibrarySeed[] = [];
  for (const entry of raw.slice(0, MAX_LIBRARY_SEEDS)) {
    if (!entry || typeof entry !== "object") continue;
    const item = entry as Record<string, unknown>;
    const title = typeof item.title === "string" ? item.title.trim() : "";
    const isbn = typeof item.isbn === "string" ? item.isbn.trim() : undefined;
    if (!title && !isbn) continue;
    const rawStatus =
      typeof item.status === "string" ? (item.status as BookStatus) : "TBR";
    const status: BookStatus = VALID_STATUSES.has(rawStatus)
      ? rawStatus
      : "TBR";
    seeds.push({
      isbn: isbn || undefined,
      title: title || isbn || "Untitled",
      author:
        typeof item.author === "string" && item.author.trim()
          ? item.author.trim()
          : undefined,
      genre:
        typeof item.genre === "string" && item.genre.trim()
          ? item.genre.trim()
          : undefined,
      status,
      startDate:
        typeof item.startDate === "string" && item.startDate.trim()
          ? item.startDate.trim()
          : undefined,
      endDate:
        typeof item.endDate === "string" && item.endDate.trim()
          ? item.endDate.trim()
          : undefined,
      dateAdded:
        typeof item.dateAdded === "string" && item.dateAdded.trim()
          ? item.dateAdded.trim()
          : undefined,
    });
  }
  return seeds;
}

function seedsFromFormattedBooks(
  books: FormattedBookResponse[]
): DiscoveryLibrarySeed[] {
  return books.map((book) => ({
    isbn: book.ISBN,
    title: book.Title,
    author: book.Author,
    genre: book.Genre,
    status: book.Status,
    startDate: book.StartDate,
    endDate: book.EndDate,
    dateAdded: book.DateAdded,
  }));
}

export interface DiscoverBooksDeps {
  loadLibraryBooks?: () => Promise<FormattedBookResponse[]>;
  fetchChannels?: (
    plan: DiscoveryRetrievalPlan,
    refreshSeed: number
  ) => Promise<DiscoveryChannelFetchResult>;
  nowMs?: number;
}

export async function discoverBooks(
  request: DiscoveryRequest = {},
  deps: DiscoverBooksDeps = {}
): Promise<DiscoveryResponse> {
  const limit =
    typeof request.limit === "number" && Number.isFinite(request.limit)
      ? Math.min(Math.max(Math.floor(request.limit), 1), 24)
      : 10;
  const popularLimit =
    typeof request.popularLimit === "number" &&
    Number.isFinite(request.popularLimit)
      ? Math.min(Math.max(Math.floor(request.popularLimit), 1), 20)
      : 8;
  const refreshSeed =
    typeof request.refreshSeed === "number" &&
    Number.isFinite(request.refreshSeed)
      ? Math.max(0, Math.floor(request.refreshSeed))
      : 0;

  let librarySeeds: DiscoveryLibrarySeed[];
  if (request.books !== undefined) {
    librarySeeds = sanitizeLibrarySeeds(request.books);
  } else {
    const loadBooks = deps.loadLibraryBooks ?? (() => listBooks());
    try {
      const serverBooks = await loadBooks();
      librarySeeds = seedsFromFormattedBooks(serverBooks);
    } catch (error) {
      console.warn(
        `Discovery failed to read library from Airtable; falling back to cold-start${error instanceof Error ? `: ${error.message}` : ""}`
      );
      librarySeeds = [];
    }
  }

  const profile = buildTasteProfile(librarySeeds, deps.nowMs);
  const exclusionIndex = buildExclusionIndex(librarySeeds);
  const plan = buildRetrievalPlan(profile, refreshSeed);

  const fetcher = deps.fetchChannels ?? fetchLiveDiscoveryChannels;
  const { inputs, providersUsed } = await fetcher(plan, refreshSeed);

  const ranked = rankDiscoveryCandidates(inputs, profile, exclusionIndex, {
    limit,
    popularLimit,
    refreshSeed,
  });

  return {
    recommendations: ranked.recommendations,
    popular: ranked.popular,
    suggestedGenres: profile.suggestedGenres,
    profile: toTasteSummary(profile),
    providersUsed,
    generatedAt: new Date(deps.nowMs ?? Date.now()).toISOString(),
  };
}
