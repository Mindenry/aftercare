# Design direction v2: the record, made legible

Status: proposal for owner review. Author: PIXEL. Date: 30 November 2026.
Prototype: `docs/design/prototype/index.html` (self-contained, local fonts, demo seed data).
Scope: sign-in, application shell, operations home, case record. Other screens follow the same rules.

## 1. Why the current UI reads as generic

The v1 system is correct on paper and still feels like an admin template. The causes are structural, not cosmetic:

1. **The accent does everything.** Ember marks primary buttons, links, focus rings, tabs, active nav, and half the pills. When everything is emphasised, nothing is, so the next action never stands out.
2. **The record is invisible.** The product sells accountability ("who did what, when"), but the screens show stacks of bordered cards with titles. The chain from report to sign-off exists only in the data.
3. **Type is flat and shouty.** 11 px uppercase labels with wide tracking sit above almost every block, then 12 px muted text under them. That is the default dashboard voice, and uppercase labels read as decoration, not information.
4. **Card soup.** Four KPI cards, then a card for the schedule, a card for cases, a card for throughput. Boxes repeat a border to say "this is a group", which a hairline or a gap already says.
5. **The sign-in page is a poster.** A 50/50 split, an 8 px striped dark panel, a numbered ledger list, and "API online · 24 ms" in the form. The stripes carry no information, and the dev readout undercuts trust in a product sold on records.

## 2. Direction

- **Product.** A warranty and field-service record for mid-size service companies. Staff use it all day; customers visit it when something is wrong.
- **Character.** Exact, unhurried, accountable.
- **World.** A maintenance logbook and a stamped service sheet: warm paper, ink, one red stamp.
- **Moments.** The example record on the sign-in page, and the five stamps at the top of a case.
- **Signature.** The stamp. A 3 px ember rule marks the current step of a record and the active rail item, and nothing else carries that colour except the one next action.

That single rule replaces the current "ember everywhere" behaviour and gives the product a recognisable mark.

## 3. System changes

| Area | v1 | v2 |
|---|---|---|
| Accent | Primary buttons, links, focus, tabs, nav, pills | One filled button per view, the current record step, and a 3 px active-nav rule. Links are ink with an underline. Focus keeps the ink ring. |
| Micro labels | 11 px uppercase, +0.06em, above most blocks | Sentence case, 12/16 muted, or a mono figure. No uppercase except mono IDs and status codes. |
| Page title | 20/28 | 24/32, 600 (`title-lg`). Record titles use 30/38 serif (`display-sm`); the sign-in statement uses 38/46 serif (`display`). |
| Surfaces | Bordered cards inside a card page | One white surface, sections divided by 1 px hairlines. Panels only where content truly floats (dialogs, the record card). |
| Page header | Title, meta, buttons in a row | Date line, title, one meta line, then a 1 px ink rule. Actions sit on the rule, one primary. |
| Navigation | 228 px icon rail, 15 items, all equal | 232 px text rail: group labels, case counts in mono, 3 px ember bar on the active item. No icons. |
| Density | 40 px rows, 62 px list rows | 40 px table rows unchanged; decision rows 84 px because they carry title, reason, and ID. |
| Radius | 4 / 6 | 4 controls, 6 panels, 3 chips. No 8 px cards. |
| Motion | Hover colours, skeleton shimmer | Hover = one surface step; press = 1 px down; skeleton keeps its 1.6 s pulse. No entrance animation on data. |

Token values stay as they are. The change is discipline: `--ac-accent` is used once per screen for the action, not for navigation, links, or status.

## 4. Screen changes

### 4.1 Sign in

- Two zones: a 376 px form column on paper, and a dark field holding one real example record.
- The striped panel is gone. In its place: a white record card with a case number, the customer and product, two state chips, four stamps with times, and the technician and work order. One line under it explains the promise: "Every case carries its own record".
- The form: organisation line, `Sign in` at 38/46 serif, one sentence, 44 px fields with visible labels and "Required" in text, "Forgot password?" in ink not ember, one primary, one secondary, one quiet footer line. "API online" and the CSRF explainer are removed.
- The card is labelled "Example record" so nobody mistakes demo data for theirs.

### 4.2 Operations home

- The four KPI cards are replaced by one **decision list**: five rows, ranked, each with what it is, why it is waiting, the case ID in mono, and the time left. The list ends with "5 of 8 open cases · 3 breached this week".
- The right column holds the day's schedule (time in mono, work order, technician) and four load figures. Numbers align right, tabular.
- The header carries the date, "Operations", one meta line, Export, and New case. The range segmented control moves into Reports, where ranges belong.
- The range control, the throughput card, and the four domain icons are removed.

### 4.3 Case record

- A five-step **record spine** under the title: Reported, Triaged, Visit, Repair, Report. Each step has a time and an actor. Completed steps are ink, the current step is ember with a pale ring, future steps are hollow.
- The title sits beside the state chips, the customer and product line, and one primary next action ("Start visit") with one secondary.
- Activity is a ruled timeline, not a card list. The composer is a single bordered field.
- The inspector is a 320 px column of labelled facts: coverage, response SLA with a thin progress bar, owner, product, visit, files. No duplicate primary at the bottom.

### 4.4 Rules for the remaining screens

- Lists keep the decision-row anatomy: what, why, ID, time. Tables keep 40 px rows and a sticky header.
- Every screen states the record it is about in the first two lines. No screen opens with a metric strip.
- Customer portal uses the same type and rules, with cards only for products, visits, and reports, as the screen spec already says.

## 5. What to delete

- The 8 px striped login panel and its numbered list.
- "API online · 24 ms" and the CSRF/httpOnly explainer on sign-in.
- The four KPI cards and their icons on the dashboard.
- Uppercase micro labels outside mono IDs.
- Ember on links, nav items, tabs, and non-status chips.
- Duplicate primary actions on one screen.

## 6. Implementation plan for FRONTIER

1. `apps/web/app/layouts/auth.vue` and `pages/login.vue`: rebuild to the two-zone layout. Keep the 44 px controls, the skip link, and the `required` semantics that already pass. Delete the brand-stripe panel and the status readout.
2. `components/ui/AppShell.vue`: rail 232 px text-only with counts and the 3 px active rule; topbar 56 px with breadcrumb, search, bell, user. Remove icons from the rail and the accent from nav text.
3. `pages/app/index.vue`: decision list, today, load. Delete the attention strip and the throughput card.
4. Case detail: add the spine component and the 320 px inspector; one primary in the header.
5. `assets/css/base.css`: sentence-case section labels; add `.ac-stamp` (3 px ember rule) and `.ac-spine`. No token changes.
6. Update `DESIGN_SYSTEM.md` §4.2/§10.6 with the chip (24 px) and the decision row, and note the accent rule in §1.4.

## 7. Acceptance checks

- Sign-in: `h1` 38/46 serif; form 376 px; inputs 44 px; exactly one filled ember button in the form column; no "API online"; no repeating-gradient panel; 0 targets under 44 px at 390.
- Shell: rail 232 px; nav text 13/20; active rule 3 px ember; no icons in the rail; page title 24/32 600.
- Case: five steps present with time and actor; title 30/38 serif; inspector 320 px; exactly one primary on the screen.
- Accent count per screen: one filled button, one current step, one active rail rule. Links, chips, and icons carry no ember.
- No uppercase label outside mono IDs; contrast ≥ 4.5:1; 0 px horizontal overflow at 1440, 1024, 390.
- Text on the page names the record (customer, product, case ID), not the module.

## 8. Prototype and limits

- `docs/design/prototype/index.html` renders the three screens at 1440 and 390 with the real fonts and seed-shaped data. It is static HTML with no dependencies, so it can be opened from disk.
- Screenshots: `review/design/v2/*.png` in the PIXEL workspace (`login-1440`, `ops-1440`, `case-1440`, `login-390`, `ops-390`).
- Not covered in this pass: landing page, portal home, tables, dialogs, the technician surface. They should follow the same accent and label rules.
- Data in the prototype is demo data from the Meridian Home Services seed; the record card is labelled as an example.
