/**
 * Times the Airtable catalog read that holds the Syncing badge.
 * pullRemoteCatalog awaits listBooks(), and listBooks awaits select().all().
 * Prints timings and counts only. Never prints credentials, URLs, or records.
 *
 * Exits 1 when the pull exceeds the budget (default 2000ms): that is the
 * badge staying on "Syncing" long enough to be the reported symptom.
 */
import { performance } from "node:perf_hooks"

const BUDGET_MS = Number(process.env.SYNC_PULL_BUDGET_MS ?? 2000)
const calls = []

const originalFetch = globalThis.fetch
globalThis.fetch = async (input, init) => {
  const started = performance.now()
  const response = await originalFetch(input, init)
  calls.push({
    ms: Math.round(performance.now() - started),
    status: response.status,
  })
  return response
}

const { getAirtableBase } = await import("../src/lib/server/airtable.ts")

const started = performance.now()
let records = 0
let error = null

try {
  const page = await getAirtableBase()("Books").select().all()
  records = page.length
} catch (caught) {
  error = caught instanceof Error ? caught.message : "Catalog pull failed."
}

const totalMs = Math.round(performance.now() - started)
const report = {
  totalMs,
  budgetMs: BUDGET_MS,
  records,
  requests: calls.length,
  requestMs: calls.map((call) => call.ms),
  statuses: calls.map((call) => call.status),
  error,
}

console.log(JSON.stringify(report, null, 2))

if (error || totalMs > BUDGET_MS) {
  process.exit(1)
}
