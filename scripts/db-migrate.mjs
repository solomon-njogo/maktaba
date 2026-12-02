#!/usr/bin/env node
/**
 * Apply SQL migrations against Neon using DATABASE_URL_UNPOOLED (direct).
 * neon-postgres: migrations must not use the pooled (-pooler) connection.
 */
import { createRequire } from "node:module"
import { readFileSync, readdirSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const requireFromSrc = createRequire(path.join(root, "src", "package.json"))
const pg = requireFromSrc("pg")

function loadEnvFile(filePath) {
  try {
    const text = readFileSync(filePath, "utf8")
    for (const line of text.split(/\r?\n/)) {
      if (!line || line.trim().startsWith("#")) continue
      const eq = line.indexOf("=")
      if (eq <= 0) continue
      const key = line.slice(0, eq).trim()
      let value = line.slice(eq + 1).trim()
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1)
      }
      if (!(key in process.env)) process.env[key] = value
    }
  } catch {
    // optional
  }
}

loadEnvFile(path.join(root, "src", ".env.local"))
loadEnvFile(path.join(root, ".env"))

const connectionString = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL
if (!connectionString) {
  console.error("Missing DATABASE_URL_UNPOOLED (or DATABASE_URL). Run neon env pull.")
  process.exit(1)
}

if (connectionString.includes("-pooler")) {
  console.error(
    "Refusing to migrate over a pooled connection. Set DATABASE_URL_UNPOOLED (no -pooler).",
  )
  process.exit(1)
}

const migrationsDir = path.join(root, "src", "db", "migrations")
const files = readdirSync(migrationsDir)
  .filter((name) => name.endsWith(".sql"))
  .sort()

const client = new pg.Client({ connectionString })
await client.connect()

try {
  await client.query(`
    create table if not exists schema_migrations (
      id text primary key,
      applied_at timestamptz not null default now()
    )
  `)

  for (const file of files) {
    const id = file
    const existing = await client.query(
      "select 1 from schema_migrations where id = $1",
      [id],
    )
    if (existing.rowCount > 0) {
      console.log(`skip ${id}`)
      continue
    }

    const sql = readFileSync(path.join(migrationsDir, file), "utf8")
    console.log(`apply ${id}`)
    await client.query("begin")
    try {
      await client.query(sql)
      await client.query("insert into schema_migrations (id) values ($1)", [id])
      await client.query("commit")
    } catch (error) {
      await client.query("rollback")
      throw error
    }
  }

  console.log("migrations complete")
} finally {
  await client.end()
}
