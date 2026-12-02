import { NextResponse } from "next/server"

import { pingDatabase } from "@/lib/server/db"

export async function GET() {
  try {
    const postgres = await pingDatabase()
    return NextResponse.json({
      status: "ok",
      postgres,
      branch: process.env.NEON_BRANCH ?? null,
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : "Database unavailable"
    return NextResponse.json(
      {
        status: "degraded",
        postgres: { ok: false, error: message },
        branch: process.env.NEON_BRANCH ?? null,
      },
      { status: 503 },
    )
  }
}
