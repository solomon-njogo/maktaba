#!/usr/bin/env node
/**
 * Safe wrapper around `eoas publish`.
 *
 * eoas runs `expo export` with EXPO_NO_DOTENV=1, so Expo won't load .env itself.
 * This script loads EOO_TOKEN / EXPO_PUBLIC_API_URL (and related OTA vars) from
 * apps/maktaba/.env and the repo-root .env into the publish process, then
 * spawns eoas — so `npm run expo:ota:publish:android` works without inline env.
 */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const appRoot = path.resolve(__dirname, "..");
const repoRoot = path.resolve(appRoot, "../..");
const require = createRequire(import.meta.url);

const OTA_ENV_KEYS = [
  "EOO_TOKEN",
  "EXPO_PUBLIC_API_URL",
  "RELEASE_CHANNEL",
  "OTA_BRANCH",
];

function fail(message) {
  console.error(`ota-publish: ${message}`);
  process.exit(1);
}

/** Minimal .env parser — only fills keys that are not already in process.env. */
function loadEnvFile(filePath) {
  if (!existsSync(filePath)) return;
  const text = readFileSync(filePath, "utf8");
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    if (!OTA_ENV_KEYS.includes(key)) continue;
    if (process.env[key]?.trim()) continue;
    let value = line.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (value) process.env[key] = value;
  }
}

loadEnvFile(path.join(appRoot, ".env"));
loadEnvFile(path.join(repoRoot, ".env"));

const missing = ["EOO_TOKEN", "EXPO_PUBLIC_API_URL"].filter(
  (name) => !process.env[name] || !String(process.env[name]).trim(),
);

if (missing.length > 0) {
  fail(
    `Missing required env var(s): ${missing.join(", ")}.\n` +
      "  Add them to apps/maktaba/.env (or repo-root .env), then re-run.\n" +
      "  Example apps/maktaba/.env:\n" +
      "    EOO_TOKEN=eoo_xxx\n" +
      "    EXPO_PUBLIC_API_URL=https://maktaba-opal.vercel.app\n" +
      "    RELEASE_CHANNEL=production\n" +
      "    OTA_BRANCH=master\n" +
      "  Then:\n" +
      '    npm run expo:ota:publish:android -- -m "Your message"',
  );
}

// App requests channel "production"; xprem maps that channel → branch "master".
const defaultBranch = "master";
const releaseChannel = process.env.RELEASE_CHANNEL?.trim();
if (!releaseChannel) {
  process.env.RELEASE_CHANNEL = "production";
  console.warn(
    'ota-publish: RELEASE_CHANNEL unset; defaulting to "production".',
  );
}

let eoasBin;
try {
  const eoasPkg = require.resolve("eoas/package.json");
  eoasBin = path.join(path.dirname(eoasPkg), "bin", "run.js");
} catch {
  fail(
    "Could not resolve eoas. Install it with: npm install --save-dev eoas@3.2.8",
  );
}

const passthroughArgs = process.argv.slice(2);
const hasBranch = passthroughArgs.some(
  (arg, i) =>
    arg === "--branch" ||
    arg.startsWith("--branch=") ||
    passthroughArgs[i - 1] === "--branch",
);

const branch =
  process.env.OTA_BRANCH?.trim() || defaultBranch;

const args = [eoasBin, "publish"];
if (!hasBranch) {
  args.push("--branch", branch);
}
args.push(...passthroughArgs);

console.log(
  `ota-publish: running eoas publish (channel=${process.env.RELEASE_CHANNEL}, branch=${hasBranch ? "(from args)" : branch}, api=${process.env.EXPO_PUBLIC_API_URL})`,
);

const result = spawnSync(process.execPath, args, {
  cwd: appRoot,
  env: process.env,
  stdio: "inherit",
});

if (result.error) {
  fail(result.error.message);
}

process.exit(result.status ?? 1);
