# Changelog

Notable changes to AFTERCARE. Dates are UTC.

## 1.0.0 - 2026-12-01

First release. The product runs end to end against the demo organisation with a
deterministic seed.

### Product

- Identity, roles, invitations, departments and per-organisation access control.
- Product catalog with brands, categories, models, serialised units and documents.
- Warranty policies, registrations, ownership transfer, deterministic eligibility with a
  rule trace, claims and decisions.
- Service cases with a server-enforced transition map, SLA instances, comments,
  attachments and history.
- Work orders with tasks, parts, diagnoses, reports and PDF output.
- Technicians, skills, availability, assignment scoring, dispatch board and appointments.
- Inventory as an append-only ledger: receipts, issues, transfers, adjustments,
  reservations, low stock and reorder suggestions.
- Business-calendar SLA for Asia/Bangkok with pause, breach sweeper and escalation.
- Notifications, console email, signed webhooks, outbox worker.
- Reports from live SQL with asynchronous CSV export.
- Knowledge center with publish and visibility rules.
- Read-only AI assistant with provider administration and a clean 503 when unconfigured.
- Customer portal and an offline-capable technician PWA.

### Interface

- v3 "Instrument" interface: porcelain surfaces, Geist typography, ink primary actions,
  cobalt reserved for position and current state, a rail with a travelling marker, a
  record spine on cases, and a motion system that respects reduced motion.
- Sign in, operations console, case record, customer portal and technician surfaces share
  one visual language.

### Platform

- NestJS 12 API with 214 documented paths under `/api/v1` and Swagger at `/api/docs`.
- MySQL 8.4 with Drizzle: 77 tables, 193 foreign keys, 61 check constraints.
- Cookie sessions with CSRF double-submit, scrypt password hashing, rate limits and
  structured error envelopes.
- S3-compatible file storage with presigned upload and ownership checks.
- Docker Compose stack, worker profile, health checks, backup and restore scripts.
- CI runs typecheck, unit and live API tests, and Playwright against a built web app.

### Security

- 19 findings recorded; 14 closed, 5 low open, none critical or high at release.
- Row-level customer scoping across cases, registrations, warranty, files, products and
  knowledge.
- Role and invitation ceilings, upload-intent ownership, webhook SSRF protection.

### Testing

- 12 API files, 109 tests.
- 2 web unit files, 25 tests.
- 13 Playwright journeys pass, 4 are skipped with documented reasons.
- 22-check demo walkthrough across the 16 modules.

### Team

- Branch model, review matrix, PR template, CODEOWNERS and branch-name guard in
  `CONTRIBUTING.md` and `docs/engineering/TEAM_WORKFLOW.md`.
- `main` protected: pull request, required checks, merge commits only.
