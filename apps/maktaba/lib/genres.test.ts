import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { CURATED_GENRES, filterRawGenres, mapRawGenresToCurated } from "./genres.ts";
import { isbn10ToIsbn13, normalizeToIsbn13 } from "./isbn.ts";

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
        "World history",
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
    assert.equal(mapRawGenresToCurated(["Accessible book"]), undefined);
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
