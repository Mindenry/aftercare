# Implementation review: AFTERCARE web

Status: **round 3, PASS on the design gate.** All 11 blocking items closed with computed styles at 1440/1024/390. Should items: 10 pass, 1 partial (S-01 mobile inbox), 1 fail (S-08 technician shell, MOBILE's files).
Owner: PIXEL. Reviewer: FRONTIER.
Date: 30 November 2026, rounds 1 to 3 on the same day.
Scope: `apps/web`, read-only in every round. No application file was edited by the reviewer.
Specs compared: `docs/design/DESIGN_SYSTEM.md` (v1), `docs/design/SCREENS.md` (v1), `docs/design/tokens.json`.

Sections 2A and 2B carry the round-2 and round-3 verdicts with measured values. Sections 2 onward keep the round-1 findings as history; their numbers describe the old build.

## 1. How this was checked

- Web app served with `npm run dev -w @aftercare/web` on `http://localhost:3000`, API on `:3001` with the demo seed.
- Browser: Playwright Chromium, real rendering, no mocking of layout.
- Routes: `/`, `/login`, `/design`, `/app`, `/app/inbox`, `/portal`, `/tech`.
- Widths: 1440, 1024, 390. Plus dark theme and keyboard focus passes.
- Logins used: `owner@meridian.test` and `tech1@meridian.test`, both `Aftercare!2026`. Customer view used `customer1@example.test`.
- Measurements were taken from computed styles and bounding boxes, not from markup reading. Raw data is in `review/t05/metrics.json`.

Evidence files (screenshots and metrics) sit outside the repo, under
`C:/Users/Administrator/OpenBot/Agents/agent-3e61937c-53fe-4e81-965f-8cd29b78eace/review/t05/`.
Short names below (`screens/app-1440.png`) refer to `review/t05/screens/`.

### Verified as conforming

| Check | Result |
|---|---|
| Token generation | `npm run tokens:check -w @aftercare/web` → `tokens.css matches tokens.json (164 tokens)` |
| Font files | Round 1: `public/fonts` held 5 woff2 files, all `@font-face` rules resolved. Round 2: 4 files (unused serif italic removed), fallback face added; see S-13 |
| Fonts in use | `document.fonts` reports Instrument Sans 400–700, Instrument Serif 400, IBM Plex Mono 400 loaded; body renders in Instrument Sans |
| Horizontal overflow | 0 px at 390, 1024, 1440 on all inspected routes |
| Contrast | 0 failures in a computed text-vs-background scan at 4.5:1 (3:1 large) in light and dark |
| Radius | No radius above 8 px outside status pills (see B-04) |
| Gradients | Only hairline ledger rules and the 48 px hairline grid, no purple or multi-stop decorative fills |
| Table semantics | Real `<table>`, `caption`, `th scope="col"`, `aria-sort` on `/design` |
| Focus | 2 px ring with 2 px offset on links and buttons (colour exception in S-11) |
| Dark theme | `data-theme="dark"` produces dark surfaces, dark rail, and passing contrast |

## 2B. Round 3 verdict: PASS

### Snapshot

- Git HEAD `37849922b145f356483f8c5e00e8f0411372c2d8`, tree frozen.
- `apps/api/dist/main.js` SHA-256 `B939C87892AC1D35AB8B74436B97163B5CA4EB906ED4CBDF3AACEA1A26EB85FE`, built 21:54; newest `apps/api/src` file 21:18, so the dist is newer than the source. No rebuild during this round.
- API on `:3741` with `NODE_ENV=test` (`/api/docs` 200, `/api/v1/auth/csrf` 200), web on `:3750` with `NUXT_API_INTERNAL=http://localhost:3741`. Ports 3000/3001, 3921, 3941 and 3971 were not touched.
- `portalApi` and `reportsApi` are now `true` in `nuxt.config.ts`, so the portal and ops screens ran against real endpoints.
- Sessions: `owner@meridian.test`, `customer1@example.test`, `tech1@meridian.test`.
- Round-3 evidence: `C:/Users/Administrator/OpenBot/Agents/agent-3e61937c-53fe-4e81-965f-8cd29b78eace/review/t05r3/` (`metrics.json` plus screenshots for every route at 1440, `*-skip-1440.png` for the three auth pages with the skip link focused, and portal, home, inbox and tech at 390).

### Blocking items, all 11

| ID | Measured at 1440 / 1024 / 390 | Verdict |
|---|---|---|
| B-01 Backdrop blur | Every `header.sticky`: `backdrop-filter: none`, `rgb(255,255,255)` opaque, 1 px bottom border, height 56. Checked on `/`, `/app`, `/app/inbox`, `/app/dispatch`, `/app/inventory`, `/app/warranty`, `/app/knowledge`, `/app/reports`, `/app/audit`, `/portal`, `/tech`. | **PASS** |
| B-02 Display tokens | Landing `h1` 48/54 at 1440 and 1024, 32/38 at 390. `h2` 30/38 at 1440 and 1024, **26/32 at 390**. `h3` 16/24 at all widths. | **PASS** |
| B-03 Page title | `h1` 20 px/28 px Instrument Sans 600 on all eight ops routes, plus `/portal` and `/tech`, at all three widths. | **PASS** |
| B-04 Pill radius | Status pills 22 px high, radius 4, 12/16, dot 6. Verified on app, inbox, dispatch, warranty, knowledge, portal. | **PASS** |
| B-05 Auth controls | `/login` email and password 44 px, both `required`; "Show password" 44; "Sign in" 44; form 400. `/register` eight inputs all 44; `/forgot-password` email 44 and buttons 44. Theme toggle is 36 (icon-only). | **PASS** |
| B-06 Target size | `/portal` has 0 elements under 24×24 at 1440, 1024 and 390. The two section links are now 24 px high (were 67×20 and 65×20). | **PASS** |
| B-07 Error state | `/app/inbox` with a forced 500: written copy, `Reference: req_r3_999`, no `boom`, no empty state, Retry. `/tech` as a non-technician: "Technician profile needed", one sentence, `Reference: 20f4718b-…`, **no** raw API text, **no** "No jobs today". | **PASS** |
| B-08 Endpoint wording | No `/api/`, `GET /`, `POST /`, `not deployed`, `API pending` or `Awaiting API` in any page copy. The only match on `/app/audit` is log data ("http.post /api/v1/files/presign"), which is the audit record itself, not product copy. | **PASS** |
| B-09 Dark reload | Toggle → `dark`; reload → `data-theme=dark` at `domcontentloaded`, body `rgb(15,18,20)`; still dark after client navigation. Contrast scan in dark: 0 failures. | **PASS** |
| B-10 Skip link | `/login`, `/register`, `/forgot-password`: first Tab is "Skip to content" at `top: 12px`; Enter sets `activeElement` to `main#main` (`tabindex="-1"`, hash `#main`) on all three. No `/reset-password` route exists in the repo. | **PASS** |
| B-11 Portal mobile nav | At 390: header 64, bottom bar 65 (64 + 1 px rule), four destinations each 64 tall, safe-area padding, no truncated title, 0 overflow. Hidden at 1024 and 1440. | **PASS** |

### Round-2 fixes, before and after

| Item | Before (round 2) | After (round 3) |
|---|---|---|
| B-06 portal links | 67×20 and 65×20 | 0 targets under 24×24 at all widths |
| B-10 auth skip link | absent; first Tab was the logo | skip link at 12 px, Enter focuses `main#main` on 3 auth pages |
| Font 404 | CSS referenced a deleted italic file | all 5 woff2 return 200, service worker precaches 5 font files, no `@font-face` for italic, 0 font 404s |
| S-14 mobile type | `h2` 30/38, `h3` 15/20 at 390 | `h2` 26/32, `h3` 16/24 |
| S-15 demo pills | 22 px radius 2 (local copy) | badges 18/4 and status pills 22/4, radius 4 |
| S-16 Workspace card | "Live session facts, not sample data", roles | absent at all three widths; portal shows real products, requests, reports |

### New ops screens

All six new routes render real data with the shell intact.

| Route | h1 | Overflow | Targets <24 | Contrast fails | Table region |
|---|---|---|---|---|---|
| `/app/dispatch` | "Dispatch board" 20/28 600 | 0 | 0 | 0 | board, no table |
| `/app/inventory` | "Inventory" 20/28 600 | 0 | 0 | 0 | `role=region`, label "Inventory balances" |
| `/app/warranty` | "Warranty" 20/28 600 | 0 | 0 | 0 | label "Warranty policies" |
| `/app/knowledge` | "Knowledge base" 20/28 600 | 0 | 0 | 0 | label "Knowledge articles" |
| `/app/reports` | "Reports" 20/28 600 | 0 | 0 | 0 | KPI cards, no table |
| `/app/audit` | "Audit log" 20/28 600 | 0 | 0 | 0 | label "Audit log" |

No API 4xx or 5xx responses were recorded on these routes. The only failed requests in dev are Nuxt's own `__nuxt_dev__/error/events` probes aborted on navigation, and they are not font or asset 404s.

### Should items

| ID | Round-3 state |
|---|---|
| S-01 Row density | **PARTIAL.** 40 px rows at 1440 and 1024. At 390 rows are 76 px, the Case column is 60 px wide with `white-space: normal` so `CASE-2026-0001` wraps, and the first column is `position: static` (scrolls to x = -243). |
| S-02 Button sizes | PASS: icon 36×36; `lg` 44/18/14; `sm` 28/10/13; `md` 36/14/14. |
| S-03 Skeleton | PASS: 8 rows, `ac-skeleton-pulse` 1600 ms, no `::after` gradient, reduced motion stops it. Line blocks 16 px (spec 12). |
| S-04 Table scroll | PASS: `tabindex="0"`, `role="region"`, `aria-label` on inbox, inventory, warranty, knowledge and audit. |
| S-05 Priority | PASS: bars glyph plus label, no pill border or tint. |
| S-06 Dashboard header | PASS: segmented Today / 7 days / 30 days (3 buttons), primary "New case" is a link. |
| S-07 Attention strip | PASS: 1142×64, labels 11 px uppercase. |
| S-08 Tech shell | **FAIL.** At 1440 the 248 px console rail remains; at 390 the tab bar is 57 px, not 64. `tech/**` belongs to MOBILE. |
| S-09 Portal primary | PASS: "New request" is an accent `<a>`. |
| S-10 Required fields | PASS: "Required" in the label plus `required` on inputs. |
| S-11 Rail focus ring | PASS: rail links now outline in the near-white rail token (`rgb(230–238)` family) instead of `rgb(154,162,163)`. |
| S-12 Disabled | PASS: `bg-disabled` / `text-muted`, `opacity: 1`. |
| S-13 Fonts | PASS: fallback face with `size-adjust: 103%` and `ascent-override: 92%`; all files served. |

### Residuals (non-blocking)

- **S-01b** mobile inbox: 76 px rows, wrapping case number, non-sticky first column. Fix: `white-space: nowrap` on the identifier, `position: sticky; left: 0` on the first column at ≤1023, 48 px touch rows.
- **S-08** technician shell: one 52 px app bar and a 64 px tab bar at every width, no console rail. Owner MOBILE.
- **S-15 residual** on `/design`: table demo still prints raw enum labels (`READY`, `ASSIGNED`, `IN_PROGRESS`) in caps, and the "Empty state" and "Error state" section headings are 14/20 while the others are 16/24.
- **Nice items** unchanged: ledger rule density on the login brand panel, "API online" status line, title separator `·` instead of `—`.

### Verdict

The design gate for the web app **passes**. Every blocking finding from round 1 is closed on this snapshot, the round-2 regressions are gone, and the six new ops screens follow the shell, type and density rules. The two open items are a mobile density refinement in the inbox and the technician shell that MOBILE owns; neither breaks a blocking rule.

## 2A. Round 2 verdict

### Snapshot

- Git HEAD `37849922b145f356483f8c5e00e8f0411372c2d8`.
- `npm run build -w @aftercare/api` completed with no errors; `apps/api/dist/main.js` SHA-256 `B939C87892AC1D35AB8B74436B97163B5CA4EB906ED4CBDF3AACEA1A26EB85FE`, timestamp 17:26.
- API on `:3701` with `NODE_ENV=test`, web on `:3710` with `NUXT_API_INTERNAL=http://localhost:3701`. Ports 3000 and 3001 were left to NEXUS.
- The web was run twice: `NUXT_PUBLIC_FEATURES_PORTAL_API` and `..._REPORTS_API` at `true` (real portal and report endpoints) and at `false` (the gap fallback that ships by default).
- Sessions: `owner@meridian.test` (console), `customer1@example.test` (portal), `tech1@meridian.test` (technician).
- Round-2 evidence: `C:/Users/Administrator/OpenBot/Agents/agent-3e61937c-53fe-4e81-965f-8cd29b78eace/review/t05r2/screens/`.

### Blocking, item by item

| ID | Measured at 1440 / 1024 / 390 | Verdict |
|---|---|---|
| B-01 Backdrop blur | `header.sticky` computes `backdrop-filter: none`, background `rgb(255,255,255)` (fully opaque), `border-bottom: 1px`, height 56 (65 on marketing). Same on `/`, `/app`, `/app/inbox`, `/portal`, `/tech`. | **PASS** |
| B-02 Display tokens | Landing `h1` 48/54 at 1440 and 1024, 32/38 at 390. Section `h2` 30/38 at both sizes. No clamp outside the scale. | **PASS** (mobile `h2` and `h3` moved to S-14) |
| B-03 Page title | `PageHeader` `h1` 20 px/28 px, Instrument Sans 600 on `/app`, `/app/inbox`, `/tech`, `/portal` at all three widths. | **PASS** |
| B-04 Pill radius | Status pill 22 px high, radius 4 px, padding 2/8, 12/16, 6 px dot. | **PASS** |
| B-05 Auth controls | Email and password 44 px; "Show password" 44 px; primary "Sign in" 44 px; form 400 px. | **PASS** |
| B-06 Target size | `/login`, `/app`, `/design` have no target under 24 px (Text link now 56×26). `/portal` still has "All products" 67×20 and "All requests" 65×20 at 1440, 1024 and 390. | **FAIL** |
| B-07 Error state | `/app/inbox` with a forced 500: friendly copy, `Reference: req_r2_123` visible, no `boom`, no empty state, 0 rows, Retry present. `/tech` as owner: raw "Caller is not a technician", no reference, and "No jobs today" still rendered under the error. | **FAIL** (tech only) |
| B-08 Endpoint wording | Flags on and off: no `/api/`, `GET /`, `not deployed`, `API pending` or `Awaiting API` string in the DOM. Fallback reads "Reporting is being connected" and "Your product and visit history is being connected". | **PASS** |
| B-09 Dark reload | Toggle sets `data-theme=dark`, `localStorage=dark`. Reload: `data-theme=dark` already at `domcontentloaded`, body `rgb(15,18,20)`. Client navigation keeps dark. | **PASS** |
| B-10 Skip link | `/` and `/design`: first Tab focuses "Skip to content", it is visible at `top: 12px` after the 150 ms transition, Enter moves focus to `main#main`. `/login` has no skip link; first Tab is the logo. | **FAIL** (auth layout) |
| B-11 Portal mobile nav | Header 64 px, no truncated text. Bottom bar 65 px total (64 px bar + 1 px rule), four destinations (Overview, Products, Requests, Visits) each 64 px tall, `padding-bottom: env(safe-area-inset-bottom)`, content padding-bottom 96 px so the footer clears it, 0 px overflow. | **PASS** |

### Remaining blocking items and the fix

**B-06, portal section links.** `apps/web/app/pages/portal/index.vue`: "All products" and "All requests" are `a.text-[12px].text-link` with no vertical padding, so the hit box is 67×20 and 65×20. Fix: add `inline-flex min-h-6 items-center` (or `py-0.5`) to those links, and check any other section-header link the same way. Acceptance: every `a`/`button` on `/portal` has height ≥ 24 at 1440, 1024 and 390.

**B-07, technician error state.** `apps/web/app/pages/tech/index.vue` (owner MOBILE per the 2908 dispatch) still renders the API message and the empty state together. Fix: use `UiErrorState` with `requestId` from the error envelope, pass written copy, and render "No jobs today" only when the request succeeded with zero jobs. Acceptance: `/tech` as a non-technician shows a permission or error state with a reference and no raw message; the empty state is absent while the error is shown.

**B-10, auth layout.** `apps/web/app/layouts/auth.vue` has no skip link. Fix: copy the `a.ac-skip-link` pattern from the app shell into the auth layout and give the form container `id="main"`. Acceptance: first Tab on `/login`, `/register`, `/forgot-password`, `/reset-password` reveals "Skip to content" and Enter focuses `main#main`.

### Should items, item by item

| ID | Measured | Verdict |
|---|---|---|
| S-01 Row density | Inbox rows 40 px at 1440 and 1024. At 390 rows are 76 px, the Case column is 60 px wide with `white-space: normal`, so `CASE-2026-0001` wraps to three lines; the first column is `position: static` and scrolls away (x = -283 after scrolling 300 px). | **PARTIAL** |
| S-02 Button sizes | Icon buttons 36×36; `lg` 44 px high, 18 px padding, 14 px label; `sm` 28/10/13; `md` 36/14/14. | **PASS** |
| S-03 Skeleton | 8 skeleton rows, `ac-skeleton-pulse` 1600 ms on opacity 1→0.55, `::after` has no animation and no gradient; reduced motion stops it. Line blocks are 16 px high (spec 12 px). | **PASS** |
| S-04 Table scroll | Wrapper has `tabindex="0"`, `role="region"`, `aria-label="Service cases"`; at 390 scrollWidth 831 vs clientWidth 356. | **PASS** |
| S-05 Priority | Bars glyph (`h-[11px]` bars, `aria-hidden`) plus the label; no border, no background, no pill. | **PASS** |
| S-06 Dashboard header | Segmented control Today / 7 days / 30 days; primary "New case" is a link with the primary style. | **PASS** |
| S-07 Attention strip | 1142×64 px, labels 11 px uppercase. | **PASS** |
| S-08 Tech shell | At 1440 the console rail (248 px) and 56 px console topbar remain; at 390 the tab bar is 57 px, not 64. | **FAIL** |
| S-09 Portal primary | "New request" is an `<a>` with accent background `rgb(184,76,34)`. | **PASS** |
| S-10 Required fields | Labels read "Email Required" and "Password Required"; inputs have `required`; 44 px. | **PASS** |
| S-11 Rail focus ring | Logo ring `rgb(236,238,237)` (correct token); "Dashboard" `rgb(215,220,221)`; "Inbox" `rgb(154,162,163)`. Rail nav links inherit the text colour instead of `--ac-focus-rail`. | **PARTIAL** |
| S-12 Disabled | Background `rgb(243,244,243)`, text `rgb(105,112,114)`, `opacity: 1`, height 36. | **PASS** |
| S-13 Fonts | `Instrument Sans Fallback` face with `size-adjust: 103%` and `ascent-override: 92%`; the unused serif italic file is deleted; 4 woff2 files, all referenced. | **PASS** |

### New findings from round 2

| ID | Finding | Fix and acceptance |
|---|---|---|
| S-14 | Mobile display sizes: landing `h2` is 30/38 at 390 where §4.2 says `display-sm` becomes 26/32 below 768. Section `h3` is 15/20, which is not a scale step (16/24 `title-sm` or 14/20 `body`). | Apply the mobile override and a real token to `h3`; at 390 assert `h2` 26/32 and `h3` 16/24. |
| S-15 | `/design` demo pills are 22 px with radius 2 and do not come from `UiStatusPill` (the shipped component is 4 px). The "Form controls" section heading is 14/20 while other sections are 16/24. | Demo the shared component, not a local copy; all section headings 16/24. |
| S-16 | With `portalApi=false` the customer portal still shows the "Workspace" card ("Live session facts, not sample data", "Roles CUSTOMER"). Internal meta copy in a customer screen. | Replace with the §3.1 empty state ("No products registered yet" + "Register a product") or hide the card; no internal wording. |
| S-01b | Mobile inbox: identifier wraps to three lines and the first column is not sticky. | `white-space: nowrap` on the identifier cell, `position: sticky; left: 0` on the first column at ≤1023, row height 48 on touch. |

### Nice items

N-01 (ledger striping behind login prose) and N-03 (title separator `·` instead of `—`) are unchanged. N-02 is partly addressed: the latency readout is gone, "API online" remains. N-04 is fixed: `/design` section headings are 16/24 except "Form controls" (S-15).

### Round-2 method notes

- Contrast scan with element opacity applied: 0 failures in light and dark.
- 0 px horizontal overflow at 1440, 1024 and 390 on every inspected route.
- Focus order on `/app`: skip link → logo → Dashboard → Inbox, then the page header; rail before content, matching visual order.
- `UiButton` with `to` renders an `<a>` ("New case", "New request"); the link variant without `to` renders a `<button>` ("Text link"). Navigation is not a button.
- Error-state probe used Playwright request interception on `GET /api/v1/cases` returning `500` with `{ error: { message: "boom", requestId: "req_r2_123" } }`. The API and database were not modified.

## 2. Round 1 findings (history)

### B-01 Sticky headers use backdrop blur, a banned pattern

- Screens: every route with a sticky top bar. `/`, `/app`, `/app/inbox`, `/portal`, `/tech`.
- Element: `header.sticky.top-0` (`components/ui/AppShell.vue`), same class on the marketing header.
- Expected: `DESIGN_SYSTEM.md` §1.5 lists "Glassmorphism, backdrop blur, glow shadows" as never. §5.2 says the topbar is 56 px `bg.surface` with a 1 px bottom border.
- Actual: `background-color: rgba(…, 0.95)` with `backdrop-filter: blur(8px)` on all five routes. Measured on `/app`: `bg oklab(… / 0.95)`, `backdrop blur(8px)`.
- Acceptance: computed `backdrop-filter` is `none` on every `header.sticky` at 1440, 1024 and 390; the bar is opaque `--ac-bg-surface` with a 1 px `--ac-border-subtle` bottom border; scrolled content does not show through.
- Evidence: `screens/app-1440.png`, `screens/home-1440.png`, `screens/portal-customer-1440.png`, `metrics.json` (`backdrop` arrays).

### B-02 Landing type ignores the scale

- Screen: `/` hero and section headings.
- Element: `pages/index.vue:122` `<h1 class="ac-display … text-[clamp(2.6rem,6vw,4.25rem)]">`; sibling `h2` at `clamp(1.9rem,3.4vw,2.6rem)`.
- Expected: §4.2 `display-lg` 48/54 at ≥768 px, and 32/38 below 768 px. Section headings use `display-sm` 30/38 or `display` 38/46.
- Actual: 68 px at 1440, 61.44 px at 1024, 41.6 px at 390. Section headings reach 41.6 px.
- Fix direction: one token class per heading, no `clamp()` outside the token range.
- Acceptance: `getComputedStyle(h1)` is 48 px/54 px at 1440 and 1024, 32 px/38 px at 390; every `h2` matches a scale token; no font size outside {11,12,13,14,16,20,24,30,38,48}.
- Evidence: `screens/home-1440.png`, `screens/home-1024.png`, `screens/home-390.png`.

### B-03 Page titles are 30 px serif instead of `title` 20/28

- Screens: `/app`, `/portal`, `/tech` and the placeholder routes.
- Element: `components/ui/PageHeader.vue:27` `<h1 class="ac-display mt-1 text-[28px] … sm:text-[30px]">`.
- Expected: `SCREENS.md` §1.4 list header is `title` 20/28; §4.2 `title` is 20/28 weight 600, `display-sm` is reserved for report covers and portal section statements.
- Actual: 30 px/37.5 px, Instrument Serif 400, at 1440; 28 px at 390.
- Acceptance: page H1 computes to 20 px/28 px at ≥768 and stays 20/28 at 390; family is Instrument Sans 600; no serif on console page titles.
- Evidence: `screens/app-1440.png`, `screens/portal-customer-1440.png`, `screens/tech-1440.png`, `screens/app-390.png`.

### B-04 Status pills use a 999 px radius

- Screens: `/app`, `/app/inbox`, `/design`, `/tech`.
- Element: `components/ui/StatusPill.vue` root `span.inline-flex … rounded-full`.
- Expected: §6.1 "`pill` 999 only for avatars and count bubbles; status pills use `sm`"; §10.6 status pill 22 px high, 0 8 padding, radius **4**, 12/16 500, 6 px dot.
- Actual: computed `border-radius: 3.355e7px` (full). Height 22, padding 2 8, 12/16, dot 6 px are correct.
- Acceptance: computed radius is 4 px on every status pill on all five screens; `/design` pills keep the spec geometry.
- Evidence: `screens/design-table.png`, `screens/inbox-1440.png`, `screens/app-1440.png`.

### B-05 Auth controls are 36 px, not 44 px

- Screen: `/login` (and `/register`, `/forgot-password`, `/reset-password` by shared form styling).
- Element: email and password inputs.
- Expected: `SCREENS.md` §6 intro, "max 400 px form, 44 px controls".
- Actual: both inputs 36 px high; the primary button is 44 px, so the form mixes two control heights. Form width is 400 px, which is correct.
- Acceptance: every input, select and button in auth forms is 44 px high at 1440, 1024 and 390; label-to-control rhythm stays on the 4 px scale.
- Evidence: `screens/login-1440.png`, `screens/login-390.png`, `metrics.json` (`inputHeights`).

### B-06 Interactive targets below 24 × 24

- Screens: `/login`, `/app`, `/design`.
- Elements and measured boxes:
  - `/login` "Signing in to a different organisation?" button 204 × 20.
  - `/login` "Forgot password?" link 99 × 20.
  - `/login` footer "Home" link 31 × 20.
  - `/app` "Dispatch" panel link 67 × 20.
  - `/design` "Text link" button 56 × 22.
- Expected: §11.5 "Minimum target 24 × 24"; WCAG 2.2 AA 2.5.8.
- Acceptance: no visible `a` or `button` has a hit box under 24 × 24 at 1440 and 390 (`document.querySelectorAll('a,button')` filter on rect height/width). Padding may grow the box; the visual size may stay.
- Evidence: `metrics.json` (`smallTargets`), `screens/login-390.png`.

### B-07 Error states print the API message and drop the request ID

- Screens: `/app/inbox` (failed list request), `/tech` (failed today request).
- Element: in-body error panel.
- Expected: §10.13 copy pattern "what failed, what it affects, what to do", request ID in mono 12, never a provider message; §2.3 section-level error replaces the panel body; §2.4 role and permission states are separate.
- Actual:
  - `/app/inbox` renders "Could not load cases" + the raw message `boom` + "Try again". The API returned `requestId: req_test_123` in the body; the panel shows no request ID.
  - `/tech` renders "Something went wrong" + raw message "Caller is not a technician", and underneath the **empty state** "No jobs today / Dispatch will add work here", so the screen claims both failure and emptiness.
- Acceptance: a forced 500 shows written copy, a visible copyable request ID when the API returns one, and a Retry; no `error.message` string reaches the DOM; with a failed request the empty state is not rendered; a role mismatch renders a permission state, not a danger error.
- Evidence: `screens/inbox-error-1440.png`, `screens/tech-1440.png`, `screens/tech-390-chrome.png`.

### B-08 Internal API gaps are shown as product copy

- Screens: `/app` (reporting band and attention strip), `/portal` (whole body).
- Element: warning panels.
- Expected: §11.6 "Error and empty copy is written"; §10.13 "Never show a raw stack trace, SQL, or provider message"; §10.12 empty states are one sentence plus one action.
- Actual text rendered to end users:
  - `/app`: "Awaiting API · Reporting KPIs — `GET /reports/overview` and `/reports/sla`" and "The reporting module is not deployed yet…".
  - `/portal`: "Awaiting API · Customer portal data — `GET /portal/products, /portal/cases, /portal/appointments`" and "This page stops at an honest gap instead of showing sample products or visits."
  - `/app` strip cells read "Reporting API pending", "Inventory API pending".
- Fix direction: keep endpoint detail behind a dev flag; user copy comes from §10.12/§10.13.
- Acceptance: no endpoint path, "not deployed", "API pending" or "honest gap" string is present in the DOM with `NODE_ENV=production`; the same surfaces show the spec's written unavailable copy.
- Evidence: `screens/app-1440.png`, `screens/portal-customer-1440.png`.

### B-09 Theme choice is lost on reload

- Screen: any route with the theme toggle.
- Element: "Toggle colour theme" button, `data-theme` on `<html>`.
- Expected: a user preference that persists (tokens have a full dark set; the toggle exists on every screen).
- Actual: click sets `data-theme="dark"`, `color-scheme: dark`, `localStorage.aftercare-theme = "dark"`. After `reload()` `data-theme="light"`, body `rgb(250,249,246)`, storage still `"dark"`. Same after client-side navigation to `/app/inbox`.
- Acceptance: toggle to dark, reload, stay dark; open a second tab, still dark; clear storage, follow `prefers-color-scheme`.
- Evidence: `screens/app-1440-dark.png` (dark render, contrast pass), metrics in the capture script output.

### B-10 No skip link on the marketing page

- Screen: `/` (also `/design`).
- Expected: §11.2 "Skip link is the first focusable element on every page"; WCAG 2.4.1.
- Actual: first Tab on `/` focuses the `aftercare` logo; `/design` does the same. `/login`, `/app`, `/portal`, `/tech` all expose `a.ac-skip-link` with text "Skip to content" and `href="#main"`.
- Acceptance: on `/` and `/design`, first Tab reveals "Skip to content" at `top: 12px`, Enter moves focus into `main#main`, and the visible focus ring is present.
- Evidence: keyboard pass output (`firstTab` for `/` and `/design`), `screens/home-1440.png`.

### B-11 Portal mobile has no bottom navigation

- Screen: `/portal` at 390.
- Expected: `SCREENS.md` §3.1 mobile "Bottom tab bar visible"; §5.3 `xs` "bottom nav for portal and tech"; §5.2 portal top navigation 64 px.
- Actual: all five header destinations compute `width: 0` (hidden), no fixed bottom element exists, and the top bar is 56 px with the product name truncated to "Custo…". Destinations are reachable only through the hamburger drawer.
- Acceptance: at 390 the portal shows a 64 px bottom tab bar (plus safe-area inset) with Overview, Products, Requests, Visits; the top bar no longer truncates "Customer portal"; 0 px horizontal overflow is kept.
- Evidence: `screens/portal-customer-390-full.png`, `screens/portal-customer-390.png`.

## 3. Round 1 should findings (status in 2A)

### S-01 Staff table rows are 56% taller than spec

- `/app/inbox` rows measure 62.5 px; `/design` table rows 43.5 px; `/app` schedule rows 62–63 px.
- Spec: §5.4 comfortable 40 px (compact 32, touch 48); §10.5 rows 40 px with subject truncated in one line.
- Actual cause: subject and case number stack in one cell, so each row carries two lines.
- Acceptance: inbox rows 40 px at 1440 and 1024 with a density switch to 32; 48 px at 390; the identifier stays a separate column, not a second line.
- Evidence: `screens/inbox-1440.png`, `screens/app-1440.png`, `screens/design-table.png`.

### S-02 Button sizes drift from §10.1

- Icon-only topbar buttons are 32 × 32 on every page ("Toggle colour theme", "Notifications").
- `components/ui/Button.vue:31` `lg: 'h-11 px-5 text-[15px]'` gives 44 px height with 20 px padding and a 15 px label.
- Spec: icon-only square at 28/36/44; `lg` is 44 px, padding 18, font 14/20.
- Acceptance: no 32 px control; icon buttons are 28 or 36; `lg` computes to 18 px padding and 14 px label; `md` and `sm` stay 36/28 with 14/10 padding and 14/13 px labels.
- Evidence: `screens/app-1024-header.png`, `screens/design-390.png`, `metrics.json` (`buttonHeights` 32 count).

### S-03 Loading skeleton is a swept shimmer and does not mirror the table

- `/app/inbox` loading: 5 skeleton rows of about 30 px; the loaded table is 8 rows of 62.5 px; footer already reads "0—0 of 0".
- `base.css` `.ac-skeleton::after` is a `linear-gradient` translated by `ac-shimmer` for 1.6 s.
- Spec: §10.11 "Fill `bg.sunken`, **no gradient sweep**; opacity pulses 0.55→1 over 1600 ms"; §10.5 loading is 8 skeleton rows at the final row height.
- Acceptance: no `::after` gradient; opacity keyframes at 1600 ms; 8 rows at the loaded row height; reduced motion leaves a static fill; footer hidden or shows a loading state.
- Evidence: `screens/inbox-loading-1440.png`.

### S-04 Table scroll container is not keyboard reachable

- `/design` and `/app/inbox` table wrappers have no `tabindex`, `role` or `aria-label` (`tabindex: null`).
- At 390 the `/design` table is clipped at the right edge with no scroll affordance.
- Spec: §10.5 "a focusable scroll container (`tabindex="0"`, `role="region"`, `aria-label`)"; §11.5 tables scroll inside a labelled region.
- Acceptance: the wrapper has `tabindex="0" role="region" aria-label="Service cases"`; arrow keys scroll it at 390; focus ring is visible on the container.
- Evidence: `screens/design-390.png`.

### S-05 Priority is rendered as a status pill

- `/app` "Oldest new cases" and `/app/inbox` priority column show a bordered, dotted pill ("Medium").
- Spec: §10.6 priority label is 20 px, **no border**, text 12/16 500 plus a 1/2/3 bar glyph; urgent adds a filled triangle.
- Acceptance: priority cell shows bars glyph + label, no pill border, no dot, no tinted background.
- Evidence: `screens/app-1440.png`, `screens/inbox-1440.png`.

### S-06 Dashboard header does not match §4.1

- Header shows a text meta "last 30 days", a secondary "Refresh" and a primary **"Open inbox"**.
- Spec: date, a range **segmented control** (Today / 7 days / 30 days), one primary **"New case"** → `/app/inbox?new=1`.
- Acceptance: segmented control with three options and a visible selected state; exactly one primary action named "New case"; Refresh is not in the page header.
- Evidence: `screens/app-1440.png`, `screens/app-390.png`.

### S-07 Attention strip is 98 px, not 64 px, and carries icons

- Measured cells: 286 × 98 px; label 11 px uppercase (correct); value slot shows "—" plus a pending note; a clock/wrench/box/mail icon sits at the right of each cell.
- Spec: §4.1 band 1 is 64 px, one surface divided by 1 px rules, label 11/16 uppercase + value 20/28 600 tabular + optional delta; the whole block is a link.
- Acceptance: strip 64 px at ≥768; value 20/28 tabular; no decorative icons; each metric is a link with `hover:bg-hover`; 4 rows × 64 px when stacked at 390.
- Evidence: `screens/app-strip-1440.png`, `screens/app-390.png`.

### S-08 Technician chrome switches models between breakpoints

- At 390: top bar 56 px (spec 52), fixed bottom nav 57 px (spec 64 + safe area), labels Today/Jobs/Sync.
- At 1024/1440: the console rail (248 px) and the 56 px console topbar replace the app bar and the tab bar.
- Spec: §5 intro "one column, max 640 px, top app bar 52 px, bottom tab bar 64 px", "it never becomes a desktop dashboard"; the column is centred at 640 px, which is correct.
- Acceptance: the tech surface keeps one shell at every width (52 px app bar, 64 px tab bar, no console rail); the 640 px column stays centred with a 1 px border at ≥1024.
- Evidence: `screens/tech-1440.png`, `screens/tech-390-chrome.png`.

### S-09 Portal primary action is styled secondary

- `/portal` "New request" is an outline button with a trailing arrow.
- Spec: §3.1 primary action "New request"; §10.1 primary is the accent fill, one per view.
- Acceptance: "New request" uses the primary variant (accent fill, `text-on-accent`), 36 px, one primary on the page.
- Evidence: `screens/portal-customer-1440.png`.

### S-10 Login fields mark required with an asterisk only

- `/login` labels read "Email *" and "Password *"; both inputs have `required = false`; no "Required" text.
- Spec: §11.3 "Required fields state 'Required' in text and use the `required` attribute. An asterisk alone is not enough."
- Acceptance: label row contains the word "Required", inputs carry the `required` attribute, and the accessible name includes it.
- Evidence: `screens/login-1440.png`, login field audit output.

### S-11 Rail focus ring uses the wrong token

- Keyboard focus on a rail link ("Help") computes `outline: 2px solid rgb(154,162,163)`; content links and buttons compute `rgb(27,30,31)` (= `--ac-focus-ring`).
- Spec: §11.2 "Inside the rail use `--ac-focus-rail`" (`#ECEEED`).
- Acceptance: rail focus ring computes `rgb(236,238,237)` with 2 px offset; contrast against the rail stays above 3:1.
- Evidence: `screens/app-focus-rail.png`.

### S-12 Disabled buttons use opacity instead of disabled tokens

- `Button.vue` uses `disabled:opacity-55`; `/design` "Disabled" renders at 55% over `bg-surface`, giving a label around 3.2:1.
- Spec: §10.1 primary becomes `--ac-bg-disabled` with `--ac-text-muted`; secondary and ghost keep shape and drop to muted text.
- Acceptance: disabled primary uses the disabled background and muted label at the token ratio; no element-level opacity; disabled controls keep a 28/36/44 px box.
- Evidence: `screens/design-390.png`.

### S-13 Font fallback metrics are missing

- `fonts.css` declares the three families but no `Instrument Sans Fallback` face.
- Spec: §4.1 requires `@font-face { font-family: "Instrument Sans Fallback"; src: local("Arial"); size-adjust: 103%; ascent-override: 92%; }` as the first fallback.
- Also shipped but unused: `instrument-serif-italic-latin.woff2` (22 KB); nothing in `app/**` uses serif italic.
- Acceptance: fallback face exists and is first in `--ac-font-sans`; a cold load with fonts blocked shows no layout shift above 0.02 CLS; the unused italic face is either used or removed.
- Evidence: `apps/web/app/assets/css/fonts.css`, `apps/web/public/fonts`.

## 4. Round 1 nice findings (status in 2A)

| ID | Finding | Acceptance |
|---|---|---|
| N-01 | `/login` brand panel is fully striped at 8 px behind the headline and body copy; the ledger idea reads as texture at that density (`screens/login-1440.png`) | Rules limited to the ledger list or spaced ≥24 px behind prose; body copy sits on flat rail |
| N-02 | `/login` shows "API online · 29 ms" and a CSRF/httpOnly explainer to end users (`screens/login-1440.png`) | Diagnostic line hidden outside dev; session note replaced by one plain sentence or removed |
| N-03 | Document titles use `Screen · AFTERCARE`; spec §11.6 says `Screen — Aftercare` | Title format matches on all routes |
| N-04 | `/design` section headings are `text-[15px]`; spec `title-sm` is 16/24 | Headings compute to 16/24 600 |

## 5. Not design defects (recorded for the reviewer)

| Item | Cause |
|---|---|
| `/portal` body is a session-facts card, not the §3.1 home | `GET /portal/*` is absent on `:3001`; the screen cannot render visits, products or requests |
| `/app` throughput and SLA cells show dashes | `GET /reports/overview`, `/reports/sla` absent |
| `/tech` shows an error for the owner account | `GET /api/v1/technicians/me/today` returns 404 against the running API build; as `tech1@meridian.test` the screen renders the job list |
| `/login` logs two 401s | CSRF/`me` probe on mount; expected, but the client should not surface it as a console error |
| Empty portal and dashboard counters read "0 cases" | API gaps, not formatting |

Known API defects (`POST /cases` 500, customer row isolation, sort/order ignored) are outside this review and are not counted against the UI.

## 6. Evidence index

| File | Shows |
|---|---|
| `screens/home-1440.png`, `home-1024.png`, `home-390.png` | Hero scale, sticky header blur, nav |
| `screens/login-1440.png`, `login-1024.png`, `login-390.png` | Auth split, 36 px controls, small targets |
| `screens/login-focus-1440.png` | Focus ring 2 px + 2 px offset |
| `screens/design-1440.png`, `design-1024.png`, `design-390.png` | Component states, table clip at 390, 15 px headings |
| `screens/design-table.png` | Status pill radius, uppercase enums, 43.5 px rows |
| `screens/app-1440.png`, `app-1024.png`, `app-390.png` | Dashboard bands, strip height, header actions |
| `screens/app-strip-1440.png` | Attention strip geometry |
| `screens/app-1440-dark.png` | Real dark theme (contrast pass) |
| `screens/app-1024-header.png`, `app-390-header.png` | Topbar and 32 px icon buttons |
| `screens/app-focus-rail.png` | Rail focus ring colour |
| `screens/inbox-1440.png`, `inbox-loading-1440.png`, `inbox-error-1440.png`, `inbox-empty-1440.png` | Row density, skeleton, error copy, filtered empty |
| `screens/portal-customer-1440.png`, `portal-customer-390.png`, `portal-customer-390-full.png` | Portal layout, placeholder copy, missing mobile nav |
| `screens/tech-1440.png`, `tech-1024.png`, `tech-390.png`, `tech-390-chrome.png` | Tech shell at three widths, error plus empty state |
| `screens/tech-as-tech1-1440.png`, `tech-as-tech1-1024.png`, `tech-as-tech1-390.png` | Tech screen with a technician session |
| `metrics.json` | Round 1: per-route h1, control heights, row heights, small targets, backdrop, gradients, console errors |
| `review/t05r2/screens/` | Round 2: same routes after the fix wave, plus `skip-visible-*`, `inbox-390`, `portal-390`, `app-dark-1440`, `*-flags-off-1440` |
| `review/t05r3/` | Round 3: frozen snapshot, `metrics.json` with per-route computed values at 1440/1024/390, screenshots for the 8 ops routes, portal, home, design, auth pages and error states |

## 7. Re-check procedure

1. `npm run dev -w @aftercare/web` with the API on `:3001`.
2. `npm run tokens:check -w @aftercare/web` must print `164 tokens`.
3. For each route at 1440, 1024 and 390: assert `document.scrollingElement.scrollWidth === window.innerWidth`, no `a`/`button` under 24 × 24, no `backdropFilter` on `header.sticky`, every `h1` size/line in the scale.
4. Toggle dark, reload, assert `html[data-theme="dark"]`.
5. Force a 500 on `GET /api/v1/cases`, assert no raw message and a visible request ID.
6. Tab once on `/` and `/design`, assert the skip link appears.
