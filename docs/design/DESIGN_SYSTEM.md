# Aftercare Design System

Version 1.0.0 · 2026-11-30 · Owner: PIXEL · Implementer: FRONTIER

This document and [`tokens.json`](./tokens.json) are binding. Components consume semantic tokens, never raw hex values. If a value is missing, add a token here first, then use it.

| File | Purpose |
|---|---|
| `DESIGN_SYSTEM.md` | Rules, rationale, component specs, accessibility |
| `tokens.json` | Machine-readable tokens with the exact CSS variable for each |
| `SCREENS.md` | Information architecture and screen-by-screen specs |
| `logo.svg` | Mark and wordmark lockup |

---

## 1. Brand

### 1.1 What Aftercare is

Aftercare is the record of what happened after the sale: which unit, under which warranty, handled by which technician, fixed with which part, signed by whom, and whether it failed again. The software is used all day by people who are accountable for that record.

### 1.2 The design idea: the service ledger

Most field-service products look like a control room or a sales dashboard. Aftercare looks like a service ledger that happens to be software: warm paper, ink structure, hairline rules, aligned numbers, a stamp of colour only where a person must act.

Three consequences run through every screen:

- **Paper, not glass.** Surfaces are flat and opaque. Depth comes from a 1px rule or a low shadow, not blur.
- **Numbers are content.** Case counts, SLA minutes, stock, and money get tabular figures and right alignment. They are never decorative.
- **Warmth in the neutral, heat in the action.** The canvas is warm off-white; the ink is cool near-black; the only saturated colour is an ember copper reserved for actions and selection.

### 1.3 Personality

Precise, unhurried, candid. The product explains itself without cheerleading. It says "Warranty expired 14 Sep 2026" and "This case is waiting for a part reserved on WO-1042", not "Oops!" and not "Great job!".

Voice rules:

- Sentence case for every label, button, heading and menu item.
- Verbs for actions: "Create case", "Assign technician", "Publish report". Not "Submit" when a specific verb exists.
- Numbers carry units and time zones on detail screens: `14 Sep 2026, 14:30 GMT+7`, `฿12,450.00`.
- Errors state what happened, what it means, and the next action. They never blame the user and never say "something went wrong" alone.
- Confirmations name the object and the result: "Work order WO-1042 is ready for inspection."
- No exclamation marks, no emoji in operational UI, no jokes in failure states.

### 1.4 Five principles

1. **The record leads.** Coverage, SLA, owner, and next action appear above decoration on every detail screen.
2. **Calm surface, loud evidence.** Chrome is neutral. Colour appears only for action, selection, and state.
3. **One accent, used as a verb.** Ember marks what you can do or what is selected. It never marks a status.
4. **Density with air.** 40px rows and 13px data inside generous outer margins. No oversized cards, no hero tiles in the console.
5. **Every state is drawn.** Loading, empty, error, offline, permission-denied, and partial-data states are designed per screen, not left to a default spinner.

### 1.5 Never

| Banned | Why |
|---|---|
| Purple, indigo, or multi-stop decorative gradients | Reads as a generic AI template; erodes trust in a record-keeping tool |
| Glassmorphism, backdrop blur, glow shadows | Reduces legibility and contrast in daylight and on cheap field laptops |
| Cards with 16–24px radius, floating tile dashboards | Kills row density and makes operational data feel like a marketing page |
| Emoji as icons | Inconsistent across platforms, inaccessible, unprofessional in a report |
| Colour as the only status signal | Fails colour-vision users and grayscale printing of service reports |
| Auto-playing, looping, or parallax motion | Distracts during eight-hour shifts and on the technician's phone |
| More than one accent hue for interactive elements | Splits attention and dilutes the primary action |
| Placeholder text as a field label | Disappears on input; fails WCAG 2.2 |

---

## 2. Logo

### 2.1 Concept

The mark is a monoline **A** whose crossbar runs past the right leg and ends in open space. The letterform stands for Aftercare; the continuing line stands for the service relationship that keeps going after the invoice. It also reads as a ruled ledger line crossing a record.

- Drawn on a 32×32 grid, 2.8px stroke, round joins.
- Crossbar sits at y=19.5 and extends to x=31, so it points into the wordmark in the lockup.
- The crossbar never stops at the leg. Trimming it back turns the mark into a generic letter A.

### 2.2 Lockup

`logo.svg` is the horizontal lockup: mark in ember (`--ac-accent`), wordmark in ink (`--ac-text-primary`), lowercase, Instrument Sans 600, tracking −0.03em.

| Variant | Use |
|---|---|
| Primary (ember mark + ink wordmark) | Light surfaces, documents, portal header |
| Reverse (ember mark + paper wordmark) | Navigation rail, dark report covers, photo overlays |
| Mono ink | Single-colour print, fax, engraved plates |
| Mark only | App icon, favicon, avatar fallback, PWA maskable icon |

Rules:

- Clear space on all sides equals the height of the mark's crossbar gap, 8px at 32px size. When in doubt, use ¼ of the mark height.
- Minimum sizes: mark 20px; horizontal lockup 96px wide; below 96px use the mark alone.
- Do not stretch, outline, add a container shape, rotate, recolour outside the palette, or place the ember mark on a mid-tone background without the mono variant.
- The wordmark is live text in the SVG for editing. Before external brand use, convert it to outlines with the licensed font.

---

## 3. Colour

### 3.1 Structure

Three neutral families and one accent.

| Family | Role | Character |
|---|---|---|
| Paper | Canvas, sunken wells | Warm off-white `#FAF9F6`, never pure white for page background |
| Ink | Text, rules, rail | Cool near-black `#1B1E1F`, 15.9:1 on paper |
| Neutral status | Idle, closed, cancelled | Desaturated grey, distinct from body text |
| Ember | Action, selection, focus-adjacent detail | Burnt copper `#B84C22`, 5.13:1 with white text |

Status hues are separate from ember: success green, warning ochre, danger crimson, info slate blue. The accent is deliberately warmer and more saturated than warning, and warning always carries a triangle icon.

### 3.2 The ember rule

Ember is a verb. It marks:

- Primary buttons, active tab underline, selected row rule, focused input border, links, drag handles.

Ember never marks:

- A case status, a warranty state, an SLA state, an inventory level, or an error. Those use the status palette.
- Large background areas. The largest permitted ember fill is a primary button or a 2px rule.

### 3.3 Proportion

Aim for 60% neutral surface, 30% text and rules, 10% colour, of which most is status tint rather than ember. A screen where ember exceeds roughly one button plus one selected row per viewport is over-accented.

### 3.4 Core tokens

Every token below exists in `tokens.json` with `light` and `dark` values. The CSS variable name is the contract.

**Surfaces**

| Token | CSS variable | Light | Dark |
|---|---|---|---|
| `bg.canvas` | `--ac-bg-canvas` | `#FAF9F6` | `#0F1214` |
| `bg.surface` | `--ac-bg-surface` | `#FFFFFF` | `#171B1D` |
| `bg.sunken` | `--ac-bg-sunken` | `#F3F4F3` | `#0C0F10` |
| `bg.raised` | `--ac-bg-raised` | `#FFFFFF` | `#1E2326` |
| `bg.hover` | `--ac-bg-hover` | `#F1F2F1` | `#1E2326` |
| `bg.selected` | `--ac-bg-selected` | `#FCF1EC` | `#2A1A13` |
| `bg.disabled` | `--ac-bg-disabled` | `#F3F4F3` | `#14181A` |
| `bg.rail` | `--ac-bg-rail` | `#131516` | `#0B0E0F` |
| `bg.rail-hover` | `--ac-bg-rail-hover` | `#1F2325` | `#161A1C` |
| `bg.rail-active` | `--ac-bg-rail-active` | `#262B2D` | `#1E2326` |
| `bg.scrim` | `--ac-bg-scrim` | `rgba(19,21,22,.44)` | `rgba(0,0,0,.64)` |

**Text**

| Token | CSS variable | Light | Dark |
|---|---|---|---|
| `text.primary` | `--ac-text-primary` | `#1B1E1F` | `#ECEEED` |
| `text.secondary` | `--ac-text-secondary` | `#4F5556` | `#A6AEAD` |
| `text.muted` | `--ac-text-muted` | `#697072` | `#8A9392` |
| `text.link` | `--ac-text-link` | `#A03F19` | `#F0916A` |
| `text.on-accent` | `--ac-text-on-accent` | `#FFFFFF` | `#FFFFFF` |
| `text.on-rail` | `--ac-text-on-rail` | `#D7DCDD` | `#D7DCDD` |
| `text.rail-muted` | `--ac-text-rail-muted` | `#9AA2A3` | `#939B9C` |
| `text.inverse` | `--ac-text-inverse` | `#FAF9F6` | `#0F1214` |

**Borders**

| Token | CSS variable | Light | Dark | Rule |
|---|---|---|---|---|
| `border.subtle` | `--ac-border-subtle` | `#D5DADB` | `#2A3033` | Divider only; no contrast minimum |
| `border.default` | `--ac-border-default` | `#C3C9CA` | `#3A4245` | Card and panel outline |
| `border.control` | `--ac-border-control` | `#8A9294` | `#6B7578` | Input boundary; 3.17:1 and 3.67:1 |
| `border.strong` | `--ac-border-strong` | `#6E7677` | `#8A9392` | Hover on a control |
| `border.rail` | `--ac-border-rail` | `#262B2D` | `#232829` | Rail dividers |

**Accent**

| Token | CSS variable | Light | Dark |
|---|---|---|---|
| `accent.default` | `--ac-accent` | `#B84C22` | `#B84C22` |
| `accent.hover` | `--ac-accent-hover` | `#A8431C` | `#A8431C` |
| `accent.pressed` | `--ac-accent-pressed` | `#8A3714` | `#8A3714` |
| `accent.text` | `--ac-accent-text` | `#A03F19` | `#F0916A` |
| `accent.tint` | `--ac-accent-tint` | `#FCF1EC` | `#2A1A13` |
| `accent.tint-strong` | `--ac-accent-tint-strong` | `#F7E4DA` | `#3A2419` |
| `accent.on-tint` | `--ac-accent-on-tint` | `#8A3714` | `#F0916A` |

**Status**

| Token | CSS variable | Light | Dark |
|---|---|---|---|
| `status.success.fg` | `--ac-status-success-fg` | `#1D6B4A` | `#74D3A5` |
| `status.success.bg` | `--ac-status-success-bg` | `#E4F0E8` | `#10291F` |
| `status.success.border` | `--ac-status-success-border` | `#BBDCC9` | `#1D4A36` |
| `status.warning.fg` | `--ac-status-warning-fg` | `#7C5606` | `#E8B459` |
| `status.warning.bg` | `--ac-status-warning-bg` | `#F7ECD5` | `#2A1F0C` |
| `status.warning.border` | `--ac-status-warning-border` | `#E6D3A6` | `#4A3A18` |
| `status.danger.fg` | `--ac-status-danger-fg` | `#A32638` | `#F1909C` |
| `status.danger.bg` | `--ac-status-danger-bg` | `#F9E5E7` | `#2B1216` |
| `status.danger.border` | `--ac-status-danger-border` | `#EBC0C6` | `#52242B` |
| `status.danger.solid` | `--ac-status-danger-solid` | `#A32638` | `#A32638` |
| `status.danger.on-solid` | `--ac-status-danger-on-solid` | `#FFFFFF` | `#FFFFFF` |
| `status.info.fg` | `--ac-status-info-fg` | `#1F4E76` | `#8CBFE8` |
| `status.info.bg` | `--ac-status-info-bg` | `#E5EDF4` | `#101F2B` |
| `status.info.border` | `--ac-status-info-border` | `#BFD4E5` | `#234055` |
| `status.neutral.fg` | `--ac-status-neutral-fg` | `#4F5556` | `#B7BFBE` |
| `status.neutral.bg` | `--ac-status-neutral-bg` | `#EDEFEF` | `#23292A` |
| `status.neutral.border` | `--ac-status-neutral-border` | `#D5DADB` | `#343C3D` |
| `focus.ring` | `--ac-focus-ring` | `#1B1E1F` | `#ECEEED` |
| `focus.rail` | `--ac-focus-rail` | `#ECEEED` | `#ECEEED` |
| `focus.rail` | `--ac-focus-rail` | `#ECEEED` | `#ECEEED` |

**Data visualisation** (charts only, never UI chrome)

| Series | Light | Dark | Series | Light | Dark |
|---|---|---|---|---|---|
| `--ac-chart-1` | `#B84C22` | `#E8825A` | `--ac-chart-5` | `#6A4A63` | `#B99AB4` |
| `--ac-chart-2` | `#3F5A6B` | `#7FA3B8` | `--ac-chart-6` | `#2C6660` | `#74BDB4` |
| `--ac-chart-3` | `#2F6B4F` | `#6FBF95` | `--ac-chart-7` | `#7A5B3A` | `#C09A72` |
| `--ac-chart-4` | `#8A6A1F` | `#D3AE62` | `--ac-chart-8` | `#6B7072` | `#A6ADAE` |

### 3.5 Status mapping

Status pills always combine tone, dot, and text label. The label is the source of truth; the tone is a hint. Never render a bare coloured dot without an adjacent label or an accessible name.

**Case status** (`CASE_STATUSES`)

| Status | Label | Tone |
|---|---|---|
| `NEW` | New | info |
| `TRIAGED` | Triaged | neutral |
| `APPROVED` | Approved | success |
| `IN_PROGRESS` | In progress | info |
| `WAITING_FOR_CUSTOMER` | Waiting for customer | warning |
| `WAITING_FOR_PARTS` | Waiting for parts | warning |
| `ESCALATED` | Escalated | danger |
| `RESOLVED` | Resolved | success |
| `CLOSED` | Closed | neutral |
| `REJECTED` | Rejected | danger |
| `CANCELLED` | Cancelled | neutral |
| `REOPENED` | Reopened | warning |

**Work-order status** (`WORK_ORDER_STATUSES`)

| Status | Label | Tone |
|---|---|---|
| `DRAFT` | Draft | neutral |
| `READY` | Ready | info |
| `ASSIGNED` | Assigned | info |
| `ACCEPTED` | Accepted | info |
| `EN_ROUTE` | En route | info |
| `ON_SITE` | On site | info |
| `IN_PROGRESS` | In progress | info |
| `PAUSED` | Paused | warning |
| `PENDING_INSPECTION` | Pending inspection | warning |
| `FAILED_INSPECTION` | Failed inspection | danger |
| `REOPENED` | Reopened | warning |
| `COMPLETED` | Completed | success |
| `CANCELLED` | Cancelled | neutral |

**Appointment** (`APPOINTMENT_STATUSES`): `SCHEDULED` neutral · `CONFIRMED` info · `IN_PROGRESS` info · `COMPLETED` success · `CANCELLED` neutral · `NO_SHOW` danger.

**Warranty** (`WARRANTY_STATUSES`): `ACTIVE` success · `EXPIRED` neutral · `VOID` neutral · `CLAIMED` info · `PENDING` warning.

**SLA** (`sla_instances.status`): `ON_TRACK` success · `AT_RISK` warning · `BREACHED` danger · `MET` success · `PAUSED` neutral.

**Priority** (`PRIORITIES`): `LOW` neutral · `MEDIUM` info · `HIGH` warning · `URGENT` danger. Priority uses the label plus a 2-bar/3-bar glyph, not a pill fill, so it does not compete with status.

**Stock level**: healthy success · at or below reorder point warning · zero danger. The number is always shown; the tone never replaces it.

### 3.6 Contrast

Computed with the WCAG 2.x relative-luminance formula against the values in `tokens.json`. Minimums: 4.5:1 for text below 18.66px bold or 24px regular; 3:1 for UI boundaries, focus indicators, and graphics that carry meaning.

| Pair | Light | Dark | Minimum |
|---|---|---|---|
| Body text on canvas | 15.93:1 | 16.13:1 | 4.5:1 |
| Body text on surface | 16.77:1 | 14.88:1 | 4.5:1 |
| Body text on sunken | 15.21:1 | 16.51:1 | 4.5:1 |
| Secondary text on canvas | 7.21:1 | 8.31:1 | 4.5:1 |
| Secondary text on surface | 7.59:1 | 7.66:1 | 4.5:1 |
| Muted text on surface | 5.05:1 | 5.51:1 | 4.5:1 |
| Muted text on sunken | 4.58:1 | 6.11:1 | 4.5:1 |
| Rail text on rail | 13.23:1 | 14.00:1 | 4.5:1 |
| Rail muted text on rail | 7.04:1 | 6.84:1 | 4.5:1 |
| Link text on canvas | 6.19:1 | 8.02:1 | 4.5:1 |
| Link text on surface | 6.52:1 | 7.40:1 | 4.5:1 |
| Accent text on tint | 7.18:1 | 7.14:1 | 4.5:1 |
| White on accent button | 5.13:1 | 5.13:1 | 4.5:1 |
| White on accent hover | 6.03:1 | 6.03:1 | 4.5:1 |
| White on danger button | 7.26:1 | 7.26:1 | 4.5:1 |
| Accent fill on canvas (UI) | 4.87:1 | 3.67:1 | 3:1 |
| Control border on surface (UI) | 3.17:1 | 3.67:1 | 3:1 |
| Focus ring on canvas (UI) | 15.93:1 | 16.13:1 | 3:1 |
| Focus ring on surface (UI) | 16.77:1 | 14.88:1 | 3:1 |
| Focus ring on accent (UI) | 3.27:1 | 4.40:1 | 3:1 |
| Success text on pill | 5.51:1 | 8.54:1 | 4.5:1 |
| Success text on surface | 6.45:1 | 9.58:1 | 4.5:1 |
| Warning text on pill | 5.61:1 | 8.54:1 | 4.5:1 |
| Warning text on surface | 6.58:1 | 9.17:1 | 4.5:1 |
| Danger text on pill | 6.01:1 | 7.67:1 | 4.5:1 |
| Danger text on surface | 7.26:1 | 7.61:1 | 4.5:1 |
| Info text on pill | 7.37:1 | 8.57:1 | 4.5:1 |
| Info text on surface | 8.72:1 | 8.86:1 | 4.5:1 |
| Neutral text on pill | 6.58:1 | 7.88:1 | 4.5:1 |
| Status dot success (UI) | 6.45:1 | 9.58:1 | 3:1 |
| Status dot warning (UI) | 6.58:1 | 9.17:1 | 3:1 |
| Status dot danger (UI) | 7.26:1 | 7.61:1 | 3:1 |
| Status dot info (UI) | 8.72:1 | 8.86:1 | 3:1 |
| Status dot neutral (UI) | 5.05:1 | 5.51:1 | 3:1 |

34 pairs, 68 theme checks, 0 failures. The thinnest margin is muted text on sunken in light mode at 4.58:1. Do not lighten `--ac-text-muted` or darken `--ac-bg-sunken` without re-running the check.

---

## 4. Typography

### 4.1 Families

| Role | Family | Package | Weights |
|---|---|---|---|
| UI, data, wordmark | Instrument Sans | `@fontsource-variable/instrument-sans` 5.3.0 | 400–700 variable |
| Display, marketing, report covers | Instrument Serif | `@fontsource/instrument-serif` 5.3.0 | 400 |
| Identifiers, serials, case numbers, request IDs | IBM Plex Mono | `@fontsource/ibm-plex-mono` 5.3.0 | 400, 500 |

Why this pairing: Instrument Sans has open apertures and a slightly condensed rhythm that holds up at 13px in dense tables. Instrument Serif appears only at 30px and above, where it gives the product a point of view without turning operational screens editorial. IBM Plex Mono distinguishes machine identifiers from human text, which matters when a serial number and a case number sit in the same row.

All three are OFL, self-hostable, and published on npm under `@fontsource`. They are not installed yet; FRONTIER adds them to `apps/web/package.json`. Until then the fallback stacks in `tokens.json` keep the layout stable.

Loading rules:

```ts
import '@fontsource-variable/instrument-sans';        // 400-700 variable
import '@fontsource/instrument-serif/400.css';
import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/ibm-plex-mono/500.css';
```

- `font-display: swap` is Fontsource's default. Preload only the sans regular and semibold Latin subsets used above the fold.
- Set `size-adjust` fallbacks for the sans to avoid layout shift: `@font-face { font-family: "Instrument Sans Fallback"; src: local("Arial"); size-adjust: 103%; ascent-override: 92%; }` and use it as the first fallback.
- Never load a fourth family. Never use the serif in a table, form, button, or status.

### 4.2 Scale

Sizes are UI px, not `rem` multiples of a 16px copy scale. Line heights are fixed so table rows and panels do not jump.

| Token | Size / line | Weight | Tracking | Use |
|---|---|---|---|---|
| `micro` | 11 / 16 | 600 | +0.06em | Rail section labels, table group headers, overline. Uppercase. |
| `caption` | 12 / 16 | 400 | 0 | Timestamps, helper text, counters, chart axes |
| `body-sm` | 13 / 20 | 400 | 0 | Table cells, dense lists, secondary metadata |
| `body` | 14 / 20 | 400 | 0 | Default UI and form text |
| `body-lg` | 16 / 24 | 400 | 0 | Portal prose, knowledge articles |
| `title-sm` | 16 / 24 | 600 | −0.01em | Panel titles, compact dialog titles |
| `title` | 20 / 28 | 600 | −0.015em | Page titles in portal and console |
| `title-lg` | 24 / 32 | 600 | −0.02em | Record titles, high-stakes dialog titles |
| `display-sm` | 30 / 38 | 600 | −0.02em | Report cover, portal section statement |
| `display` | 38 / 46 | 400 serif | −0.02em | Auth and marketing headlines |
| `display-lg` | 48 / 54 | 400 serif | −0.025em | Landing hero only |

Mobile scaling: `display-lg` becomes 32/38 below 768px; `display` becomes 28/34; `display-sm` becomes 26/32; `title-lg` stays 24/32; everything at `title` and below keeps its size.

### 4.3 Rules

- Maximum reading width is `--ac-layout-reading-max` (68ch) for prose. Tables and dashboards fill their container.
- Left-align text. Never justify. Never centre more than two lines; centre only empty-state and auth copy.
- Use `font-variant-numeric: tabular-nums` on money, quantities, dates, durations, SLA counters, and every table column that holds a number.
- Money: `฿12,450.00` with the organization's currency symbol, right-aligned in tables. Never abbreviate to "12.4k" in a detail view; abbreviate only on chart axes.
- Dates in lists: relative with an absolute `title` and `datetime` (`2 hours ago`). Dates in detail: `14 Sep 2026, 14:30 GMT+7`. Always render in the organization timezone.
- Case, work-order, serial, SKU, and request IDs use `--ac-font-mono` at the same size as body text, `text.secondary`.
- Uppercase is reserved for `micro` labels. Never uppercase a sentence, a button, or a status pill.
- Truncate with ellipsis only in table cells and card lists, always with a `title` or an expandable detail. Never truncate an error message.

---

## 5. Space and layout

### 5.1 Spacing scale

Base unit 4px. Only these values are allowed; no arbitrary `13px` padding.

| Token | Value | Typical use |
|---|---|---|
| `2xs` | 2px | Selected-row rule, badge dot gap |
| `xs` | 4px | Icon and label in a tight badge |
| `sm` | 8px | Icon-to-text, button icon gap, inline groups |
| `md` | 12px | Table cell horizontal padding, input padding, form row gap |
| `lg` | 16px | Card padding, field vertical rhythm, list item padding |
| `xl` | 20px | Panel padding |
| `2xl` | 24px | Page gutter, section gap, dialog padding |
| `3xl` | 32px | Between major page sections |
| `4xl` | 40px | Page top padding, empty-state block |
| `5xl` | 48px | Marketing section gap |
| `6xl` | 64px | Landing section gap |
| `7xl` | 80px | Hero vertical padding |

### 5.2 Shells

**Ops console** (desktop-first, 1280px baseline)

```
┌────────────┬───────────────────────────────────────────────┐
│ rail 248   │ topbar 56: breadcrumb · search · org · user   │
│ (64 <1280) ├───────────────────────────────────────────────┤
│ nav groups │ page header 64: title · meta · primary action │
│            │───────────────────────────────────────────────│
│            │ content, 24px gutter, max 1600                │
│            │                                               │
└────────────┴───────────────────────────────────────────────┘
```

- Rail is fixed and scrolls independently. It collapses to 64px icons below 1280px and on user choice; the collapsed state persists.
- Topbar is sticky, 56px, `bg.surface`, 1px bottom border.
- Page header holds the title, one line of meta (record counts, last update), and at most one primary action plus secondary actions in an overflow menu.
- Content uses a 12-column grid, 24px gutter. Detail screens use `minmax(0, 1fr) 340px`: main record plus an inspector rail for coverage, SLA, owner, and history.
- No max-width centring below 1600px; operational screens use the available width. Forms inside panels cap at 640px.

**Customer portal**

Centred 1120px container, 24px gutter, top navigation 64px with product name, primary destinations, and the account menu. Page padding 40px top on desktop, 24px on mobile. Cards are only used for products, appointments, and reports; never to wrap a single statistic.

**Technician workspace**

Single column, max 640px, top app bar 52px, bottom tab bar 64px including safe-area inset. Content padding 16px. Primary actions are full-width 44px buttons pinned above the tab bar. Everything is reachable with the thumb.

**Auth**

Split at ≥1024px: form panel 480px on the left, brand panel on the right showing the mark, one sentence, and a service-record detail. Below 1024px the brand panel collapses to a 56px header with the lockup and the form fills the width.

### 5.3 Breakpoints

| Name | Range | Behaviour |
|---|---|---|
| `xs` | 0–479 | Single column, 16px gutter, bottom nav for portal and tech |
| `sm` | 480–767 | Single column, 20px gutter |
| `md` | 768–1023 | Two-column forms, tables scroll horizontally, rail hidden behind a menu |
| `lg` | 1024–1279 | Ops rail at 64px icons, 24px gutter |
| `xl` | 1280–1599 | Full 248px rail, inspector rails appear |
| `2xl` | ≥1600 | Content max 1600, wider table columns |

### 5.4 Density

| Mode | Row height | Cell padding | Use |
|---|---|---|---|
| Comfortable (default) | 40px | 12px horizontal, 10px vertical | All staff screens |
| Compact | 32px | 10px horizontal, 6px vertical | User toggle on inbox, cases, inventory, audit |
| Touch | 48px minimum row | 16px horizontal | Technician workspace and any `pointer: coarse` device |

Density is a per-user preference (localStorage + `users.settings` when implemented), applied with `[data-density="compact"]`. It changes row height, cell padding, and control height (28/36), never font size below 12px.

---

## 6. Shape, border, elevation

### 6.1 Radius

| Token | Value | Use |
|---|---|---|
| `none` | 0 | Drawer edges, full-bleed banners, table outer edge when flush |
| `xs` | 2 | Selected-row rule, skeleton lines |
| `sm` | 4 | Buttons, inputs, selects, badges, tabs segmented container |
| `md` | 6 | Cards, tables, popovers, panels |
| `lg` | 8 | Dialogs only |
| `pill` | 999 | Avatars and count bubbles only; status pills use `sm` |

If a container is taller than 240px, its radius is 6px or less. This is the rule that keeps the product from looking like a tile dashboard.

### 6.2 Borders

- 1px `border.subtle` for row rules and section dividers.
- 1px `border.default` for card and table outlines.
- 1px `border.control` for interactive boundaries; this is the token with a 3:1 requirement.
- 2px only for focus rings, the selected-row leading rule, and the active tab underline.
- Never use a border and a shadow on the same edge to fake depth.

### 6.3 Elevation

| Token | Value | Use |
|---|---|---|
| `none` | none | Tables, cards, page sections, inline panels |
| `xs` | `0 1px 2px rgba(19,21,22,.06)` | Sticky table header when it detaches, segmented active thumb |
| `sm` | `0 1px 3px rgba(19,21,22,.08), 0 1px 2px rgba(19,21,22,.04)` | Dropdown, popover, bulk-action bar |
| `md` | `0 4px 12px rgba(19,21,22,.10), 0 1px 3px rgba(19,21,22,.06)` | Toast, floating filter panel |
| `lg` | `0 16px 40px rgba(19,21,22,.16), 0 2px 8px rgba(19,21,22,.06)` | Dialog, drawer |

In dark theme, shadows carry less information. Floating surfaces also get a 1px `--ac-border-default` outline. Never add a coloured glow.

---

## 7. Iconography

- **Set:** Lucide, consumed as `lucide-vue-next`, tree-shaken per icon.
- **Stroke:** 1.5px at 16px and 20px; 1.75px at 24px. Never mix filled and outline icons in one view.
- **Sizes:** 16px inside inputs, table cells, buttons and badges; 20px in navigation and section headers; 24px only for the rail's top-level items and empty-state illustrations. Icons scale with their text line height, optically centred.
- **Colour:** inherits `currentColor`. Status icons use the status `fg` token. Ember icons are allowed only inside an ember action.
- **Labels:** icon-only buttons need an `aria-label` and a tooltip with the same words. Icons beside text are `aria-hidden="true"`.
- **Metaphor:** use one icon per concept across the product. Case = `life-buoy` is banned; use `clipboard-list`. Work order = `wrench`. Dispatch = `calendar-clock`. Inventory = `package`. Warranty = `shield-check`. Reports = `chart-column`. Never introduce a second icon for the same noun.
- **No emoji.** No Unicode symbols as icons, except the text arrows `↑ ↓` in sort headers, which are decorative duplicates of `aria-sort`.

---

## 8. Motion

Motion does three jobs: orient (where did this come from), confirm (did my action land), and explain (what changed). Anything else is noise.

| Pattern | Duration | Easing | Notes |
|---|---|---|---|
| Hover, colour, focus | 90ms | standard | Colour and background only; no movement |
| Press | 90ms | standard | 1px translate on press, back on release; no scale on primary buttons |
| Tooltip | 120ms in, 80ms out | standard | 300ms delay before show |
| Menu, popover | 180ms in, 120ms out | standard / exit | Fade plus 4px translate from the trigger edge |
| Tab underline | 120ms | standard | Colour and width only; no sliding pill |
| Dialog | 240ms in, 120ms out | standard / exit | Scrim fades 180ms; panel 0.98→1 scale plus fade |
| Drawer | 320ms in, 180ms out | standard / exit | TranslateX from the edge; scrim 180ms |
| Toast | 180ms in, 120ms out | standard / exit | 8px rise plus fade |
| Row update flash | 600ms | standard | Tint fades from `accent.tint` to transparent |
| Skeleton | 1600ms loop | ease-in-out | Opacity 0.55→1; no gradient sweep |
| Spinner | 700ms linear | linear | Appears only after 300ms of waiting |

Rules:

- Enter with movement, exit with fade only. Exits that slide feel slow after the tenth repetition.
- Animate `transform` and `opacity` only. Never animate height, width, top, or left; use grid-template-rows for disclosure.
- No bounce, overshoot, spring, or parallax.
- `@media (prefers-reduced-motion: reduce)`: all durations become 1ms, transforms are removed, skeleton pulse is disabled, spinner becomes a static ring with the text "Loading" in `role="status"`.
- Never animate a table's content in on page change. The skeleton swaps to rows in place.
- Loading indicators appear after 300ms to avoid a flash on fast responses; below that, the UI simply updates.

---

## 9. Data display

- **One question per chart.** A chart answers a single question in its title ("SLA attainment, last 30 days"), and the axis states the unit.
- **Two series maximum per line or bar chart** unless the legend is part of the analysis. Use series 1 (ember) for the subject and series 2 (slate) for the comparison; everything else is neutral.
- **No 3D, no pie charts above four slices, no gradient fills, no drop shadows on marks.** A single 6–8% flat area fill under a line is allowed.
- **Direct labels beat legends** when there are two series. Legends sit above the plot, 12px, with a 8px swatch.
- **Gridlines** are horizontal only, 1px `--ac-chart-grid`, behind the marks. No vertical grid unless it is a scatter.
- **Axis labels** 12px `--ac-chart-axis`, no rotated labels; abbreviate thousands with an explicit unit.
- **Every chart ships a table view** toggle for screen readers and precision.
- **Empty and partial data** are labelled ("No completed work orders in this range"), never rendered as a flat zero line.
- **Sparklines** in tables are 60×16, one series, no axes, with the current value adjacent as text.

---

## 10. Components

Every component below is a spec, not a suggestion. Sizes are in px at the default density; compact density reduces heights by 4–8px as noted.

### 10.1 Button

**Anatomy:** optional leading icon (16px), label, optional trailing icon, optional spinner.

**Variants**

| Variant | Fill | Text | Border | Use |
|---|---|---|---|---|
| Primary | `--ac-accent` | `--ac-text-on-accent` | none | One per view; the main action |
| Secondary | `--ac-bg-surface` | `--ac-text-primary` | 1px `--ac-border-control` | Supporting actions, cancel |
| Ghost | transparent | `--ac-text-secondary` | none | Toolbar and row actions |
| Danger | `--ac-status-danger-solid` | `--ac-status-danger-on-solid` | none | Irreversible action inside a confirm dialog |
| Link | transparent | `--ac-text-link` | none | Inline navigation inside prose |

**Sizes**

| Size | Height | Padding X | Font | Radius |
|---|---|---|---|---|
| `sm` | 28 | 10 | 13/20, 500 | 4 |
| `md` (default) | 36 | 14 | 14/20, 500 | 4 |
| `lg` | 44 | 18 | 14/20, 500 | 4 |

Icon-only: square at the same height (28/36/44), icon 16/16/20. Full-width: `width: 100%`, used in auth, portal forms, and technician actions.

**States**

| State | Change |
|---|---|
| Hover | Primary `--ac-accent-hover`; secondary `--ac-bg-hover` and `--ac-border-strong`; ghost `--ac-bg-hover` |
| Pressed | Primary `--ac-accent-pressed`; 1px translateY |
| Focus-visible | 2px `--ac-focus-ring`, 2px offset, radius follows the button |
| Disabled | Primary becomes `--ac-bg-disabled` with `--ac-text-muted`; secondary/ghost keep shape but drop to muted text; `cursor: not-allowed`; no hover |
| Loading | Spinner 16px replaces the leading icon; label stays; width is locked; `aria-busy="true"`; repeated clicks ignored |

Rules: one primary button per view or dialog footer. Destructive actions never sit next to the primary without a gap group. "Cancel" is secondary and always left of the primary on desktop footers. Never use a button for navigation that changes the URL; use a link.

### 10.2 Input, textarea, field

**Input:** height 36 (sm 28, lg 44), padding 0 12, radius 4, `bg.surface`, 1px `border.control`, text 14/20, placeholder `text.muted` at 5.05:1 (not a label).

Slots: leading icon or prefix (currency, unit) 16px muted with 8px gap; trailing icon, clear button, or unit. Prefix and suffix must not reduce the hit area below 32px.

| State | Border | Background | Notes |
|---|---|---|---|
| Default | `border.control` | `surface` | |
| Hover | `border.strong` | `surface` | 90ms |
| Focus | `accent` border + 2px `focus.ring` ring outside | `surface` | Ring drawn with `box-shadow` so nothing shifts |
| Invalid | `status.danger.fg` | `surface` | Icon + message below; never colour alone |
| Disabled | `border.subtle` | `bg.disabled` | Text `text.muted`; value stays readable |
| Read-only | `border.subtle` | `bg.sunken` | Selectable, not editable |
| Autofilled | keep token colours | — | Override the browser's yellow autofill background |

**Textarea:** min-height 88px, same padding, vertical resize only, 14/20, character counter at 12/16 muted when a limit exists.

**Field wrapper** (every input, select, textarea):

```
Label (13/20, 500, text.secondary)  Optional marker (12, muted)
[ control ]
Helper (12/16, text.muted)  or  Error (12/16, danger, icon)
```

- Label is always visible and bound with `for`/`id`. Placeholder is an example, never the label.
- Required fields are marked in text ("Required") in the label row, plus the `required` attribute. An asterisk alone is not enough.
- Error replaces helper text, not both; it is announced with `role="alert"` and linked by `aria-describedby`; the control gets `aria-invalid="true"`.
- Validate on blur and on submit; never on every keystroke. Keep the value on error.
- Group related fields with 16px gap; group sections with 32px and a `title-sm` heading.
- Inputs inside a form are 100% width up to 640px. Two-column form rows collapse below 768px.

### 10.3 Select

Two implementations, one appearance.

| Case | Component |
|---|---|
| 2–7 static options | Native `<select>` with a 16px chevron; height 36; padding right 32 |
| More than 7 options, async search, or multi-select | Combobox: text input plus listbox |

Combobox behaviour:

- List opens on click, ArrowDown, or typing; max height 320px, scrollable; option height 36; 12px horizontal padding.
- Selected option shows a 16px check and `accent.tint` background; the active option uses `bg.hover`.
- Keyboard: Up/Down move, Enter selects, Esc closes and restores the previous value, Home/End jump, type-ahead filters.
- `role="combobox"`, `aria-expanded`, `aria-controls`, `aria-activedescendant`; the list is `role="listbox"` with `role="option"` and `aria-selected`.
- Empty result: "No matches" plus "Clear search"; never a blank panel.
- Multi-select renders removable chips inside the field, 4px gap, 20px height, radius 4, max 3 rows before the field grows.
- A loading state shows 3 skeleton options, not a spinner in the field.

Never use a select for a boolean (use a switch or checkbox), and never hide the current value behind a placeholder.

### 10.4 Checkbox, radio, switch

Supporting controls for selection and settings.

- Checkbox 16×16, radius 2, 1px `border.control`; checked fills `accent` with a white check; indeterminate shows a 2px dash. Label 14/20 with 8px gap; the entire label is clickable.
- Radio 16×16 circle, 1px `border.control`, selected dot 6px `accent`. Use radios for 2–4 mutually exclusive options; use a select above that.
- Switch 32×18 track, 14px thumb; on = `accent`, off = `border.strong`. Only for settings that apply immediately; otherwise use a checkbox with a Save action.
- All three use a 24×24 minimum target (44×44 on touch) via padding, not by enlarging the visual.
- Group with `<fieldset>` and `<legend>`; error text sits under the group.

### 10.5 Table

The most important component in the product.

**Structure**

```
Table toolbar: title + count (left) · search, filters, density, export (right)   height 52
┌──────────────────────────────────────────────────────────────────────────────┐
│ ☐  Case        Subject                    Status        Priority   Due       │  header 36
├──────────────────────────────────────────────────────────────────────────────┤
│ ☐  CS-1042     AC not cooling             [In progress] High       2h 10m    │  row 40
└──────────────────────────────────────────────────────────────────────────────┘
Footer: 1–25 of 120 · rows per page · pagination                              height 56
```

- Container: `bg.surface`, 1px `border.default`, radius 6, no shadow. Table fills the container; the header row is sticky within the scroll area.
- Header: 36px, 12/16 weight 500 `text.secondary`, sentence case (uppercase only for grouped column bands), bottom border `border.subtle`, background `surface`. Sortable headers are buttons with a 12px arrow; the active sort shows `aria-sort`.
- Rows: 40px comfortable, 32px compact, 48px on touch. 13/20 text; 12px horizontal cell padding; first cell 16px left inset.
- Columns: identifier (mono), subject (truncate with title), status pill, priority, owner avatar + name, due (mono tabular), updated (relative). Never more than eight columns without horizontal scroll.
- Alignment: text left, numbers, money, durations, and dates right, actions right. All numeric cells use tabular numerals.
- Hover: `bg.hover`. Selected: `bg.selected` plus a 2px `accent` rule on the leading edge; selection survives pagination within a session and shows a count in the toolbar.
- Row action: kebab menu on hover and on focus-within; the trigger is always in the tab order, 28×28, `aria-label="Row actions for CS-1042"`.
- Sticky: header always; first column on horizontal scroll at `md` and below.
- No zebra striping. No vertical grid lines. No card-per-row on desktop.
- Bulk bar: replaces the toolbar when rows are selected; `bg.raised`, `shadow.sm`, shows "3 selected", actions, and "Clear". Destructive bulk actions open a confirm dialog naming the count.

**States**

| State | Rendering |
|---|---|
| Loading | 8 skeleton rows at the final row height, header stays interactive but sorting is disabled; shown after 150ms |
| Empty (first use) | In-body empty state, 240px min height, title, one sentence, primary CTA |
| Empty (filtered) | "No cases match these filters" + "Clear filters"; the filter bar stays visible |
| Error | In-body error state with retry, request ID in mono, no stale rows |
| Partial | Rows render; a top banner says "Showing cached data from 14:02" with Retry |

**Pagination:** 56px footer, "1–25 of 120", page-size select (10/25/50/100), previous/next with labels, and a windowed page list. Changing page size or sort resets to page 1. Filters live in the URL.

**Accessibility:** real `<table>` with `<caption class="sr-only">`, `<th scope="col">`, `aria-sort` on the sorted column, checkbox labels including the row identifier, and a focusable scroll container (`tabindex="0"`, `role="region"`, `aria-label`). Row click never replaces a real link: the identifier is a link, and the row click is a convenience.

### 10.6 Badge and status pill

| Element | Height | Padding | Radius | Type |
|---|---|---|---|---|
| Status pill | 22 | 0 8 | 4 | 12/16, 500, dot 6px |
| Count badge | 18 | 0 6 | 4 | 11/16, 600, tabular |
| Priority label | 20 | 0 | — | 12/16, 500 + bars glyph |
| Tag | 20 | 0 6 | 2 | 11/16, 600, uppercase micro |

- Status pill: `bg` = status `bg`, border 1px status `border`, text and dot status `fg`. Never a filled saturated pill; the tint keeps tables calm.
- Count badge: `bg.sunken` with `text.secondary`, or status tint when the count itself is a warning (breached SLA). Counts above 99 render "99+".
- Priority uses text plus a glyph (1/2/3 bars) and tone from §3.5. Urgent adds a filled triangle icon.
- SLA chip: text only ("Due in 2h 10m", "Breached 1h 05m") with tone; it turns warning at 20% of the remaining window and danger at 0. Never animate a pulsing dot.
- Every pill carries its label in the DOM. Colour is redundant.

### 10.7 Tabs

**Underline tabs** (page-level views): height 40, 13/20 500, 8px horizontal padding between items and 16px between groups, `text.secondary`; active `text.primary` with a 2px `accent` bottom rule inset to the label width; hover `bg.hover`; count in 11/16 tabular `text.muted`. The tab list scrolls horizontally with edge fades; it never wraps.

**Segmented control** (view mode, density, board/list): container `bg.sunken`, radius 4, 2px padding, 32px height; active segment `bg.surface`, `shadow.xs`, `text.primary`; inactive `text.secondary`. Max four segments.

Behaviour: `role="tablist"`, arrow keys move focus, Home/End jump, activation follows focus for underline tabs (fast switching) and requires Enter for segmented (avoids accidental view changes). Panels are `role="tabpanel"` with `aria-labelledby`. The URL carries the active tab when the tab changes content meaningfully.

### 10.8 Dialog

Use for a decision or a short form that must be completed before continuing. Widths: 400 (confirm), 520 (form), 720 (multi-column form), 920 (record preview). Padding 24, radius 8, `bg.raised`, `shadow.lg`, scrim `bg.scrim`.

```
Title 20/28 600                 × 32×32
Description 14/20 secondary, max 2 lines
[ body: form, list, or consequence summary ]
──────────────────────────────────────────
[Cancel secondary]                 [Primary]
```

- Footer is right-aligned, 8px gap, 64px tall including 16px padding; the primary is last.
- Entering: scrim 180ms fade, panel 240ms fade + 0.98→1 scale. Exiting: 120ms fade.
- Focus moves to the first field, or to Cancel for destructive confirms; focus is trapped; Esc closes unless a request is in flight; return focus to the trigger.
- Scrim click closes only when the dialog has no unsaved input. A dirty form asks "Discard changes?".
- Destructive variant: danger icon, title naming the object, body listing the consequence and what cannot be undone, primary `danger`, and for organisation-level actions a typed confirmation of the object name.
- Never stack dialogs. A dialog may open a drawer, not another dialog.
- `role="dialog"`, `aria-modal="true"`, `aria-labelledby`, `aria-describedby`, and `aria-busy` while submitting. Buttons show loading and the dialog stays open on error, with the error at the top of the body.

### 10.9 Drawer

Right-side panel for inspecting or editing a record without losing the list behind it. Widths 360 (read), 440 (form), 560 (wide form, ≥1440px only). Height 100dvh, radius 0, `bg.raised`, 1px left `border.default`, `shadow.lg`.

- Header 56 fixed: title 16/24 600, subtitle 12/16 muted, close 32×32.
- Body scrolls, 24px padding; sections separated by 1px `border.subtle` and 24px space.
- Footer 64 fixed: secondary left, primary right; a destructive action sits left in danger text and is separated by a 16px gap.
- Slide in 320ms, out 180ms; scrim fades. Esc closes; focus trap and return focus as in dialog.
- On mobile it becomes full-screen (`width: 100%`) with a back arrow instead of an X.
- One drawer at a time. Deep links use the record's page, not the drawer.

### 10.10 Toast

Bottom-right on desktop (24px inset), bottom-centre above the tab bar on mobile, max width 360.

```
┌ 3px status rule ──────────────────────┐
│ icon  Title 13/20 600            ×    │
│       Body 12/16 muted, max 2 lines   │
│       [Action link]                   │
└───────────────────────────────────────┘
```

- `bg.raised`, 1px `border.default`, radius 6, `shadow.md`, 16px padding, 8px stack gap, max 3 visible.
- Tones: success, info, warning, danger. The 3px left rule and icon carry the tone; the body stays neutral.
- Auto-dismiss: success 4s, info 5s, warning 6s, danger never (requires dismissal). Hover and focus pause the timer; the remaining time resumes on leave.
- One action maximum ("View case", "Undo"). Undo is offered for reversible bulk actions within 8s.
- Never use a toast for form validation, and never for an error the user must act on inside the current view; use inline or page error states.
- Announced via `role="status"` for success/info and `role="alert"` for warning/danger. Toast text is also reachable in the notification centre when it reports completed background work.

### 10.11 Skeleton

- Shapes mirror the final layout: text line 12px high, radius 2, widths 100/80/60%; circle for avatars; 32px rect for thumbnails.
- Fill `bg.sunken`, no gradient sweep; opacity pulses 0.55→1 over 1600ms.
- Show after 150ms of loading; if data arrives first, never show.
- One skeleton block per final block, not a generic spinner page. Tables use 8 rows; detail pages mirror the header, two columns, and aside.
- Reduced motion: static fill, no pulse.
- Never put a skeleton where the content height is unknown and will cause a shift; reserve the expected height.

### 10.12 Empty state

**Anatomy:** 20px icon in `text.muted`, title 16/24 600, one sentence 13/20 muted (max 52ch), one primary action, optional secondary link. Centred in its container with 40px vertical padding; left-aligned inside panels narrower than 480px.

| Variant | Title example | Copy | Action |
|---|---|---|---|
| First use | No cases yet | "Cases you create or receive from the portal will appear here." | Create case |
| Filtered | No cases match these filters | "Try a wider date range or clear the status filter." | Clear filters |
| Permission | You do not have access to inventory | "Ask an organisation admin for the inventory read permission." | — |
| Offline | You are offline | "Showing the last synced jobs. Changes will queue and send when the connection returns." | Retry |
| AI unavailable | Assistant is not configured | "Ask an admin to add a provider. The rest of Aftercare works without it." | — |

Empty states never use illustrations of people, never say "Awesome!", and never hide the filter bar that caused the emptiness.

### 10.13 Error state

Three levels:

| Level | Placement | Content |
|---|---|---|
| Field | Under the control | Specific message, 12/16 danger, icon, `aria-describedby` |
| Section | Replaces the panel body | Icon 20, title, one sentence, request ID in mono 12, Retry button |
| Page | Full content area | Same as section plus "Back to dashboard" link; keeps the shell and navigation usable |

Copy pattern: what failed, what it affects, what to do. Example: "We could not load this case. The record is unchanged. Retry, or copy the request ID if it keeps failing." Request ID is selectable and copyable, not a tooltip.

- Network failure keeps the last good data visible with a top banner ("Showing cached data from 14:02") and a Retry.
- 403 is a permission state, not an error: explain which permission is missing and who can grant it.
- 404 on a tenant-owned record says "This record is not available" and never reveals that it exists in another organisation.
- 429 shows "Too many attempts. Try again in 30 seconds." with a live countdown.
- Never show a raw stack trace, SQL, or provider message.

### 10.14 Tooltip, pagination, avatar

**Tooltip:** 12/16, `bg.rail` in light and `bg.raised` in dark with border, 6px 8px padding, radius 4, max 240px, 300ms delay, 120ms fade, no interactive content, `role="tooltip"` linked by `aria-describedby`. Never the only place an essential label exists.

**Pagination:** see table footer. Standalone pagination uses 32×32 buttons, 4px radius, current page `bg.selected` with `text.primary` and `aria-current="page"`.

**Avatar:** 24/32/40px circle, initials 11/12/14 600 on `bg.sunken` with `text.secondary`, or a photo. Always paired with a name in tables; initials alone need an accessible name.

---

## 11. Accessibility

Target: WCAG 2.2 AA, verified per screen before review.

### 11.1 Contrast and colour

- Text meets 4.5:1; large text and UI boundaries meet 3:1. §3.6 is the checked record.
- Status is never colour-only: dot plus label, icon plus text, pattern plus number.
- Focus is never indicated by colour alone: 2px ring plus offset.
- Charts remain readable in grayscale; series also differ by marker or direct label.

### 11.2 Focus and keyboard

- Every interactive element is reachable by Tab in visual order. Skip link is the first focusable element on every page ("Skip to content").
- Visible focus: 2px `--ac-focus-ring` with 2px offset. Inside the rail use `--ac-focus-rail`.
- Focus is never removed (`outline: none` without a replacement is a defect) and never obscured by sticky headers; scroll padding accounts for the 56px topbar.
- Esc closes menus, dialogs, drawers, and clears search. Enter submits forms and activates the focused control. Space toggles checkboxes and buttons.
- Tabs: Left/Right and Home/End. Menus: Up/Down, Home/End, Esc, type-ahead. Combobox: see §10.3.
- Dialogs and drawers trap focus and return it to the trigger. No keyboard trap anywhere else.
- No drag-only interaction. Photo and checklist reordering also has "Move up"/"Move down" buttons.

### 11.3 Forms

- Every control has a visible, programmatic label. Placeholders are examples.
- Errors are announced, linked with `aria-describedby`, and described in text. The error summary at the top of a long form links to the first invalid field.
- Required fields state "Required" in text and use the `required` attribute.
- Autocomplete tokens are set on identity and address fields (`given-name`, `family-name`, `tel`, `email`, `street-address`, `postal-code`).
- Session expiry warns before logout and preserves the form draft; a 401 redirect returns the user to the same screen after login when safe.
- No CAPTCHA in the product's own auth (rate limits handle abuse).

### 11.4 Tables, dialogs, and live regions

- Tables use real table semantics: caption, header scope, `aria-sort`, row headers where a row is a record.
- Sort and filter changes announce the new result count in a polite live region: "25 cases, sorted by due date".
- Toasts and background job results use `role="status"` or `role="alert"` as specified; they never steal focus.
- Dialogs set `aria-modal`, label and describe themselves, and move focus inside on open.
- Loading regions use `aria-busy` and a text status; spinners have an accessible name.

### 11.5 Target size, zoom, motion

- Minimum target 24×24 (WCAG 2.2 AA); 44×44 on coarse pointers and in the technician workspace.
- Layout reflows at 320px width and 400% zoom without horizontal scrolling, except data tables, which scroll inside a labelled region.
- Text spacing overrides (1.5 line height, 0.12em letter spacing, 0.16em word spacing) must not clip content; avoid fixed heights on text containers.
- `prefers-reduced-motion` is honoured everywhere, including skeleton pulse, drawer slide, and row flash.
- No content flashes more than three times per second.

### 11.6 Content and language

- `<html lang>` matches the UI language; Thai content inside an English UI is wrapped with `lang="th"`.
- Link text is meaningful out of context ("View case CS-1042", not "click here").
- Error and empty copy is written, not generated from an exception message.
- The page title is `Screen — Aftercare` and updates on navigation.
- Document titles, headings, and landmarks (`header`, `nav`, `main`, `aside`) follow one `<h1>` per page.

---

## 12. Implementation notes

### 12.1 CSS variables

`apps/web/assets/css/tokens.css` is generated from `tokens.json`: one block for `:root` (light) and one for `[data-theme="dark"]`, each listing every `cssVar` with its value. Example shape, not the full file:

```css
:root {
  color-scheme: light;
  --ac-bg-canvas: #FAF9F6;
  --ac-bg-surface: #FFFFFF;
  --ac-text-primary: #1B1E1F;
  --ac-text-secondary: #4F5556;
  --ac-border-control: #8A9294;
  --ac-accent: #B84C22;
  --ac-accent-hover: #A8431C;
  --ac-focus-ring: #1B1E1F;
  --ac-space-sm: 8px;
  --ac-radius-md: 6px;
  --ac-font-sans: "Instrument Sans", ui-sans-serif, system-ui, sans-serif;
  --ac-font-size-body: 14px;
  --ac-line-body: 20px;
  --ac-shadow-sm: 0 1px 3px rgba(19, 21, 22, 0.08), 0 1px 2px rgba(19, 21, 22, 0.04);
}

[data-theme="dark"] {
  color-scheme: dark;
  --ac-bg-canvas: #0F1214;
  --ac-bg-surface: #171B1D;
  --ac-text-primary: #ECEEED;
  --ac-focus-ring: #ECEEED;
  /* ...every token, no omissions */
}
```

Theme resolution: `data-theme="light" | "dark"` on `<html>`. On first load, read the saved preference; if none, use `prefers-color-scheme`. Do not ship a half-themed dark mode: both themes ship in the same release.

### 12.2 Tailwind 4 mapping

```css
@import "tailwindcss";
@import "./tokens.css";

@theme {
  --color-canvas: var(--ac-bg-canvas);
  --color-surface: var(--ac-bg-surface);
  --color-sunken: var(--ac-bg-sunken);
  --color-ink: var(--ac-text-primary);
  --color-muted: var(--ac-text-secondary);
  --color-accent: var(--ac-accent);
  --color-accent-hover: var(--ac-accent-hover);
  --color-line: var(--ac-border-subtle);
  --color-line-strong: var(--ac-border-control);
  --radius-sm: var(--ac-radius-sm);
  --radius-md: var(--ac-radius-md);
  --font-sans: var(--ac-font-sans);
  --font-display: var(--ac-font-display);
  --font-mono: var(--ac-font-mono);
}
```

Use the mapped utilities (`bg-surface`, `text-ink`, `border-line`) in components. Raw hex is allowed only inside `tokens.css`. A component that needs a token not in the mapping uses `var(--ac-…)` directly rather than adding a one-off colour.

### 12.3 File layout

```
app/assets/css/tokens.css        generated token variables
app/assets/css/base.css          reset, focus, sr-only, typography defaults
app/components/ui/               Button, Input, Field, Select, Checkbox, Table, Pagination,
                                 Badge, StatusPill, Tabs, Dialog, Drawer, Toast, Skeleton,
                                 EmptyState, ErrorState, Tooltip, Avatar
app/components/domain/           CaseStatus, SlaChip, WarrantyBadge, StockLevel, PriorityMark
app/layouts/                     default (portal), console, tech, auth
```

Component API rules: variant and size are props with the exact names in this document; no boolean soup (`primary`, `outline`, `text` all as booleans); one `tone` prop for status components, typed against the shared enums; no component reads the route.

### 12.4 Definition of done for a component

1. All states in its spec exist in the component and in Storybook or a `/design` preview route.
2. Keyboard and screen-reader behaviour verified.
3. Both themes verified; no raw hex.
4. Loading, empty, and error variants verified where applicable.
5. Contrast checked for any new colour pairing and recorded in this document.

---

## 13. Governance

- Owner: PIXEL. Consumers: FRONTIER (web), MOBILE (service worker surfaces), NEXUS (report PDF styling).
- `tokens.json` is the source of truth. Renaming or removing a token requires a version bump and a migration note in this file.
- Any new colour, size, radius, or shadow value must be added to `tokens.json` with a `cssVar`, a light and dark value, and a use note, then checked against both themes.
- Contrast checks are re-run whenever a colour changes; the table in §3.6 is regenerated, not edited by hand.
- Components may not add local colour values. A one-off value in a component is a design defect, not a shortcut.
- Breaking changes: bump the minor version, list the changed tokens, and update FRONTIER in the same task.

---

## 14. Verification

- `tokens.json` parses as JSON; 164 tokens; 164 unique `cssVar` names; 0 duplicates; 0 malformed colour values.
- Contrast: 34 pairs across light and dark, 68 checks, 0 failures, computed from the file values (WCAG 2.x relative luminance).
- Fonts: `@fontsource-variable/instrument-sans`, `@fontsource/instrument-serif` and `@fontsource/ibm-plex-mono` confirmed at 5.3.0 on the npm registry on 2026-11-30. They are not yet installed in `apps/web`.
- Icons: `lucide-vue-next` confirmed on the registry; not yet installed.
- Not checked: rendered screenshots, real device testing, and print rendering of reports. Those belong to FRONTIER's implementation review.
