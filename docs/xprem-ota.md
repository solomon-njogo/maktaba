# xprem Self-Hosted OTA Updates (Maktaba)

Self-hosted [xprem](https://www.xprem.dev/) v3.2.8 control plane for Expo OTA updates.
Stack: **Render Free** (server) + **Neon Free** (Postgres) + **Cloudflare R2** (assets).

App client: standard `expo-updates` in [`apps/maktaba`](../apps/maktaba).
Publish CLI: pinned `eoas@3.2.8` (must match server version).

## Architecture

```
Developer  --eoas publish-->  xprem (Render)  --metadata-->  Neon Postgres
                                    |
                                    +--pre-signed URLs-->  Cloudflare R2
Maktaba app --GET /manifest-->  xprem
            --download assets-->  R2
```

## 1. Provision infrastructure

### Neon (Postgres)

This repo is already linked to Neon project `solitary-snow-19202581` (branch `production`) via [`neon.ts`](../neon.ts) / [`.neon`](../.neon).

1. Prefer the direct URL for xprem: `DATABASE_URL_UNPOOLED` from `neon env pull` (no `-pooler` hostname).
2. Set that value as xprem `DB_URL` (sslmode=require is already included).
3. Keep Airtable as Maktaba's library store; Neon is the shared Postgres for app health checks and for xprem's control plane.

### Cloudflare R2

1. Create a **private** bucket (e.g. `maktaba-ota`).
2. Create an S3 API token with Object Read & Write.
3. Note:
   - Endpoint: `https://<account-id>.r2.cloudflarestorage.com`
   - Access key ID / secret access key
   - Bucket name

### Secrets

```bash
openssl rand -base64 32   # JWT_SECRET
openssl rand -base64 32   # DB_KEYS_MASTER_KEY_B64
```

**Back up `DB_KEYS_MASTER_KEY_B64` permanently.** It encrypts signing keys in Postgres.
Losing it means regenerating keys and shipping a new native build.

### Render

Option A — Blueprint:

1. Open Render → New → Blueprint.
2. Point at [`infra/xprem/render.yaml`](../infra/xprem/render.yaml).
3. Fill every `sync: false` secret when prompted.

Option B — Manual Web Service:

1. New → Web Service → Existing Image.
2. Image: `ghcr.io/mercuretechnologies/xprem:v3.2.8`
3. Plan: Free.
4. Health check path: `/hc`.
5. Copy env vars from [`infra/xprem/.env.xprem.example`](../infra/xprem/.env.xprem.example).

Validate a local env file before deploy (optional):

```bash
npx eoas@3.2.8 server:validate infra/xprem/.env.xprem
```

Verify health:

```bash
curl -sS https://<your-service>.onrender.com/hc
```

Render Free sleeps after ~15 minutes idle. Cold start is ~30–50s. App config uses
`fallbackToCacheTimeout: 0` so launch is never blocked waiting for the update check.

## 2. Dashboard setup

1. Open `https://<your-service>.onrender.com/dashboard`.
2. Sign in with `ADMIN_EMAIL` / `ADMIN_PASSWORD`.
3. **Remove** `ADMIN_EMAIL` and `ADMIN_PASSWORD` from Render env vars (seeded once).
4. Create app **Maktaba**.
5. App Info → copy **App ID** (UUID).
6. Download signing certificate → save as `apps/maktaba/certs/certificate.pem`.
7. API tokens → create token → copy as `EOO_TOKEN` (shown once).
8. Channels → create channel `production` → map to branch `master`.

## 3. Wire the Expo app

Update [`apps/maktaba/app.json`](../apps/maktaba/app.json):

- `updates.url` → `https://<your-service>.onrender.com/manifest`
- `updates.requestHeaders["expo-app-id"]` → your App UUID

Or from `apps/maktaba`:

```bash
npx eoas@3.2.8 init
```

Commit `certs/certificate.pem` (gitignored `*.pem` has an exception for this file).

**Native rebuild is required** after changing update URL, headers, or certificate
(they are embedded at build time):

```bash
npm run expo:run:android
# or: npx expo run:android --variant release
```

Bump `runtimeVersion` in `app.json` only when native code / plugins / native deps change.
JS-only changes keep the same runtime version and ship via OTA.

## 4. Publish an update

Put `EOO_TOKEN` and `EXPO_PUBLIC_API_URL` in `apps/maktaba/.env` (see `.env.example`).
[`scripts/ota-publish.mjs`](../apps/maktaba/scripts/ota-publish.mjs) loads them for
publish (eoas itself sets `EXPO_NO_DOTENV=1`). Defaults: channel `production`,
branch `master`, API `https://maktaba-opal.vercel.app`.

From repo root:

```bash
npm run expo:ota:publish:android -- -m "Describe the change"
```

Or from `apps/maktaba`:

```bash
npm run ota:publish:android -- -m "Describe the change"
```

The wrapper refuses to publish if `EOO_TOKEN` or `EXPO_PUBLIC_API_URL` is missing.

## 5. Verify delivery

Manifest probe (replace App ID):

```bash
curl -sD - "https://<your-service>.onrender.com/manifest" \
  -H "expo-app-id: <xprem-app-uuid>" \
  -H "expo-channel-name: production" \
  -H "expo-runtime-version: 1.0.0" \
  -H "expo-platform: android" \
  -H "expo-protocol-version: 1"
```

On a release Android build: relaunch after publish; `expo-updates` fetches in the
background and applies on the next cold start.

## 6. Rollback

```bash
EOO_TOKEN=eoo_xxx npm run expo:ota:rollback
```

Or use the xprem dashboard Releases UI.

## Ops notes

| Concern | Guidance |
| --- | --- |
| Version pin | Keep `eoas@3.2.8` and image `xprem:v3.2.8` in lockstep |
| Cold starts | Expected on Free; do not raise `fallbackToCacheTimeout` |
| Asset egress | Leave R2 private; xprem uses pre-signed URLs (no CDN required) |
| Master key | Store offline; never rotate casually |
| Channel header | Keep `expo-channel-name` as a literal string in `app.json` |
| expo-doctor | May warn about duplicate `@expo/fingerprint` nested under `eoas`. That copy is CLI-only and does not ship in the native app binary — safe to ignore. |

## References

- [xprem quickstart](https://mercure-technologies.gitbook.io/xprem/quickstart)
- [Configure Expo application](https://mercure-technologies.gitbook.io/xprem/installation-guide/configure-your-application)
- [Publish with eoas](https://mercure-technologies.gitbook.io/xprem/eoas/publish-an-update)
- [Environment variables](https://mercure-technologies.gitbook.io/xprem/references/environment-variables)
