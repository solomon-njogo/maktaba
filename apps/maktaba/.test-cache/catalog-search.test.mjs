// server/catalog-search.test.ts
import assert from "node:assert/strict";
import { describe, it } from "node:test";

// lib/genres.ts
var CURATED_GENRES = [
  "Literary Fiction",
  "Sci-Fi",
  "Fantasy",
  "Mystery & Thriller",
  "Historical Fiction",
  "Romance",
  "Horror",
  "Biography & Memoir",
  "History",
  "Philosophy",
  "Psychology",
  "Science & Tech",
  "Business & Economics",
  "Self-Help",
  "Religion & Spirituality",
  "Essays",
  "Poetry",
  "Arts"
];
var CURATED_BY_LOWER = new Map(
  CURATED_GENRES.map((genre) => [genre.toLowerCase(), genre])
);
var NOISE_PATTERNS = [
  /^accessible book$/i,
  /^protected daisy$/i,
  /^in library$/i,
  /^lending library$/i,
  /^overdrive$/i,
  /^large type books?$/i,
  /^new york times/i,
  /^nyt:/i,
  /^bestseller/i,
  /^award/i,
  /^open library/i,
  /^reading level/i,
  /^general$/i,
  /^nonfiction$/i,
  /^non-fiction$/i
];
var GENRE_RULES = [
  {
    genre: "Sci-Fi",
    patterns: [
      /\bsci[- ]?fi\b/i,
      /\bscience fiction\b/i,
      /\bcyberpunk\b/i,
      /\bdystopi/i,
      /\bspace opera\b/i,
      /\bspeculative fiction\b/i
    ]
  },
  {
    genre: "Fantasy",
    patterns: [/\bfantasy\b/i, /\bmagical realism\b/i, /\bsword & sorcery\b/i]
  },
  {
    genre: "Mystery & Thriller",
    patterns: [
      /\bmystery\b/i,
      /\bthriller/i,
      /\bsuspense\b/i,
      /\bdetective\b/i,
      /\bcrime\b/i,
      /\bespionage\b/i,
      /\btrue crime\b/i
    ]
  },
  {
    genre: "Historical Fiction",
    patterns: [/\bhistorical fiction\b/i, /\bfiction\s*\/\s*historical\b/i]
  },
  {
    genre: "Romance",
    patterns: [/\bromance\b/i, /\blove stor/i]
  },
  {
    genre: "Horror",
    patterns: [/\bhorror\b/i, /\bgothic\b/i, /\bghost stor/i]
  },
  {
    genre: "Biography & Memoir",
    patterns: [
      /\bbiograph/i,
      /\bautobiograph/i,
      /\bmemoir/i,
      /\bdiaries\b/i,
      /\bpersonal narratives\b/i
    ]
  },
  {
    genre: "Philosophy",
    patterns: [/\bphilosoph/i, /\bethics\b/i, /\bmetaphysics\b/i, /\bstoicism\b/i]
  },
  {
    genre: "Psychology",
    patterns: [/\bpsycholog/i, /\bcognitive\b/i, /\bbehavioral\b/i, /\bneuroscience\b/i]
  },
  {
    genre: "Business & Economics",
    patterns: [
      /\bbusiness\b/i,
      /\beconomics?\b/i,
      /\bfinance\b/i,
      /\bmanagement\b/i,
      /\bentrepreneur/i,
      /\binvesting\b/i,
      /\bmarketing\b/i,
      /\bleadership\b/i
    ]
  },
  {
    genre: "Science & Tech",
    patterns: [
      /\bcomputers?\b/i,
      /\btechnology\b/i,
      /\bengineering\b/i,
      /\bprogramming\b/i,
      /\bsoftware\b/i,
      /\bmathematics\b/i,
      /\bphysics\b/i,
      /\bbiology\b/i,
      /\bchemistry\b/i,
      /\bastronomy\b/i,
      /\bscience\b/i,
      /\bnature\b/i,
      /\bmedical\b/i
    ]
  },
  {
    genre: "Self-Help",
    patterns: [
      /\bself[- ]help\b/i,
      /\bpersonal growth\b/i,
      /\bself[- ]improvement\b/i,
      /\bproductivity\b/i,
      /\bhealth & fitness\b/i,
      /\bwellness\b/i
    ]
  },
  {
    genre: "Religion & Spirituality",
    patterns: [
      /\breligion\b/i,
      /\bspiritual/i,
      /\btheolog/i,
      /\bbible\b/i,
      /\bchristian/i,
      /\bislam/i,
      /\bbuddhis/i,
      /\bjudaism\b/i,
      /\bhindu/i,
      /\bmythology\b/i
    ]
  },
  {
    genre: "Poetry",
    patterns: [/\bpoetry\b/i, /\bpoems?\b/i]
  },
  {
    genre: "Essays",
    patterns: [
      /\bessays?\b/i,
      /\bliterary collections\b/i,
      /\bliterary criticism\b/i,
      /\bjournalism\b/i,
      /\bcurrent events\b/i,
      /\bpolitical science\b/i,
      /\bsocial science\b/i,
      /\bsociology\b/i
    ]
  },
  {
    genre: "Arts",
    patterns: [
      /\bart\b/i,
      /\barts\b/i,
      /\barchitecture\b/i,
      /\bdesign\b/i,
      /\bmusic\b/i,
      /\bphotography\b/i,
      /\bperforming arts\b/i,
      /\bfilm\b/i,
      /\bcinema\b/i,
      /\bcomics?\b/i,
      /\bgraphic novels?\b/i,
      /\bcooking\b/i,
      /\btravel\b/i
    ]
  },
  {
    genre: "History",
    patterns: [/\bhistory\b/i, /\bhistorical\b/i, /\bcivilization\b/i, /\bwar\b/i]
  },
  {
    genre: "Literary Fiction",
    patterns: [
      /\bliterary fiction\b/i,
      /\bclassics?\b/i,
      /\bshort stories\b/i,
      /\bnovels?\b/i,
      /\bfiction\b/i
    ]
  }
];
function filterRawGenres(rawGenres) {
  const out = [];
  const seen = /* @__PURE__ */ new Set();
  for (const raw of rawGenres) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    if (NOISE_PATTERNS.some((pattern) => pattern.test(trimmed))) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(trimmed);
  }
  return out;
}
function mapRawGenresToCurated(rawGenres) {
  const cleaned = filterRawGenres(rawGenres);
  if (cleaned.length === 0) return void 0;
  for (const raw of cleaned) {
    const exact = CURATED_BY_LOWER.get(raw.toLowerCase());
    if (exact) return exact;
  }
  for (const rule of GENRE_RULES) {
    for (const raw of cleaned) {
      if (rule.patterns.some((pattern) => pattern.test(raw))) {
        return rule.genre;
      }
    }
  }
  return void 0;
}

// lib/isbn.ts
function cleanIsbnString(isbn) {
  return isbn.replace(/[-\s]/g, "").toUpperCase();
}
var ISBN_10 = /^[0-9]{9}[0-9Xx]$/;
var ISBN_13 = /^[0-9]{13}$/;
function isCompleteIsbn(cleaned) {
  if (cleaned.length === 10) return ISBN_10.test(cleaned);
  if (cleaned.length === 13) return ISBN_13.test(cleaned);
  return false;
}
function isbn10ToIsbn13(raw) {
  const cleaned = cleanIsbnString(raw);
  if (cleaned.length !== 10 || !ISBN_10.test(cleaned)) return null;
  const core = `978${cleaned.slice(0, 9)}`;
  let sum = 0;
  for (let i = 0; i < 12; i += 1) {
    const digit = Number(core[i]);
    sum += i % 2 === 0 ? digit : digit * 3;
  }
  const check = (10 - sum % 10) % 10;
  return `${core}${check}`;
}
function normalizeToIsbn13(raw) {
  const cleaned = cleanIsbnString(raw);
  if (cleaned.length === 13 && ISBN_13.test(cleaned)) return cleaned;
  if (cleaned.length === 10 && ISBN_10.test(cleaned)) {
    return isbn10ToIsbn13(cleaned);
  }
  return null;
}

// server/http-error.ts
var HttpError = class extends Error {
  status;
  constructor(status, message) {
    super(message);
    this.name = "HttpError";
    this.status = status;
  }
};

// server/catalog-search.ts
var SEARCH_TIMEOUT_MS = 5e3;
var DEFAULT_LIMIT = 12;
var MAX_LIMIT = 20;
var CATALOG_HEADERS = {
  Accept: "application/json",
  "User-Agent": "Maktaba/1.0 (https://github.com/solomon-njogo/maktaba)"
};
var DESCRIPTION_PRIORITY = [
  "google-books",
  "hardcover",
  "isbndb",
  "big-book",
  "open-library"
];
var GENRE_PRIORITY = [
  "google-books",
  "hardcover",
  "isbndb",
  "open-library",
  "big-book"
];
var COVER_PRIORITY = [
  "hardcover",
  "google-books",
  "isbndb",
  "big-book",
  "open-library"
];
var ISBN_PRIORITY = [
  "isbndb",
  "open-library",
  "google-books",
  "hardcover",
  "big-book"
];
function toHttpsUrl(value) {
  return value.replace(/^http:\/\//i, "https://");
}
function catalogIsbnFromQuery(raw) {
  const cleaned = cleanIsbnString(raw.trim());
  return isCompleteIsbn(cleaned) ? cleaned : null;
}
function cleanDescription(raw) {
  if (typeof raw !== "string") return void 0;
  const text = raw.replace(/<br\s*\/?>/gi, "\n").replace(/<\/p>/gi, "\n\n").replace(/<[^>]+>/g, " ").replace(/&nbsp;/gi, " ").replace(/&amp;/gi, "&").replace(/&quot;/gi, '"').replace(/&#39;|&apos;/gi, "'").replace(/&lt;/gi, "<").replace(/&gt;/gi, ">").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").replace(/[ \t]{2,}/g, " ").trim();
  return text || void 0;
}
function extractYear(raw) {
  if (typeof raw === "number" && Number.isFinite(raw)) return String(raw);
  if (typeof raw !== "string") return void 0;
  const match = raw.match(/\b(1[0-9]{3}|20[0-9]{2})\b/);
  return match?.[1];
}
function googleBooksCover(info) {
  const links = info.imageLinks;
  if (!links) return void 0;
  const url = links.extraLarge ?? links.large ?? links.medium ?? links.small ?? links.thumbnail ?? links.smallThumbnail;
  return url ? toHttpsUrl(url) : void 0;
}
function extractGoogleIsbns(info) {
  let isbn13;
  let isbn10;
  for (const id of info.industryIdentifiers ?? []) {
    const cleaned = cleanIsbnString(id.identifier ?? "");
    if (!isCompleteIsbn(cleaned)) continue;
    if (cleaned.length === 13 && !isbn13) isbn13 = cleaned;
    if (cleaned.length === 10 && !isbn10) isbn10 = cleaned;
  }
  if (!isbn13 && isbn10) {
    isbn13 = normalizeToIsbn13(isbn10) ?? void 0;
  }
  return { isbn13, isbn10 };
}
function pickBestIsbnsFromList(rawList) {
  let isbn13;
  let isbn10;
  for (const raw of rawList ?? []) {
    const cleaned = cleanIsbnString(raw);
    if (!isCompleteIsbn(cleaned)) continue;
    if (cleaned.length === 13 && !isbn13) isbn13 = cleaned;
    if (cleaned.length === 10 && !isbn10) isbn10 = cleaned;
    if (isbn13 && isbn10) break;
  }
  if (!isbn13 && isbn10) {
    isbn13 = normalizeToIsbn13(isbn10) ?? void 0;
  }
  return { isbn13, isbn10 };
}
async function fetchJsonSafe(url, source, init = {}, timeoutMs = SEARCH_TIMEOUT_MS) {
  try {
    const response = await fetch(url, {
      ...init,
      headers: {
        ...CATALOG_HEADERS,
        ...init.headers
      },
      signal: AbortSignal.timeout(timeoutMs)
    });
    if (!response.ok) {
      console.warn(`${source} responded with status ${response.status}`);
      return null;
    }
    return await response.json();
  } catch (error) {
    console.warn(
      `${source} request failed${error instanceof Error ? `: ${error.message}` : ""}`
    );
    return null;
  }
}
var googleBooksAdapter = {
  id: "google-books",
  alwaysOn: true,
  isEnabled: () => true,
  async search(query, limit) {
    const isbn = catalogIsbnFromQuery(query);
    const params = new URLSearchParams({
      q: isbn ? `isbn:${isbn}` : query,
      maxResults: String(Math.min(limit, 20)),
      printType: "books"
    });
    const apiKey = process.env.GOOGLE_BOOKS_API_KEY?.trim();
    if (apiKey) {
      params.set("key", apiKey);
    }
    const url = `https://www.googleapis.com/books/v1/volumes?${params.toString()}`;
    const data = await fetchJsonSafe(
      url,
      "Google Books"
    );
    if (!data?.items?.length) return [];
    const out = [];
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
        publisher: info.publisher?.trim() || void 0
      });
    }
    return out;
  }
};
var openLibraryAdapter = {
  id: "open-library",
  alwaysOn: true,
  isEnabled: () => true,
  async search(query, limit) {
    const isbn = catalogIsbnFromQuery(query);
    const params = new URLSearchParams({
      limit: String(Math.min(limit, 20)),
      fields: "key,title,author_name,isbn,cover_i,subject,first_publish_year,publisher"
    });
    if (isbn) {
      params.set("isbn", isbn);
    } else {
      params.set("q", query);
    }
    const url = `https://openlibrary.org/search.json?${params.toString()}`;
    const data = await fetchJsonSafe(
      url,
      "Open Library"
    );
    if (!data?.docs?.length) return [];
    const out = [];
    for (const doc of data.docs) {
      const title = doc.title?.trim();
      if (!title) continue;
      const { isbn13, isbn10 } = pickBestIsbnsFromList(doc.isbn);
      const coverUrl = typeof doc.cover_i === "number" ? `https://covers.openlibrary.org/b/id/${doc.cover_i}-L.jpg` : isbn13 ? `https://covers.openlibrary.org/b/isbn/${isbn13}-L.jpg` : void 0;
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
        publisher: doc.publisher?.[0]?.trim() || void 0,
        openLibraryWorkKey: doc.key?.startsWith("/works/") ? doc.key : void 0
      });
    }
    return out;
  }
};
var hardcoverAdapter = {
  id: "hardcover",
  alwaysOn: false,
  isEnabled: () => Boolean(process.env.HARDCOVER_API_KEY?.trim()),
  async search(query, limit) {
    const token = process.env.HARDCOVER_API_KEY?.trim();
    if (!token) return [];
    const isbn = catalogIsbnFromQuery(query);
    const gql = {
      query: `query SearchBooks($q: String!, $perPage: Int!) {
        search(query: $q, query_type: "Book", per_page: $perPage, page: 1) {
          results
        }
      }`,
      variables: { q: isbn ?? query, perPage: Math.min(limit, 12) }
    };
    const data = await fetchJsonSafe(
      "https://api.hardcover.app/v1/graphql",
      "Hardcover",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: token.startsWith("Bearer ") ? token : `Bearer ${token}`
        },
        body: JSON.stringify(gql)
      }
    );
    const hits = data?.data?.search?.results?.hits ?? [];
    const out = [];
    for (const hit of hits) {
      const doc = hit.document;
      const title = doc?.title?.trim();
      if (!title || !doc) continue;
      const { isbn13, isbn10 } = pickBestIsbnsFromList(doc.isbns);
      out.push({
        source: "hardcover",
        providerId: doc.id !== void 0 ? String(doc.id) : void 0,
        title,
        authors: (doc.author_names ?? []).map((a) => a.trim()).filter(Boolean),
        isbn13,
        isbn10,
        description: cleanDescription(doc.description),
        rawGenres: filterRawGenres(doc.genres ?? []),
        coverUrl: doc.image?.url ? toHttpsUrl(doc.image.url) : void 0,
        publishYear: extractYear(doc.release_year)
      });
    }
    return out;
  }
};
var isbnDbAdapter = {
  id: "isbndb",
  alwaysOn: false,
  isEnabled: () => Boolean(process.env.ISBNDB_API_KEY?.trim()),
  async search(query, limit) {
    const apiKey = process.env.ISBNDB_API_KEY?.trim();
    if (!apiKey) return [];
    const isbn = catalogIsbnFromQuery(query);
    const term = isbn ?? query.trim();
    const url = `https://api2.isbndb.com/books/${encodeURIComponent(term)}?pageSize=${Math.min(limit, 15)}`;
    const data = await fetchJsonSafe(url, "ISBNdb", {
      headers: { Authorization: apiKey }
    });
    const out = [];
    for (const item of data?.books ?? []) {
      const title = item.title?.trim();
      if (!title) continue;
      const { isbn13, isbn10 } = pickBestIsbnsFromList(
        [item.isbn13, item.isbn].filter(Boolean)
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
        coverUrl: item.image ? toHttpsUrl(item.image) : void 0,
        publishYear: extractYear(item.date_published),
        publisher: item.publisher?.trim() || void 0
      });
    }
    return out;
  }
};
var bigBookAdapter = {
  id: "big-book",
  alwaysOn: false,
  isEnabled: () => Boolean(process.env.BIG_BOOK_API_KEY?.trim()),
  async search(query, limit) {
    const apiKey = process.env.BIG_BOOK_API_KEY?.trim();
    if (!apiKey) return [];
    const isbn = catalogIsbnFromQuery(query);
    const params = new URLSearchParams({
      query: isbn ?? query,
      number: String(Math.min(limit, 12))
    });
    const url = `https://api.bigbookapi.com/search-books?${params.toString()}`;
    const data = await fetchJsonSafe(url, "Big Book API", {
      headers: { "x-api-key": apiKey }
    });
    const out = [];
    for (const group of data?.books ?? []) {
      const item = group?.[0];
      const title = item?.title?.trim();
      if (!title || !item) continue;
      out.push({
        source: "big-book",
        providerId: item.id !== void 0 ? String(item.id) : void 0,
        title,
        authors: (item.authors ?? []).map((a) => a.name?.trim() ?? "").filter(Boolean),
        rawGenres: [],
        coverUrl: item.image ? toHttpsUrl(item.image) : void 0
      });
    }
    return out;
  }
};
var ALL_ADAPTERS = [
  googleBooksAdapter,
  openLibraryAdapter,
  hardcoverAdapter,
  isbnDbAdapter,
  bigBookAdapter
];
function normalizeTitleForMatch(title) {
  return title.toLowerCase().split(":")[0].replace(/\([^)]*\)/g, " ").replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
}
function normalizeAuthorLastName(authors) {
  const first = authors[0]?.trim().toLowerCase() ?? "";
  if (!first) return "";
  const parts = first.replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter(Boolean);
  return parts[parts.length - 1] ?? "";
}
function titleAuthorKey(title, authors) {
  const normTitle = normalizeTitleForMatch(title);
  const lastAuthor = normalizeAuthorLastName(authors);
  if (!normTitle || !lastAuthor) return null;
  return `${normTitle}::${lastAuthor}`;
}
function pickByPriority(items, priority, getter) {
  for (const source of priority) {
    for (const item of items) {
      if (item.source !== source) continue;
      const value = getter(item);
      if (value !== void 0) return value;
    }
  }
  for (const item of items) {
    const value = getter(item);
    if (value !== void 0) return value;
  }
  return void 0;
}
function computeMissingFields(candidate) {
  const missing = [];
  if (!candidate.description) missing.push("description");
  if (!candidate.coverUrl) missing.push("cover");
  if (!candidate.isbn) missing.push("isbn");
  return missing;
}
function mergeProviderCandidates(candidates, limit = DEFAULT_LIMIT) {
  const groups = [];
  const byIsbn13 = /* @__PURE__ */ new Map();
  const byTitleAuthor = /* @__PURE__ */ new Map();
  for (const item of candidates) {
    const isbn13 = item.isbn13 ?? (item.isbn10 ? normalizeToIsbn13(item.isbn10) ?? void 0 : void 0);
    const taKey = titleAuthorKey(item.title, item.authors);
    let groupIndex;
    if (isbn13 && byIsbn13.has(isbn13)) {
      groupIndex = byIsbn13.get(isbn13);
    } else if (taKey && byTitleAuthor.has(taKey)) {
      groupIndex = byTitleAuthor.get(taKey);
    }
    if (groupIndex === void 0) {
      groupIndex = groups.length;
      groups.push([item]);
    } else {
      groups[groupIndex].push(item);
    }
    if (isbn13 && !byIsbn13.has(isbn13)) byIsbn13.set(isbn13, groupIndex);
    if (taKey && !byTitleAuthor.has(taKey)) byTitleAuthor.set(taKey, groupIndex);
  }
  const merged = groups.map((group, idx) => {
    const sources = [];
    for (const item of group) {
      if (!sources.includes(item.source)) sources.push(item.source);
    }
    const title = pickByPriority(group, DESCRIPTION_PRIORITY, (i) => i.title) ?? group[0].title;
    const authors = pickByPriority(
      group,
      DESCRIPTION_PRIORITY,
      (i) => i.authors.length > 0 ? i.authors : void 0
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
    const openLibraryWorkKey = group.find((i) => i.openLibraryWorkKey)?.openLibraryWorkKey;
    const orderedRawGenres = [];
    for (const source of GENRE_PRIORITY) {
      for (const item of group) {
        if (item.source === source && item.rawGenres.length > 0) {
          orderedRawGenres.push(...item.rawGenres);
        }
      }
    }
    const rawGenres = filterRawGenres(orderedRawGenres);
    const genre = mapRawGenresToCurated(rawGenres);
    const stableId = isbn13 ?? isbn10 ?? group[0].providerId ?? `candidate-${idx}-${normalizeTitleForMatch(title)}`;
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
      missingFields: computeMissingFields({ description, coverUrl, isbn })
    };
  });
  return merged.slice(0, Math.min(Math.max(limit, 1), MAX_LIMIT));
}
async function searchGlobalCatalog(rawQuery, rawLimit, adapters = ALL_ADAPTERS) {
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
  const allCandidates = [];
  const providersUsed = [];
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
    providersUsed
  };
}

// server/catalog-search.test.ts
describe("catalogIsbnFromQuery", () => {
  it("accepts complete ISBN-13 and ISBN-10, including hyphenated input", () => {
    assert.equal(catalogIsbnFromQuery("9780441172719"), "9780441172719");
    assert.equal(catalogIsbnFromQuery("978-0-441-17271-9"), "9780441172719");
    assert.equal(catalogIsbnFromQuery("0441172717"), "0441172717");
  });
  it("returns null for titles, authors, and partial ISBN-like input", () => {
    assert.equal(catalogIsbnFromQuery("Dune"), null);
    assert.equal(catalogIsbnFromQuery("Frank Herbert"), null);
    assert.equal(catalogIsbnFromQuery("978044"), null);
    assert.equal(catalogIsbnFromQuery(""), null);
  });
});
describe("mergeProviderCandidates", () => {
  it("merges records across providers by normalized ISBN-13 and applies field priority", () => {
    const olHit = {
      source: "open-library",
      providerId: "/works/OL123W",
      title: "Dune",
      authors: ["Frank Herbert"],
      isbn13: "9780441172719",
      rawGenres: ["Accessible book", "Desert planets", "Fiction"],
      coverUrl: "https://covers.openlibrary.org/b/id/1-L.jpg",
      openLibraryWorkKey: "/works/OL123W"
    };
    const googleHit = {
      source: "google-books",
      providerId: "gb-1",
      title: "Dune",
      authors: ["Frank Herbert"],
      isbn10: "0441172717",
      // converts to 9780441172719
      description: "Set on the desert planet Arrakis, Dune is the story of Paul Atreides.",
      rawGenres: ["Fiction / Science Fiction / Space Opera"],
      coverUrl: "https://books.google.com/books/content?id=1"
    };
    const merged = mergeProviderCandidates([olHit, googleHit]);
    assert.equal(merged.length, 1);
    assert.equal(merged[0].isbn13, "9780441172719");
    assert.equal(merged[0].isbn, "9780441172719");
    assert.equal(
      merged[0].description,
      "Set on the desert planet Arrakis, Dune is the story of Paul Atreides."
    );
    assert.equal(merged[0].genre, "Sci-Fi");
    assert.equal(
      merged[0].coverUrl,
      "https://books.google.com/books/content?id=1"
    );
    assert.equal(merged[0].openLibraryWorkKey, "/works/OL123W");
    assert.deepEqual(merged[0].sources, ["open-library", "google-books"]);
    assert.deepEqual(merged[0].missingFields, []);
  });
  it("merges different editions of the same title + author and prefers print ISBN-13", () => {
    const googleEbook = {
      source: "google-books",
      title: "Atomic Habits: An Easy & Proven Way to Build Good Habits",
      authors: ["James Clear"],
      description: "Tiny changes, remarkable results.",
      rawGenres: ["Self-Help / Personal Growth / Success"]
    };
    const olPrint = {
      source: "open-library",
      title: "Atomic Habits",
      authors: ["James Clear"],
      isbn13: "9780735211292",
      rawGenres: ["Habit"],
      coverUrl: "https://covers.openlibrary.org/b/id/999-L.jpg"
    };
    const merged = mergeProviderCandidates([googleEbook, olPrint]);
    assert.equal(merged.length, 1);
    assert.equal(merged[0].isbn13, "9780735211292");
    assert.equal(merged[0].description, "Tiny changes, remarkable results.");
    assert.equal(merged[0].genre, "Self-Help");
    assert.equal(
      merged[0].coverUrl,
      "https://covers.openlibrary.org/b/id/999-L.jpg"
    );
  });
  it("flags missing description and isbn for stage-2 enrichment", () => {
    const partial = {
      source: "open-library",
      title: "Unknown Edition",
      authors: ["Some Author"],
      rawGenres: [],
      openLibraryWorkKey: "/works/OL999W"
    };
    const merged = mergeProviderCandidates([partial]);
    assert.equal(merged.length, 1);
    assert.deepEqual(merged[0].missingFields, ["description", "cover", "isbn"]);
  });
});
describe("searchGlobalCatalog", () => {
  it("runs enabled adapters in parallel and ignores disabled or failing ones", async () => {
    const adapters = [
      {
        id: "google-books",
        alwaysOn: true,
        isEnabled: () => true,
        search: async () => [
          {
            source: "google-books",
            title: "The Hobbit",
            authors: ["J.R.R. Tolkien"],
            isbn13: "9780547928227",
            description: "Bilbo Baggins goes on an adventure.",
            rawGenres: ["Fiction / Fantasy / Epic"]
          }
        ]
      },
      {
        id: "open-library",
        alwaysOn: true,
        isEnabled: () => true,
        search: async () => {
          throw new Error("Simulated timeout");
        }
      },
      {
        id: "hardcover",
        alwaysOn: false,
        isEnabled: () => false,
        search: async () => {
          throw new Error("Should not run");
        }
      }
    ];
    const response = await searchGlobalCatalog("The Hobbit", 5, adapters);
    assert.deepEqual(response.providersUsed, ["google-books"]);
    assert.equal(response.results.length, 1);
    assert.equal(response.results[0].genre, "Fantasy");
  });
  it("normalizes hyphenated ISBN queries before calling adapters", async () => {
    const seen = [];
    const adapters = [
      {
        id: "google-books",
        alwaysOn: true,
        isEnabled: () => true,
        search: async (query) => {
          seen.push(query);
          return [
            {
              source: "google-books",
              title: "Dune",
              authors: ["Frank Herbert"],
              isbn13: "9780441172719",
              rawGenres: ["Fiction / Science Fiction"]
            }
          ];
        }
      }
    ];
    const response = await searchGlobalCatalog("978-0-441-17271-9", 5, adapters);
    assert.deepEqual(seen, ["9780441172719"]);
    assert.equal(response.results[0]?.isbn13, "9780441172719");
  });
});
