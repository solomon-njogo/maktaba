import assert from "node:assert/strict"
import { describe, it } from "node:test"

import {
  isbnFromText,
  isbnsFromText,
  isValidIsbn10Checksum,
  isValidIsbn13Checksum,
} from "./isbn.ts"

describe("ISBN checksums", () => {
  it("accepts known valid ISBN-10 and ISBN-13 values", () => {
    assert.equal(isValidIsbn10Checksum("0306406152"), true)
    assert.equal(isValidIsbn10Checksum("043942089X"), true)
    assert.equal(isValidIsbn13Checksum("9780306406157"), true)
    assert.equal(isValidIsbn13Checksum("9780439420891"), true)
  })

  it("rejects values with a bad check digit", () => {
    assert.equal(isValidIsbn10Checksum("0306406153"), false)
    assert.equal(isValidIsbn13Checksum("9780306406158"), false)
  })
})

describe("isbnFromText", () => {
  it("reads a labeled ISBN-13 from a copyright page", () => {
    assert.equal(
      isbnFromText("Copyright 2004\nISBN 978-0-306-40615-7\nPrinted in the USA"),
      "9780306406157"
    )
  })

  it("reads ISBN-13 and ISBN-10 labels, preferring the 13-digit form", () => {
    assert.deepEqual(
      isbnsFromText("ISBN-13: 978-0-439-42089-1\nISBN-10: 0-439-42089-X"),
      ["9780439420891"]
    )
  })

  it("converts a lone ISBN-10 to ISBN-13", () => {
    assert.equal(isbnFromText("ISBN 0-306-40615-2"), "9780306406157")
  })

  it("repairs common OCR digit confusions", () => {
    assert.equal(isbnFromText("ISBN 978-O-3O6-4O615-7"), "9780306406157")
  })

  it("finds a Bookland ISBN without an ISBN label", () => {
    assert.equal(isbnFromText("9 780306 406157"), "9780306406157")
  })

  it("returns null when no checksum-valid ISBN is present", () => {
    assert.equal(isbnFromText("Chapter 12\nPage 978"), null)
  })
})
