# UI Foundations & Design System

A monochrome system — black, white, and neutral gray only. The trapezoid logo and bookmark wordmark are the sole brand-blue exception (`#0062E6`). Web uses [shadcn/ui](https://ui.shadcn.com) + CSS tokens; native uses a single parent module. Browse the living catalog at `/design-system`.

## Layers

### Native (Expo)

1. **Parent** — `apps/maktaba/constants/design-system.ts` owns `color`, `type`, `space`, `radius`, and reusable `presets` (surfaces, controls, shadows). Screens and components inherit by importing `theme` and spreading presets. React Native does not cascade styles from a parent view.
2. **Aliases** — `MaktabaPalette.ts` and `Colors.ts` re-export the color slice so older imports and the Expo navigator theme stay in sync.
3. **UI** — `apps/maktaba/components/ui/` spreads the presets; product screens keep layout that is unique to the screen.

### Web

1. **Tokens** — CSS variables in `src/app/globals.css`, exposed as Tailwind utilities (`bg-background`, `max-w-page`, `px-page-x`, `size-touch`, …).
2. **Primitives** — generated components in `src/components/ui/`. Do not restyle their colors from call sites.
3. **Layout** — `PageShell`, `SiteHeader`, `SiteTabBar` in `src/components/layout/`.
4. **Composites** — Maktaba pieces in `src/components/books/` (`StatusBadge`, `QuickStatusPicker`, `StatusPipelineBar`, `BookCard`, `BookEmpty`).

## Palette

Documented hex values map onto achromatic tokens (OKLCH, chroma 0):

| Name | Hex | Token |
| :--- | :--- | :--- |
| Canvas | `#FFFFFF` | `--background` |
| Fill | `#F2F2F7` | `--card`, `--muted`, `--secondary` |
| Ink | `#000000` | `--foreground`, `--primary` |
| Secondary label | `#8E8E93` | `--muted-foreground` |
| Hairline | `#E5E5EA` | `--border`, `--input` |
| Summary panel | `#000000` | `--summary` |

Primary buttons are white type on black. Remove and delete use the same black, not red. Status chips differ by fill weight (light gray, black, mid gray), not hue.

The app forces this light theme (`forcedTheme="light"`). It does not follow the system palette.

## Status tokens

Use these only through `StatusBadge` (or `BookCard`, which includes it). Do not paint status with raw `Badge` variants.

| Status | Background | Foreground |
| :--- | :--- | :--- |
| TBR | `--status-tbr` | `--status-tbr-foreground` |
| Reading | `--status-reading` | `--status-reading-foreground` |
| Done | `--status-done` | `--status-done-foreground` |
| To-Buy | `--status-to-buy` | `--status-to-buy-foreground` |
| Borrowed (overlay) | `--status-borrowed` | `--status-borrowed-foreground` |

Borrowed is an overlay (`Borrowed === "Yes"`), not a reading-pipeline status.

Generic tags, counts, and chrome use `Badge` from `components/ui`. Pipeline and loan state use `StatusBadge`.

## Layout

`md` (768px) is the chrome split. Do not copy `max-w-5xl` + stepped padding; wrap screens in `PageShell`.

| Token / utility | Role |
| :--- | :--- |
| `max-w-page` (64rem) | Content column |
| `px-page-x` | Gutters (1rem → 1.5rem at `sm` → 2rem at `lg`) |
| `--spacing-safe-top` / `--spacing-safe-bottom` | PWA / notch insets |
| `size-touch` / `min-h-touch` (44px) | Phone chrome and card overflow |
| `size-control` (2rem) | Compact `md+` controls |

- **Below `md`:** compact header (bookmark wordmark, sync) and a bottom bar with Home, Add, and Library. A book page hides that bar and uses a sticky Edit/Remove bar instead. Home summary counts open Shelf, Borrowed, TBR, and To-Buy lists. Library includes a horizontal shelf filter strip (All / Reading / TBR / Done / To-Buy / Borrowed) that navigates the existing shelf routes, and lists use a horizontal cover + meta row. Add leads with Scan when a camera is available; save actions sit in a sticky bar above the tabs.
- **From `md`:** the same three destinations live in the header (including on a book page), with Design system as a header link. Compact `h-control` controls. Library keeps the same shelf filter strip and uses a two-column list.
- Overlays (sheet, dialog, dropdown) sit above the tab bar (`z-50` vs `z-30`). Toasts offset above the tab bar on phones. The web app manifest installs as a standalone PWA with Scan and Library shortcuts.

## Typography

- **UI, body, and headings:** Inter (`--font-inter` → `font-sans` and `font-heading`)
- **ISBN and code:** Geist Mono (`--font-geist-mono` → `font-mono`)

## File map

| Path | Role |
| :--- | :--- |
| `apps/maktaba/constants/design-system.ts` | Native parent tokens + presets |
| `apps/maktaba/constants/MaktabaPalette.ts` | Color aliases (re-exports) |
| `apps/maktaba/screens/design-system/` | Native catalog |
| `src/app/globals.css` | Web tokens and `@theme` registration |
| `src/components/layout/` | PageShell, header, phone tab bar |
| `src/components/ui/` | shadcn primitives |
| `src/components/books/` | Product composites |
| `src/components/theme-provider.tsx` | `next-themes` wrapper |
| `src/app/design-system/page.tsx` | Web catalog |
| `src/app/viewport.ts` | `viewport-fit: cover`, theme color |

## Adding UI

Install more primitives with the CLI from `src/`:

```bash
npx shadcn@latest add <component>
```

Compose screens from primitives first. New product patterns belong in `src/components/books/` (or a sibling product folder), not as one-off markup with hex colors.
