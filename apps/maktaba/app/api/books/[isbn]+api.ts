import type { BookUpdatePayload } from "@/types/books"
import {
  getLibraryBookByIsbn,
  requireIsbn,
  softDeleteBook,
  updateBook,
} from "@/server/book.service"
import { jsonError } from "@/server/route-response"

export async function GET(_request: Request, { isbn: raw }: { isbn: string }) {
  try {
    const isbn = requireIsbn(raw)
    const book = await getLibraryBookByIsbn(isbn)
    return Response.json(book)
  } catch (error) {
    return jsonError(error)
  }
}

export async function PATCH(request: Request, { isbn: raw }: { isbn: string }) {
  try {
    const isbn = requireIsbn(raw)
    const patch = (await request.json().catch(() => ({}))) as BookUpdatePayload
    const book = await updateBook(
      isbn,
      patch ?? {},
      request.headers.get("x-record-id") ?? undefined
    )
    return Response.json(book)
  } catch (error) {
    return jsonError(error)
  }
}

export async function DELETE(request: Request, { isbn: raw }: { isbn: string }) {
  try {
    const isbn = requireIsbn(raw)
    const book = await softDeleteBook(
      isbn,
      request.headers.get("x-record-id") ?? undefined
    )
    return Response.json(book)
  } catch (error) {
    return jsonError(error)
  }
}