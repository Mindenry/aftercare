# Aftercare Screen Specifications

Version 1.0.0 · 2026-11-30 · Owner: PIXEL · Implementer: FRONTIER

Companion to [`DESIGN_SYSTEM.md`](./DESIGN_SYSTEM.md) and [`tokens.json`](./tokens.json). Every screen here is specified against the live API contract (`docs/architecture/API_CONTRACT.md`) and the shared enums in `packages/shared`. No screen invents an endpoint, a status, or a permission.

---

## 0. How to read this document

Each screen has the same eight fields:

| Field | Meaning |
|---|---|
| **Route / access** | URL and the permission or ownership rule |
| **Purpose** | The one job the screen does |
| **Layout** | Regions, widths, grid, and what sits where |
| **Key data** | Fields the screen must show, by API shape |
| **Primary action** | The single most likely next step, and where it goes |
| **States** | Loading, empty, error, plus screen-specific edge cases |
| **Mobile** | Behaviour below 768px (and tablet at 768–1023) |
| **API** | Endpoints and realtime rooms used |

Shared patterns in §2 are binding: do not re-invent a page header, empty state, or filter bar per screen.

---

## 1. Surfaces and navigation

### 1.1 Information architecture

```mermaid
graph TD
  Public["Public & auth"] --> Landing["/"]
  Public --> Login["/login"]
  Public --> Register["/register"]
  Public --> Forgot["/forgot-password"]
  Public --> Reset["/reset-password"]
  Public --> Invite["/invite/[token]"]

  Portal["Customer portal /portal"] --> PHome["Home"]
  Portal --> PProducts["Products"]
  Portal --> PProduct["Product + warranty"]
  Portal --> PNew["New request"]
  Portal --> PCases["Requests"]
  Portal --> PCase["Request tracking"]
  Portal --> PAppts["Appointments"]
  Portal --> PReports["Reports"]
  Portal --> PProfile["Profile"]

  Ops["Operations console /app"] --> Dashboard["Dashboard"]
  Ops --> Inbox["Inbox"]
  Ops --> Case["Case detail"]
  Ops --> Board["Work order board"]
  Ops --> Dispatch["Dispatch calendar"]
  Ops --> Techs["Technicians"]
  Ops --> Inventory["Inventory"]
  Ops --> Warranty["Warranty"]
  Ops --> Knowledge["Knowledge"]
  Ops --> OpsReports["Reports"]
  Ops --> Settings["Settings"]
  Ops --> Audit["Audit log"]

  Field["Technician /tech"] --> Today["Today"]
  Field --> Job["Job detail"]
  Field --> Checklist["Checklist"]
  Field --> Parts["Parts"]
  Field --> Photos["Photos"]
  Field --> Signature["Signature"]
  Field --> Sync["Sync status"]
```

### 1.2 Route table

| Route | Surface | Access | Primary endpoint(s) |
|---|---|---|---|
| `/` | Public | public | — |
| `/login` | Auth | public | `POST /auth/login`, `GET /auth/csrf` |
| `/register` | Auth | public | `POST /auth/register` |
| `/forgot-password` | Auth | public | `POST /auth/forgot-password` |
| `/reset-password` | Auth | public | `POST /auth/reset-password` |
| `/invite/[token]` | Auth | public | `POST /auth/accept-invitation` |
| `/portal` | Portal | auth + ownership | `/portal/products`, `/portal/cases`, `/portal/appointments`, `/portal/reports` |
| `/portal/products` | Portal | auth + ownership | `GET /portal/products` |
| `/portal/products/[id]` | Portal | auth + ownership | `GET /portal/products/:id` |
| `/portal/requests/new` | Portal | `case:create` | `POST /portal/cases` |
| `/portal/cases` | Portal | auth + ownership | `GET /portal/cases` |
| `/portal/cases/[id]` | Portal | auth + ownership | `GET /portal/cases/:id`, comments, confirmation |
| `/portal/appointments` | Portal | auth + ownership | `GET /portal/appointments` |
| `/portal/reports` | Portal | auth + ownership | `GET /portal/reports` |
| `/portal/profile` | Portal | auth (self) | `/portal/profile`, `/auth/sessions`, `/auth/change-password` |
| `/app` | Ops | `report:read` (fallback `case:read`) | `/reports/overview`, `/dispatch/board` |
| `/app/inbox` | Ops | `case:read` | `GET /cases` |
| `/app/cases/[id]` | Ops | `case:read` | `GET /cases/:id?include=…` |
| `/app/work-orders` | Ops | `work_order:read` | `GET /work-orders` |
| `/app/work-orders/[id]` | Ops | `work_order:read` | `GET /work-orders/:id?include=…` |
| `/app/dispatch` | Ops | `dispatch:read` | `/dispatch/calendar`, `/dispatch/board` |
| `/app/technicians` | Ops | `technician:read` | `/technicians`, `/skills`, `/territories` |
| `/app/inventory` | Ops | `inventory:read` | `/inventory/*`, `/suppliers`, `/purchase-requests` |
| `/app/warranty` | Ops | `warranty:read` | `/warranty/claims`, `/warranty/policies`, `/warranty/eligibility` |
| `/app/knowledge` | Ops | `knowledge:read` | `/knowledge/articles`, `/knowledge/categories` |
| `/app/reports` | Ops | `report:read` | `/reports/*` |
| `/app/settings` | Ops | `org:read` (tabs gated) | `/organizations/current`, `/users`, `/roles`, `/invitations` |
| `/app/audit` | Ops | `audit:read` | `/audit-logs`, `/audit-logs/export` |
| `/tech` | Field | `work_order:read` + technician | `GET /technicians/me/today` |
| `/tech/jobs/[id]` | Field | assigned technician | `GET /work-orders/:id?include=…` |
| `/tech/jobs/[id]/checklist` | Field | assigned technician | `/work-orders/:id/tasks` |
| `/tech/jobs/[id]/parts` | Field | assigned technician | `/work-orders/:id/parts` |
| `/tech/jobs/[id]/photos` | Field | assigned technician | `/files/presign`, `/files/complete` |
| `/tech/jobs/[id]/signature` | Field | assigned technician | `/files/*`, `/work-orders/:id/report` |
| `/tech/sync` | Field | assigned technician | local queue + replay |

### 1.3 Navigation models

**Ops rail** — 248px, `bg.rail`, fixed. Group labels in 11px uppercase at 0.06em, `text.rail-muted`, 24px top padding. Items 36px high, 4px radius, 8px icon gap, 20px icon.

| Group | Items | Badge |
|---|---|---|
| (top) | Dashboard, Inbox | Inbox: unassigned count |
| Service | Cases, Work orders, Dispatch | Work orders: unassigned ready |
| Resources | Technicians, Inventory, Warranty | Inventory: low-stock count |
| Knowledge | Articles | — |
| Business | Reports, Audit | — |
| (bottom) | Settings, Help, user menu | — |

The active item uses `bg.rail-active` with a 2px `accent` rule on the left edge. Collapse to 64px below 1280px; collapsed items show tooltips. The rail is the only dark chrome in light theme.

**Portal nav** — 64px top bar on `bg.surface`: lockup left, then Products, Requests, Appointments, Reports. Right: notification bell with unread count, avatar menu (Profile, Sign out). Active item: text primary plus 2px accent underline. On mobile, the four destinations move to a bottom tab bar (Products, Requests, Visits, Reports) and Profile lives in the avatar menu.

**Tech tabs** — 64px bottom bar: Today, Sync, More. Each tab 44px target, icon 20px, label 11px. Active: accent text and icon. The bar respects `env(safe-area-inset-bottom)`.

### 1.4 Page header patterns

**List header** (56–64px):

```
Cases                                              [Filter] [Export] [New case]
24 open · 3 breached · updated 14:32
```

Left: `title` 20/28, one meta line 12/16 muted. Right: secondary actions, then one primary.

**Record header** (detail screens):

```
Cases / CS-1042                                    [Assign] [Start work ▾]
AC not cooling in bedroom                          [In progress] [High] [Due in 2h 10m]
Anong S. · Meridian Home Services · updated 2 min ago
```

Line 1: breadcrumb 12/16 muted. Line 2: `title-lg` 24/32 plus status, priority, SLA pills. Line 3: owner, customer, relative update time. Actions stay on one line at ≥1280px and collapse into a "More" menu below.

Never place more than one primary button in the header. The primary action is the next legal transition for the current user, not always "Edit".

---

## 2. Shared patterns

### 2.1 List screens

1. Page header with count and one primary action.
2. Filter bar: search input (240px), 2–4 primary filters as selects, "More filters" opening a panel, active filter chips, "Clear all". Filters are in the URL (`?status=NEW&priority=HIGH&page=2`).
3. Table or list, with server-side pagination, sorting, and a 25-row default page.
4. Footer with range, page size, pagination.
5. Row click opens the record; the identifier is always a real link so middle-click and keyboard work.

Saved views are named shortcuts over the same query (`My open`, `Unassigned`, `Breached`, `Waiting for parts`). They render as underline tabs above the filter bar, not as a second navigation.

### 2.2 Detail screens

- Main column: the record, its activity, and its child records.
- Inspector 340px: coverage, SLA, owner, customer, quick facts, related records. Sticky under the topbar, independently scrollable at ≥1440px.
- Tabs are used for record sections (Activity, Work orders, Attachments, History) and carry the section in the URL (`?tab=work-orders`).
- Destructive or irreversible actions live in the overflow menu, not next to the primary.
- The browser back button returns to the list with filters intact.

### 2.3 State catalogue

Every screen implements all four. Copy is written, not generated from an exception.

| State | Rule | Visual |
|---|---|---|
| **Loading** | Show after 150ms; mirror the final layout | Skeletons per §10.11; never a full-page spinner |
| **Empty** | Distinguish first use from filtered-empty | First use: icon, title, one sentence, primary CTA. Filtered: "No … match these filters" + Clear filters |
| **Error** | Section-level where possible; page-level only when the shell cannot function | Title, sentence, request ID, Retry; keep navigation usable |
| **Partial / stale** | Keep last good data, say how old it is | Top banner: "Showing cached data from 14:02 · Retry" |

Permission states are separate: explain the missing permission and who can grant it. Never render a 403 as a generic error.

### 2.4 Permission rendering

- Read permission missing → the route shows the permission empty state, not a redirect loop.
- Write permission missing → the action is hidden, not disabled, unless the action is central to understanding the screen; then show it disabled with a tooltip naming the permission.
- Technician routes only render for the assigned technician on that job; a different technician gets 404, not 403, to avoid leaking job existence.
- Frontend checks are cosmetic. Every action still relies on the API's 403/404.

### 2.5 Realtime

Subscribe on record screens to `case:{id}` or `work-order:{id}`; subscribe to `org` on list screens and the dashboard.

| Event | Behaviour |
|---|---|
| `case.updated`, `case.transitioned` | Patch the header and row; flash `accent.tint` for 600ms. If the user has unsaved input, show "Updated by {name} · Refresh" instead of replacing. |
| `work_order.assigned` | Update assignment chips and the technician's Today screen. |
| `work_order.transitioned` | Move the card between board columns with a 180ms fade; no layout slide. |
| `sla.at_risk`, `sla.breached` | Update the chip; a breach on the open record adds an inline banner, not a toast storm. |
| `report.published` | Enable the report link and toast "Report RPT-2041 is ready". |
| `notification.created` | Increment the bell and insert at the top of the notification panel. |

Reconnect: fetch the current resource once, then resume events. Events are at-least-once, so dedupe by id.

### 2.6 Formatting

| Value | Format | Example |
|---|---|---|
| Date, detail | `d MMM yyyy, HH:mm` + zone | `14 Sep 2026, 14:30 GMT+7` |
| Date, list | Relative with absolute title | `2 hours ago` |
| Money | Currency symbol, thousands, 2dp, tabular | `฿12,450.00` |
| Duration | `2h 10m`, `45m`, `3d 4h` | `2h 10m` |
| Count | Tabular, no abbreviation below 10,000 | `1,204` |
| Identifier | Mono, no wrapping | `CS-1042`, `WO-1042`, `SN-8842-0193` |
| Percentage | One decimal when < 10, else integer | `92.4%`, `87%` |

All times render in the organisation timezone (`Asia/Bangkok` for the demo org) with the zone shown on detail screens. The browser timezone is never used silently.

---

## 3. Customer portal

The portal is for people who own a product, not for staff. It is mobile-first, calm, and written in second person. It never shows internal comments, cost, technician notes, or another customer's data.

### 3.1 Portal home — `/portal`

**Purpose.** Answer three questions in one screen: is my product covered, what is happening with my request, and when is someone coming.

**Layout.** 1120px container, 40px top padding.

```
Good afternoon, Anong                        [New request]
Meridian Home Services · 2 products · 1 open request

┌ Next visit ────────────────────────────────────────────────┐
│ Tue 2 Dec · 09:00–11:00   AC maintenance   Somchai K.       │
│ 88/12 Sukhumvit 55, Bangkok        [Confirmed]  View visit  │
└────────────────────────────────────────────────────────────┘

Your products (2)                         Open requests (1)
[img] Mitsubishi MS-JP13  SN-8842-0193    CS-1042 · AC not cooling
      Covered until 14 Sep 2027  →        In progress · updated 2h ago →
[img] Daikin FTKQ25       SN-7731-0021
      Expired 2 Mar 2026         →

Reports
RPT-2041 · AC repair · 12 Nov 2026 · Download
```

No statistic tiles. Counts sit in the meta line. The next visit is the only full-width band; everything else is a list row.

**Key data.** `GET /portal/profile`, `GET /portal/products`, `GET /portal/cases?pageSize=5`, `GET /portal/appointments?from={ISO now}`, `GET /portal/reports?pageSize=3`. The home shows the newest non-terminal case among the five most recently updated, and the earliest upcoming appointment from the returned page.

**Primary action.** New request → `/portal/requests/new`. Secondary: View visit → `/portal/appointments`.

**States.**
- Loading: greeting skeleton, one 88px band skeleton, 4 list-row skeletons.
- Empty (no products): "No products registered yet" with one sentence and "Register a product"; hide visits and reports sections.
- Empty (no open requests): the requests column becomes a quiet line "No open requests" plus a New request link.
- Error: each band fails independently with an inline retry; the greeting stays.
- Stale: top banner with last sync time when the portal is loaded from cache.

**Mobile.** Single column, 16px gutter. The visit band becomes a two-line card with a date block on the left. Products become 2-line rows with the coverage chip on the second line. Bottom tab bar visible.

**API.** `/portal/*` listed above; realtime `portal:{userId}` for `case.transitioned`, `appointment.changed`, `report.published`.

### 3.2 Products — `/portal/products`

**Purpose.** Find a product and see its coverage at a glance.

**Layout.** Page header "Products" + count; search field and status filter (All / Under warranty / Expired); list rows 64px.

| Column | Content |
|---|---|
| Product | 40px image, model name, category |
| Serial | Mono, 13px |
| Purchased | `14 Sep 2025` |
| Coverage | Status pill: Under warranty · Expires 14 Sep 2027 / Expired 14 Sep 2026 / Not registered |
| Action | Chevron link to detail |

**Primary action.** Register product. Row action opens the product.

**States.**
- Loading: 6 row skeletons, filter bar enabled.
- Empty: "No products yet" · "Register a product to keep its warranty and service history in one place." + Register product.
- Filtered empty: "No products match 'daikin'." + Clear filters.
- Error: page-level error inside the content area, retry.
- Unregistered product: coverage reads "Warranty not registered" with a Register link, not "Expired".

**Mobile.** Rows become cards: model and serial on line 1, coverage on line 2, chevron right. Search stays sticky under the header.

**API.** `GET /portal/products?search&page`.

### 3.3 Product detail and warranty — `/portal/products/[id]`

**Purpose.** Prove what is covered, until when, and what was done to this unit.

**Layout.** Back link; header with model name, serial in mono, and a coverage banner. Two columns at ≥1024px: main 1fr, aside 320px.

```
Mitsubishi MS-JP13          [Under warranty]
Serial SN-8842-0193
┌ Coverage ───────────────────────────────────────────────┐
│ Standard warranty · 24 months from purchase              │
│ Active 15 Sep 2025 → 14 Sep 2027 · 281 days remaining    │
│ Covers parts and labour · 1 of 3 claims used             │
│ [See what is covered]                                    │
└──────────────────────────────────────────────────────────┘

Details                     Documents
Purchase  15 Sep 2025       Installation manual  PDF
Dealer    Bangkok Air Co.   Datasheet            PDF
Invoice   INV-2291
Model     MS-JP13

Service history
12 Nov 2026  Repair · AC not cooling · RPT-2041  [View report]
```

**Key data.** `GET /portal/products/:id` (product, registration, documents), `/portal/cases?productId`, `/portal/reports`, `/portal/work-orders?status=COMPLETED`.

**Primary action.** Report a problem → new request prefilled with this product and registration. Secondary: Download documents, Book maintenance (also a request with category `MAINTENANCE`).

**States.**
- Loading: banner, two-column, and three history rows skeleton.
- No registration: banner reads "Warranty not registered for this unit" with "Register with purchase details"; coverage section hidden.
- Empty history: "No service history yet. Repairs and maintenance will appear here."
- Error: page error with retry; documents failure degrades to a row-level retry.
- 404: "This product isn't in your account." + Back to products.

**Mobile.** Single column; the coverage banner sits directly under the header; actions become a sticky bottom bar (44px) with "Report a problem" primary and a document icon secondary.

**API.** `/portal/products/:id`, `/portal/products/:id/documents`, `/portal/cases`, `/portal/reports`.

### 3.4 New request — `/portal/requests/new`

**Purpose.** Report a fault in under two minutes without a wizard.

**Layout.** Single column, max 640px, sections separated by 32px. The product is preselected when arriving from a product page.

1. **Product** — select from registered products (rows with model + serial, not a plain dropdown if more than 4). Last option: "My product isn't listed" → reveals a serial number field; the request is created without `productId`.
2. **What's wrong** — category select (`REPAIR`, `MAINTENANCE`, `INSTALLATION`, `INSPECTION`, `COMPLAINT`, `OTHER`), subject (80 chars), description (min 20 chars, counter), photos (up to 5, drag or picker).
3. **Contact and visit** — phone (prefilled), service address (prefilled from the last work order when available), preferred window (morning/afternoon/any, optional free text).
4. **Coverage check** — read-only line: "This unit is under warranty until 14 Sep 2027" or "Warranty expired on 14 Sep 2026. You can still request a repair; charges will be quoted." Computed from the product response, not a new call.

**Primary action.** Submit request → `POST /portal/cases` → case detail with toast "Request CS-1051 created."

**States.**
- Loading: product list skeleton inside the select.
- No products: a banner explains the request will be created without a registered product; the serial field is shown.
- Validation: inline on blur; summary at the top on submit with links to fields.
- Duplicate: `409 CONFLICT` → "There is already an open request for this product: CS-1042" + link to it.
- Error: keep all input, show the API message at the top, keep the submit button enabled for retry.
- Success is never faked: no optimistic redirect until the API returns the case.

**Mobile.** Single column, 16px gutter, sticky submit above the safe area. Photo capture uses the camera picker; the upload limit is taken from the presign response and stated in helper text.

**API.** `GET /portal/products`, `POST /files/presign` + `/files/complete`, `POST /portal/cases`, `POST /portal/cases/:id/attachments`.

### 3.5 Requests — `/portal/cases`

**Purpose.** Every request the customer has made, with status in plain language.

**Layout.** Page header "Requests" + count, a status select (All + the portal status labels, one at a time), search. Rows 72px:

```
CS-1042   AC not cooling in bedroom            [In progress]
          Mitsubishi MS-JP13 · SN-8842-0193 · updated 2h ago
```

Status labels use the portal translation: `NEW` → "Received", `TRIAGED` → "Being reviewed", `APPROVED` → "Approved", `IN_PROGRESS` → "In progress", `WAITING_FOR_CUSTOMER` → "Waiting for you", `WAITING_FOR_PARTS` → "Waiting for a part", `ESCALATED` → "Escalated", `RESOLVED` → "Resolved", `CLOSED` → "Closed", `REJECTED` → "Not covered", `CANCELLED` → "Cancelled", `REOPENED` → "Reopened". The tone mapping is unchanged.

**Primary action.** New request. Row opens tracking.

**States.**
- Loading: 5 rows skeleton.
- Empty: "No requests yet" · "When something needs attention, report it here and follow every step." + New request.
- Filtered empty: "No requests in this view." + Show all.
- Error: page-level retry.
- `WAITING_FOR_CUSTOMER`: row shows a warning chip and "Reply needed" so it is never buried.

**Mobile.** Rows stack: status and updated time on line 1, subject on line 2, product on line 3. The "Reply needed" chip stays visible.

**API.** `GET /portal/cases?status`, realtime `portal:{userId}`.

### 3.6 Request tracking — `/portal/cases/[id]`

**Purpose.** Show exactly where the request is and what happens next, in the customer's language.

**Layout.** Header: case number in mono, subject, portal status pill, and a one-line promise: "We'll respond by 16:30 today" or "A technician is scheduled for Tue 2 Dec, 09:00–11:00". Two columns ≥1024px: conversation 1fr, context 320px.

**Conversation.** Customer-visible comments only, oldest first, grouped by day. System events appear as quiet rows with an icon, 12px muted ("Technician assigned", "Visit completed", "Report published"). Attachments appear as file rows with name, size, download. Composer at the bottom: textarea, attach, Send. Closed cases replace the composer with a line and a "Start a new request" link.

**Context rail.**
- Product and coverage (model, serial, warranty chip, "See coverage").
- Visit: date/time, technician first name, status; link to appointments.
- Progress: 3-step tracker (Received → In progress → Resolved), 2px line, filled to current state; not a decorative illustration.
- Report: link when published.

**Primary action.** Reply (when open) or Download report (when published). When the work order is `PENDING_INSPECTION`, the primary becomes "Confirm the work" → confirmation dialog with `accepted` and an optional typed name; a drawn signature is captured by the technician, not the customer, in v1.

**States.**
- Loading: header skeleton, 3 message skeletons, rail skeleton.
- Empty: "No messages yet" plus "Add a photo or describe what you see" in the composer.
- Closed: composer replaced; comments remain readable.
- Error: conversation error keeps the header and rail; retry inline.
- Realtime: new comment appends with a 600ms tint; auto-scroll only if the user is within 80px of the bottom.

**Mobile.** Single column; context rail becomes three accordions under the header; composer sticky above the safe area; attachments open the native viewer.

**API.** `GET /portal/cases/:id?include=comments,attachments,workOrders`, `POST /portal/cases/:id/comments`, `POST /portal/cases/:id/attachments`, `POST /portal/work-orders/:id/confirmation`, `GET /portal/reports/:id/pdf-url`.

### 3.7 Appointments — `/portal/appointments`

**Purpose.** Know when someone is coming and what the visit covers.

**Layout.** Two sections: Upcoming (default) and Past (collapsed list). Each appointment row 88px:

```
┌ Tue 2 Dec ─┐  AC maintenance · WO-1042
│ 09:00      │  Somchai K. · 09:00–11:00
│ 11:00      │  88/12 Sukhumvit 55, Bangkok   [Confirmed]
└────────────┘  [Add to calendar]  [Message about this visit]
```

**Key data.** `GET /portal/appointments?from&to&status`, joined to work order title and technician first name from the portal work-order response.

**Primary action.** None globally; the page action is "Request a visit" (new request, category `MAINTENANCE`). Row: Add to calendar (client-generated `.ics`) and Message about this visit (opens the linked request's composer).

**States.**
- Loading: two date-block skeletons.
- Empty: "No visits scheduled" · "When a technician is booked, the time and name appear here."
- Past empty: "No past visits."
- Error: section retry; the other section still renders.
- Cancelled or no-show: status pill plus a line explaining the next step ("Message us to rebook").

**Mobile.** Date block 56px wide on the left, details stacked; actions become a single "View details" link to the linked request, with Add to calendar inside.

**API.** `GET /portal/appointments`, `GET /portal/work-orders/:id`.

### 3.8 Reports — `/portal/reports`

**Purpose.** Keep the proof: what was done, by whom, with which parts, signed.

**Layout.** Rows 64px: report number mono, service title, date, technician, and a Download PDF button. Selecting a row opens a 440px drawer with the summary, work performed, parts (names and quantities, no cost), recommendations, signature thumbnail, and the PDF action.

**Primary action.** Download PDF (row or drawer). Secondary: Request follow-up → new request prefilled with the same product.

**States.**
- Loading: 4 row skeletons.
- Empty: "No reports yet" · "After a visit is completed, the signed report appears here."
- Error: row-level retry; a failed PDF URL shows a toast "The download link expired. Try again." and re-requests.
- Unpublished: never listed; only `published_at` reports appear.

**Mobile.** Rows become 2-line cards; drawer becomes full-screen with a sticky Download button.

**API.** `GET /portal/reports`, `GET /portal/reports/:id/pdf-url`.

### 3.9 Profile — `/portal/profile`

**Purpose.** Keep contact details correct so visits and reports reach the right person.

**Layout.** Max 640px. Sections: Personal details (first name, last name, phone, timezone), Security (change password, active sessions), Sign out everywhere. Email is read-only with a note that it is changed by support, because the contract has no portal email change.

**Primary action.** Save changes (per section, not one global button).

**States.**
- Loading: field skeletons, disabled inputs.
- Error: field-level validation; API error at the top of the section.
- Sessions empty: "No other active sessions."
- Password changed: success toast and other sessions revoked (API behaviour).
- Invalid current password: field error, no generic banner.

**Mobile.** Single column; destructive "Sign out everywhere" sits at the bottom with a confirm dialog.

**API.** `GET/PATCH /portal/profile`, `POST /auth/change-password`, `GET /auth/sessions`, `DELETE /auth/sessions/:id`.

---

## 4. Operations console

The console is built for a 1440×900 screen with the rail open, and must stay usable at 1024×768. It is not a mobile app; at narrow widths it degrades to lists and drawers rather than trying to preserve the grid.

### 4.1 Dashboard — `/app`

**Purpose.** Show what needs a decision in the next few hours. Not a KPI wall.

**Layout.** Page header with the date, a range segmented control (Today / 7 days / 30 days), and one primary "New case". Then three bands.

**Band 1 — attention strip** (64px, one surface, divided by 1px rules, no cards):

| Metric | Value | Tone rule | Link |
|---|---|---|---|
| SLA at risk | 4 | warning if > 0 | `/app/inbox?slaStatus=AT_RISK` |
| Unassigned ready jobs | 6 | warning if > 0 | `/app/work-orders?status=READY` |
| Low stock | 3 | warning if > 0 | `/app/inventory?belowReorder=true` |
| Waiting on customer | 9 | neutral | `/app/inbox?status=WAITING_FOR_CUSTOMER` |

Each metric: label 11/16 uppercase muted, value 20/28 600 tabular, delta 12/16 muted where meaningful. Whole block is a link with hover `bg.hover`.

**Band 2 — today** (two columns, 2fr / 1fr):

- Left: "Today's schedule" — 8 rows, time (mono), work order, customer, technician, status. Header links to dispatch. Empty: "No visits scheduled today."
- Right: "Oldest unassigned" — 5 case rows with subject, priority, SLA chip. Header links to inbox.

**Band 3 — throughput** (single row, 4 metrics + one sparkline): cases opened, cases closed, first-time fix, SLA attainment. Sparkline 60×16 for the selected range. No pie charts, no gauge.

**Key data.** `GET /reports/overview?from&to`, `GET /reports/sla`, `GET /dispatch/board?date=YYYY-MM-DD`, `GET /cases?status=NEW&sort=createdAt&order=asc&pageSize=5`, `GET /inventory/parts/low-stock`.

**Primary action.** New case → `/app/inbox?new=1` opens the create-case dialog (requires `case:create`). Secondary: range change.

**States.**
- Loading: strip values as 16px skeleton blocks, schedule 8 row skeletons, throughput values skeleton. Bands load independently.
- Empty organisation (no cases, no work orders, no parts): replace bands with a 4-item setup list — create the first case, invite a technician, add parts, set an SLA policy — each a link, with progress "1 of 4 done".
- Error: a failed band shows an inline retry inside its own surface; the rest of the page stays.
- No permission for reports: hide the throughput band and the strip's report-derived metrics; never show zeros.

**Mobile.** Below 768px the strip stacks as four rows in one surface; schedule becomes a list; inbox preview is omitted. At 768–1023 the two columns stack full width.

**API.** As listed; realtime `org` for `sla.at_risk`, `sla.breached`, `inventory.low_stock`.

### 4.2 Inbox — `/app/inbox`

**Purpose.** Triage incoming cases fast: see enough to decide, assign, and move on.

**Layout.** Master–detail. List 440px, preview flexible, at ≥1440px. At 1024–1439px the list is 400px and the preview opens as a 560px drawer. Below 1024px, list only; opening a case navigates to `/app/cases/[id]`.

**Toolbar** (56px): saved-view tabs (My open · Unassigned · Breached · Waiting · All), search 240px, filters (Status, Priority, SLA, Category, Assignee, Source), density toggle. Active filters as removable chips under the toolbar.

**List rows** (64px, two lines):

```
☐  CS-1042   AC not cooling in bedroom          [High]
   Anong S. · Mitsubishi MS-JP13 · CS Agent   [In progress]  Due 2h 10m
```

Line 1: case number mono 12px, subject 13/20 500 truncate, priority bars. Line 2: customer, product, assignee initials, status pill, SLA chip. Unread/new uses a 2px accent left rule for 10 seconds, then clears.

**Preview.** Record header (case number, subject, status, priority, SLA), coverage line, description clamped to 4 lines with expand, last 3 comments (internal and customer marked), attachments, and the action bar: "Assign to me" (if `case:assign`), "Open full case", transition menu. Creating a work order opens a dialog, not a new page.

**Key data.** `GET /cases?status&priority&slaStatus&category&assignedTo&source&search&sort&page`, `GET /cases/:id?include=comments,attachments,sla`.

**Primary action.** Open the selected case. Row action: Assign (dialog with technician/agent search, permission-filtered).

**States.**
- Loading: 6 two-line row skeletons; preview skeleton.
- Empty (no filters): "Inbox is clear" · "New requests from the portal and phone land here." with a quiet check icon.
- Empty (filtered): "No cases match these filters." + Clear filters.
- Error: list keeps its toolbar and shows an inline error; preview shows its own error.
- Realtime: `case.created` inserts at the top with a 600ms tint and updates the count; if the user is scrolled, show a "1 new case" pill that scrolls to top.
- Closed case selected: preview actions collapse to "Reopen" for permitted roles, with the closed banner.

**Mobile.** List rows 72px with status and SLA on line 2; filters in a bottom sheet; search sticky. No preview pane.

**API.** As listed; realtime `org`.

### 4.3 Case detail — `/app/cases/[id]`

**Purpose.** The single view of a customer problem: coverage, promise, conversation, work, and history.

**Layout.** Record header + main 1fr + inspector 340px at ≥1280px.

```
Cases / CS-1042                                  [Assign] [Start work ▾]  ⋯
AC not cooling in bedroom
[In progress] [High] [Due in 2h 10m]    Anong S. · updated 2 min ago

Activity | Work orders (1) | Attachments (2) | History          Inspector
─────────────────────────────────────────────────────┬──────────────────────
[Internal note ▾]  Write a reply…                    │ Coverage
                                                     │ Mitsubishi MS-JP13
14:32  Somchai K.  Internal note                     │ SN-8842-0193
       Confirmed the compressor is drawing 11A.      │ [Under warranty] 281d
                                                     │ Policy: Standard 24m
13:58  Anong S.  Customer                            │ 1 of 3 claims used
       It started making a loud noise on Sunday.      │ View rule trace →
       [photo.jpg]                                   │
                                                     │ SLA
                                                      │ Response met 14:02
                                                      │ Resolution due 16:30
                                                      │ ▓▓▓▓▓▓░░░░ 62%
                                                     │
                                                     │ Work orders
                                                      │ WO-1042 In progress
```

**Header.** Breadcrumb, subject as `title-lg`, status pill, priority, SLA chip, assignee avatar+name, customer, relative update time. Primary button is the next legal transition for the current user from `CASE_TRANSITIONS`; label map: `TRIAGED` → "Triage", `APPROVED` → "Approve", `IN_PROGRESS` → "Start work", `WAITING_FOR_CUSTOMER` → "Ask customer", `WAITING_FOR_PARTS` → "Wait for parts", `ESCALATED` → "Escalate", `RESOLVED` → "Resolve", `CLOSED` → "Close", `REOPENED` → "Reopen", `REJECTED` → "Reject", `CANCELLED` → "Cancel". Transitions that need a reason (`ESCALATED`, `REJECTED`, `CANCELLED`) open a dialog with a required reason.

**Tabs.**

| Tab | Content |
|---|---|
| Activity | Composer + timeline. Composer has a visibility segmented control (Internal note / Reply to customer) with one-line explanation; Cmd/Ctrl+Enter sends. Timeline entries: avatar, name, role, time, body; system events as 12px muted rows; attachments inline. |
| Work orders | Compact table of linked work orders: number, title, type, status, technician, scheduled, updated. Row opens the work order. "Create work order" (permission `work_order:write`) opens a dialog with title, type, priority, address, window, estimated minutes, task templates. |
| Attachments | Grid of files with type icon, name, size, uploader, date; preview drawer for images and PDFs; upload via presign. |
| History | Status history: from → to, actor, reason, time. Append-only, no actions. |

**Inspector.** Coverage (product, serial, warranty status, policy, remaining days, claims used, link to eligibility trace), SLA (response/resolution due, progress bar, paused banner with reason, breach state), Customer (name, phone, email, other open cases count, link to filtered list), Work orders summary, Tags? none.

**Key data.** `GET /cases/:id?include=comments,attachments,history,workOrders,sla`, `GET /warranty/registrations/:id/eligibility`.

**Primary action.** Next legal transition, above. Secondary: Assign (dialog, `case:assign`), Create work order, More (Edit, Add attachment, Copy link, Cancel case).

**States.**
- Loading: header, tab bar, 3 timeline rows, inspector blocks.
- Empty activity: "No messages yet" with the composer focused.
- No work orders: "No work orders yet" + Create work order when permitted.
- Closed/cancelled: read-only banner "This case is closed. Reopen it to add messages or work."; composer disabled; history stays.
- 412 conflict on transition/edit: dialog "This case changed while you were working. Reload to see the latest version." with Reload; never overwrite.
- 409 invalid transition: inline banner naming the current status and allowed next steps.
- 404: "Case not found or not in your organisation."
- Error: page error with retry inside the content area.
- Realtime: patch header and timeline; show the "Updated by {name}" banner when the composer has text.

**Mobile.** Single column; tabs scroll horizontally; inspector becomes accordions below the activity; sticky bottom bar with the primary transition and the assign action. Timeline and composer remain usable at 360px.

**API.** As listed, plus `POST /cases/:id/transition`, `/assign`, `/comments`, `/attachments`, `POST /work-orders`.

### 4.4 Work order board — `/app/work-orders`

**Purpose.** See every job's position in the pipeline and unblock stuck work.

**Layout.** Page header "Work orders" + counts; segmented Board / List; filters: date range (default today + next 7 days), technician, type, priority, territory; search.

Board columns, left to right, each with a header count and WIP indicator:

| Column | Statuses |
|---|---|
| Draft / Ready | `DRAFT`, `READY` |
| Assigned | `ASSIGNED`, `ACCEPTED` |
| On the way | `EN_ROUTE`, `ON_SITE` |
| In progress | `IN_PROGRESS`, `PAUSED` |
| Inspection | `PENDING_INSPECTION`, `FAILED_INSPECTION` |
| Done today | `COMPLETED` (collapsed by default, shows count only) |

Column width 300px, 16px gap, horizontal scroll with snap. Card 6px radius, 1px border, 12px padding: WO number mono 12px + priority bars, title 13/500 (2 lines max), customer, technician avatar + name or "Unassigned" in muted, scheduled time, and up to two flags (parts shortage, inspection failed, SLA risk) as 14px icons with text on hover. No card shadows.

**Drag and drop** is an enhancement: only legal transitions from `WORK_ORDER_TRANSITIONS` for the user's role are accepted; illegal drops snap back with a 120ms return and a toast naming why. Every card also has a "Move to" menu, so the board works with keyboard and touch. Transition dialogs for `CANCELLED` (reason required) and inspection (`PASS`/`FAIL` + notes).

**List view.** Table: WO, title, customer, type, status, technician, scheduled, updated. Same filters and URL state.

**Key data.** `GET /work-orders?status&type&priority&technicianId&from&to&search&sort`.

**Primary action.** Create work order (dialog; requires `work_order:write` and `Idempotency-Key`). Card click opens `/app/work-orders/[id]`.

**States.**
- Loading: 3 card skeletons per column, fixed column widths to avoid shift.
- Empty column: a 72px quiet well with "No jobs" and, for Ready, a "Create" link.
- Empty board: "No work orders in this range" + adjust range / Create work order.
- Error: board-level error with retry; filters stay.
- Realtime: `work_order.transitioned` moves the card with a 180ms fade; `work_order.assigned` updates the technician chip.

**Mobile.** Default to List. Board becomes horizontally scrolling columns at 84% viewport width with scroll-snap; the filter bar collapses into a sheet.

**API.** As listed; realtime `org`.

### 4.5 Work order detail — `/app/work-orders/[id]`

**Purpose.** Execute the job record: checklist, diagnosis, parts, evidence, inspection, report.

**Layout.** Record header (WO number, title, status, priority, technician, scheduled window, customer link). Main 1fr + inspector 320px.

Tabs: Overview (description, address with map link, access notes, appointments, linked case), Checklist, Diagnosis and result, Parts, Evidence (photos/files), Report. Overview is default.

- Checklist: ordered tasks with checkbox, required flag, done by/when; add, edit, reorder (move up/down), delete while not completed.
- Diagnosis: append-only entries (symptoms, findings, diagnosis, recommended action) plus the single active repair result (work performed, root cause, resolution, labour minutes, parts cost). Editing a result is allowed until completion.
- Parts: planned/reserved/consumed/returned with quantity, cost (staff only), reserve/consume/return actions.
- Report: draft fields (summary, work summary, recommendations), publish action (requires `work_order:inspect` and `COMPLETED`), PDF link after publish, signature thumbnail.
- Header actions: legal transitions (`ACCEPTED`, `EN_ROUTE`, `ON_SITE`, `IN_PROGRESS`, `PAUSED`, `PENDING_INSPECTION`) plus "Inspect" for `PENDING_INSPECTION` (dialog PASS/FAIL + notes), "Cancel" with reason, "Assign" for `READY`/`REOPENED`.

**States.** Loading skeleton; no checklist "No tasks yet" + Add task; no diagnosis "No diagnosis recorded"; report not created "No report yet" + Create draft; 412 conflict dialog; completed read-only banner; 404.

**Mobile.** Tabs scroll; inspector accordions; sticky primary transition.

**API.** `GET /work-orders/:id?include=tasks,parts,diagnoses,result,appointments,report,history`, `/transition`, `/inspection`, `/tasks`, `/diagnoses`, `/results`, `/parts`, `/report`, `/report/publish`.

### 4.6 Dispatch calendar — `/app/dispatch`

**Purpose.** Put the right technician on each job without breaking the schedule.

**Layout.** Left technician rail 240px; main calendar; right detail panel 360px when a job is selected (overlays the calendar at <1440px).

```
[< Today >]  [Day] [Week] [Month]   Filters: Territory · Skill · Type
┌ Technicians ────────┬ Mon 1 Dec ─ Tue 2 Dec ─ Wed 3 Dec ─────────────┐
│ ● Somchai K. 82%    │ 08  ▓▓▓▓▓▓                                          │
│   Split AC, VRV     │ 09  ██ WO-1042  AC repair · Anong S.              │
│ ● Mai T. 64%        │ 10  ██                                             │
│   Electrical        │ 11      ██ WO-1048  Install · Krit P.             │
│ ○ Wan C. Time off   │ 12                                                 │
└─────────────────────┴────────────────────────────────────────────────┘
```

- Time grid 07:00–19:00, 48px per hour, 30-minute snap. Today's column has a 1px accent line at the current time.
- Event block: 3px left border in the status tone, `bg.surface`, 12px text; title, customer, time. Minimum height 36px; shorter events show time + title only with a tooltip.
- Technician rail: avatar, name, utilisation this week (number + 4px bar), top two skills, status dot, time-off marker. Filter by skill/territory from the header.
- Conflict flags on events: double-booked, time off, skill mismatch, parts not reserved, outside availability. Icon 14px with a tooltip sentence; never color alone.
- Right panel: job summary, customer, address, coverage, required skills, parts status, recommended technicians (ranked with score and 1–2 reasons), Assign button (confirm dialog with note). Recommendations come from `GET /dispatch/recommendations?workOrderId`.
- Drag a block to another technician or time opens a confirmation; `POST /appointments` or `PATCH /appointments/:id`. Overlaps return 409 and the block snaps back with the reason.

**Key data.** `GET /dispatch/calendar?from&to&technicianId&territoryId`, `GET /dispatch/board?date&territoryId&skillId`, `GET /dispatch/recommendations`, technician list with availability.

**Primary action.** Assign the selected job → `POST /work-orders/:id/assignments` with `If-Match`.

**States.**
- Loading: rail rows and grid blocks as skeletons; the grid frame is drawn first.
- Empty day: grid with a centred "No visits scheduled" and an "Unassigned jobs" count.
- No technicians: "No technicians available" + link to add one.
- Error: calendar-level retry; the rail still renders.
- Read-only (`dispatch:read` without write): assignments hidden, panel shows "You can view the schedule but not change it."
- Realtime: `appointment.changed` and `work_order.assigned` move blocks without a full reload.

**Mobile.** Day agenda grouped by technician, filter chips, no grid. Selecting a job opens a full-screen sheet with recommendations and Assign.

**API.** As listed; realtime `org`.

### 4.7 Technicians — `/app/technicians`

**Purpose.** Know who can do what, where, and when.

**Layout.** Page header "Technicians" + count, filters (status, skill, territory, availability today), search, primary "Add technician". Table:

| Column | Content |
|---|---|
| Name | 32px avatar, name, employee code mono |
| Level | Junior / Technician / Senior / Lead |
| Skills | Up to 3 chips + "+2" |
| Territory | Name |
| Status | Active / On leave / Inactive |
| This week | Jobs completed / assigned, utilisation % |
| Open jobs | Count, link to filtered work orders |

Row opens a 560px drawer: header with avatar, name, status, employee code; tabs Overview (contact, hourly cost if permitted, rating, utilisation), Skills (levels 1–5, certified date, add/remove), Availability (7 rows, start/end, available), Time off (list + add), Certifications (list + expiry warning).

**Primary action.** Add technician (dialog: user select, employee code, level, skills; creates the role if missing per contract). Drawer: Edit / Set availability.

**States.**
- Loading: 6 table rows skeleton.
- Empty: "No technicians yet" · "Add a technician to start dispatching work." + Add technician.
- Filtered empty: clear filters.
- Error: page retry.
- Expired certification: warning chip on the row and drawer, not a blocking state.
- Inactive with open jobs: 409 on deactivate → message listing the open job count.

**Mobile.** Table becomes rows with name/status on line 1, skills and utilisation on line 2. Drawer becomes full-screen.

**API.** `/technicians`, `/technicians/:id?include=skills,territories,availability`, `/skills`, `/territories`, `/technicians/:id/time-off`.

### 4.8 Inventory — `/app/inventory`

**Purpose.** Never promise a part you do not have, and explain every unit.

Tabs: **Stock** (default), **Movements**, **Transfers**, **Purchase requests**, **Suppliers**.

**Stock tab.** Toolbar: warehouse select (default org default), search, "Below reorder" toggle, category filter, primary "Record movement". Table:

| Column | Content |
|---|---|
| Part | Name, SKU mono, category |
| Warehouse | Code |
| On hand | Tabular, right |
| Reserved | Tabular, right, muted |
| Available | Tabular, right, 600; tone if 0 |
| Reorder point | Tabular, right |
| Status | Healthy / Low / Out |
| Updated | Relative |

Low-stock banner above the table: "3 parts at or below reorder point" + link to reorder suggestions. Row opens a 560px drawer: balances across warehouses, last 10 movements with running balance, reserve/issue/adjust actions, reorder point.

**Movements tab.** Table: time, part, warehouse, type (with tone), quantity signed (+/−), balance after, reference, actor, note. Filter by type, part, warehouse, date. Append-only; no edit.

**Transfers tab.** Table: transfer id, from → to, status, lines count, created by, created; actions Dispatch / Receive / Cancel per status with confirm.

**Purchase requests.** Table: request number, supplier, warehouse, status, total (right), needed by; drawer with lines and Submit/Approve/Receive where permitted.

**Suppliers.** Table: name, code, contact, email, phone, status; drawer for edit.

**Primary action.** Record movement (dialog: type `RECEIPT | ISSUE | ADJUSTMENT | RETURN`, part, warehouse, quantity with sign rules explained inline, unit cost, note, `Idempotency-Key`). Stock changes only through this dialog.

**States.**
- Loading: 8 rows skeleton, toolbar enabled.
- Empty: "No parts yet" + Add part (where permitted) or "Ask a warehouse manager to add parts."
- Filtered empty: "No parts match these filters."
- Error: page retry.
- Insufficient stock: 409 with the maximum reservable quantity in the dialog; no optimistic balance change.
- Negative adjustment: 422 `NEGATIVE_STOCK`; show the current on-hand and refuse.
- Realtime: `inventory.low_stock` updates the banner and row tone.

**Mobile.** Stock table becomes rows: part + available; on-hand and reserved on line 2. Drawers full-screen. Movement dialog full-screen with a numeric keypad-friendly quantity field.

**API.** `/inventory/*`, `/suppliers`, `/purchase-requests`.

### 4.9 Warranty — `/app/warranty`

**Purpose.** Decide coverage consistently and show the rule behind every decision.

Tabs: **Claims** (default), **Policies**, **Coverage check**.

**Claims.** Table: claim id, case, customer, product, category, submitted, status, decided amount (right). Filters: status, policy, date. Row opens a 720px drawer:

- Header: claim, case link, customer, product, serial, submitted.
- Eligibility trace: verdict banner (Eligible / Not eligible) with reasons, then a rule table: rule · input · outcome · message. Immutable, stamped with decision time.
- Decision form (only when `PENDING` and user has `warranty:decide`): outcome segmented (Approve / Partial / Reject), amount approved (required for approve/partial, hidden for reject), reason codes (multi-select, required for reject/partial), notes. Explains that a decision cannot be edited.
- After decision: decision summary, who, when, amount, codes; no edit control.

**Policies.** Table: name, code, duration, start from, covers parts/labour, max claims, active. Drawer editor with all fields, exclusions list, and a warning when the policy is in use (deletion blocked with 409).

**Coverage check.** Form: registration (search by serial/customer), claim date (default today), category, parts (optional multi-select), labour requested. Result panel: eligible yes/no, policy, start/end, reasons, rule trace table. A note states "This check is not saved." Primary "Use in a claim" → opens the claim create dialog with the same inputs.

**Primary action.** Decide the selected pending claim (in the drawer) or "New claim". Page-level: "Check coverage".

**States.**
- Loading: claims table skeleton.
- Empty claims: "No claims waiting" · "Claims appear when a case is flagged for warranty."
- Empty policies: "No warranty policies yet" + New policy.
- Eligibility error: inline error under the form, inputs kept.
- 409 already decided: banner with the decision summary and a link to it.
- Immutability: no edit or delete affordance anywhere on a decision.

**Mobile.** Claims list; drawer full-screen; decision form single column with the amount above the reason codes.

**API.** `/warranty/claims`, `/warranty/claims/:id?include=decision`, `/warranty/claims/:id/decide`, `/warranty/policies`, `/warranty/eligibility`, `/warranty/registrations/:id/eligibility`.

### 4.10 Knowledge — `/app/knowledge`

**Purpose.** Turn repeat fixes into findable articles for agents and customers.

**Layout.** Three panes at ≥1440px: category tree 240px, article list 320px, editor/preview 1fr. At 1024–1439px: tree collapses to a select, list and editor share the width. Below 1024px: list, editor as a route-level full screen.

- Category tree: nested items with counts, "New category" at the bottom.
- Article list: search, status filter (Draft/Published/Archived), visibility filter; rows with title, model, status, updated.
- Editor: title, slug (auto from title, editable), category, product model, visibility (Internal/Public), summary, markdown body with Write/Preview segmented control, attached documents, and a right-side metadata strip (author, version, published date).
- Publish requires a non-empty body; archive asks for a reason.

**Primary action.** New article; inside the editor, Publish (or Save draft).

**States.**
- Loading: list skeleton, editor skeleton.
- Empty: "No articles yet" + New article; empty category tree shows "No categories".
- Filtered empty: "No articles match 'compressor'."
- Error: list retry; editor save error keeps the draft and shows the message; unsaved changes warn on navigation.
- Conflict: 409 slug → inline field error with a suggested slug.
- Published article: body read-only until "Edit" creates a new revision.

**Mobile.** List first; editor full-screen with a sticky Save bar; preview toggle in the top bar.

**API.** `/knowledge/categories`, `/knowledge/articles`, `/knowledge/articles/:id/publish`, `/knowledge/articles/:id/archive`, documents endpoints.

### 4.11 Reports — `/app/reports`

**Purpose.** Answer business questions with figures that match the operation.

Tabs: Overview · Cases · Work orders · SLA · Warranty · Inventory · Technicians · Customers.

**Layout.** Filter bar: date range presets (7/30/90, custom), timezone label ("Asia/Bangkok"), compare toggle (previous period), Export. Then:

1. A 4-metric row, inline, dividers between, no cards: value 24/32 600 tabular, label 12/16 muted, delta with direction and period.
2. One chart, 320px tall, full width, title stating the question and unit.
3. A breakdown table below, 10 rows, sortable, with a totals row.

Chart rules follow DESIGN_SYSTEM §9: two series maximum on Overview, ember for the subject series, flat fills, horizontal grid only, direct labels. Every chart has a "Table view" toggle.

**Tab content.**

| Tab | Metrics | Chart | Table |
|---|---|---|---|
| Overview | Cases opened, resolved, SLA attainment, first-time fix | Cases opened vs resolved by day | Top categories |
| Cases | Total, open, breached, avg resolution | By status or category (one dimension) | Category breakdown |
| Work orders | Completed, avg minutes, first-time fix, reopened | By type and technician | Technician breakdown |
| SLA | Instances, met, breached, at risk, avg response | Attainment by week | Policy breakdown |
| Warranty | Claims, approved, rejected, partial, approved amount | Claims by outcome | Top rejection reasons |
| Inventory | On-hand value, low stock, shrinkage | Movements by type | Lowest availability |
| Technicians | Jobs, completed, avg minutes, rating, utilisation | Utilisation by technician | Technician table |
| Customers | New customers, repeat cases, satisfaction | New vs repeat by month | Top repeat cases |

**Primary action.** Export (CSV or XLSX) → `POST /reports/export` → toast "Preparing export" with progress; when ready, the toast action becomes "Download" and the export also appears in the notification panel.

**States.**
- Loading: metric skeletons, chart frame with a 320px skeleton, table 10 rows.
- Empty range: "No data in this range" with a sentence naming the range and a "Widen to 90 days" action; never zeros dressed as data.
- Error per tab: inline retry; other tabs stay usable.
- Export queued: persistent row under the filter bar with status; failed export shows the reason and Retry.
- No permission: route-level permission state.

**Mobile.** Tabs scroll horizontally; metrics become a 2×2 grid; charts 240px tall with the table view default; tables scroll in their own region.

**API.** `/reports/overview|cases|work-orders|sla|warranty|inventory|technicians|customers`, `POST /reports/export`, `GET /reports/exports/:jobId`.

### 4.12 Settings — `/app/settings`

**Purpose.** Administer the organisation without a separate admin product.

**Layout.** Settings sub-navigation 200px (Organisation · Users · Roles and permissions · Notifications · Webhooks · AI assistant), content 1fr, max 960px. Tabs are gated by permission; a tab the user cannot read is hidden, and a direct URL shows the permission state.

**Organisation.** Form: name, slug (read-only, mono, with a note that it cannot change), timezone, currency, logo upload, default warranty policy, default SLA policy, default warehouse, reservation TTL. Save is a single primary at the bottom of the form. Changing the timezone shows a warning that SLA calculations use it.

**Users.** Table: name, email, roles (chips), status, last login. Filters: status, role, search. Primary "Invite user" → dialog (email, role) → pending invitation row with Resend and Revoke. Row opens a drawer: profile fields, roles editor (multi-select of org roles; last-owner removal blocked), Suspend/Activate with reason.

**Roles and permissions.** List of system roles (read-only, labelled "System") and custom roles. Selecting a role shows a permission matrix grouped by resource, with checkboxes and a search. System roles display a lock and no checkboxes. Custom role create/edit requires a key, name, description, permissions; delete blocked while assigned.

**Notifications.** Two blocks. "My notifications" is a per-user preferences matrix from `/notification-preferences` (rows are notification types, columns are channels: In-app, Email, Webhook), with a label making clear these apply to the signed-in user. Below it, "Organisation templates" (`org:update`) is a table of templates with an edit drawer (code, channel, subject, body) and a link to the delivery log.

**Webhooks.** Table: URL, events, active, last delivery status. Create dialog shows the signing secret once with a copy action and a warning that it will not be shown again; rotate secret does the same. Delivery log table with status, attempts, last error.

**AI assistant.** Provider list (name, kind, base URL, credential env var name, active), model list with default marker and cost per 1K. A banner states that AI is optional and that chat returns 503 when unconfigured. Never renders the secret; only the env var name.

**Primary action.** Contextual per tab: Save changes, Invite user, New role, Save preferences, Add webhook, Add provider.

**States.**
- Loading: form skeletons; no layout shift.
- Empty: no custom roles → "No custom roles yet" + New role; no webhooks → empty state; no AI providers → "No provider configured" + Add provider.
- Error: section-level retry; unsaved-changes guard on tab change.
- 409 last owner: inline error on the roles editor naming the constraint.
- 409 system role edit: the control is absent, and a direct request surfaces a read-only banner.
- Secret revealed once: the dialog cannot be reopened to see it; later visits show "Configured" only.

**Mobile.** Sub-navigation becomes a select; forms single column; tables become rows; drawers full-screen.

**API.** `/organizations/current`, `/users`, `/invitations`, `/roles`, `/permissions`, `/notification-preferences`, `/notification-templates`, `/webhooks`, `/ai/providers`, `/ai/models`.

### 4.13 Audit log — `/app/audit`

**Purpose.** Answer "who changed what, when, and from where" without leaving the console.

**Layout.** Read-only banner: "Audit entries are append-only. They cannot be edited or deleted." Filter bar: actor, action, entity type, entity id, request id, date range, search. Table:

| Column | Content |
|---|---|
| Time | `14 Sep 2026, 14:32:07 GMT+7` mono |
| Actor | Name + platform-admin badge when applicable |
| Action | `case.transition`, `inventory.movement.create`, … |
| Entity | Type + id (mono, truncated, copy) |
| Request | `x-request-id` mono, truncated |
| IP | Mono |

Row opens a 640px drawer: full metadata, before/after JSON side by side with a 2-column diff (added lines success tint, removed danger tint), request id copy, user agent, IP.

**Primary action.** Export (CSV/XLSX) via `POST /audit-logs/export`; the export job is announced in a toast and the notification panel.

**States.**
- Loading: 10 row skeletons.
- Empty: "No audit entries in this range."
- Error: page retry.
- Large JSON: collapsed to 20 lines with "Show full payload"; never blocks the drawer.
- No permission: route-level permission state; no partial data.

**Mobile.** List rows: time, actor, action; drawer full-screen with the diff stacked, not side by side.

**API.** `GET /audit-logs`, `GET /audit-logs/:id`, `POST /audit-logs/export`.

---

## 5. Technician workspace

Mobile-first, offline-first, one hand. Everything is 44px minimum, readable in sunlight, and usable with gloves. At ≥1024px the same single column centres at 640px on the canvas with a 1px border; it never becomes a desktop dashboard.

### 5.1 Today — `/tech`

**Purpose.** Start the day and the next job in two taps, online or not.

**Layout.** Top app bar 52px: date, sync indicator (dot + "Synced 09:12" / "Offline · 3 queued"), avatar. Then:

```
Tuesday 2 December                         4 jobs · 6h 30m
─────────────────────────────────────────────────────────────
NEXT UP                                          [Start job]
09:00–11:00  AC maintenance · WO-1042
Anong S. · 88/12 Sukhumvit 55, Bangkok
[Under warranty] 2 parts reserved   [Navigate] [Call]
─────────────────────────────────────────────────────────────
Later
13:30  WO-1048  Install · Krit P.        [Assigned]
15:00  WO-1051  Inspection · Malee T.    [Assigned]
16:30  WO-1053  Repair · Arun S.         [Assigned]
```

The next job is a 6px-radius surface with no shadow, 16px padding. Later jobs are 64px rows with time in mono, title, customer, status. The day summary is a text line, not a ring chart.

**Key data.** `GET /technicians/me/today?date` → technician, appointments, workOrders, unreadNotifications; cached for offline.

**Primary action.** Start job → job detail, then the first legal transition (`ACCEPTED` or `EN_ROUTE`). Secondary: Navigate (opens the platform maps app with `serviceLat/Lng` or the address), Call (`tel:` link).

**States.**
- Loading: one 160px next-job skeleton + 3 row skeletons.
- Empty: "No jobs today" · "Dispatch will add work here. Pull to refresh." + a manual Refresh.
- Error (online): inline retry; cached jobs still render with the stale banner.
- Offline: persistent 32px banner "Offline · showing saved jobs" with the last sync time; all actions queue.
- Stale cache older than 12h: amber banner "Saved jobs are from yesterday. Sync before starting."
- Job cancelled by dispatch: removed on sync, toast "WO-1051 was cancelled", never silently.

**Mobile.** This is the mobile design. Safe areas respected; bottom tabs fixed.

**API.** `/technicians/me/today`; realtime `user:{technicianUserId}` for `work_order.assigned`, `appointment.changed`.

### 5.2 Job detail — `/tech/jobs/[id]`

**Purpose.** Everything needed on site: what, where, who, what was done before, and the controls to execute.

**Layout.** Header: WO number mono + status pill, title, customer, address (tappable to maps), time window, and a phone action. Then a status action bar, then sections:

1. **Access and site** — gate code, parking, pet note, floor/room, contact name and phone (from work-order description/notes; if absent, omit the block).
2. **Equipment** — model, serial, warranty chip, previous repairs (last 2, with report links).
3. **Work** — links to Checklist, Diagnosis and result, Parts, Photos, Signature, Report, each with a progress state ("4 of 7", "2 used", "Signed").
4. **History** — last three status events.

**Status action bar** (sticky above the tab bar, 64px): shows the single next legal action for the assigned technician: Accept · En route · On site · Start work · Pause/Resume · Complete. Complete is disabled until all required checklist items are done and a repair result exists, with a line explaining what is missing. A "Pause" reason is required (waiting for part, customer absent, safety, other).

**Primary action.** The next status transition, with `If-Match` on the current version. The UI never advances optimistically; on success it patches the header and shows a 600ms tint.

**States.**
- Loading: header + 4 block skeletons.
- Empty sections: each says what it is for and offers the action ("No checklist yet · Add items").
- Offline: actions queue and the header shows "Queued" until replayed; the job remains fully readable.
- 412 conflict: full-screen sheet with "This job changed while you were offline", local vs server values row by row, default "Keep server version", and "Review" to open the job after syncing. No silent overwrite.
- 409 wrong state: inline banner naming the current status and the allowed next step.
- 404: "This job is not assigned to you." + Back to today.

**Mobile.** Single column. On tablets, two columns for sections but the action bar stays full width.

**API.** `GET /work-orders/:id?include=tasks,parts,diagnoses,result,appointments,report,history`, transitions, inspection.

### 5.3 Checklist — `/tech/jobs/[id]/checklist`

**Purpose.** Complete the required steps and prove it.

**Layout.** Progress header: "4 of 7 done · 3 required remaining" with a 2px progress line. List items 56px: 24px checkbox (44px target including padding), title, required badge, description disclosure, done-by line 12px muted ("Somchai · 10:42"). Reorder with up/down buttons in the item menu. Add item at the bottom (permission `work_order:execute` or `write`).

**Primary action.** Complete item (checkbox); secondary "Add item"; when all required items are done, a footer action "Continue to result".

**States.**
- Loading: 5 item skeletons.
- Empty: "No checklist for this job" + Add first item.
- Error: inline retry; completed state is kept locally and queued offline.
- Offline: checkbox changes optimistically with a small "queued" cloud icon; failure reverts with a message and keeps the local draft.
- Conflict (someone else completed the item): show both times, keep the earliest completion, note who.

**Mobile.** Full height list; the progress header is sticky; checkboxes never open a detail sheet by accident.

**API.** `/work-orders/:id/tasks`, `/tasks/:taskId/complete`.

### 5.4 Parts — `/tech/jobs/[id]/parts`

**Purpose.** Use exactly the parts the job reserved, and return what was not used.

**Layout.** Two groups: **Reserved for this job** and **Available on the van / warehouse**. Reserved rows 72px: part name, SKU mono, reserved quantity, unit, status (`PLANNED`, `RESERVED`, `CONSUMED`, `RETURNED`), and a stepper "Used [−] 1 [+]".

- Consuming writes a `CONSUME` movement and reduces the reservation.
- Returning writes a `RETURN` movement and releases the remainder.
- "Add part" opens a search over available stock with on-hand/available per location; reserving requires `inventory:reserve`.

**Primary action.** Confirm used parts (commits consume for changed rows). Secondary: Add part, Return unused.

**States.**
- Loading: 4 row skeletons.
- Empty: "No parts reserved for this job" · "Add a part, or ask dispatch to reserve one." + Add part.
- Insufficient stock: inline error with the maximum reservable quantity; the quantity snaps back.
- Not reserved (422 `PART_NOT_RESERVED`): offer "Reserve now" when permitted, otherwise "Ask dispatch".
- Offline: queue consume/return with idempotency keys; show "Queued" per row; stock is reconciled by the server, and a rejection surfaces with the reason.
- Read-only (no `inventory:consume`): hide the steppers, show quantities.

**Mobile.** 72px rows, steppers 44px targets, a sticky summary "2 parts · ฿0.00" (cost hidden for technicians unless permitted; show quantity only).

**API.** `/work-orders/:id/parts`, `/parts/:workOrderPartId/consume`, `/return`, `/inventory/reservations`.

### 5.5 Photos — `/tech/jobs/[id]/photos`

**Purpose.** Capture before/after evidence with the least friction on site.

**Layout.** 3-up grid (2-up below 360px), 8px gap, square tiles with rounded 4px corners. Each tile: thumbnail, caption, label chip (Before / After / Nameplate / Damage), upload state. Bottom action "Add photo" opens the camera; a secondary "Choose from library".

- Capture is compressed by the client before upload; the server limit from the presign response is shown in helper text.
- Location metadata is stripped unless the job explicitly requires geotagging.
- Captions optional; alt text is generated from the label and caption for screen readers.

**Primary action.** Add photo. Secondary: retake, delete before upload (with confirm), reorder via menu.

**States.**
- Loading: 6 tile skeletons.
- Empty: "No photos yet" · "Photograph the unit before and after the repair." + Add photo.
- Uploading: per-tile progress ring; failures show Retry and keep the local file.
- Permission denied (camera): explain how to enable it and offer the library picker.
- Offline: tiles show "Queued" and upload on reconnect in order; the count appears in the sync screen.
- Storage full: message with the number of queued photos and a "Free up space" hint (delete uploaded local copies).

**Mobile.** Camera-first. No drag-only reorder; every tile has an actions menu.

**API.** `POST /files/presign`, `POST /files/complete`, `POST /work-orders/:id/...` attachment link where applicable.

### 5.6 Signature — `/tech/jobs/[id]/signature`

**Purpose.** Capture the customer's acceptance as an image, tied to the report.

**Layout.** Customer name field (prefilled from the work order customer), consent sentence in 13/20: "I confirm the work described was completed and the unit was left in working order." Canvas 100% width × 200px, `bg.surface`, 1px `border.control`, dashed baseline, hint "Sign with your finger" (or stylus). Buttons: Clear (ghost), Save signature (primary). A typed name alone is rejected.

**Primary action.** Save signature → upload via presign/complete → store as `report-signature` file → return to job detail with "Signature saved".

**States.**
- Empty canvas: Save disabled.
- Upload error: signature kept locally; Retry; never lose the drawing.
- Offline: signature saved to the local queue and attached on sync; badge "Will upload when online".
- Already signed: show the image with "Replace signature" (confirm) and who/when.
- Landscape: if the device rotates, preserve the stroke buffer and redraw scaled.

**Mobile.** Full width; disable page scroll while drawing; safe-area padding; the canvas never sits under the keyboard.

**API.** `/files/presign`, `/files/complete`, `/work-orders/:id/report/publish` with `signatureFileId`.

### 5.7 Sync status — `/tech/sync`

**Purpose.** Make the offline queue visible and resolvable without support.

**Layout.** Status header: Online/Offline, last successful sync (absolute + relative), pending count, failed count. Then two groups:

**Queued actions** — rows 64px: entity (WO-1042 · Checklist item), action ("Complete task"), client timestamp, state (Queued / Sending / Failed), Retry. "Sync now" primary, disabled while offline.

**Conflicts** — rows: entity, what changed, local value vs server value in two columns (stacked on mobile), "Keep server" (default) and "Review". Explains that the server wins and nothing is lost: the local value stays as a draft until resolved.

Footer: storage used by cached jobs and photos, "Clear synced data" (confirm), app version, and a diagnostics copy action (no secrets).

**Primary action.** Sync now. Secondary: Retry failed, Clear synced data.

**States.**
- All synced: check icon and "Everything is synced · 09:12".
- Empty queue: "No actions waiting."
- Offline: "You are offline. 3 actions will send automatically."
- Failed: reason per row (permission, conflict, validation) with a next step; never a single "Sync failed".
- Conflict: as above; no automatic overwrite in either direction.
- Replay order: strict FIFO per entity; independent entities may run in parallel. Idempotency keys prevent duplicates on retry.

**Mobile.** Same layout; rows wrap; the status header is sticky.

**API.** Local queue; replay against the same endpoints with `Idempotency-Key` and `If-Match` captured at action time.

---

## 6. Auth and public screens

All auth screens: max 400px form, 44px controls, one primary, no social login, no CAPTCHA. Errors are specific but never reveal whether an email exists.

### 6.1 Login — `/login`

**Purpose.** Get back to work in one step.

**Layout.** Split at ≥1024px: form panel 480px left on `bg.canvas`; brand panel right on `bg.rail` with the reverse lockup, the line "Service, on the record.", and a quiet illustrative ledger strip (no product screenshots). Form: heading "Sign in" 30/38 serif, email, password with show/hide, "Forgot password?" link, primary "Sign in" full width, divider, "New to Aftercare? Create an organisation".

Organisation slug field is hidden behind "Signing in to a different organisation?" and appears automatically when the API returns the "organisation required" validation error.

**Key data.** `GET /auth/csrf` on mount, then `POST /auth/login` with `{ email, password, organizationSlug? }`; on success `GET /auth/me` and redirect to the intended route or the role's default (`/app`, `/portal`, `/tech`).

**Primary action.** Sign in.

**States.**
- Loading: button spinner, fields disabled, width locked.
- Invalid credentials: form-level error above the fields, "Email or password is incorrect." No field-level hint about which.
- Organisation required: reveal and focus the slug field with "This email belongs to more than one organisation."
- Rate limited (429): "Too many attempts. Try again in 30 seconds." with a live countdown; the button stays disabled until it reaches zero.
- API unreachable: "We can't reach Aftercare right now. Check your connection and try again." + Retry.
- Already signed in: redirect without showing the form.

**Mobile.** Single column, lockup at 56px, 24px gutter, no brand panel. The keyboard does not cover the primary button.

**API.** `/auth/login`, `/auth/me`, `/auth/csrf`.

### 6.2 Register — `/register`

**Purpose.** Create an organisation and its first owner in one screen.

**Layout.** Single column, max 480px, on canvas; no split panel (the form is long). Sections: Organisation (name, slug optional with a live preview `meridian-home-services`), Your details (first, last, email), Security (password with rules and strength), Locale (timezone default Asia/Bangkok, currency default THB). Terms line with links.

**Primary action.** Create account → `POST /auth/register` → signed in as `ORG_OWNER`, redirect to `/app` with the setup checklist.

**States.**
- Loading: button spinner.
- Validation: inline; password rules listed as they are met (length, not a common password); email format.
- Slug conflict 409: field error "That address is taken" with two suggested alternatives.
- Server error: top-of-form message, values kept.
- Success: no fake optimism; wait for the session response.

**Mobile.** Full width, 16px gutter; password rules collapse under the field after first focus.

**API.** `POST /auth/register`.

### 6.3 Forgot password — `/forgot-password`

**Purpose.** Start a reset without disclosing accounts.

**Layout.** 400px centred: heading, one sentence, email, optional organisation slug, primary "Send reset link", back to sign in.

**Primary action.** Send reset link.

**States.**
- Loading: spinner.
- Always-success: after 202, replace the form with "Check your email. If an account exists for that address, a reset link is on its way. It expires in 30 minutes." + "Send again" (disabled 60s).
- Rate limited: same countdown treatment as login.
- Error: "We couldn't send the email. Try again." without details.

**Mobile.** Centred, 24px gutter.

**API.** `POST /auth/forgot-password`.

### 6.4 Reset password — `/reset-password`

**Purpose.** Set a new password from an emailed token.

**Layout.** Token read from the query string; heading, new password, confirm password, rules, primary "Set new password". Never render the token in the page.

**Primary action.** Set password.

**States.**
- Loading: validation of the token with a skeleton form.
- Invalid or expired: replace the form with "This reset link has expired or was already used." + "Request a new link". No form.
- Mismatch: inline on confirm.
- Success: "Password updated. Sign in with your new password." → login, toast on arrival.
- Error: keep both fields, show the API message, allow retry.

**Mobile.** Single column.

**API.** `POST /auth/reset-password`.

### 6.5 Accept invitation — `/invite/[token]`

**Purpose.** Join an existing organisation with the invited role.

**Layout.** 440px: mark, "You've been invited to join an Aftercare organisation." (the contract exposes no invitation read endpoint, so no organisation name is shown), first name, last name, password with rules, primary "Join organisation", secondary "Sign in instead".

**Primary action.** Accept → `POST /auth/accept-invitation` → signed in, redirect by role.

**States.**
- Loading: skeleton form.
- Expired or used token (400): "This invitation is no longer valid. Ask an admin to send a new one." No form.
- Validation: inline; password rules as in register.
- Success: depends on the returned roles, never hard-coded to `/app`.
- Error: keep values, top message, retry.

**Mobile.** Single column; the mark is 24px, not a hero.

**API.** `POST /auth/accept-invitation`.

---

## 7. Cross-screen behaviour

### 7.1 Notification panel

Bell in the portal and ops top bars. 360px drawer, unread/all underline tabs, rows 64px: type icon, title 13/500, body 12 muted 2 lines, relative time, unread dot. Actions: mark read on open, "Mark all read". Footer link to preferences (ops: `/app/settings` notifications tab; portal: profile). Empty: "No notifications". Realtime `notification.created` prepends and increments the badge; the badge caps at "9+".

### 7.2 Offline and sync (technician)

- Cache on successful load: today's jobs, each job's tasks, parts, customer access notes, and last two reports.
- Every mutating action gets a client-generated idempotency key and the entity version at the time of action. Actions replay FIFO per work order.
- A `412` never overwrites. The conflict enters the Sync screen with both values; the server version wins by default, and the local value is preserved as a draft until the technician resolves it.
- Photos and signatures upload before metadata actions where possible; a failed upload blocks only its own action, not the queue.
- The app never claims "synced" without a server acknowledgement. The state string is "Saved on device · will sync" until then.
- Cache is cleared on logout and after 7 days.

### 7.3 Report and print output

The published PDF mirrors the product, not a screenshot of it.

- A4, 12mm margins, serif display title, sans body, mono identifiers, no dark theme.
- Header: lockup, report number, work-order number, date, technician.
- Sections: customer and site, product and serial, reported fault, diagnosis, work performed, parts table (name, quantity; cost omitted for the customer copy), labour time, recommendations, signature image with printed name and timestamp, footer with page numbers and the organisation contact.
- The customer copy never includes internal comments, cost, or technician notes.
- Tables repeat their header across pages; a section never breaks immediately after its heading.

### 7.4 Keyboard shortcuts (ops)

| Key | Action |
|---|---|
| `/` | Focus search |
| `j` / `k` | Next / previous row in inbox and tables |
| `Enter` | Open focused row |
| `Esc` | Close dialog, drawer, menu, or clear search |
| `Cmd/Ctrl + Enter` | Send comment |
| `?` | Shortcut help sheet |

Shortcuts never fire while a text field has focus, and every shortcut has a visible equivalent.

### 7.5 Screen coverage check

| Required screen | Section |
|---|---|
| Portal home | 3.1 |
| Products | 3.2 |
| Product detail + warranty | 3.3 |
| New request | 3.4 |
| Case tracking | 3.5, 3.6 |
| Appointments | 3.7 |
| Reports | 3.8 |
| Profile | 3.9 |
| Ops dashboard | 4.1 |
| Inbox | 4.2 |
| Case detail | 4.3 |
| Work order board | 4.4, 4.5 |
| Dispatch calendar | 4.6 |
| Technicians | 4.7 |
| Inventory | 4.8 |
| Warranty | 4.9 |
| Knowledge | 4.10 |
| Ops reports | 4.11 |
| Settings, users | 4.12 |
| Audit | 4.13 |
| Tech today | 5.1 |
| Job detail | 5.2 |
| Checklist | 5.3 |
| Parts | 5.4 |
| Photos | 5.5 |
| Signature | 5.6 |
| Sync status | 5.7 |
| Login | 6.1 |
| Register | 6.2 |
| Forgot password | 6.3 |
| Reset password | 6.4 |
| Accept invitation | 6.5 |

---

## 8. Acceptance checklist for implementation

A screen is not done until all of these are true.

1. **Route and access** match §1.2; unauthorised access renders the permission state, not a blank page.
2. **All four states** exist: loading (skeleton, 150ms delay), empty (first-use and filtered), error (with request ID and retry), partial/stale where caching applies.
3. **Primary action** matches the spec and is permission-aware; only one primary per view.
4. **Tokens only.** No raw hex, no off-scale spacing, no radius above 8, no shadow on tables.
5. **Both themes** render without missing variables; no pure black or pure white page background.
6. **Keyboard**: every action reachable, visible focus, Esc closes, no trap outside dialogs, skip link works.
7. **Screen reader**: labels bound, table semantics, sort announced, toasts in live regions, dialogs labelled, images have alt or are decorative.
8. **Contrast** meets the ratios in DESIGN_SYSTEM §3.6; no new colour pair without a check.
9. **Responsive**: 360, 768, 1024, 1440 widths checked; tables scroll in a labelled region; no horizontal page scroll.
10. **Realtime** subscriptions are cleaned up on unmount; events dedupe; reconnection refetches once.
11. **Mutations** send CSRF, `If-Match` where required, and `Idempotency-Key` where required; 412 and 409 have designed states.
12. **No fake data.** Every number, name, and status comes from the API or a clearly labelled demo seed. "API not ready" is shown explicitly rather than a mock success.
13. **Copy** follows the voice rules: sentence case, verbs, units, no exclamation, errors say what happened and what to do next.
14. **Offline (tech)** queues, replays, and surfaces conflicts exactly as §7.2; "synced" only after acknowledgement.

