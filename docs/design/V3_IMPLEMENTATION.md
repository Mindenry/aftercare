# AFTERCARE UI v3 — implementation note

Owner: FRONTIER (frontend). Status: implemented in `apps/web`, awaiting design and QA review.
Scope: presentation and interaction only. No API, schema, permission or routing contract changed.

## Why v2 was replaced

The v2 console was structurally a dashboard: cream paper, serif display, dark rail, ember
accent on every control, and uppercase 11px micro-labels above every block. Each part was
defensible; together they read as a template rather than a tool someone uses all day.

v3 treats v2 as an anti-reference and starts from the product's own world.

## Direction

- **Product.** Warranty and field service for companies that service physical products; one
  record follows the unit from registration to a signed report.
- **Character.** Exact, unhurried, quietly alert.
- **World.** The service bay at opening time: cool concrete, brushed steel, masking-tape
  marks, instrument dials under flat daylight.
- **Moments.** The SLA gauge on Operations, drawn rather than printed; the case spine that
  marks where a case actually sits.
- **Signature.** A 2px cobalt tick that marks position — nav row, tab, spine stage, login
  record. It is the only saturated colour in the chrome.

## System

| Layer | Decision |
|---|---|
| Colour | Cool neutral ramp (`#f1f3f2` canvas, `#0e1211` ink), cobalt `#2746d6` reserved for the tick, selection, links and the single primary action |
| Type | Instrument Sans for everything, IBM Plex Mono for indexes, figures and metadata. Instrument Serif leaves the chrome. No uppercase tracked labels |
| Shape | Controls 4, panels 6, dialogs 10. Circles only for status dots and avatars |
| Depth | Hairlines and surface steps. Shadows only for dialogs, menus and the palette |
| Density | Page gutter 24, panel padding 20, nav rows 36. One 4px rhythm |

Tokens live in `apps/web/app/assets/css/theme.css`, an override layer imported after the
generated `tokens.css`. `docs/design/tokens.json` and the generator are untouched, so PIXEL's
source of truth still works; promoting v3 into the generator is a separate decision.

## Motion

| Where | What | Timing |
|---|---|---|
| Route change | Out 140ms, in 220ms with a 6px rise | `--ac-duration-fast`, `--ac-duration-base` |
| Nav, tabs | Cobalt tick scales in; hover is a surface change only | 220ms |
| Lists | One staggered rise (40ms per row) on first paint | 420ms |
| Numbers | KPI figures count up once, from the previous value | 700ms, cubic ease-out |
| Dialogs, palette | Fade with a 6–8px rise; palette scales from 0.985 | 220–340ms |
| Theme | Circular reveal from the toggle via the View Transitions API | 420ms |
| Loading | Skeleton sweep instead of pulse | 1400ms |

All of it is disabled under `prefers-reduced-motion: reduce`. Nothing animates width, height,
top or left; only colour, opacity and transform.

## Surfaces rebuilt

- **Landing** (`pages/index.vue`) — asymmetric hero with the record as a drawn object, mono
  indexes on each capability, lifecycle rail, ink CTA band.
- **Auth** (`layouts/auth.vue`, `pages/login.vue`) — split layout: the service day on the left
  as an example record, form on the right, 44px controls kept for touch and existing tests.
- **Shell** (`components/ui/AppShell.vue`) — light rail with a numbered contents list, tick
  for the current page, breadcrumb top bar, working Ctrl/⌘K palette, user menu.
- **Operations** (`pages/app/index.vue`) — one attention strip, decision queue, today's
  schedule, SLA gauge, restock and throughput.
- **Case** (`pages/app/cases/[id].vue`, `components/ui/CaseSpine.vue`) — five-stage spine
  mapped from the real case status, all legal transitions in the header.
- **Components** — Button (ink primary), Card, Badge, StatusPill, Tabs, Field, Input, Logo
  (record glyph), PageHeader, plus new `Figure` (animated number) and `CaseSpine`.

Everything else inherits the new system through tokens and the shared components; portal and
technician pages were not restructured because those files are owned by MOBILE and PIXEL.

## Verification

| Check | Command | Result |
|---|---|---|
| Types | `npm run typecheck -w @aftercare/web` | exit 0 |
| Unit | `npm test -w @aftercare/web` | 2 files, 25 tests passed |
| E2E | `E2E_BASE_URL=http://localhost:3930 npx playwright test` | 13 passed, 4 skipped, 0 failed |
| Production build | `npm run build -w @aftercare/web` | complete, client 766.06 kB (269.77 kB gzip) |
| Layout | `node scripts/ux-shots.mjs` | no horizontal overflow at 1440, 1024 and 390; 0 tap targets under 24px |

Screenshots: `scripts/ux-shots.mjs` writes to `%TEMP%/opencode/ux-shots`:
landing, login, operations, case, inventory, dispatch, reports, portal at 1440 and 390,
palette open, and operations in dark theme.

## Limits

- The `:3000` process served a build from before this change; restart it to see v3.
- Tech and portal page bodies still carry v2 markup; the shell and tokens are v3.
- The detector flags Instrument Sans as a popular face; it is the existing brand choice and
  no new font was installed.
- No new tokens were promoted into `docs/design/tokens.json`.
