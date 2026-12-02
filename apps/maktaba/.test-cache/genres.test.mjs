// lib/genres.test.ts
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

// lib/genres.test.ts
describe("genres mapping", () => {
  it("maps BISAC slash paths to specific fiction subgenres before generic fiction", () => {
    assert.equal(
      mapRawGenresToCurated(["Fiction / Science Fiction / Space Opera"]),
      "Sci-Fi"
    );
    assert.equal(
      mapRawGenresToCurated(["Fiction / Fantasy / Epic"]),
      "Fantasy"
    );
    assert.equal(
      mapRawGenresToCurated(["Fiction / Mystery & Detective / General"]),
      "Mystery & Thriller"
    );
    assert.equal(
      mapRawGenresToCurated(["Fiction / Historical / General"]),
      "Historical Fiction"
    );
  });
  it("maps common nonfiction BISAC categories cleanly", () => {
    assert.equal(
      mapRawGenresToCurated(["Biography & Autobiography / Memoirs"]),
      "Biography & Memoir"
    );
    assert.equal(
      mapRawGenresToCurated(["Computers / Software Development & Engineering"]),
      "Science & Tech"
    );
    assert.equal(
      mapRawGenresToCurated(["Business & Economics / Leadership"]),
      "Business & Economics"
    );
    assert.equal(mapRawGenresToCurated(["Philosophy / Ethics"]), "Philosophy");
  });
  it("ignores noisy Open Library subjects and finds the real genre", () => {
    assert.equal(
      mapRawGenresToCurated([
        "Accessible book",
        "Protected DAISY",
        "New York Times bestseller",
        "In library",
        "World history"
      ]),
      "History"
    );
    assert.deepEqual(
      filterRawGenres(["Accessible book", "Protected DAISY", "Poetry"]),
      ["Poetry"]
    );
  });
  it("falls back to Literary Fiction for generic Fiction and returns undefined for unknown", () => {
    assert.equal(mapRawGenresToCurated(["Fiction"]), "Literary Fiction");
    assert.equal(mapRawGenresToCurated(["Accessible book"]), void 0);
    assert.ok(CURATED_GENRES.length >= 15);
  });
});
describe("isbn10ToIsbn13", () => {
  it("converts ISBN-10 (including X check digit) to canonical ISBN-13", () => {
    assert.equal(isbn10ToIsbn13("0-306-40615-2"), "9780306406157");
    assert.equal(isbn10ToIsbn13("043942089X"), "9780439420891");
    assert.equal(normalizeToIsbn13("978-0-306-40615-7"), "9780306406157");
    assert.equal(normalizeToIsbn13("0306406152"), "9780306406157");
    assert.equal(normalizeToIsbn13("invalid"), null);
  });
});
