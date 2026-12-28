import {
  CURATED_GENRES,
  filterRawGenres,
  mapRawGenresToCurated,
  type CuratedGenre,
} from "@/lib/genres";
import { cleanIsbnString, isCompleteIsbn, normalizeToIsbn13 } from "@/lib/isbn";
import type {
  BookStatus,
  CatalogSearchCandidate,
  DiscoveryLibrarySeed,
  DiscoveryReasonKind,
  DiscoveryRecommendation,
  DiscoveryTasteSummary,
} from "@/types/books";

export interface GenreQueryProfile {
  genre: CuratedGenre;
  openLibraryQuery: string;
  catalogQuery: string;
}

export const GENRE_QUERY_PROFILES: Record<CuratedGenre, GenreQueryProfile> = {
  "Literary Fiction": {
    genre: "Literary Fiction",
    openLibraryQuery: 'subject:"literary fiction" language:eng',
    catalogQuery: "literary fiction acclaimed novel",
  },
  "Sci-Fi": {
    genre: "Sci-Fi",
    openLibraryQuery: 'subject:"science fiction" language:eng',
    catalogQuery: "science fiction novel",
  },
  Fantasy: {
    genre: "Fantasy",
    openLibraryQuery: 'subject:"fantasy" language:eng',
    catalogQuery: "fantasy novel",
  },
  "Mystery & Thriller": {
    genre: "Mystery & Thriller",
    openLibraryQuery: 'subject:"mystery" language:eng',
    catalogQuery: "mystery thriller novel",
  },
  "Historical Fiction": {
    genre: "Historical Fiction",
    openLibraryQuery: 'subject:"historical fiction" language:eng',
    catalogQuery: "historical fiction novel",
  },
  Romance: {
    genre: "Romance",
    openLibraryQuery: 'subject:"romance" language:eng',
    catalogQuery: "romance novel",
  },
  Horror: {
    genre: "Horror",
    openLibraryQuery: 'subject:"horror" language:eng',
    catalogQuery: "horror fiction novel",
  },
  "Biography & Memoir": {
    genre: "Biography & Memoir",
    openLibraryQuery: 'subject:"biography" language:eng',
    catalogQuery: "biography memoir bestseller",
  },
  History: {
    genre: "History",
    openLibraryQuery: 'subject:"history" language:eng',
    catalogQuery: "world history book",
  },
  Philosophy: {
    genre: "Philosophy",
    openLibraryQuery: 'subject:"philosophy" language:eng',
    catalogQuery: "philosophy classic book",
  },
  Psychology: {
    genre: "Psychology",
    openLibraryQuery: 'subject:"psychology" language:eng',
    catalogQuery: "psychology human behavior book",
  },
  "Science & Tech": {
    genre: "Science & Tech",
    openLibraryQuery: 'subject:"popular science" language:eng',
    catalogQuery: "popular science technology book",
  },
  "Business & Economics": {
    genre: "Business & Economics",
    openLibraryQuery: 'subject:"economics" language:eng',
    catalogQuery: "economics business strategy book",
  },
  "Self-Help": {
    genre: "Self-Help",
    openLibraryQuery: 'subject:"self-help" language:eng',
    catalogQuery: "personal growth habits book",
  },
  "Religion & Spirituality": {
    genre: "Religion & Spirituality",
    openLibraryQuery: 'subject:"religion" language:eng',
    catalogQuery: "spirituality religion classic book",
  },
  Essays: {
    genre: "Essays",
    openLibraryQuery: 'subject:"essays" language:eng',
    catalogQuery: "essays literature collection",
  },
  Poetry: {
    genre: "Poetry",
    openLibraryQuery: 'subject:"poetry" language:eng',
    catalogQuery: "poetry collection classic",
  },
  Arts: {
    genre: "Arts",
    openLibraryQuery: 'subject:"art" language:eng',
    catalogQuery: "art architecture design book",
  },
};

export const ADJACENT_GENRES: Record<CuratedGenre, readonly CuratedGenre[]> = {
  "Literary Fiction": [
    "Historical Fiction",
    "Essays",
    "Biography & Memoir",
    "Philosophy",
  ],
  "Sci-Fi": ["Fantasy", "Science & Tech", "Philosophy", "Mystery & Thriller"],
  Fantasy: ["Sci-Fi", "Historical Fiction", "Literary Fiction", "Horror"],
  "Mystery & Thriller": [
    "Horror",
    "Literary Fiction",
    "Psychology",
    "Sci-Fi",
  ],
  "Historical Fiction": [
    "History",
    "Literary Fiction",
    "Biography & Memoir",
    "Fantasy",
  ],
  Romance: ["Historical Fiction", "Literary Fiction", "Fantasy"],
  Horror: ["Mystery & Thriller", "Fantasy", "Sci-Fi", "Literary Fiction"],
  "Biography & Memoir": [
    "History",
    "Essays",
    "Literary Fiction",
    "Business & Economics",
  ],
  History: [
    "Biography & Memoir",
    "Historical Fiction",
    "Philosophy",
    "Essays",
  ],
  Philosophy: [
    "Psychology",
    "History",
    "Essays",
    "Religion & Spirituality",
  ],
  Psychology: [
    "Philosophy",
    "Self-Help",
    "Science & Tech",
    "Business & Economics",
  ],
  "Science & Tech": [
    "Sci-Fi",
    "Psychology",
    "History",
    "Business & Economics",
  ],
  "Business & Economics": [
    "Psychology",
    "Self-Help",
    "Biography & Memoir",
    "History",
  ],
  "Self-Help": [
    "Psychology",
    "Business & Economics",
    "Philosophy",
    "Biography & Memoir",
  ],
  "Religion & Spirituality": [
    "Philosophy",
    "History",
    "Self-Help",
    "Poetry",
  ],
  Essays: ["Literary Fiction", "Philosophy", "History", "Biography & Memoir"],
  Poetry: ["Literary Fiction", "Essays", "Arts", "Philosophy"],
  Arts: ["History", "Biography & Memoir", "Essays", "Poetry"],
};

const COLD_START_GENRES: readonly CuratedGenre[] = [
  "Literary Fiction",
  "Sci-Fi",
  "History",
  "Psychology",
  "Biography & Memoir",
  "Mystery & Thriller",
  "Philosophy",
  "Science & Tech",
];

const STATUS_WEIGHTS: Record<BookStatus, number> = {
  Reading: 1.45,
  Done: 1.35,
  TBR: 1.0,
  "To-Buy": 0.75,
  DNF: 0.4,
};

const JUNK_TITLE_PATTERNS: RegExp[] = [
  /\bsummary\s+of\b/i,
  /\bstudy\s+guide\b/i,
  /\breading\s+guide\b/i,
  /\bworkbook\s+(for|to)\b/i,
  /\bcliff'?s?\s*notes\b/i,
  /\bspark\s*notes\b/i,
  /\btrivia\s+book\b/i,
  /\bcoloring\s+book\b/i,
  /\bbox(?:ed)?\s+set\b/i,
  /\bomnibus\b/i,
  /\bcomplete\s+series\b/i,
  /\bunofficial\s+guide\b/i,
  /\bblank\s+(notebook|journal)\b/i,
  /\bcompanion\s+guide\b/i,
  /\bquick\s+read\s+summary\b/i,
];

const JUVENILE_SUBJECT_PATTERNS: RegExp[] = [
  /\bjuvenile\b/i,
  /\bchildren'?s\s+(fiction|books|stories|literature)\b/i,
  /\bpicture\s+books?\b/i,
  /\bboard\s+books?\b/i,
  /\bmiddle\s+grade\b/i,
  /\bearly\s+readers?\b/i,
  /\bkindergarten\b/i,
];

export interface WeightedGenre {
  genre: string;
  weight: number;
  normalizedWeight: number;
  count: number;
}

export interface WeightedAuthor {
  author: string;
  normalizedKey: string;
  lastName: string;
  weight: number;
  normalizedWeight: number;
  count: number;
}

export interface LibraryExclusionIndex {
  isbns: Set<string>;
  titleAuthorKeys: Set<string>;
  authorlessTitleKeys: Set<string>;
}

export interface TasteProfile {
  totalBooks: number;
  mode: "personalized" | "cold-start";
  genres: WeightedGenre[];
  genreWeightMap: Map<string, number>;
  authors: WeightedAuthor[];
  authorKeyWeightMap: Map<string, number>;
  authorDisplayByKey: Map<string, string>;
  adjacentGenres: Array<{
    genre: CuratedGenre;
    weight: number;
    sourceGenre: string;
  }>;
  adjacentWeightMap: Map<string, { weight: number; sourceGenre: string }>;
  suggestedGenres: string[];
  hasJuvenileInterest: boolean;
  hasNonLatinLibraryBooks: boolean;
}

export interface DiscoveryRetrievalPlan {
  genres: Array<{
    genre: string;
    openLibraryQuery: string;
    catalogQuery: string;
  }>;
  authors: string[];
  adjacentGenre?: {
    genre: CuratedGenre;
    sourceGenre: string;
    openLibraryQuery: string;
    catalogQuery: string;
  };
  popularGenres: Array<{
    genre: CuratedGenre;
    openLibraryQuery: string;
    catalogQuery: string;
  }>;
}

export interface DiscoveryCandidateInput {
  candidate: CatalogSearchCandidate;
  inTrendingPool?: boolean;
  inPopularPool?: boolean;
  seedGenre?: string;
  seedAuthor?: string;
  seedAdjacentGenre?: string;
}

export interface RankDiscoveryOptions {
  limit?: number;
  popularLimit?: number;
  refreshSeed?: number;
}

export interface RankedDiscoveryResult {
  recommendations: DiscoveryRecommendation[];
  popular: DiscoveryRecommendation[];
}

function stripDiacritics(value: string): string {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

export function normalizeBaseTitle(title: string): string {
  return stripDiacritics(title)
    .toLowerCase()
    .split(":")[0]
    .split(/\s+[-—–]\s+/)[0]
    .replace(/\([^)]*\)/g, " ")
    .replace(/\[[^\]]*\]/g, " ")
    .replace(/['’`]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function stripLeadingArticle(normalizedTitle: string): string {
  return normalizedTitle.replace(/^(the|a|an)\s+/i, "").trim();
}

function stripAuthorByline(normalizedTitle: string, authorLast: string): string {
  if (!authorLast) return normalizedTitle;
  const escaped = authorLast.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const stripped = normalizedTitle
    .replace(new RegExp(`\\s+by\\s+[a-z0-9\\s]*${escaped}$`, "i"), "")
    .trim();
  return stripped || normalizedTitle;
}

export function splitAuthors(raw?: string): string[] {
  if (!raw?.trim()) return [];
  return raw
    .split(/\s*(?:,|;|&|\band\b)\s*/i)
    .map((part) => part.replace(/\s+/g, " ").trim())
    .filter((part) => part.length >= 2 && !/^unknown\b/i.test(part));
}

export function normalizeAuthorKey(author: string): string {
  return stripDiacritics(author)
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function extractAuthorLastName(author: string): string {
  const parts = normalizeAuthorKey(author).split(" ").filter(Boolean);
  return parts[parts.length - 1] ?? "";
}

function addIsbnVariants(target: Set<string>, raw?: string) {
  if (!raw) return;
  const cleaned = cleanIsbnString(raw);
  if (!cleaned) return;
  target.add(cleaned);
  if (isCompleteIsbn(cleaned)) {
    const isbn13 = normalizeToIsbn13(cleaned);
    if (isbn13) target.add(isbn13);
  }
}

function addTitleAuthorVariants(
  target: Set<string>,
  title: string,
  authors: string[]
) {
  const base = normalizeBaseTitle(title);
  if (!base) return;
  const lastNames = new Set(
    authors.map(extractAuthorLastName).filter((n) => n.length >= 2)
  );
  for (const last of lastNames) {
    const withoutBy = stripAuthorByline(base, last);
    const bare = stripLeadingArticle(withoutBy);
    target.add(`${base}::${last}`);
    target.add(`${withoutBy}::${last}`);
    if (bare) {
      target.add(`${bare}::${last}`);
    }
  }
}

export function buildExclusionIndex(
  books: DiscoveryLibrarySeed[]
): LibraryExclusionIndex {
  const isbns = new Set<string>();
  const titleAuthorKeys = new Set<string>();
  const authorlessTitleKeys = new Set<string>();

  for (const book of books) {
    addIsbnVariants(isbns, book.isbn);
    const authors = splitAuthors(book.author);
    if (authors.length > 0) {
      addTitleAuthorVariants(titleAuthorKeys, book.title, authors);
    } else {
      const base = normalizeBaseTitle(book.title);
      if (base.length >= 3) {
        authorlessTitleKeys.add(base);
        const bare = stripLeadingArticle(base);
        if (bare.length >= 3) authorlessTitleKeys.add(bare);
      }
    }
  }

  return { isbns, titleAuthorKeys, authorlessTitleKeys };
}

export function isBookInLibrary(
  candidate: Pick<
    CatalogSearchCandidate,
    "isbn" | "isbn13" | "isbn10" | "title" | "authors" | "author"
  >,
  index: LibraryExclusionIndex
): boolean {
  const isbnValues = [candidate.isbn13, candidate.isbn, candidate.isbn10];
  for (const raw of isbnValues) {
    if (!raw) continue;
    const cleaned = cleanIsbnString(raw);
    if (!cleaned) continue;
    if (index.isbns.has(cleaned)) return true;
    const isbn13 = isCompleteIsbn(cleaned) ? normalizeToIsbn13(cleaned) : null;
    if (isbn13 && index.isbns.has(isbn13)) return true;
  }

  const authors =
    candidate.authors.length > 0
      ? candidate.authors
      : splitAuthors(candidate.author);
  const base = normalizeBaseTitle(candidate.title);
  if (!base) return false;
  const bareBase = stripLeadingArticle(base);

  if (
    index.authorlessTitleKeys.has(base) ||
    (bareBase && index.authorlessTitleKeys.has(bareBase))
  ) {
    return true;
  }

  for (const author of authors) {
    const last = extractAuthorLastName(author);
    if (last.length < 2) continue;
    const withoutBy = stripAuthorByline(base, last);
    const bare = stripLeadingArticle(withoutBy);
    if (index.titleAuthorKeys.has(`${base}::${last}`)) return true;
    if (index.titleAuthorKeys.has(`${withoutBy}::${last}`)) return true;
    if (bare && index.titleAuthorKeys.has(`${bare}::${last}`)) return true;
    if (
      index.authorlessTitleKeys.has(withoutBy) ||
      (bare && index.authorlessTitleKeys.has(bare))
    ) {
      return true;
    }
  }

  return false;
}

export function isLowQualityDiscoveryCandidate(
  candidate: CatalogSearchCandidate
): boolean {
  const title = candidate.title?.trim();
  if (!title || title.length < 2) return true;
  const hasAuthors =
    candidate.authors.length > 0 || Boolean(candidate.author?.trim());
  if (!hasAuthors) return true;
  if (JUNK_TITLE_PATTERNS.some((pattern) => pattern.test(title))) return true;
  return false;
}

function isJuvenileNoise(candidate: CatalogSearchCandidate): boolean {
  if (candidate.rawGenres.length === 0) return false;
  let hits = 0;
  for (const raw of candidate.rawGenres) {
    if (JUVENILE_SUBJECT_PATTERNS.some((pattern) => pattern.test(raw))) {
      hits += 1;
    }
  }
  return hits >= 1;
}

function recencyMultiplier(book: DiscoveryLibrarySeed, nowMs: number): number {
  const iso = book.endDate || book.startDate || book.dateAdded;
  if (!iso) return 1.0;
  const parsed = Date.parse(iso);
  if (!Number.isFinite(parsed)) return 1.0;
  const ageDays = Math.max(0, (nowMs - parsed) / 86_400_000);
  if (ageDays <= 30) return 1.25;
  if (ageDays <= 180) return 1.12;
  if (ageDays <= 365) return 1.05;
  return 1.0;
}

export function queryProfileForGenre(genre: string): {
  genre: string;
  openLibraryQuery: string;
  catalogQuery: string;
} {
  const curated = mapRawGenresToCurated([genre]);
  if (curated && GENRE_QUERY_PROFILES[curated]) {
    return GENRE_QUERY_PROFILES[curated];
  }
  const safe = genre.replace(/["']/g, "").trim();
  return {
    genre: safe,
    openLibraryQuery: `subject:"${safe}" language:eng`,
    catalogQuery: `${safe} book`,
  };
}

export function buildTasteProfile(
  books: DiscoveryLibrarySeed[],
  nowMs = Date.now()
): TasteProfile {
  const genreTotals = new Map<string, { weight: number; count: number }>();
  const authorTotals = new Map<
    string,
    { display: string; lastName: string; weight: number; count: number }
  >();
  let hasJuvenileInterest = false;
  let hasNonLatinLibraryBooks = false;

  for (const book of books) {
    if (book.title && !/[a-zA-Z]/.test(book.title)) {
      hasNonLatinLibraryBooks = true;
    }
    const statusWeight = STATUS_WEIGHTS[book.status] ?? 1.0;
    const bookWeight = statusWeight * recencyMultiplier(book, nowMs);

    const rawGenre = book.genre?.trim();
    if (rawGenre) {
      if (JUVENILE_SUBJECT_PATTERNS.some((p) => p.test(rawGenre))) {
        hasJuvenileInterest = true;
      }
      const canonical = mapRawGenresToCurated([rawGenre]) ?? rawGenre;
      const prev = genreTotals.get(canonical) ?? { weight: 0, count: 0 };
      genreTotals.set(canonical, {
        weight: prev.weight + bookWeight,
        count: prev.count + 1,
      });
    }

    const authors = splitAuthors(book.author);
    const perAuthorWeight = authors.length > 1 ? bookWeight * 0.8 : bookWeight;
    for (const author of authors) {
      const key = normalizeAuthorKey(author);
      const lastName = extractAuthorLastName(author);
      if (!key || lastName.length < 2) continue;
      const prev = authorTotals.get(key) ?? {
        display: author,
        lastName,
        weight: 0,
        count: 0,
      };
      authorTotals.set(key, {
        display: prev.display.length >= author.length ? prev.display : author,
        lastName,
        weight: prev.weight + perAuthorWeight,
        count: prev.count + 1,
      });
    }
  }

  const rawGenres = [...genreTotals.entries()]
    .map(([genre, stats]) => ({
      genre,
      weight: stats.weight,
      count: stats.count,
    }))
    .sort((a, b) => {
      if (b.weight !== a.weight) return b.weight - a.weight;
      if (b.count !== a.count) return b.count - a.count;
      return a.genre.localeCompare(b.genre);
    });

  const maxGenreWeight = rawGenres[0]?.weight ?? 1;
  const genres: WeightedGenre[] = rawGenres.map((item) => ({
    ...item,
    weight: Math.round(item.weight * 100) / 100,
    normalizedWeight:
      maxGenreWeight > 0 ? Math.min(1, item.weight / maxGenreWeight) : 0,
  }));

  const genreWeightMap = new Map<string, number>();
  for (const g of genres) {
    genreWeightMap.set(g.genre, g.normalizedWeight);
  }

  const rawAuthors = [...authorTotals.entries()]
    .map(([normalizedKey, stats]) => {
      // Repeat-author boost: owning/reading multiple books by an author is a strong signal
      const repeatBoost = 1 + 0.25 * Math.min(stats.count - 1, 3);
      return {
        author: stats.display,
        normalizedKey,
        lastName: stats.lastName,
        weight: stats.weight * repeatBoost,
        count: stats.count,
      };
    })
    .sort((a, b) => {
      if (b.weight !== a.weight) return b.weight - a.weight;
      if (b.count !== a.count) return b.count - a.count;
      return a.author.localeCompare(b.author);
    });

  const maxAuthorWeight = rawAuthors[0]?.weight ?? 1;
  const authors: WeightedAuthor[] = rawAuthors.map((item) => ({
    ...item,
    weight: Math.round(item.weight * 100) / 100,
    normalizedWeight:
      maxAuthorWeight > 0 ? Math.min(1, item.weight / maxAuthorWeight) : 0,
  }));

  const authorKeyWeightMap = new Map<string, number>();
  const authorDisplayByKey = new Map<string, string>();
  for (const a of authors) {
    authorKeyWeightMap.set(a.normalizedKey, a.normalizedWeight);
    authorDisplayByKey.set(a.normalizedKey, a.author);
  }

  // Compute adjacent genres not already among the user's top 3 genres
  const topGenreSet = new Set(genres.slice(0, 3).map((g) => g.genre));
  const adjacentTotals = new Map<
    CuratedGenre,
    { weight: number; sourceGenre: string; bestSourceWeight: number }
  >();

  for (const g of genres.slice(0, 5)) {
    const curated = mapRawGenresToCurated([g.genre]);
    if (!curated) continue;
    const neighbors = ADJACENT_GENRES[curated] ?? [];
    neighbors.forEach((neighbor, rankIdx) => {
      if (topGenreSet.has(neighbor)) return;
      const rankDecay = Math.max(0.45, 1 - rankIdx * 0.16);
      const contribution = g.normalizedWeight * rankDecay;
      const prev = adjacentTotals.get(neighbor);
      if (!prev) {
        adjacentTotals.set(neighbor, {
          weight: contribution,
          sourceGenre: g.genre,
          bestSourceWeight: contribution,
        });
      } else {
        adjacentTotals.set(neighbor, {
          weight: prev.weight + contribution * 0.65,
          sourceGenre:
            contribution > prev.bestSourceWeight ? g.genre : prev.sourceGenre,
          bestSourceWeight: Math.max(prev.bestSourceWeight, contribution),
        });
      }
    });
  }

  const rawAdjacent = [...adjacentTotals.entries()]
    .map(([genre, info]) => ({
      genre,
      weight: info.weight,
      sourceGenre: info.sourceGenre,
    }))
    .sort((a, b) => b.weight - a.weight || a.genre.localeCompare(b.genre));

  const maxAdj = rawAdjacent[0]?.weight ?? 1;
  const adjacentGenres = rawAdjacent.slice(0, 4).map((item) => ({
    genre: item.genre,
    weight: maxAdj > 0 ? Math.min(1, item.weight / maxAdj) : 0,
    sourceGenre: item.sourceGenre,
  }));

  const adjacentWeightMap = new Map<
    string,
    { weight: number; sourceGenre: string }
  >();
  for (const adj of adjacentGenres) {
    adjacentWeightMap.set(adj.genre, {
      weight: adj.weight,
      sourceGenre: adj.sourceGenre,
    });
  }

  // Build ordered genre list for the Discovery "Explore genres" section
  const suggested: string[] = [];
  const seenGenres = new Set<string>();
  const pushGenre = (name: string) => {
    if (seenGenres.has(name)) return;
    seenGenres.add(name);
    suggested.push(name);
  };
  for (const g of genres) {
    const curated = mapRawGenresToCurated([g.genre]);
    if (curated) pushGenre(curated);
  }
  for (const adj of adjacentGenres) {
    pushGenre(adj.genre);
  }
  for (const g of CURATED_GENRES) {
    pushGenre(g);
  }

  const mode: "personalized" | "cold-start" =
    genres.length > 0 || authors.length > 0 ? "personalized" : "cold-start";

  return {
    totalBooks: books.length,
    mode,
    genres,
    genreWeightMap,
    authors,
    authorKeyWeightMap,
    authorDisplayByKey,
    adjacentGenres,
    adjacentWeightMap,
    suggestedGenres: suggested.slice(0, 10),
    hasJuvenileInterest,
    hasNonLatinLibraryBooks,
  };
}

export function toTasteSummary(profile: TasteProfile): DiscoveryTasteSummary {
  return {
    totalBooks: profile.totalBooks,
    mode: profile.mode,
    topGenres: profile.genres.slice(0, 5).map((g) => ({
      genre: g.genre,
      weight: g.weight,
      count: g.count,
    })),
    topAuthors: profile.authors.slice(0, 5).map((a) => ({
      author: a.author,
      weight: a.weight,
      count: a.count,
    })),
    adjacentGenres: profile.adjacentGenres.map((a) => a.genre),
  };
}

function rotateSlice<T>(items: readonly T[], count: number, seed: number): T[] {
  if (items.length <= count) return [...items];
  const offset = Math.abs(Math.floor(seed)) % items.length;
  const out: T[] = [];
  for (let i = 0; i < count; i += 1) {
    out.push(items[(offset + i) % items.length]);
  }
  return out;
}

export function buildRetrievalPlan(
  profile: TasteProfile,
  refreshSeed = 0
): DiscoveryRetrievalPlan {
  const seed = Math.max(0, Math.floor(refreshSeed));

  // Keep #1 genre anchored and rotate secondary genres when refreshing
  const pickedGenres: WeightedGenre[] = [];
  if (profile.genres.length > 0) {
    pickedGenres.push(profile.genres[0]);
    if (profile.genres.length > 1) {
      pickedGenres.push(...rotateSlice(profile.genres.slice(1, 6), 2, seed));
    }
  }

  // Keep #1 author anchored if they have >=2 books, rotate secondary authors
  const pickedAuthors: string[] = [];
  if (profile.authors.length > 0) {
    if (profile.authors[0].count >= 2) {
      pickedAuthors.push(profile.authors[0].author);
      pickedAuthors.push(
        ...rotateSlice(profile.authors.slice(1, 7), 2, seed).map(
          (a) => a.author
        )
      );
    } else {
      pickedAuthors.push(
        ...rotateSlice(profile.authors.slice(0, 8), 3, seed).map(
          (a) => a.author
        )
      );
    }
  }

  const adjacentPick =
    profile.adjacentGenres.length > 0
      ? profile.adjacentGenres[seed % profile.adjacentGenres.length]
      : undefined;

  const popularGenreNames = rotateSlice(COLD_START_GENRES, 2, seed);

  return {
    genres: pickedGenres.map((g) => queryProfileForGenre(g.genre)),
    authors: pickedAuthors,
    adjacentGenre: adjacentPick
      ? {
          ...GENRE_QUERY_PROFILES[adjacentPick.genre],
          sourceGenre: adjacentPick.sourceGenre,
        }
      : undefined,
    popularGenres: popularGenreNames.map((g) => GENRE_QUERY_PROFILES[g]),
  };
}

function candidateKeys(candidate: CatalogSearchCandidate): {
  primaryKey: string;
  isbnKey?: string;
  titleAuthorKey?: string;
} {
  let isbnKey: string | undefined;
  const isbn = candidate.isbn13 ?? candidate.isbn ?? candidate.isbn10;
  if (isbn) {
    const cleaned = cleanIsbnString(isbn);
    const isbn13 = isCompleteIsbn(cleaned) ? normalizeToIsbn13(cleaned) : null;
    if (isbn13) isbnKey = `isbn:${isbn13}`;
    else if (cleaned) isbnKey = `isbn:${cleaned}`;
  }

  let titleAuthorKey: string | undefined;
  const base = normalizeBaseTitle(candidate.title);
  const last = extractAuthorLastName(
    candidate.authors[0] ?? candidate.author ?? ""
  );
  if (base && last) {
    const withoutBy = stripAuthorByline(base, last);
    const bare = stripLeadingArticle(withoutBy);
    titleAuthorKey = `ta:${bare || withoutBy}::${last}`;
  }

  return {
    primaryKey: titleAuthorKey ?? isbnKey ?? `id:${candidate.id}`,
    isbnKey,
    titleAuthorKey,
  };
}

function deterministicJitter(key: string, refreshSeed: number): number {
  if (!refreshSeed) return 0;
  let hash = 2166136261 ^ refreshSeed;
  for (let i = 0; i < key.length; i += 1) {
    hash ^= key.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  // Map unsigned 32-bit hash into [-0.03, +0.03]
  const unit = (hash >>> 0) / 0xffffffff;
  return (unit - 0.5) * 0.06;
}

function extractCandidateCuratedGenres(
  candidate: CatalogSearchCandidate,
  fallbackSeedGenre?: string
): string[] {
  const found: string[] = [];
  const seen = new Set<string>();
  const add = (g?: string) => {
    if (!g || seen.has(g)) return;
    seen.add(g);
    found.push(g);
  };

  add(candidate.genre);
  for (const raw of candidate.rawGenres) {
    const mapped = mapRawGenresToCurated([raw]);
    if (mapped) add(mapped);
  }
  if (found.length === 0 && fallbackSeedGenre) {
    add(fallbackSeedGenre);
  }
  return found;
}

function computePopularityScore(
  candidate: CatalogSearchCandidate,
  inTrendingPool: boolean,
  inPopularPool: boolean
): number {
  const signals: Array<{ value: number; weight: number }> = [];

  if (
    typeof candidate.readingLogCount === "number" &&
    candidate.readingLogCount > 0
  ) {
    const norm = Math.min(
      1,
      Math.log1p(candidate.readingLogCount) / Math.log1p(12_000)
    );
    signals.push({ value: norm, weight: 0.45 });
  }

  if (
    typeof candidate.editionCount === "number" &&
    candidate.editionCount > 0
  ) {
    const norm = Math.min(
      1,
      Math.log1p(candidate.editionCount) / Math.log1p(250)
    );
    signals.push({ value: norm, weight: 0.2 });
  }

  if (
    typeof candidate.averageRating === "number" &&
    candidate.averageRating > 0
  ) {
    const count =
      typeof candidate.ratingsCount === "number" && candidate.ratingsCount > 0
        ? candidate.ratingsCount
        : 5;
    // Bayesian average with prior mean 3.85, confidence weight C = 20
    const bayesian = (20 * 3.85 + candidate.averageRating * count) / (20 + count);
    const norm = Math.max(0, Math.min(1, (bayesian - 3.0) / 1.8));
    signals.push({ value: norm, weight: 0.35 });
  }

  let base: number;
  if (signals.length > 0) {
    const weightSum = signals.reduce((sum, s) => sum + s.weight, 0);
    base =
      signals.reduce((sum, s) => sum + s.value * s.weight, 0) / weightSum;
  } else {
    // Fallback baseline when provider didn't return numeric popularity stats
    base = inTrendingPool ? 0.68 : inPopularPool ? 0.52 : 0.35;
  }

  let bonus = 0;
  if (inTrendingPool) bonus += 0.16;
  else if (inPopularPool) bonus += 0.06;
  if (candidate.sources.length >= 2) bonus += 0.12;

  return Math.max(0, Math.min(1, base + bonus));
}

function computeQualityScore(candidate: CatalogSearchCandidate): number {
  let score = 0;
  const hasIsbn = Boolean(
    candidate.isbn13 || candidate.isbn || candidate.isbn10
  );
  if (hasIsbn) score += 0.45;
  if (candidate.coverUrl) score += 0.3;
  if (candidate.description) score += 0.15;
  if (candidate.genre) score += 0.1;
  return score;
}

interface InternalScoredCandidate {
  key: string;
  candidate: CatalogSearchCandidate;
  inTrendingPool: boolean;
  inPopularPool: boolean;
  seedGenre?: string;
  seedAuthor?: string;
  seedAdjacentGenre?: string;
  popularityScore: number;
  affinityScore: number;
  recScore: number;
  popScore: number;
  primaryAuthorKey: string;
  primaryGenre?: string;
  matchedAuthor?: string;
  matchedGenres: string[];
  matchedAdjacent?: { genre: string; sourceGenre: string };
}

function mergeInputPool(
  inputs: DiscoveryCandidateInput[]
): Array<{
  key: string;
  candidate: CatalogSearchCandidate;
  inTrendingPool: boolean;
  inPopularPool: boolean;
  seedGenre?: string;
  seedAuthor?: string;
  seedAdjacentGenre?: string;
}> {
  type MergedEntry = {
    key: string;
    candidate: CatalogSearchCandidate;
    inTrendingPool: boolean;
    inPopularPool: boolean;
    seedGenre?: string;
    seedAuthor?: string;
    seedAdjacentGenre?: string;
  };

  const entries: MergedEntry[] = [];
  const byIsbn = new Map<string, number>();
  const byTitleAuthor = new Map<string, number>();
  const byPrimary = new Map<string, number>();

  for (const input of inputs) {
    const keys = candidateKeys(input.candidate);
    const existingIdx =
      (keys.isbnKey !== undefined ? byIsbn.get(keys.isbnKey) : undefined) ??
      (keys.titleAuthorKey !== undefined
        ? byTitleAuthor.get(keys.titleAuthorKey)
        : undefined) ??
      byPrimary.get(keys.primaryKey);

    if (existingIdx === undefined) {
      const idx = entries.length;
      entries.push({
        key: keys.primaryKey,
        candidate: input.candidate,
        inTrendingPool: Boolean(input.inTrendingPool),
        inPopularPool: Boolean(input.inPopularPool),
        seedGenre: input.seedGenre,
        seedAuthor: input.seedAuthor,
        seedAdjacentGenre: input.seedAdjacentGenre,
      });
      byPrimary.set(keys.primaryKey, idx);
      if (keys.isbnKey) byIsbn.set(keys.isbnKey, idx);
      if (keys.titleAuthorKey) byTitleAuthor.set(keys.titleAuthorKey, idx);
      continue;
    }

    const existing = entries[existingIdx];
    if (keys.isbnKey && !byIsbn.has(keys.isbnKey)) {
      byIsbn.set(keys.isbnKey, existingIdx);
    }
    if (keys.titleAuthorKey && !byTitleAuthor.has(keys.titleAuthorKey)) {
      byTitleAuthor.set(keys.titleAuthorKey, existingIdx);
    }

    const a = existing.candidate;
    const b = input.candidate;
    const sources = [...new Set([...a.sources, ...b.sources])];
    const rawGenres = filterRawGenres([...a.rawGenres, ...b.rawGenres]);
    const genre = a.genre ?? b.genre ?? mapRawGenresToCurated(rawGenres);
    const isbn13 = a.isbn13 ?? b.isbn13;
    const isbn10 = a.isbn10 ?? b.isbn10;
    const isbn = isbn13 ?? a.isbn ?? b.isbn ?? isbn10;
    const coverUrl = a.coverUrl ?? b.coverUrl;
    const description = a.description ?? b.description;
    const missingFields: CatalogSearchCandidate["missingFields"] = [];
    if (!description) missingFields.push("description");
    if (!coverUrl) missingFields.push("cover");
    if (!isbn) missingFields.push("isbn");

    const readingLogCount =
      a.readingLogCount !== undefined || b.readingLogCount !== undefined
        ? Math.max(a.readingLogCount ?? 0, b.readingLogCount ?? 0)
        : undefined;
    const editionCount =
      a.editionCount !== undefined || b.editionCount !== undefined
        ? Math.max(a.editionCount ?? 0, b.editionCount ?? 0)
        : undefined;

    let averageRating = a.averageRating;
    let ratingsCount = a.ratingsCount;
    if (
      b.averageRating !== undefined &&
      (averageRating === undefined ||
        (b.ratingsCount ?? 0) > (ratingsCount ?? 0))
    ) {
      averageRating = b.averageRating;
      ratingsCount = b.ratingsCount;
    }

    existing.candidate = {
      ...a,
      isbn13,
      isbn10,
      isbn,
      coverUrl,
      description,
      rawGenres,
      genre,
      sources,
      openLibraryWorkKey: a.openLibraryWorkKey ?? b.openLibraryWorkKey,
      publishYear: a.publishYear ?? b.publishYear,
      publisher: a.publisher ?? b.publisher,
      missingFields,
      averageRating,
      ratingsCount,
      readingLogCount,
      editionCount,
    };
    existing.inTrendingPool =
      existing.inTrendingPool || Boolean(input.inTrendingPool);
    existing.inPopularPool =
      existing.inPopularPool || Boolean(input.inPopularPool);
    existing.seedGenre = existing.seedGenre ?? input.seedGenre;
    existing.seedAuthor = existing.seedAuthor ?? input.seedAuthor;
    existing.seedAdjacentGenre =
      existing.seedAdjacentGenre ?? input.seedAdjacentGenre;
  }

  return entries;
}

function buildRecommendationReason(
  item: InternalScoredCandidate,
  context: "recommendation" | "popular"
): {
  reason: string;
  reasonKind: DiscoveryReasonKind;
  matchedGenre?: string;
  matchedAuthor?: string;
} {
  if (context === "popular") {
    if (item.inTrendingPool) {
      if (item.matchedGenres.length > 0) {
        return {
          reason: `Trending · Matches your ${item.matchedGenres[0]} shelf`,
          reasonKind: "trending",
          matchedGenre: item.matchedGenres[0],
        };
      }
      if (item.primaryGenre) {
        return {
          reason: `Trending in ${item.primaryGenre}`,
          reasonKind: "trending",
          matchedGenre: item.primaryGenre,
        };
      }
      return {
        reason: "Trending with readers",
        reasonKind: "trending",
      };
    }

    if (item.matchedAuthor) {
      return {
        reason: `Popular · By ${item.matchedAuthor}`,
        reasonKind: "popular",
        matchedAuthor: item.matchedAuthor,
      };
    }

    if (item.primaryGenre) {
      return {
        reason: `Popular in ${item.primaryGenre}`,
        reasonKind: "popular",
        matchedGenre: item.primaryGenre,
      };
    }

    return {
      reason: "Popular with readers",
      reasonKind: "popular",
    };
  }

  // Personalized recommendation explanations
  if (item.matchedAuthor) {
    return {
      reason: `More by ${item.matchedAuthor}`,
      reasonKind: "author",
      matchedAuthor: item.matchedAuthor,
      matchedGenre: item.matchedGenres[0] ?? item.primaryGenre,
    };
  }

  if (item.matchedGenres.length >= 2) {
    return {
      reason: `Matches your ${item.matchedGenres[0]} & ${item.matchedGenres[1]} shelves`,
      reasonKind: "genre",
      matchedGenre: item.matchedGenres[0],
    };
  }

  if (item.matchedGenres.length === 1) {
    const genre = item.matchedGenres[0];
    const prefix = item.inTrendingPool ? "Trending" : "Popular";
    return {
      reason: `${prefix} in ${genre}`,
      reasonKind: "genre",
      matchedGenre: genre,
    };
  }

  if (item.matchedAdjacent) {
    return {
      reason: `Explore ${item.matchedAdjacent.genre} · Related to ${item.matchedAdjacent.sourceGenre}`,
      reasonKind: "adjacent-genre",
      matchedGenre: item.matchedAdjacent.genre,
    };
  }

  if (item.inTrendingPool) {
    return {
      reason: item.primaryGenre
        ? `Trending in ${item.primaryGenre}`
        : "Trending with readers",
      reasonKind: "trending",
      matchedGenre: item.primaryGenre,
    };
  }

  return {
    reason: item.primaryGenre
      ? `Popular in ${item.primaryGenre}`
      : "Widely read favorite",
    reasonKind: "popular",
    matchedGenre: item.primaryGenre,
  };
}

function selectDiverse(
  pool: InternalScoredCandidate[],
  scoreGetter: (item: InternalScoredCandidate) => number,
  options: {
    limit: number;
    maxPerAuthor: number;
    genreDecay: number;
    excludeKeys?: Set<string>;
    reserveAdjacentSlot?: boolean;
  }
): InternalScoredCandidate[] {
  const remaining = pool.filter(
    (item) => !options.excludeKeys?.has(item.key)
  );
  const selected: InternalScoredCandidate[] = [];
  const authorCounts = new Map<string, number>();
  const genreCounts = new Map<string, number>();
  const pickedKeys = new Set<string>();

  const canPick = (item: InternalScoredCandidate) => {
    if (pickedKeys.has(item.key)) return false;
    if (item.primaryAuthorKey) {
      const count = authorCounts.get(item.primaryAuthorKey) ?? 0;
      if (count >= options.maxPerAuthor) return false;
    }
    return true;
  };

  const commit = (item: InternalScoredCandidate) => {
    selected.push(item);
    pickedKeys.add(item.key);
    if (item.primaryAuthorKey) {
      authorCounts.set(
        item.primaryAuthorKey,
        (authorCounts.get(item.primaryAuthorKey) ?? 0) + 1
      );
    }
    if (item.primaryGenre) {
      genreCounts.set(
        item.primaryGenre,
        (genreCounts.get(item.primaryGenre) ?? 0) + 1
      );
    }
  };

  while (selected.length < options.limit) {
    // Optionally reserve one late-middle slot for a strong adjacent-genre discovery
    const shouldTryAdjacent =
      options.reserveAdjacentSlot &&
      options.limit >= 5 &&
      selected.length === Math.min(options.limit - 1, 4) &&
      !selected.some((item) => Boolean(item.matchedAdjacent));

    let bestItem: InternalScoredCandidate | null = null;
    let bestEffective = -Infinity;

    if (shouldTryAdjacent) {
      for (const item of remaining) {
        if (!item.matchedAdjacent || !canPick(item)) continue;
        const raw = scoreGetter(item);
        if (raw < 0.35) continue;
        if (raw > bestEffective) {
          bestEffective = raw;
          bestItem = item;
        }
      }
    }

    if (!bestItem) {
      for (const item of remaining) {
        if (!canPick(item)) continue;
        const gCount = item.primaryGenre
          ? (genreCounts.get(item.primaryGenre) ?? 0)
          : 0;
        const effective =
          scoreGetter(item) * Math.pow(options.genreDecay, gCount);
        if (effective > bestEffective) {
          bestEffective = effective;
          bestItem = item;
        }
      }
    }

    if (!bestItem) break;
    commit(bestItem);
  }

  return selected;
}

export function rankDiscoveryCandidates(
  inputs: DiscoveryCandidateInput[],
  profile: TasteProfile,
  exclusionIndex: LibraryExclusionIndex,
  options: RankDiscoveryOptions = {}
): RankedDiscoveryResult {
  const limit = Math.min(Math.max(options.limit ?? 10, 1), 24);
  const popularLimit = Math.min(Math.max(options.popularLimit ?? 8, 1), 20);
  const refreshSeed = Math.max(0, Math.floor(options.refreshSeed ?? 0));

  const merged = mergeInputPool(inputs);
  const scored: InternalScoredCandidate[] = [];

  for (const entry of merged) {
    const { candidate } = entry;
    if (isLowQualityDiscoveryCandidate(candidate)) continue;
    if (!profile.hasNonLatinLibraryBooks && !/[a-zA-Z]/.test(candidate.title)) {
      continue;
    }
    if (isBookInLibrary(candidate, exclusionIndex)) continue;

    const popularityScore = computePopularityScore(
      candidate,
      entry.inTrendingPool,
      entry.inPopularPool
    );
    const qualityScore = computeQualityScore(candidate);

    // Author affinity
    const candidateAuthors =
      candidate.authors.length > 0
        ? candidate.authors
        : splitAuthors(candidate.author);
    let authorAffinity = 0;
    let matchedAuthor: string | undefined;
    for (const author of candidateAuthors) {
      const key = normalizeAuthorKey(author);
      const weight = profile.authorKeyWeightMap.get(key);
      if (weight !== undefined && weight > authorAffinity) {
        authorAffinity = weight;
        matchedAuthor = profile.authorDisplayByKey.get(key) ?? author;
      }
    }

    // Genre & adjacent-genre affinity
    const candidateGenres = extractCandidateCuratedGenres(
      candidate,
      entry.seedGenre ?? entry.seedAdjacentGenre
    );
    const matchedGenres: string[] = [];
    let bestGenreAffinity = 0;
    for (const g of candidateGenres) {
      const weight = profile.genreWeightMap.get(g);
      if (weight !== undefined) {
        matchedGenres.push(g);
        if (weight > bestGenreAffinity) bestGenreAffinity = weight;
      }
    }
    matchedGenres.sort(
      (a, b) =>
        (profile.genreWeightMap.get(b) ?? 0) -
        (profile.genreWeightMap.get(a) ?? 0)
    );

    let matchedAdjacent: { genre: string; sourceGenre: string } | undefined;
    let adjacentAffinity = 0;
    if (matchedGenres.length === 0) {
      for (const g of candidateGenres) {
        const adj = profile.adjacentWeightMap.get(g);
        if (adj && adj.weight > adjacentAffinity) {
          adjacentAffinity = adj.weight;
          matchedAdjacent = { genre: g, sourceGenre: adj.sourceGenre };
        }
      }
    }

    const multiGenreBonus = matchedGenres.length >= 2 ? 1 : 0;
    const affinityScore = Math.max(
      0,
      Math.min(
        1,
        0.55 * bestGenreAffinity +
          0.5 * authorAffinity +
          0.32 * adjacentAffinity +
          0.12 * multiGenreBonus
      )
    );

    const juvenilePenalty =
      !profile.hasJuvenileInterest && isJuvenileNoise(candidate) ? 0.28 : 0;
    const jitter = deterministicJitter(entry.key, refreshSeed);

    const recRaw =
      profile.mode === "personalized"
        ? 0.5 * affinityScore + 0.35 * popularityScore + 0.15 * qualityScore
        : 0.72 * popularityScore + 0.28 * qualityScore;
    const popRaw =
      profile.mode === "personalized"
        ? 0.68 * popularityScore +
          0.2 * affinityScore +
          0.12 * qualityScore +
          (entry.inTrendingPool ? 0.08 : 0)
        : 0.78 * popularityScore +
          0.22 * qualityScore +
          (entry.inTrendingPool ? 0.08 : 0);

    const recScore = Math.max(
      0,
      Math.min(1, recRaw - juvenilePenalty + jitter)
    );
    const popScore = Math.max(
      0,
      Math.min(1, popRaw - juvenilePenalty + jitter * 0.5)
    );

    const primaryGenre =
      matchedGenres[0] ??
      candidate.genre ??
      candidateGenres[0] ??
      entry.seedGenre ??
      entry.seedAdjacentGenre;

    scored.push({
      key: entry.key,
      candidate: {
        ...candidate,
        genre: candidate.genre ?? primaryGenre,
      },
      inTrendingPool: entry.inTrendingPool,
      inPopularPool: entry.inPopularPool,
      seedGenre: entry.seedGenre,
      seedAuthor: entry.seedAuthor,
      seedAdjacentGenre: entry.seedAdjacentGenre,
      popularityScore: Math.round(popularityScore * 1000) / 1000,
      affinityScore: Math.round(affinityScore * 1000) / 1000,
      recScore,
      popScore,
      primaryAuthorKey: candidateAuthors[0]
        ? normalizeAuthorKey(candidateAuthors[0])
        : "",
      primaryGenre,
      matchedAuthor,
      matchedGenres,
      matchedAdjacent,
    });
  }

  // When personalized, keep "Recommended for you" anchored to candidates that
  // actually match the user's library (author, genre, or adjacent genre), so
  // unrelated trending/popular titles remain in "Popular books".
  const primaryRecPool =
    profile.mode === "personalized"
      ? scored.filter((item) => item.affinityScore > 0)
      : scored;

  const chosenRecs = selectDiverse(primaryRecPool, (item) => item.recScore, {
    limit,
    maxPerAuthor: 2,
    genreDecay: 0.84,
    reserveAdjacentSlot: profile.mode === "personalized",
  });

  const recKeys = new Set(chosenRecs.map((item) => item.key));
  const chosenPopular = selectDiverse(scored, (item) => item.popScore, {
    limit: popularLimit,
    maxPerAuthor: 1,
    genreDecay: 0.88,
    excludeKeys: recKeys,
  });

  const toPublicRec = (
    item: InternalScoredCandidate,
    context: "recommendation" | "popular"
  ): DiscoveryRecommendation => {
    const score =
      Math.round(
        (context === "recommendation" ? item.recScore : item.popScore) * 100
      );
    const reasonMeta = buildRecommendationReason(item, context);
    return {
      ...item.candidate,
      score,
      popularityScore: item.popularityScore,
      affinityScore: item.affinityScore,
      reason: reasonMeta.reason,
      reasonKind: reasonMeta.reasonKind,
      matchedGenre: reasonMeta.matchedGenre,
      matchedAuthor: reasonMeta.matchedAuthor,
    };
  };

  return {
    recommendations: chosenRecs.map((item) =>
      toPublicRec(item, "recommendation")
    ),
    popular: chosenPopular.map((item) => toPublicRec(item, "popular")),
  };
}
