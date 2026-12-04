import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  buildExclusionIndex,
  buildRetrievalPlan,
  buildTasteProfile,
  isBookInLibrary,
  isLowQualityDiscoveryCandidate,
  rankDiscoveryCandidates,
  type DiscoveryCandidateInput,
} from "@/lib/discovery-engine";
import type {
  CatalogSearchCandidate,
  DiscoveryLibrarySeed,
} from "@/types/books";

import { discoverBooks, sanitizeLibrarySeeds } from "./discovery";

function makeCandidate(
  overrides: Partial<CatalogSearchCandidate> & { title: string }
): CatalogSearchCandidate {
  const authors = overrides.authors ?? (overrides.author ? [overrides.author] : ["Ada Lovelace"]);
  const isbn13 = overrides.isbn13;
  const isbn = overrides.isbn ?? isbn13 ?? overrides.isbn10;
  return {
    id: overrides.id ?? isbn ?? overrides.title.toLowerCase().replace(/\s+/g, "-"),
    title: overrides.title,
    authors,
    author: overrides.author ?? authors.join(", "),
    isbn13,
    isbn10: overrides.isbn10,
    isbn,
    description: overrides.description ?? "A compelling book.",
    rawGenres: overrides.rawGenres ?? (overrides.genre ? [overrides.genre] : []),
    genre: overrides.genre,
    coverUrl: overrides.coverUrl ?? "https://covers.openlibrary.org/b/id/1-L.jpg",
    sources: overrides.sources ?? ["open-library"],
    missingFields: overrides.missingFields ?? [],
    averageRating: overrides.averageRating,
    ratingsCount: overrides.ratingsCount,
    readingLogCount: overrides.readingLogCount,
    editionCount: overrides.editionCount,
  };
}

describe("buildTasteProfile", () => {
  const fixedNow = Date.parse("2026-12-04T00:00:00Z");

  it("weights Reading and Done higher than TBR and Wishlist, with recency & repeat-author boosts", () => {
    const library: DiscoveryLibrarySeed[] = [
      {
        isbn: "9780441172719",
        title: "Dune",
        author: "Frank Herbert",
        genre: "Sci-Fi",
        status: "Done",
        endDate: "2026-11-25",
      },
      {
        isbn: "9780441172696",
        title: "Dune Messiah",
        author: "Frank Herbert",
        genre: "Fiction / Science Fiction / Space Opera",
        status: "Reading",
        startDate: "2026-12-01",
      },
      {
        isbn: "9780140449334",
        title: "Meditations",
        author: "Marcus Aurelius",
        genre: "Philosophy",
        status: "TBR",
        dateAdded: "2024-01-10",
      },
      {
        isbn: "9780385490818",
        title: "The Handmaid's Tale",
        author: "Margaret Atwood",
        genre: "Literary Fiction",
        status: "To-Buy",
        dateAdded: "2024-01-10",
      },
    ];

    const profile = buildTasteProfile(library, fixedNow);
    assert.equal(profile.mode, "personalized");
    assert.equal(profile.genres[0]?.genre, "Sci-Fi");
    assert.equal(profile.genres[0]?.count, 2);
    assert.equal(profile.genres[1]?.genre, "Philosophy");
    assert.ok(
      (profile.genres[1]?.weight ?? 0) > (profile.genres[2]?.weight ?? 0),
      "TBR should outweigh Wishlist"
    );

    assert.equal(profile.authors[0]?.author, "Frank Herbert");
    assert.equal(profile.authors[0]?.count, 2);

    // Adjacent genres should exclude genres already in top 3 (Sci-Fi, Philosophy, Literary Fiction)
    assert.ok(profile.adjacentGenres.length > 0);
    const top3 = new Set(profile.genres.slice(0, 3).map((g) => g.genre));
    for (const adj of profile.adjacentGenres) {
      assert.ok(!top3.has(adj.genre), `adjacent genre ${adj.genre} should not repeat top 3`);
    }
  });

  it("falls back cleanly to cold-start when library is empty", () => {
    const profile = buildTasteProfile([], fixedNow);
    assert.equal(profile.mode, "cold-start");
    assert.equal(profile.genres.length, 0);
    assert.equal(profile.authors.length, 0);
    assert.ok(profile.suggestedGenres.length >= 8);

    const plan = buildRetrievalPlan(profile, 0);
    assert.equal(plan.genres.length, 0);
    assert.equal(plan.authors.length, 0);
    assert.ok(plan.popularGenres.length >= 2);
  });
});

describe("library exclusion and quality filtering", () => {
  it("excludes owned/wishlisted books by ISBN-13, ISBN-10, and normalized title+author while keeping sequels", () => {
    const library: DiscoveryLibrarySeed[] = [
      {
        isbn: "0441172717", // ISBN-10 for Dune (9780441172719)
        title: "Dune",
        author: "Frank Herbert",
        genre: "Sci-Fi",
        status: "Done",
      },
      {
        isbn: "9780547928227",
        title: "The Hobbit",
        author: "J.R.R. Tolkien",
        genre: "Fantasy",
        status: "TBR",
      },
    ];

    const index = buildExclusionIndex(library);

    // ISBN-13 converted from library ISBN-10
    assert.equal(
      isBookInLibrary(
        makeCandidate({
          title: "Dune (Anniversary Edition)",
          authors: ["Frank Herbert"],
          isbn13: "9780441172719",
        }),
        index
      ),
      true
    );

    // Different edition ISBN, same base title + author last name
    assert.equal(
      isBookInLibrary(
        makeCandidate({
          title: "Dune: Deluxe Hardcover",
          authors: ["F. Herbert"],
          isbn13: "9780593099322",
        }),
        index
      ),
      true
    );

    // Leading article difference
    assert.equal(
      isBookInLibrary(
        makeCandidate({
          title: "Hobbit",
          authors: ["J. R. R. Tolkien"],
          isbn13: "9780000000001",
        }),
        index
      ),
      true
    );

    // Title containing "by <Author>" suffix
    assert.equal(
      isBookInLibrary(
        makeCandidate({
          title: "Dune by Frank Herbert",
          authors: ["Frank Herbert"],
          isbn13: "9780000000002",
        }),
        index
      ),
      true
    );

    // Dash subtitles, diacritics, apostrophes, ampersands, and authorless library entries
    const richIndex = buildExclusionIndex([
      {
        isbn: "9780060883287",
        title: "One Hundred Years of Solitude",
        author: "Gabriel García Márquez",
        status: "Done",
      },
      {
        isbn: "9780141439518",
        title: "Pride & Prejudice",
        author: "Jane Austen",
        status: "TBR",
      },
      {
        isbn: "9780735211292",
        title: "Atomic Habits",
        author: "",
        status: "Reading",
      },
    ]);
    assert.equal(
      isBookInLibrary(
        makeCandidate({
          title: "One Hundred Years of Solitude - 50th Anniversary Edition",
          authors: ["Gabriel Garcia Marquez"],
          isbn13: "9780000000003",
        }),
        richIndex
      ),
      true
    );
    assert.equal(
      isBookInLibrary(
        makeCandidate({
          title: "Pride and Prejudice",
          authors: ["Jane Austen"],
          isbn13: "9780000000004",
        }),
        richIndex
      ),
      true
    );
    assert.equal(
      isBookInLibrary(
        makeCandidate({
          title: "Atomic Habits: An Easy & Proven Way to Build Good Habits",
          authors: ["James Clear"],
          isbn13: "9780000000005",
        }),
        richIndex
      ),
      true
    );

    // Sequel by same author MUST NOT be excluded
    assert.equal(
      isBookInLibrary(
        makeCandidate({
          title: "Dune Messiah",
          authors: ["Frank Herbert"],
          isbn13: "9780593098233",
        }),
        index
      ),
      false
    );
  });

  it("rejects study guides, summaries, box sets, and authorless records", () => {
    assert.equal(
      isLowQualityDiscoveryCandidate(
        makeCandidate({ title: "Summary of Atomic Habits", authors: ["QuickRead"] })
      ),
      true
    );
    assert.equal(
      isLowQualityDiscoveryCandidate(
        makeCandidate({ title: "Dune Study Guide", authors: ["BookCaps"] })
      ),
      true
    );
    assert.equal(
      isLowQualityDiscoveryCandidate(
        makeCandidate({ title: "Foundation Boxed Set", authors: ["Isaac Asimov"] })
      ),
      true
    );
    assert.equal(
      isLowQualityDiscoveryCandidate(
        makeCandidate({ title: "Real Novel", authors: [], author: "" })
      ),
      true
    );
    assert.equal(
      isLowQualityDiscoveryCandidate(
        makeCandidate({ title: "Children of Dune", authors: ["Frank Herbert"] })
      ),
      false
    );
  });
});

describe("rankDiscoveryCandidates", () => {
  const library: DiscoveryLibrarySeed[] = [
    {
      isbn: "9780441172719",
      title: "Dune",
      author: "Frank Herbert",
      genre: "Sci-Fi",
      status: "Done",
      endDate: "2026-11-20",
    },
    {
      isbn: "9780140449334",
      title: "Meditations",
      author: "Marcus Aurelius",
      genre: "Philosophy",
      status: "Reading",
      startDate: "2026-12-01",
    },
  ];

  it("ranks library-aligned popular books above mismatched or juvenile noise, enforces author caps, and keeps recommendations disjoint from popular", () => {
    const profile = buildTasteProfile(library, Date.parse("2026-12-04T00:00:00Z"));
    const exclusion = buildExclusionIndex(library);

    const inputs: DiscoveryCandidateInput[] = [
      // Already owned (must be excluded)
      {
        candidate: makeCandidate({
          title: "Dune",
          authors: ["Frank Herbert"],
          isbn13: "9780441172719",
          genre: "Sci-Fi",
          readingLogCount: 9000,
          averageRating: 4.4,
          ratingsCount: 500,
        }),
        seedAuthor: "Frank Herbert",
      },
      // Favorite author + matching genre (should rank #1)
      {
        candidate: makeCandidate({
          title: "Dune Messiah",
          authors: ["Frank Herbert"],
          isbn13: "9780593098233",
          genre: "Sci-Fi",
          readingLogCount: 3200,
          averageRating: 4.1,
          ratingsCount: 250,
          sources: ["open-library", "google-books"],
        }),
        seedAuthor: "Frank Herbert",
      },
      // 2nd book by same author
      {
        candidate: makeCandidate({
          title: "Children of Dune",
          authors: ["Frank Herbert"],
          isbn13: "9780593098240",
          genre: "Sci-Fi",
          readingLogCount: 2100,
          averageRating: 4.05,
          ratingsCount: 150,
        }),
        seedAuthor: "Frank Herbert",
      },
      // 3rd book by same author (should be capped out of recommendations by maxPerAuthor=2)
      {
        candidate: makeCandidate({
          title: "God Emperor of Dune",
          authors: ["Frank Herbert"],
          isbn13: "9780593098257",
          genre: "Sci-Fi",
          readingLogCount: 1800,
          averageRating: 4.0,
          ratingsCount: 120,
        }),
        seedAuthor: "Frank Herbert",
      },
      // Cross-genre bridge matching BOTH Sci-Fi & Philosophy
      {
        candidate: makeCandidate({
          title: "The Left Hand of Darkness",
          authors: ["Ursula K. Le Guin"],
          isbn13: "9780441478125",
          genre: "Sci-Fi",
          rawGenres: ["Science Fiction", "Philosophy"],
          readingLogCount: 5400,
          averageRating: 4.25,
          ratingsCount: 410,
          sources: ["open-library", "google-books"],
        }),
        seedGenre: "Sci-Fi",
      },
      // Juvenile noise falsely tagged with Science Fiction (like Harry Potter on Open Library)
      {
        candidate: makeCandidate({
          title: "Space Wizards for Kids",
          authors: ["Juvenile Author"],
          isbn13: "9780000000100",
          genre: "Sci-Fi",
          rawGenres: ["Children's fiction", "Juvenile fiction", "Science Fiction"],
          readingLogCount: 12000,
          averageRating: 4.2,
          ratingsCount: 900,
        }),
        seedGenre: "Sci-Fi",
      },
      // Philosophy match
      {
        candidate: makeCandidate({
          title: "Letters from a Stoic",
          authors: ["Seneca"],
          isbn13: "9780140442106",
          genre: "Philosophy",
          readingLogCount: 4800,
          averageRating: 4.35,
          ratingsCount: 380,
        }),
        seedGenre: "Philosophy",
      },
      // Adjacent genre discovery (History / Science & Tech)
      {
        candidate: makeCandidate({
          title: "Cosmos",
          authors: ["Carl Sagan"],
          isbn13: "9780345539434",
          genre: "Science & Tech",
          readingLogCount: 6200,
          averageRating: 4.45,
          ratingsCount: 520,
        }),
        seedAdjacentGenre: "Science & Tech",
      },
      // Duplicate edition of Cosmos from Trending with a different ISBN (must merge, never duplicate)
      {
        candidate: makeCandidate({
          title: "Cosmos",
          authors: ["Carl Sagan"],
          isbn13: "9780394502946",
        }),
        inTrendingPool: true,
        inPopularPool: true,
      },
      // Broad trending popular book outside user genres
      {
        candidate: makeCandidate({
          title: "Atomic Habits",
          authors: ["James Clear"],
          isbn13: "9780735211292",
          genre: "Self-Help",
          readingLogCount: 18000,
          averageRating: 4.35,
          ratingsCount: 1400,
          editionCount: 45,
        }),
        inTrendingPool: true,
        inPopularPool: true,
      },
      // Junk summary (must be filtered out)
      {
        candidate: makeCandidate({
          title: "Summary of Meditations",
          authors: ["QuickRead"],
          isbn13: "9780000000999",
          genre: "Philosophy",
          readingLogCount: 1000,
        }),
        seedGenre: "Philosophy",
      },
    ];

    const result = rankDiscoveryCandidates(inputs, profile, exclusion, {
      limit: 6,
      popularLimit: 4,
    });

    const recTitles = result.recommendations.map((r) => r.title);
    const popTitles = result.popular.map((r) => r.title);

    // Owned & junk books excluded everywhere
    assert.ok(!recTitles.includes("Dune"));
    assert.ok(!popTitles.includes("Dune"));
    assert.ok(!recTitles.includes("Summary of Meditations"));
    assert.ok(!popTitles.includes("Summary of Meditations"));

    // Favorite author ranks at top with author reason
    assert.equal(result.recommendations[0]?.title, "Dune Messiah");
    assert.equal(result.recommendations[0]?.reasonKind, "author");
    assert.match(result.recommendations[0]?.reason ?? "", /Frank Herbert/);

    // Author cap of 2 enforced in recommendations
    const herbertInRecs = result.recommendations.filter(
      (r) => r.author === "Frank Herbert"
    );
    assert.ok(herbertInRecs.length <= 2);

    // Cross-genre bridge surfaces with both matched genres in explanation
    const leGuin = result.recommendations.find(
      (r) => r.title === "The Left Hand of Darkness"
    );
    assert.ok(leGuin);
    assert.match(leGuin.reason, /Sci-Fi.*Philosophy|Philosophy.*Sci-Fi/);

    // Juvenile noise ranked below legitimate adult Sci-Fi/Philosophy matches
    const juvenileIdx = recTitles.indexOf("Space Wizards for Kids");
    const leGuinIdx = recTitles.indexOf("The Left Hand of Darkness");
    assert.ok(
      juvenileIdx === -1 || juvenileIdx > leGuinIdx,
      "juvenile noise should be penalized below adult matches"
    );

    // Adjacent genre discovery earned a slot
    const cosmos = result.recommendations.find((r) => r.title === "Cosmos");
    assert.ok(cosmos);
    assert.equal(cosmos.reasonKind, "adjacent-genre");

    // Trending book appears in popular (and sections are completely disjoint, including across editions)
    assert.ok(popTitles.includes("Atomic Habits"));
    assert.ok(!popTitles.includes("Cosmos"), "different edition of Cosmos must not duplicate across sections");
    const recIds = new Set(result.recommendations.map((r) => r.id));
    for (const pop of result.popular) {
      assert.ok(!recIds.has(pop.id), `${pop.title} must not appear in both sections`);
    }
  });
});

describe("discoverBooks service", () => {
  it("runs with client-supplied library seeds and mock channels without calling Airtable", async () => {
    let calledAirtable = false;
    const response = await discoverBooks(
      {
        books: [
          {
            isbn: "9780441172719",
            title: "Dune",
            author: "Frank Herbert",
            genre: "Sci-Fi",
            status: "Done",
          },
        ],
        limit: 5,
        popularLimit: 5,
      },
      {
        nowMs: Date.parse("2026-12-04T00:00:00Z"),
        loadLibraryBooks: async () => {
          calledAirtable = true;
          return [];
        },
        fetchChannels: async () => ({
          providersUsed: ["open-library", "google-books"],
          inputs: [
            {
              candidate: makeCandidate({
                title: "Project Hail Mary",
                authors: ["Andy Weir"],
                isbn13: "9780593135204",
                genre: "Sci-Fi",
                readingLogCount: 9500,
                averageRating: 4.55,
                ratingsCount: 1100,
              }),
              seedGenre: "Sci-Fi",
            },
            {
              candidate: makeCandidate({
                title: "Sapiens",
                authors: ["Yuval Noah Harari"],
                isbn13: "9780062316097",
                genre: "History",
                readingLogCount: 15000,
                averageRating: 4.3,
                ratingsCount: 1600,
              }),
              inTrendingPool: true,
              inPopularPool: true,
            },
          ],
        }),
      }
    );

    assert.equal(calledAirtable, false);
    assert.equal(response.profile.mode, "personalized");
    assert.equal(response.profile.topGenres[0]?.genre, "Sci-Fi");
    assert.equal(response.recommendations[0]?.title, "Project Hail Mary");
    assert.equal(response.popular[0]?.title, "Sapiens");
    assert.deepEqual(response.providersUsed, ["open-library", "google-books"]);
  });

  it("rejects non-array books payload in sanitizeLibrarySeeds", () => {
    assert.throws(() => sanitizeLibrarySeeds("invalid"), /must be an array/i);
  });
});
