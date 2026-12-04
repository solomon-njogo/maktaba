import type { LocalBook } from "@/lib/offline/types"

export const destinations = [
  { href: "/", label: "Home" },
  { href: "/library", label: "Library" },
  { href: "/discovery", label: "Discovery" },
] as const

/** Shelf segments under Library. Paths are already routed and precached. */
export const libraryShelves = [
  { href: "/library", label: "All" },
  { href: "/reading", label: "Reading" },
  { href: "/tbr", label: "TBR" },
  { href: "/done", label: "Done" },
  { href: "/wishlist", label: "Wishlist" },
  { href: "/borrowed", label: "Borrowed" },
] as const

export type LibraryShelfHref = (typeof libraryShelves)[number]["href"]

/** Home summary tiles → shelf routes. */
export const countDestinations = [
  { key: "shelf", label: "Shelf", href: "/library" },
  { key: "borrowed", label: "Borrowed", href: "/borrowed" },
  { key: "tbr", label: "TBR", href: "/tbr" },
  { key: "toBuy", label: "Wishlist", href: "/wishlist" },
] as const

export type Screen =
  | "home"
  | "add"
  | "library"
  | "discovery"
  | "book"
  | "design-system"
  | "pending"
  | "not-found"

const LIBRARY_PATHS = new Set([
  "/library",
  "/tbr",
  "/reading",
  "/done",
  "/wishlist",
  "/to-buy",
  "/borrowed",
])

function normalizePath(pathname: string) {
  const withoutHash = pathname.split("#")[0] ?? "/"
  const path = withoutHash.split("?")[0] ?? "/"
  if (path.length > 1 && path.endsWith("/")) return path.slice(0, -1)
  return path
}

export function screenForPath(pathname: string): Screen {
  const path = normalizePath(pathname)
  if (path === "/" || path === "/~offline") return "home"
  if (path === "/add") return "add"
  if (path === "/discovery") return "discovery"
  if (LIBRARY_PATHS.has(path)) return "library"
  if (path === "/design-system" || path.startsWith("/design-system/")) {
    return "design-system"
  }
  if (path === "/pending") return "pending"
  if (/^\/books\/[^/]+$/.test(path)) return "book"
  return "not-found"
}

export function libraryShelfForPath(pathname: string): LibraryShelfHref {
  const path = normalizePath(pathname)
  if (path === "/to-buy") return "/wishlist"
  if (LIBRARY_PATHS.has(path) && path !== "/library") {
    return path as LibraryShelfHref
  }
  return "/library"
}

export function showsPhoneBar(pathname: string) {
  if (!normalizePath(pathname)) return false
  return screenForPath(pathname) !== "book"
}

export function isOnShelf(book: LocalBook) {
  return book.Status !== "To-Buy"
}

export type ShelfCounts = {
  shelf: number
  borrowed: number
  tbr: number
  toBuy: number
}

export function shelfCounts(books: LocalBook[]): ShelfCounts {
  const counts: ShelfCounts = { shelf: 0, borrowed: 0, tbr: 0, toBuy: 0 }

  for (const book of books) {
    if (isOnShelf(book)) counts.shelf += 1
    if (book.Borrowed === "Yes") counts.borrowed += 1
    if (book.Status === "TBR") counts.tbr += 1
    if (book.Status === "To-Buy") counts.toBuy += 1
  }

  return counts
}

export const libraryViews = [
  { key: "all", label: "All", href: "/library" },
  { key: "tbr", label: "TBR", href: "/tbr" },
  { key: "reading", label: "Reading", href: "/reading" },
  { key: "done", label: "Done", href: "/done" },
  { key: "toBuy", label: "Wishlist", href: "/wishlist" },
  { key: "borrowed", label: "Borrowed", href: "/borrowed" },
] as const

export type LibraryViewKey = (typeof libraryViews)[number]["key"]
export type LibraryViewCounts = Record<LibraryViewKey, number>

export function libraryViewCounts(books: LocalBook[]): LibraryViewCounts {
  const counts: LibraryViewCounts = {
    all: 0,
    tbr: 0,
    reading: 0,
    done: 0,
    toBuy: 0,
    borrowed: 0,
  }

  for (const book of books) {
    if (book.deleted) continue
    counts.all += 1
    if (book.Status === "TBR") counts.tbr += 1
    else if (book.Status === "Reading") counts.reading += 1
    else if (book.Status === "Done") counts.done += 1
    else if (book.Status === "To-Buy") counts.toBuy += 1
    if (book.Borrowed === "Yes") counts.borrowed += 1
  }

  return counts
}

export function libraryViewForFilters(filters?: {
  status?: string
  borrowed?: string
}): LibraryViewKey {
  if (filters?.borrowed === "Yes") return "borrowed"
  if (filters?.status === "TBR") return "tbr"
  if (filters?.status === "Reading") return "reading"
  if (filters?.status === "Done") return "done"
  if (filters?.status === "To-Buy") return "toBuy"
  return "all"
}

function calendarDay(value?: string) {
  return value?.slice(0, 10) ?? ""
}

export function bookOrderKey(book: Pick<LocalBook, "ISBN" | "id" | "Title">) {
  return book.ISBN || book.id || book.Title
}

function titleOrder(a: LocalBook, b: LocalBook) {
  const title = a.Title.localeCompare(b.Title, undefined, {
    sensitivity: "base",
  })
  if (title !== 0) return title
  return a.Author.localeCompare(b.Author, undefined, { sensitivity: "base" })
}

/** TBR books that are not borrowed. `order` is a saved queue of bookOrderKey values. */
export function booksWaitingToStart(
  books: LocalBook[],
  order: readonly string[] = []
) {
  const waiting = books.filter(
    (book) => book.Status === "TBR" && book.Borrowed !== "Yes"
  )
  if (order.length === 0) return waiting.sort(titleOrder)

  const rank = new Map(order.map((key, index) => [key, index]))
  return waiting.sort((a, b) => {
    const aRank = rank.get(bookOrderKey(a))
    const bRank = rank.get(bookOrderKey(b))
    const aKnown = aRank !== undefined
    const bKnown = bRank !== undefined
    if (aKnown && bKnown && aRank !== bRank) return aRank - bRank
    if (aKnown !== bKnown) return aKnown ? -1 : 1
    return titleOrder(a, b)
  })
}

export function pickReadingCard(books: LocalBook[]) {
  const reading = books.filter((book) => book.Status === "Reading")
  reading.sort((a, b) => {
    const aStart = calendarDay(a.StartDate)
    const bStart = calendarDay(b.StartDate)
    if (aStart !== bStart) {
      if (!aStart) return 1
      if (!bStart) return -1
      return bStart.localeCompare(aStart)
    }
    const byAdded = calendarDay(b.DateAdded).localeCompare(calendarDay(a.DateAdded))
    if (byAdded !== 0) return byAdded
    return a.Title.localeCompare(b.Title, undefined, { sensitivity: "base" })
  })
  return reading[0] ?? null
}

export function booksWithStatus(books: LocalBook[], status: string) {
  return books.filter((book) => !book.deleted && book.Status === status)
}

export function coverSources(books: LocalBook[]) {
  return books.map((book) => ({
    uri: book.coverUrl ?? book.Thumbnail ?? null,
    key: book.ISBN ?? book.id ?? book.Title,
  }))
}

export type GenreGroup = {
  name: string
  books: LocalBook[]
}

/** Group non–To-Buy books by Genre; untitled genres omitted. */
export function groupBooksByGenre(books: LocalBook[]): GenreGroup[] {
  const map = new Map<string, LocalBook[]>()

  for (const book of books) {
    if (book.deleted) continue
    if (book.Status === "To-Buy") continue
    const genre = book.Genre?.trim()
    if (!genre) continue
    const list = map.get(genre) ?? []
    list.push(book)
    map.set(genre, list)
  }

  return [...map.entries()]
    .map(([name, group]) => ({ name, books: group }))
    .sort((a, b) => {
      if (b.books.length !== a.books.length) {
        return b.books.length - a.books.length
      }
      return a.name.localeCompare(b.name, undefined, { sensitivity: "base" })
    })
}

export function bookMatchesQuery(book: LocalBook, query: string) {
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
  if (terms.length === 0) return true

  const haystack = [
    book.Title,
    book.Author,
    book.ISBN,
    book.Genre,
    book.BorrowedBy,
    book.Status,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase()

  return terms.every((term) => haystack.includes(term))
}

/** Top genres in the user's library (for discovery seeds). */
export function topLibraryGenres(books: LocalBook[], limit = 3): string[] {
  return groupBooksByGenre(books)
    .slice(0, limit)
    .map((group) => group.name)
}
