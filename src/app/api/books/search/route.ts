import { NextResponse } from "next/server"

import { searchGlobalCatalog } from "@/lib/server/catalog-search"
import { jsonError } from "@/lib/server/route-response"

export const maxDuration = 30

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url)
    const query = searchParams.get("q") ?? ""
    const limitParam = searchParams.get("limit")
    const limit = limitParam ? Number(limitParam) : undefined
    const response = await searchGlobalCatalog(query, limit)
    return NextResponse.json(response)
  } catch (error) {
    return jsonError(error)
  }
}
