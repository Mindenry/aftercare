# Aftercare — Design Direction v3: "Instrument"

Status: proposed, not implemented in `apps/web`.
Owner: PIXEL. Implementer: FRONTIER (web), with NEXUS only if a font or build change is needed.
Supersedes: v2 "the record, made legible" for every screen it covers. v2 files stay as history.
Prototype: `docs/design/v3/index.html` → `http://localhost:3762` (static, no API).

## 1. Why v3

The v2 direction fixed structure but kept a warm, crafty world: cream paper, a serif display face, stamps, and ember everywhere. On screen it still reads as a designed mockup rather than a product someone uses all day. The current complaint is about experience, not features: it should feel quiet, exact, and alive.

v3 changes the world, not the polish:

| v2 | v3 |
| --- | --- |
| Warm cream paper, serif headlines, stamps | Porcelain white, one sans family, no ornament |
| Ember accent on buttons, tabs, nav, focus | Near-black primary; a single cobalt signal for location and state |
| Four KPI cards and bordered cards | Hairline stat strip, rule-separated lists, one bordered inspector |
| Mostly static | Motion is part of the system (section 6) |
| Labels 11px uppercase everywhere | Sentence case; mono only for IDs, times, numbers |

Nothing from v2 is meant to survive visually.

## 2. World

**Character.** A precision instrument on a clean bench. Calm, exact, unhurried.
**Signature.** The travelling marker: a 2px cobalt rule that moves to the current item in the rail, and the same rule as the current step on a case. Cobalt is used only where the system says "you are here" or "this is the state that needs you".
**Not.** No gradients, glows, glass, oversized radii, floating cards, decorative grids, emoji, or marketing copy inside the app.

## 3. Foundations

Fonts (self-hosted, variable, no CDN at runtime):

| Role | Family | File |
| --- | --- | --- |
| UI, display | Geist Variable | `docs/design/v3/fonts/geist.woff2` (29.4 kB) |
| IDs, time, numbers | Geist Mono Variable | `docs/design/v3/fonts/geist-mono.woff2` (23.1 kB) |

Scale (desktop / mobile):

| Token | Size / line | Use |
| --- | --- | --- |
| display | 36 / 41 · 30 / 35 | Page title |
| h1 | 30 / 36 · 25 / 30 | Case title |
| h2 | 15 / 22 | Section head |
| body | 14.5 / 22 | Copy |
| small | 13 / 20 | Rows, controls |
| micro | 12.5 / 16 | Metadata |
| mono | 11–12 | Case numbers, times, counts, metrics |

Rules: tracking −0.035em on display, −0.012em on row titles; numbers always tabular; never uppercase a label.

Colour (light / dark):

| Token | Light | Dark |
| --- | --- | --- |
| canvas | `#FBFBF9` | `#0B0C0D` |
| surface | `#FFFFFF` | `#111214` |
| sunken / rail | `#F4F4F1` / `#F7F7F4` | `#17181B` / `#0E0F10` |
| ink | `#0C0D0F` | `#F1F2EF` |
| ink secondary | `#555B60` | `#A2A8AD` |
| ink muted | `#8A9096` | `#757B80` |
| line | `#E8E8E3` | `#24262A` |
| signal | `#2C42E8` | `#8290FF` |
| ok / warn / risk | `#0D7A4C` / `#9A5B00` / `#B02330` | `#58C795` / `#E0A75A` / `#F08B93` |

Contrast: ink on canvas 17.6:1, secondary 7.0:1, muted 4.6:1, signal on white 6.6:1, warn 6.4:1, risk 6.3:1. Status colour is always paired with a word, never colour alone.

Shape: radius 4 (chips), 8 (controls), 12 (inspector, sheet), 999 (status, filters). No shadow at rest; shadow only for the palette, sheet, and toast. Borders are 1px hairlines, not boxes around every block.

Grid: rail 232px (collapsed 68), top bar 60, content max 1320, gutter 32 (24 at ≤1080, 16 at ≤860). 4px spacing scale. Desktop split 1fr / 322px with 44px gap; case 1fr / 300px with 48px gap.

## 4. Screens in the prototype

**Sign in.** Two panes: the form at 372px on pure canvas, and a live service feed on sunken ground with a hairline. The feed is product evidence, not a poster: real event rows with mono times, one entering every 5s, a quiet ping on the live dot. No API readout, no CSRF copy, no slogans. Demo data is labelled.

**Operations.** Title, one sentence, then a four-cell stat strip separated by hairlines (number in mono, label, trend, 64×18 sparkline). Below: the decision queue as ruled rows — index, issue, case number, customer, state with a 122px risk bar. Right column: today's visits as a time rail and technician load. Hover moves the row title to signal, reveals an arrow, tints the row; press opens the case with a view transition.

**Cases.** Filter chips, a five-column ruled table, same row anatomy. No card grid.

**Case record.** Case number and priority in mono, 30px title, meta line, SLA chip. Five-step progress with a rule that draws to the current step. Tabs with a sliding 2px indicator. Narrative, a bordered "suggested next step", then the activity feed. 300px inspector: SLA clock, owner, customer, asset, warranty.

**Overlays.** Command palette: 560px, enters 8px down at 98.5% scale, arrow-key navigation, grouped results. Sheet: 430px, enters from the right on the drawer curve, scrim blur 2px. Toast: bottom right, ink on canvas.

## 5. Component rules

- **Primary button**: ink fill, canvas text, 36px (44 mobile), radius 8, `active: scale(.975)`, one per screen region. No accent fill for actions.
- **Secondary**: 1px line, surface fill. **Quiet**: text only.
- **Inputs**: 44px on auth, 36px in app, 1px line, focus swaps the border to ink, no glow.
- **Status**: 6px dot + sentence case text. Tint fills only where the state must survive scanning (case header chip).
- **Rows**: 1px rule, 15px vertical padding, hover tint, no per-row borders beyond the rule.
- **Identity**: place, not decoration. Every screen answers "where am I" (crumb, active marker) and "what needs me" (signal).

## 6. Motion system

Every animation must answer one question: did something move because the user moved, or because the system changed state? If neither, it does not animate. All motion is transform/opacity only, CSS-first; the only JS choreography is the rail marker, counters, and tab indicator.

| # | What | Trigger | Duration / easing | Why |
| --- | --- | --- | --- | --- |
| 1 | Route change | nav click | out 180ms `e-out`, in 320ms `e-out`, 10px rise | Keep spatial continuity between screens |
| 2 | Rail marker | nav change | 420ms `e-out`, transform only | The marker is the "you are here" element; it travels instead of jumping |
| 3 | Rail collapse | toggle | 420ms width, labels hide | The rail becomes rails, not a different component |
| 4 | List settle | screen mount | 420ms, 9px rise + 2px blur, 34ms stagger | One entrance per container, never per hover |
| 5 | Row hover | pointer (fine only) | 160ms tint, arrow 220ms | Confirms the row is the target before the click |
| 6 | Button press | pointer down | 110ms `scale(.975)` | Instant tactile feedback |
| 7 | Command palette | Ctrl/⌘K | 160ms fade + 220ms 8px/0.985 scale from top | Origin at the search affordance; keyboard action so it stays fast |
| 8 | Sheet | open/close | 420ms `cubic-bezier(.32,.72,0,1)` | Drawer physics; close is the same curve but the user can interrupt |
| 9 | Mobile menu | hamburger | 420ms panel, items stagger 45ms from 60ms | Establishes order in a full-screen surface |
| 10 | Tab switch | tab click | 220ms indicator, 260ms panel fade/6px | The underline is the state; the panel follows it |
| 11 | Progress rule | case open | 900ms draw + 150ms delay | Shows sequence once, then never again |
| 12 | Stat counter | ops first paint | 900ms cubic ease-out | Draws the eye to the numbers once; skipped on later visits |
| 13 | Live feed item | 5s interval | 620ms rise | Proves the workspace is live without noise |
| 14 | Toast | action saved | 220ms up 14px, 3.2s dwell | Confirms an action that has no other visible result |
| 15 | Focus | keyboard | 2px signal outline, offset 2 | Never animate focus |

Rules:
- Exits are faster than entrances (180 vs 320ms).
- No `transition: all`; name the properties.
- `transform-origin` is the trigger for popovers; the sheet is edge-anchored.
- Nothing starts from `scale(0)`; smallest entrance is 0.985.
- Hover motion is gated by `@media (hover: hover) and (pointer: fine)`.
- `prefers-reduced-motion: reduce` removes movement, keeps opacity/colour changes, and stops the live feed and counters.

Suggested tokens:

```css
--e-out: cubic-bezier(0.22, 1, 0.36, 1);
--e-in-out: cubic-bezier(0.65, 0, 0.35, 1);
--e-sheet: cubic-bezier(0.32, 0.72, 0, 1);
--t-press: 110ms; --t-fast: 160ms; --t-base: 220ms;
--t-settle: 420ms; --t-enter: 560ms;
```

## 7. Implementation map

All paths relative to `apps/web/app`.

| File | Change |
| --- | --- |
| `assets/css/tokens.css` (generated) | Replace with v3 token set from `docs/design/v3/tokens.json`; keep names where possible, remap values; add `--ac-signal`, motion tokens |
| `assets/css/fonts.css` | Geist + Geist Mono variable, `font-display: swap`, self-hosted |
| `assets/css/base.css` | Body 14.5/22, `[hidden]{display:none}`, skip link, `::selection` signal |
| `components/ui/AppShell.vue` | Rail 232/68, top bar 60, travelling marker (measure + transform), breadcrumb, Ctrl/⌘K, theme toggle |
| `components/ui/CommandPalette.vue` | New surface, grouped results, keyboard nav, 560px |
| `layouts/auth.vue`, `pages/login.vue` | Two-pane auth, 372px form, live feed, 44px controls |
| `pages/app/index.vue` | Stat strip with sparklines, decision queue, today rail, load |
| `pages/app/cases/index.vue` (or list route) | Filter chips + ruled table |
| `pages/app/cases/[id].vue` | Case header, progress, tabs, feed, inspector |
| `components/ui/Sheet.vue` | Right sheet on the drawer curve; reuse for log update |
| `components/ui/Table.vue`, `Badge.vue`, `Button.vue`, `Input.vue` | Square to the new radius/ink rules; status becomes dot + text |
| `pages/portal/**`, `pages/tech/**` | Adopt shell, type, and motion; do not redesign flow here |
| `assets/css/main.css` | Remove v2 cream/ember overrides once screens migrate |

Do not mix: the app should not run half v2 and half v3. Land tokens, shell, auth, and the three console screens in one PR, then portal and technician in a second.

The prototype file is the visual reference; copy values, not markup.

## 8. Acceptance

Design review (PIXEL):

1. No v2 surfaces remain on the reviewed routes: no cream, no serif, no ember, no stamp motif.
2. One primary action per region; signal appears only on location/state, never on a fill button.
3. Every page answers where am I and what needs me within one screen.
4. Numbers and IDs use mono, tabular; no uppercase 11px labels.
5. Each animation in section 6 is present, uses the stated curve, and is absent under reduced motion.
6. Rail marker travels (no jump); route changes do not flash white.
7. 390px: no horizontal scroll, all interactive targets ≥ 24px (44px for primary controls), menu opens as a full-screen sheet with staggered items.
8. Dark theme passes the same review; no pure black on white or inverted hairlines.

Engineering evidence (FRONTIER):

- `npm run typecheck -w @aftercare/web` and `npm run build -w @aftercare/web` exit 0.
- Playwright at 1440 / 1024 / 390: no horizontal overflow, zero page errors, palette opens with Ctrl/⌘K and navigates, sheet opens and closes, reduced-motion run shows no transforms.
- Screenshots at the same three widths, light and dark.

## 9. Not in this round

Landing/marketing, portal home and technician pages beyond shell adoption, reports charts, dialogs other than the sheet, emails, PDF output. Table filters are visual only in the prototype; wire the existing composables when implementing.
