export function cleanIsbnString(isbn: string): string {
  return isbn.replace(/[-\s]/g, "").toUpperCase()
}

const ISBN_10 = /^[0-9]{9}[0-9Xx]$/
const ISBN_13 = /^[0-9]{13}$/

export function isCompleteIsbn(cleaned: string): boolean {
  if (cleaned.length === 10) return ISBN_10.test(cleaned)
  if (cleaned.length === 13) return ISBN_13.test(cleaned)
  return false
}

export function isLikelyIsbn13Prefix(cleaned: string): boolean {
  return cleaned.startsWith("978") || cleaned.startsWith("979")
}

/** ISBN-13, or ISBN-10 that is not a truncated 978/979 code. */
export function isLookupReadyIsbn(cleaned: string): boolean {
  if (!isCompleteIsbn(cleaned)) return false
  if (cleaned.length === 10 && isLikelyIsbn13Prefix(cleaned)) return false
  return true
}

export function parseIsbnList(raw: string): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const part of raw.split(/[\s,;]+/)) {
    const cleaned = cleanIsbnString(part)
    if (!cleaned || seen.has(cleaned)) continue
    seen.add(cleaned)
    out.push(cleaned)
  }
  return out
}

export function isbnInputEndsWithSeparator(raw: string): boolean {
  return /[\s,;]$/.test(raw)
}

export function immediateLookupIsbns(raw: string): string[] {
  const tokens = parseIsbnList(raw)
  const lastCommitted = isbnInputEndsWithSeparator(raw)
  return tokens.filter((token, index) => {
    if (!isLookupReadyIsbn(token)) return false
    const isLast = index === tokens.length - 1
    // Debounce only a lone trailing ISBN-10 so typing 978… does not misfire at 10 digits.
    if (
      isLast &&
      !lastCommitted &&
      token.length === 10 &&
      tokens.length === 1
    ) {
      return false
    }
    return true
  })
}

export function debouncedIsbn10Candidate(raw: string): string | undefined {
  if (isbnInputEndsWithSeparator(raw)) return undefined
  const tokens = parseIsbnList(raw)
  if (tokens.length !== 1) return undefined
  const last = tokens[0]
  if (!last || last.length !== 10 || !isLookupReadyIsbn(last)) return undefined
  return last
}

/** Pull an ISBN from a barcode payload (EAN-13 Bookland, optional add-on). */
export function isbnFromBarcode(text: string): string | null {
  const digits = text.replace(/[^0-9Xx]/g, "").toUpperCase()
  if (digits.length >= 13) {
    const isbn13 = digits.slice(0, 13)
    if (isLookupReadyIsbn(isbn13)) return isbn13
  }
  if (digits.length === 10 && isLookupReadyIsbn(digits)) return digits
  return null
}

const OCR_DIGIT_MAP: Record<string, string> = {
  O: "0",
  Q: "0",
  D: "0",
  I: "1",
  L: "1",
  "|": "1",
  "!": "1",
  Z: "2",
  S: "5",
  B: "8",
  G: "6",
}

function ocrToIsbnChars(raw: string): string {
  let out = ""
  for (const ch of raw) {
    if (ch === "-" || ch === "–" || ch === "—" || ch === "." || /\s/.test(ch)) {
      continue
    }
    const upper = ch.toUpperCase()
    out += OCR_DIGIT_MAP[upper] ?? OCR_DIGIT_MAP[ch] ?? upper
  }
  return out
}

export function isValidIsbn10Checksum(cleaned: string): boolean {
  if (cleaned.length !== 10 || !ISBN_10.test(cleaned)) return false
  let sum = 0
  for (let i = 0; i < 9; i += 1) {
    sum += Number(cleaned[i]) * (10 - i)
  }
  sum += cleaned[9] === "X" ? 10 : Number(cleaned[9])
  return sum % 11 === 0
}

export function isValidIsbn13Checksum(cleaned: string): boolean {
  if (cleaned.length !== 13 || !ISBN_13.test(cleaned)) return false
  let sum = 0
  for (let i = 0; i < 12; i += 1) {
    const digit = Number(cleaned[i])
    sum += i % 2 === 0 ? digit : digit * 3
  }
  const check = (10 - (sum % 10)) % 10
  return check === Number(cleaned[12])
}

export function isValidIsbnChecksum(cleaned: string): boolean {
  if (cleaned.length === 10) return isValidIsbn10Checksum(cleaned)
  if (cleaned.length === 13) return isValidIsbn13Checksum(cleaned)
  return false
}

function canonicalOcrIsbn(cleaned: string): string | null {
  if (
    cleaned.length === 13 &&
    isLookupReadyIsbn(cleaned) &&
    isLikelyIsbn13Prefix(cleaned) &&
    isValidIsbn13Checksum(cleaned)
  ) {
    return cleaned
  }
  if (
    cleaned.length === 10 &&
    isLookupReadyIsbn(cleaned) &&
    isValidIsbn10Checksum(cleaned)
  ) {
    return isbn10ToIsbn13(cleaned)
  }
  return null
}

function collectWindowedIsbns(cleaned: string, into: string[]) {
  const thirteens: string[] = []
  const exact = canonicalOcrIsbn(cleaned)
  if (exact && cleaned.length === 13) thirteens.push(exact)

  for (let i = 0; i <= cleaned.length - 13; i += 1) {
    const isbn = canonicalOcrIsbn(cleaned.slice(i, i + 13))
    if (isbn) thirteens.push(isbn)
  }
  if (thirteens.length > 0) {
    into.push(...thirteens)
    return
  }

  if (exact) into.push(exact)
  for (let i = 0; i <= cleaned.length - 10; i += 1) {
    const isbn = canonicalOcrIsbn(cleaned.slice(i, i + 10))
    if (isbn) into.push(isbn)
  }
}

/** Extract checksum-valid ISBNs from OCR or other free text. Prefers ISBN-13. */
export function isbnsFromText(text: string): string[] {
  const normalized = text.replace(/\u00a0/g, " ")
  const found: string[] = []
  const labeled =
    /ISBN(?:[\s\-–—]*1[03])?[:.\s]*([0-9A-Za-z|!\-–—.\s]{8,28})/gi
  for (const match of normalized.matchAll(labeled)) {
    collectWindowedIsbns(ocrToIsbnChars(match[1] ?? ""), found)
  }

  const runs =
    /[0-9OQDIlL|!ZzSsBGbGxX][0-9OQDIlL|!ZzSsBGbGxX\-–—.\s]{8,32}[0-9XxOQDIlL|!ZzSsBGbG]/g
  for (const match of normalized.matchAll(runs)) {
    collectWindowedIsbns(ocrToIsbnChars(match[0] ?? ""), found)
  }

  const seen = new Set<string>()
  const unique: string[] = []
  for (const isbn of found) {
    if (seen.has(isbn)) continue
    seen.add(isbn)
    unique.push(isbn)
  }
  unique.sort(
    (a, b) => Number(isLikelyIsbn13Prefix(b)) - Number(isLikelyIsbn13Prefix(a))
  )
  return unique
}

/** Best ISBN found in OCR or other free text, or null. */
export function isbnFromText(text: string): string | null {
  return isbnsFromText(text)[0] ?? null
}

export function appendIsbnToInput(raw: string, isbn: string): string {
  const existing = parseIsbnList(raw)
  if (existing.includes(isbn)) return raw
  const trimmed = raw.trim()
  if (!trimmed) return isbn
  return `${trimmed}\n${isbn}`
}

/** Convert a valid 10-digit ISBN to its canonical 13-digit 978-prefixed ISBN-13. */
export function isbn10ToIsbn13(raw: string): string | null {
  const cleaned = cleanIsbnString(raw)
  if (cleaned.length !== 10 || !ISBN_10.test(cleaned)) return null
  const core = `978${cleaned.slice(0, 9)}`
  let sum = 0
  for (let i = 0; i < 12; i += 1) {
    const digit = Number(core[i])
    sum += i % 2 === 0 ? digit : digit * 3
  }
  const check = (10 - (sum % 10)) % 10
  return `${core}${check}`
}

/** Return a canonical 13-digit ISBN when given either an ISBN-13 or ISBN-10. */
export function normalizeToIsbn13(raw: string): string | null {
  const cleaned = cleanIsbnString(raw)
  if (cleaned.length === 13 && ISBN_13.test(cleaned)) return cleaned
  if (cleaned.length === 10 && ISBN_10.test(cleaned)) {
    return isbn10ToIsbn13(cleaned)
  }
  return null
}
