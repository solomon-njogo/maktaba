import { lookupIsbn, requireIsbn } from "@/server/book.service"
import { jsonError } from "@/server/route-response"

export async function GET(_request: Request, { isbn: raw }: { isbn: string }) {
  try {
    const isbn = requireIsbn(raw)
    const book = await lookupIsbn(isbn)
    return Response.json(book)
  } catch (error) {
    return jsonError(error)
  }
}