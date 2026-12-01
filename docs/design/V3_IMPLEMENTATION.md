# AFTERCARE UI v3 — implementation note

Owner: FRONTIER (frontend). Status: review pass complete on `frontier/ux-rebuild`; awaiting PIXEL sign-off.
Scope: presentation and interaction only. No API, schema, permission or routing contract changed.

## Direction

- **Product.** Warranty and field service for companies that service physical products; one
  record follows the unit from registration to a signed report.
- **Character.** Exact, unhurried, quietly alert.
- **World.** The service bay at opening time: cool concrete, brushed steel, masking-tape
  marks, instrument dials under flat daylight.
- **Moments.** The SLA gauge, drawn rather than printed; the case spine that marks where a
  case actually sits.
- **Signature.** A 2px cobalt tick that marks position — nav marker, tab, spine stage. It is
  the only saturated colour in the chrome.

## System

| Layer | Decision |
|---|---|
| Colour | Cool neutral ramp (`#f1f3f2` canvas, `#0e1211` ink). Cobalt `#2746d6` has one job: position and the status that needs a decision. Primary buttons are ink, links are ink with a rule, the SLA gauge is ink |
| Type | Instrument Sans for everything, IBM Plex Mono for indexes, figures and metadata. Body 14.5/21, metadata 12.5, page title 34/40 desktop and 30/36 phone. Nothing in app content is 10–11px |
| Shape | Controls 4, panels 6, dialogs 10. Circles only for status dots and avatars |
| Depth | Hairlines and surface steps. Shadows only for dialogs, menus and the palette |
| Density | Page gutter 24, panel padding 20, nav rows 36. One 4px rhythm |

Tokens live in `apps/web/app/assets/css/theme.css`, an override layer imported after the
generated `tokens.css` and `base.css`. `docs/design/tokens.json` and its generator are
untouched, so PIXEL's source of truth still works; promoting v3 into the generator is a
separate decision.

## Surfaces

- **Landing** — asymmetric hero with the record as a drawn object, mono capability indexes,
  lifecycle rail, ink CTA band that stays an ink surface in dark theme.
- **Auth** — split layout: the service day on the left as an example record, form on the
  right, 44px controls kept for touch and the existing tests.
- **Shell** — light rail with a numbered contents list (10 entries in 4 groups), one sliding
  cobalt marker, breadcrumb top bar (case pages sit under Inbox), working Ctrl/⌘K palette.
  Settings and Help moved into the user menu.
- **Operations** — one reading order: a hairline stat strip, then a single **Now** board
  (today's schedule beside the oldest unworked cases), then SLA attainment and stock /
  throughput. Six equal panels became one board and two supporting panels.
- **Case** — the spine is the hero: one drawn rule that reaches the current stage, terminal
  outcomes shown as a separate stop. Description and history sit at the top of their cards.
  Assign and the forward transition are the primary pair; Rejected and Cancelled live behind
  an overflow menu.
- **Empty states** are one line of text, not a centred illustration.
- **Palette** — group label once per group; the selected row is a tint with a 2px marker.

Everything else inherits the system through tokens and shared components. Portal and
technician page bodies keep their earlier markup (owned by MOBILE and PIXEL) and inherit the
shell and tokens.

## Motion

| Where | What | Timing |
|---|---|---|
| Route change | Out 140ms, in 220ms with a 6px rise | `--ac-duration-fast`, `--ac-duration-base` |
| Nav | One marker slides between items | 220ms |
| Tabs | Cobalt indicator on the current tab | 220ms |
| Case spine | The rule draws to the current stage once, then slides on status change | 420ms |
| SLA gauge | Arc fills once when the report arrives | 420ms |
| Lists | One staggered rise (40ms per row) on first paint | 420ms |
| Numbers | KPI figures count up from the server value after hydration | 700ms |
| Theme | Circular reveal from the toggle via the View Transitions API; a second click tracks the new state | 420ms |

`prefers-reduced-motion: reduce` removes page transitions, stagger, spine fill, skeleton and
the theme reveal; no transform remains on the main content.

## Sign-off pass

The five findings from the review of `2df08b0` are closed:

| Finding | Fix | Measured |
|---|---|---|
| Case body still 13.5px | Every body string on the case page (description, comment, work-order title, claim and SLA rows, SLA note, overflow menu) is 14.5/24 | description computes `14.5px/24px` |
| Terminal stage guessed | `utils/case-progress.ts` derives the last real stage from status history; with no history the spine claims no stage at all | rejected from NEW → *Ended after Reported*; cancelled after a visit → *Ended after Visit*; no history → no stage |
| Rail marker stuck on Dashboard | The marker sums `offsetTop` to the nav, so the entrance stagger and static list items no longer break the measurement | marker centre equals the active row centre on `/app`, `/app/work-orders`, `/app/reports`, `/app/inventory` (delta 0) |
| `theme-color` stale on landing | `useTheme` writes the meta tag directly on hydrate and on every theme change, alongside the reactive head value | `/` toggle: `#f1f3f2` → `#0b0e0d` |
| Breadcrumb and duplicate `aria-current` | A detail page keeps its parent (`Inbox / Case`, `Work orders / Work order`); the list page uses `Operations / …`. The brand renders as text on its own route instead of a second link | `/app` has one `aria-current` in the rail; the only other one site-wide is the pagination button |

`scripts/ux-shots.mjs` now asserts all four measurable items, not just screenshots.

## Surface adoption (portal and technician)

The two surfaces that still carried the earlier markup now read in the same system:

- Type follows the console scale: metadata 12.5, body 14, labels in sentence case. No
  10–11px text remains in `pages/portal` or `pages/tech`.
- Links are ink with a rule; the only accent left on those pages marks position (active tab,
  active bottom tab) and the state that needs a decision.
- Job titles and addresses wrap on a phone instead of truncating; the work-order number stays
  mono and may truncate.
- Empty states use the shared one-line component; cards, pills and page headers are the same
  components as the console.

Verified with `scripts/ux-shots.mjs`: portal at 1440 light/dark and 390, technician at 1440
light and 390 light/dark. Zero overflow, zero targets under 24px, zero console errors. The
offline queue, service worker and sync logic were not touched.

## Verification

| Check | Command | Result |
|---|---|---|
| Types | `npm run typecheck -w @aftercare/web` | exit 0 |
| Unit | `npm test -w @aftercare/web` | 2 files, 25 tests passed |
| E2E | `E2E_BASE_URL=http://localhost:3930 npx playwright test` | 13 passed, 4 skipped, 0 failed |
| Production build | `npm run build -w @aftercare/web` | complete, client 773.33 kB (271.26 kB gzip) |
| Layout | `node scripts/ux-shots.mjs` | 1440/1024/390, light and dark: 0 overflow, 0 targets under 24px, 0 console errors, reduced-motion transform = none |

`scripts/ux-shots.mjs` writes to `os.tmpdir()/aftercare-ux-shots` and exits non-zero on any
failed assertion. It signs in as the owner for the console and as a separate customer for the
portal.

## Limits

- The `:3000` process still serves a build from before this branch; restart it to see v3.
- Tech and portal page bodies keep their earlier markup.
- No design sign-off yet from PIXEL; no security or QA re-gate for the new UI.
- No new tokens were promoted into `docs/design/tokens.json`.
