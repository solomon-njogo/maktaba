export const CURATED_GENRES = [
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
  "Arts",
] as const;

export type CuratedGenre = (typeof CURATED_GENRES)[number];

const CURATED_BY_LOWER = new Map<string, CuratedGenre>(
  CURATED_GENRES.map((genre) => [genre.toLowerCase(), genre])
);

const NOISE_PATTERNS = [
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
  /^non-fiction$/i,
];

type GenreRule = {
  genre: CuratedGenre;
  patterns: RegExp[];
};

/**
 * Ordered from most specific (fiction subgenres, distinct nonfiction domains)
 * to broadest fallback ("fiction" -> "Literary Fiction") so BISAC strings like
 * "Fiction / Science Fiction / Space Opera" map to "Sci-Fi" rather than "Literary Fiction".
 */
const GENRE_RULES: GenreRule[] = [
  {
    genre: "Sci-Fi",
    patterns: [
      /\bsci[- ]?fi\b/i,
      /\bscience fiction\b/i,
      /\bcyberpunk\b/i,
      /\bdystopi/i,
      /\bspace opera\b/i,
      /\bspeculative fiction\b/i,
    ],
  },
  {
    genre: "Fantasy",
    patterns: [/\bfantasy\b/i, /\bmagical realism\b/i, /\bsword & sorcery\b/i],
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
      /\btrue crime\b/i,
    ],
  },
  {
    genre: "Historical Fiction",
    patterns: [/\bhistorical fiction\b/i, /\bfiction\s*\/\s*historical\b/i],
  },
  {
    genre: "Romance",
    patterns: [/\bromance\b/i, /\blove stor/i],
  },
  {
    genre: "Horror",
    patterns: [/\bhorror\b/i, /\bgothic\b/i, /\bghost stor/i],
  },
  {
    genre: "Biography & Memoir",
    patterns: [
      /\bbiograph/i,
      /\bautobiograph/i,
      /\bmemoir/i,
      /\bdiaries\b/i,
      /\bpersonal narratives\b/i,
    ],
  },
  {
    genre: "Philosophy",
    patterns: [/\bphilosoph/i, /\bethics\b/i, /\bmetaphysics\b/i, /\bstoicism\b/i],
  },
  {
    genre: "Psychology",
    patterns: [/\bpsycholog/i, /\bcognitive\b/i, /\bbehavioral\b/i, /\bneuroscience\b/i],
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
      /\bleadership\b/i,
    ],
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
      /\bmedical\b/i,
    ],
  },
  {
    genre: "Self-Help",
    patterns: [
      /\bself[- ]help\b/i,
      /\bpersonal growth\b/i,
      /\bself[- ]improvement\b/i,
      /\bproductivity\b/i,
      /\bhealth & fitness\b/i,
      /\bwellness\b/i,
    ],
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
      /\bmythology\b/i,
    ],
  },
  {
    genre: "Poetry",
    patterns: [/\bpoetry\b/i, /\bpoems?\b/i],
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
      /\bsociology\b/i,
    ],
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
      /\btravel\b/i,
    ],
  },
  {
    genre: "History",
    patterns: [/\bhistory\b/i, /\bhistorical\b/i, /\bcivilization\b/i, /\bwar\b/i],
  },
  {
    genre: "Literary Fiction",
    patterns: [
      /\bliterary fiction\b/i,
      /\bclassics?\b/i,
      /\bshort stories\b/i,
      /\bnovels?\b/i,
      /\bfiction\b/i,
    ],
  },
];

export function filterRawGenres(rawGenres: string[]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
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

/**
 * Map provider genre strings (BISAC paths, Open Library subjects, Hardcover tags)
 * to Maktaba's curated reader genre list.
 */
export function mapRawGenresToCurated(
  rawGenres: string[]
): CuratedGenre | undefined {
  const cleaned = filterRawGenres(rawGenres);
  if (cleaned.length === 0) return undefined;

  for (const raw of cleaned) {
    const exact = CURATED_BY_LOWER.get(raw.toLowerCase());
    if (exact) return exact;
  }

  // Evaluate specific rules across all cleaned entries before falling back to broader ones
  for (const rule of GENRE_RULES) {
    for (const raw of cleaned) {
      if (rule.patterns.some((pattern) => pattern.test(raw))) {
        return rule.genre;
      }
    }
  }

  return undefined;
}
