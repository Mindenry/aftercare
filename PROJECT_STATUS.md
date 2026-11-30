# AFTERCARE project status

Updated 2026-11-30. Delivery tracker; the full report is `FINAL_REPORT.md`.

## Gates

| Gate | Owner | State | Evidence |
| --- | --- | --- | --- |
| Product and research | NOVA | Complete | `docs/PRODUCT_REQUIREMENTS.md`, `docs/research/` |
| Architecture and API contract | ORACLE | Complete | `docs/ARCHITECTURE.md`, `docs/architecture/API_CONTRACT.md`, 8 ADRs |
| Database | VAULT, ORACLE | Complete, approved | 77 tables, 193 FKs, 61 CHECKs |
| Design system | PIXEL | Complete | 164 tokens, 33 screens, contrast checks |
| Backend | FORGE | Complete | 214 OpenAPI paths; 12 test files, 109 tests |
| Web | FRONTIER | Complete | Console, portal, 6 ops screens; design PASS |
| Technician PWA | MOBILE | Complete | Photo upload, offline queue, conflict UI |
| QA | SENTINEL | **PASS** | 109/109 API, 13 passed / 4 skipped E2E |
| Security | AEGIS | **PASS** | 19 findings: 14 closed, 5 low open; no critical/high |
| Design review | PIXEL | **PASS** | 11/11 blocking closed at 1440/1024/390 |
| Infrastructure | NEXUS, ORACLE | Complete | CI fixed, images built, stack healthy, backup drill |
| Code review | ORACLE | **APPROVE** | B-02/B-04/F-15/F-17 closed on the final dist |
| Final acceptance | ATLAS | Complete | `FINAL_REPORT.md`, demo journey 22/22 |

Final build: `apps/api/dist/main.js` SHA-256
`B939C87892AC1D35AB8B74436B97163B5CA4EB906ED4CBDF3AACEA1A26EB85FE`.
The API entry file is stable across the last waves; the changed file for the final fix is
`files/files.service.js` (`41925128…26C5CD`), and the test count moved 108 → 109.

## Modules (directive §5)

| # | Module | Status |
| --- | --- | --- |
| 01 | Identity, organization and access | Complete |
| 02 | Product catalog | Complete |
| 03 | Warranty management | Complete |
| 04 | Customer portal | Complete |
| 05 | Customer service and cases | Complete |
| 06 | Work orders | Complete |
| 07 | Technician management | Complete |
| 08 | Dispatch and scheduling | Complete |
| 09 | Inventory and spare parts | Complete for stock, ledger, transfers, reservations, reorder; suppliers and purchase requests deferred by contract |
| 10 | SLA management | Complete |
| 11 | Notifications | Complete; real SMTP needs credentials |
| 12 | Reporting and analytics | Complete, CSV export |
| 13 | AI repair assistant | Complete; 503 when unconfigured |
| 14 | Knowledge center | Complete |
| 15 | Technician PWA | Complete |
| 16 | Audit and compliance | Complete |

## Open items

All are low or should-level; none blocks delivery.

| ID | Severity | Item |
| --- | --- | --- |
| F-10 | Low | Append-only database trigger and least-privilege database user |
| F-11 | Low | Optimistic-concurrency predicate in every write path |
| F-12 | Low | Request-body hash in idempotency records |
| F-13 | Low | Dependency and secret scanning step in CI |
| F-14 | Low | Documentation drift outside the API contract |
| R-04 | Low | Product list exposes all tenant units; detail and documents are scoped |
| S-01b | Should | Inbox density at 390 px |
| S-08 | Should | Technician shell still uses the 248 px console rail on desktop |

Deferred by contract: supplier and purchase-request endpoints, work-order part writes, customer
feedback, QR encoder. Documented in `docs/architecture/API_CONTRACT.md` §10.

## Verification snapshot

- Typecheck: 4 workspaces pass.
- API: 12 files, 109 tests pass; live tests need `NODE_ENV=test`.
- Web: 2 files, 25 unit tests pass.
- E2E: 13 passed, 4 skipped, 0 failed.
- Demo journey: 22/22 checks on a freshly seeded database (14 users, 8 cases, 6 work orders,
  12 products, 30 stock balances).
- Production build: API and web pass; images api 574 MB, web 245 MB.
- Presign round trip: 201 → PUT 200 → complete 201 → attach 201 → download 200, SHA-256 equal.
- AI: mock provider chat returns a completion, tools read-only; disabled returns 503.

## Demo

`owner@meridian.test` / `Aftercare!2026`, organisation Meridian Home Services. Start commands
in `README.md`; executed test record in `docs/TESTING.md`.
