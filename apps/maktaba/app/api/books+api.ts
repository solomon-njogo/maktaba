import type { BookCreatePayload } from "@/types/books"
import { createBook, listBooks, requireIsbn } from "@/server/book.service"
import { jsonError } from "@/server/route-response"

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url)
    const status = searchParams.get("status") ?? undefined
    const borrowed = searchParams.get("borrowed") ?? undefined
    const books = await listBooks({ status, borrowed })
    return Response.json(books)
  } catch (error) {
    return jsonError(error)
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => null)) as
      | (BookCreatePayload & { isbn?: string; ISBN?: string })
      | null
    const isbn = requireIsbn(body?.isbn ?? body?.ISBN)
    const extras: BookCreatePayload = {
      Title: body?.Title,
      Author: body?.Author,
      Genre: body?.Genre,
      Description: body?.Description,
      Thumbnail: body?.Thumbnail,
      Status: body?.Status,
      StartDate: body?.StartDate,
      EndDate: body?.EndDate,
      Borrowed: body?.Borrowed,
      BorrowedBy: body?.BorrowedBy,
      BorrowedOn: body?.BorrowedOn,
      BorrowedUntil: body?.BorrowedUntil,
    }
    const book = await createBook(isbn, extras)
    return Response.json(book, { status: 201 })
  } catch (error) {
    return jsonError(error)
  }
}