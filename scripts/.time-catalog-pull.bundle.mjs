var __defProp = Object.defineProperty;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __esm = (fn, res, err) => function __init() {
  if (err) throw err[0];
  try {
    return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
  } catch (e) {
    throw err = [e], e;
  }
};
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// src/lib/server/http-error.ts
var HttpError;
var init_http_error = __esm({
  "src/lib/server/http-error.ts"() {
    "use strict";
    HttpError = class extends Error {
      constructor(status, message) {
        super(message);
        this.name = "HttpError";
        this.status = status;
      }
    };
  }
});

// src/lib/server/airtable.ts
var airtable_exports = {};
__export(airtable_exports, {
  AirtableRecord: () => AirtableRecord,
  getAirtableBase: () => getAirtableBase
});
function credentials() {
  const apiKey = process.env.AIRTABLE_ACCESS_TOKEN;
  const baseId = process.env.AIRTABLE_BASE_ID;
  if (!apiKey || !baseId) {
    throw new HttpError(
      500,
      "Missing Airtable configuration. Set AIRTABLE_ACCESS_TOKEN and AIRTABLE_BASE_ID."
    );
  }
  return { apiKey, baseId };
}
function recordsUrl(tableName, recordId) {
  const { baseId } = credentials();
  const path = recordId ? `${encodeURIComponent(tableName)}/${encodeURIComponent(recordId)}` : encodeURIComponent(tableName);
  return `https://api.airtable.com/v0/${encodeURIComponent(baseId)}/${path}`;
}
async function airtableFetch(url, init, attempt = 0) {
  const { apiKey } = credentials();
  const response = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${apiKey}`,
      Accept: "application/json",
      ...init.body ? { "Content-Type": "application/json" } : {},
      ...init.headers
    },
    cache: "no-store"
  });
  if (response.status === 429 && attempt < 4) {
    const retryAfter = Number(response.headers.get("Retry-After"));
    const waitMs = Number.isFinite(retryAfter) ? retryAfter * 1e3 : 200 * 2 ** attempt;
    await new Promise((resolve) => setTimeout(resolve, waitMs));
    return airtableFetch(url, init, attempt + 1);
  }
  const text = await response.text();
  let body = null;
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      throw new AirtableRequestError(
        response.status,
        text.slice(0, 200) || `Airtable request failed (${response.status}).`
      );
    }
  }
  if (!response.ok) {
    const nested = body && typeof body.error === "object" && body.error ? body.error : null;
    const message = typeof nested?.message === "string" && nested.message || typeof body?.error === "string" && body.error || typeof body?.message === "string" && body.message || `Airtable request failed (${response.status}).`;
    const type = typeof nested?.type === "string" ? nested.type : void 0;
    throw new AirtableRequestError(response.status, message, type);
  }
  return body;
}
async function listPage(tableName, options = {}, offset) {
  const url = new URL(recordsUrl(tableName));
  if (options.filterByFormula) {
    url.searchParams.set("filterByFormula", options.filterByFormula);
  }
  if (options.maxRecords) {
    url.searchParams.set("maxRecords", String(options.maxRecords));
  }
  if (offset) url.searchParams.set("offset", offset);
  const body = await airtableFetch(url.toString(), { method: "GET" });
  return {
    records: (body.records ?? []).map((record) => new AirtableRecord(record)),
    offset: body.offset
  };
}
function table(tableName) {
  return {
    select(options = {}) {
      return {
        firstPage: async () => {
          const page = await listPage(tableName, options);
          return page.records;
        },
        all: async () => {
          const records2 = [];
          let offset;
          do {
            const page = await listPage(tableName, options, offset);
            records2.push(...page.records);
            offset = page.offset;
          } while (offset);
          return records2;
        }
      };
    },
    async update(id, fields) {
      const body = await airtableFetch(recordsUrl(tableName, id), {
        method: "PATCH",
        body: JSON.stringify({ fields })
      });
      return new AirtableRecord(body);
    },
    async create(fields) {
      const body = await airtableFetch(recordsUrl(tableName), {
        method: "POST",
        body: JSON.stringify({ fields })
      });
      return new AirtableRecord(body);
    }
  };
}
function getAirtableBase() {
  return (tableName) => table(tableName);
}
var AirtableRecord, AirtableRequestError;
var init_airtable = __esm({
  "src/lib/server/airtable.ts"() {
    "use strict";
    init_http_error();
    AirtableRecord = class {
      constructor(json) {
        this.id = json.id;
        this.fields = json.fields ?? {};
        this._rawJson = {
          createdTime: json.createdTime,
          fields: this.fields
        };
      }
      get(key) {
        return this.fields[key];
      }
    };
    AirtableRequestError = class extends Error {
      constructor(status, message, type) {
        super(message);
        this.name = "AirtableRequestError";
        this.status = status;
        this.error = { message, type };
      }
    };
  }
});

// scripts/time-catalog-pull.mjs
import { performance } from "node:perf_hooks";
var BUDGET_MS = Number(process.env.SYNC_PULL_BUDGET_MS ?? 2e3);
var calls = [];
var originalFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const started2 = performance.now();
  const response = await originalFetch(input, init);
  calls.push({
    ms: Math.round(performance.now() - started2),
    status: response.status
  });
  return response;
};
var { getAirtableBase: getAirtableBase2 } = await Promise.resolve().then(() => (init_airtable(), airtable_exports));
var started = performance.now();
var records = 0;
var error = null;
try {
  const page = await getAirtableBase2()("Books").select().all();
  records = page.length;
} catch (caught) {
  error = caught instanceof Error ? caught.message : "Catalog pull failed.";
}
var totalMs = Math.round(performance.now() - started);
var report = {
  totalMs,
  budgetMs: BUDGET_MS,
  records,
  requests: calls.length,
  requestMs: calls.map((call) => call.ms),
  statuses: calls.map((call) => call.status),
  error
};
console.log(JSON.stringify(report, null, 2));
if (error || totalMs > BUDGET_MS) {
  process.exit(1);
}
