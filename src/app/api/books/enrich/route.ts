import { NextResponse } from "next/server"

import { enrichCatalogCandidate } from "@/lib/server/catalog-search"
import { HttpError } from "@/lib/server/http-error"
import { jsonError } from "@/lib/server/route-response"
import type { CatalogSearchCandidate } from "@/types/books"

export const maxDuration = 30

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => null)) as
      | CatalogSearchCandidate
      | null
    if (!body || typeof body.title !== "string" || !body.title.trim()) {
      throw new HttpError(400, "A valid search candidate is required.")
    }
    const enriched = await enrichCatalogCandidate({
      ...body,
      authors: Array.isArray(body.authors) ? body.authors : [],
      rawGenres: Array.isArray(body.rawGenres) ? body.rawGenres : [],
      sources: Array.isArray(body.sources) ? body.sources : [],
      missingFields: Array.isArray(body.missingFields)
        ? body.missingFields
        : [],
    })
    return NextResponse.json(enriched)
  } catch (error) {
    return jsonError(error)
  }
}
