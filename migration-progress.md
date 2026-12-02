# Maktaba → Expo migration progress

One Expo Router app for **web + iOS + Android** lives in [`apps/maktaba`](apps/maktaba). Next.js under [`src/`](src/) stays live until cutover.

Epic: https://github.com/solomon-njogo/maktaba/issues/26

## Backend

- [x] Keep Airtable + catalog server-side
- [x] Port `/api/books`, `/api/books/[isbn]`, `/api/books/lookup/[isbn]`, `/api/health` to Expo Router `+api.ts`
- [x] Configure absolute API base URL for native (`EXPO_PUBLIC_API_URL` in `.env.example`)

## Storage / sync

- [x] Storage adapter: IndexedDB (web via `db.web.ts`) + expo-sqlite (native `db.ts`)
- [x] Preserve outbox drain + hydrate-from-Airtable (`lib/offline/sync.ts`)
- [x] First native launch hydrates from API (existing sync path)

## Scaffold

- [x] Expo Router shell with mirrored routes (`apps/maktaba`)
- [x] Shared domain extract (`lib` / `types` / `server`)
- [x] Day-one DOM shell — **superseded**: core + pending + design-system screens shipped native (issue #31 closed)

## Screens

| Screen | Path | Bucket | Status |
|--------|------|--------|--------|
| Home | `/` | nativize-now | done |
| Add / ISBN | `/add` | nativize-now | done (paste/lookup + expo-camera scan) |
| Library (All) | `/library` | nativize-now | done |
| Reading | `/reading` | nativize-now | done |
| TBR | `/tbr` | nativize-now | done |
| Done | `/done` | nativize-now | done |
| To-Buy | `/to-buy` | nativize-now | done |
| Borrowed | `/borrowed` | nativize-now | done |
| Book detail | `/books/[isbn]` | nativize-now | done |
| Pending queue | `/pending` | nativize-later | done |
| Design system | `/design-system` | nativize-later | done |

## Cutover

- [ ] Expo web on EAS Hosting
- [ ] Retire Next / Serwist / Vercel Next root
- [ ] Update README + PRODUCT.md (platform: web + native) — partial (see README Expo section)

## Child issues

| Issue | Topic |
|-------|--------|
| #27 | Scaffold |
| #28 | Domain extract |
| #29 | API port |
| #30 | Storage adapter |
| #31 | DOM shell |
| #32 | Nativize core |
| #33 | Cutover |
