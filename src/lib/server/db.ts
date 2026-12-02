import { attachDatabasePool } from "@vercel/functions"
import { Pool, type QueryResult, type QueryResultRow } from "pg"

/**
 * Neon Postgres pool for Next.js on Vercel Fluid.
 * Uses the pooled DATABASE_URL and attachDatabasePool so idle clients are
 * released before the function suspends (neon-postgres / Vercel guidance).
 */
let pool: Pool | null = null

export function getPool(): Pool {
  if (pool) return pool

  const connectionString = process.env.DATABASE_URL
  if (!connectionString) {
    throw new Error(
      "Missing DATABASE_URL. Run `neon env pull --file src/.env.local` from the repo root.",
    )
  }

  pool = new Pool({ connectionString })
  attachDatabasePool(pool)
  return pool
}

export async function query<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params?: unknown[],
): Promise<QueryResult<T>> {
  return getPool().query<T>(text, params)
}

/** Lightweight connectivity check used by /api/health. */
export async function pingDatabase(): Promise<{ ok: true; now: string }> {
  const result = await query<{ now: Date }>("select now() as now")
  const now = result.rows[0]?.now
  if (!now) {
    throw new Error("Neon ping returned no rows")
  }
  return { ok: true, now: now.toISOString() }
}

/** Test helper: reset the module-level pool between tests. */
export function __resetPoolForTests() {
  pool = null
}
