import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  catalogIsbnFromQuery,
  cleanDescription,
  mergeProviderCandidates,
  searchGlobalCatalog,
  type CatalogProviderAdapter,
  type ProviderCandidate,
} from "./catalog-search";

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
    const olHit: ProviderCandidate = {
      source: "open-library",
      providerId: "/works/OL123W",
      title: "Dune",
      authors: ["Frank Herbert"],
      isbn13: "9780441172719",
      rawGenres: ["Accessible book", "Desert planets", "Fiction"],
      coverUrl: "https://covers.openlibrary.org/b/id/1-L.jpg",
      openLibraryWorkKey: "/works/OL123W",
    };

    const googleHit: ProviderCandidate = {
      source: "google-books",
      providerId: "gb-1",
      title: "Dune",
      authors: ["Frank Herbert"],
      isbn10: "0441172717", // converts to 9780441172719
      description: "Set on the desert planet Arrakis, Dune is the story of Paul Atreides.",
      rawGenres: ["Fiction / Science Fiction / Space Opera"],
      coverUrl: "https://books.google.com/books/content?id=1",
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
    const googleEbook: ProviderCandidate = {
      source: "google-books",
      title: "Atomic Habits: An Easy & Proven Way to Build Good Habits",
      authors: ["James Clear"],
      description: "Tiny changes, remarkable results.",
      rawGenres: ["Self-Help / Personal Growth / Success"],
    };

    const olPrint: ProviderCandidate = {
      source: "open-library",
      title: "Atomic Habits",
      authors: ["James Clear"],
      isbn13: "9780735211292",
      rawGenres: ["Habit"],
      coverUrl: "https://covers.openlibrary.org/b/id/999-L.jpg",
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
    const partial: ProviderCandidate = {
      source: "open-library",
      title: "Unknown Edition",
      authors: ["Some Author"],
      rawGenres: [],
      openLibraryWorkKey: "/works/OL999W",
    };
    const merged = mergeProviderCandidates([partial]);
    assert.equal(merged.length, 1);
    assert.deepEqual(merged[0].missingFields, ["description", "cover", "isbn"]);
  });
});

describe("searchGlobalCatalog", () => {
  it("runs enabled adapters in parallel and ignores disabled or failing ones", async () => {
    const adapters: CatalogProviderAdapter[] = [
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
            rawGenres: ["Fiction / Fantasy / Epic"],
          },
        ],
      },
      {
        id: "open-library",
        alwaysOn: true,
        isEnabled: () => true,
        search: async () => {
          throw new Error("Simulated timeout");
        },
      },
      {
        id: "hardcover",
        alwaysOn: false,
        isEnabled: () => false,
        search: async () => {
          throw new Error("Should not run");
        },
      },
    ];

    const response = await searchGlobalCatalog("The Hobbit", 5, adapters);
    assert.deepEqual(response.providersUsed, ["google-books"]);
    assert.equal(response.results.length, 1);
    assert.equal(response.results[0].genre, "Fantasy");
  });

  it("normalizes hyphenated ISBN queries before calling adapters", async () => {
    const seen: string[] = [];
    const adapters: CatalogProviderAdapter[] = [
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
              rawGenres: ["Fiction / Science Fiction"],
            },
          ];
        },
      },
    ];

    const response = await searchGlobalCatalog("978-0-441-17271-9", 5, adapters);
    assert.deepEqual(seen, ["9780441172719"]);
    assert.equal(response.results[0]?.isbn13, "9780441172719");
  });
});

describe("cleanDescription", () => {
  it("strips HTML tags and Open Library markdown formatting into clean prose", () => {
    const raw =
      "**Book Two in the Dune Chronicles**\r\n\r\nRead more at [Open Library][1] or [site](https://example.com).\r\n---\r\n*Classic sci-fi* &amp; drama.\r\n[1]: https://openlibrary.org";
    const cleaned = cleanDescription(raw);
    assert.equal(
      cleaned,
      "Book Two in the Dune Chronicles\n\nRead more at Open Library or site.\n\nClassic sci-fi & drama."
    );
  });
});
