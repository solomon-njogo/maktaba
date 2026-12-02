# 📚 Maktaba

> A minimal, high-contrast digital tracking system for my physical book collection and reading pipeline. Built by Solomon Njogo, for Solomon Njogo.

---

## 🎯 Core Capabilities
This system serves as the definitive single source of truth for managing my personal library, explicitly tracking:
1. **Owned Assets:** A complete inventory of every physical book currently on my shelves.
2. **Reading History:** A granular record of everything I have read.
3. **To-Be-Read (TBR):** The prioritized queue of books up next in my reading pipeline.
4. **Acquisition Backlog:** A curated list of specific books I plan on purchasing next.

---

## 🗺️ System Blueprint & Wiki Navigation

This repository implements a flat, code-adjacent documentation framework. Explore the workspace directories below to view technical specification sheets and product goals:

* **[🎯 01. Product Strategy](./documentation/01_product_strategy/vision_and_strategy.md)**
  * Core development goals, personal milestones, and reading experience design targets.
* **[🚀 02. Requirements & Feature Backlog](./documentation/02_prd_user_stories/active_features.md)**
  * Current application development scope and functional **User Stories** (`user_stories_backlog.md`) complete with exact acceptance criteria.
* **[🏗️ 03. Technical Architecture](./documentation/03_technical_architecture/system_architecture.md)**
  * System typography and high-level component flows, containing explicit **Database Schemas** (`database_schema.md`) and **API Contracts** (`api_contracts.md`).
* **[🎨 04. Engineering & Design Operations](./documentation/04_engineering_design_ops/design_system.md)**
  * UI design foundations (monochromatic palettes, minimalist geometry) and local machine deployment configurations (`deployment_guide.md`).

---

## Local development

### Next.js PWA (current production website)

The Next.js app in `src/` serves both the UI and `/api/*` Route Handlers. One process is enough:

```bash
cp src/.env.example src/.env.local
# fill in Airtable and Google Books keys
cd src && npm install && npm run dev
```

Or from the repo root: `npm run dev`.

ISBN lookup uses Google Books and Open Library together. The first catalog that returns a match wins. Put `GOOGLE_BOOKS_API_KEY` in `src/.env.local`; unauthenticated Google Books requests are often rate-limited.

### Expo app (web + iOS + Android)

Universal client lives in `apps/maktaba` (Expo Router). Migration checklist: [`migration-progress.md`](./migration-progress.md).

```bash
cp apps/maktaba/.env.example apps/maktaba/.env
# fill AIRTABLE_*, GOOGLE_BOOKS_API_KEY; set EXPO_PUBLIC_API_URL for device (e.g. http://<lan-ip>:8081 or your hosted API)
cd apps/maktaba && npm install && npm start
```

From repo root (npm workspaces): `npm run expo`, `npm run expo:web`, `npm run expo:ios`, `npm run expo:android`.

Expo ships the same `/api/books*` handlers as `+api.ts` for EAS Hosting. Until cutover, the Next API in `src/` remains the production backend.

## Deploy on Vercel

1. Set the project **Root Directory** to `src` (Settings → General).
2. Framework preset: Next.js (`src/vercel.json` already sets `"framework": "nextjs"`).
3. Add environment variables for Production and Preview:
   - `AIRTABLE_ACCESS_TOKEN`
   - `AIRTABLE_BASE_ID`
   - `GOOGLE_BOOKS_API_KEY`
4. Do not set `API_URL` to `localhost`.

If Root Directory stays at the git root, the repo-root `vercel.json` installs and builds via `src/`. Prefer Root Directory = `src`.

---
> **Engineering Note:** Keep documentation close to the source code. If an engineering sprint alters a database relationship, an acquisition endpoint, or an integration interface, update the corresponding markdown spec within that exact commit.