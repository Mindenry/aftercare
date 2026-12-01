# AFTERCARE

**Service, on the record.**

[![CI](https://github.com/Mindenry/aftercare/actions/workflows/ci.yml/badge.svg)](https://github.com/Mindenry/aftercare/actions/workflows/ci.yml)
![Nuxt 4](https://img.shields.io/badge/Nuxt-4-00DC82)
![NestJS 12](https://img.shields.io/badge/NestJS-12-E0234E)
![TypeScript 6](https://img.shields.io/badge/TypeScript-6-3178C6)
![MySQL 8.4](https://img.shields.io/badge/MySQL-8.4-4479A1)
![Playwright](https://img.shields.io/badge/Playwright-tested-2EAD33)

Warranty and field-service software for companies that install, repair and maintain equipment.
One record follows a product from registration through warranty, service cases, dispatch, spare
parts and the signed repair report.

![Operations console](docs/assets/screens/operations.png)

A service company runs on details that are easy to lose: which unit is still under warranty, who
promised the customer a visit, which part left the warehouse, and what the technician actually
signed. AFTERCARE keeps those details on one shared record instead of spread across a CRM, a
spreadsheet and a group chat.

## What it does

- **Warranty that can be explained.** Eligibility is a deterministic function over the policy,
  purchase date, exclusions, claim count and ownership. Every decision returns the rule trace,
  so a denied claim can be shown to the customer line by line.
- **Cases and work orders that cannot skip a step.** Status changes run through a server-side
  transition map with permission checks and version guards. The browser cannot invent a state.
- **Dispatch with a calendar, not a queue.** Appointments are checked for technician conflicts,
  and SLA due dates are calculated on a business calendar for Asia/Bangkok, including holidays
  and paused time.
- **Inventory as a ledger.** Receipts, issues, transfers, adjustments and work-order
  reservations append to a movement table. Stock on hand is derived, not overwritten.
- **A customer portal that shows the same record.** Product coverage, open requests, visits and
  published service reports, scoped to the signed-in customer.
- **A technician app that works offline.** Jobs, checklists, photos and diagnoses queue in
  IndexedDB and sync when the connection returns, with explicit conflict handling.
- **Reporting from operational data.** Case load, SLA attainment, first-time fix, technician
  utilisation, warranty claims and stock value, with CSV export.
- **An assistant with no write access.** It can read a case or a work order and suggest a next
  step. It cannot change anything, and it reports plainly when no provider is configured.

## Screens

| Sign in | Case record |
| --- | --- |
| ![Sign in](docs/assets/screens/login.png) | ![Case record](docs/assets/screens/case.png) |

| Customer portal | Technician app |
| --- | --- |
| ![Customer portal](docs/assets/screens/portal.png) | ![Technician jobs](docs/assets/screens/technician.png) |

More: [inbox](docs/assets/screens/inbox.png), [inventory](docs/assets/screens/inventory.png),
[reports](docs/assets/screens/reports.png).

## Architecture

```mermaid
flowchart LR
  Web["Nuxt 4 web<br/>console · portal · PWA"] -->|HTTP + cookie session| API["NestJS API<br/>/api/v1"]
  API -->|Drizzle| DB[(MySQL 8.4)]
  API -->|S3 API| S3[(SeaweedFS / S3)]
  API -->|outbox| Redis[(Redis)]
  Redis --> Worker["BullMQ worker<br/>email · webhooks · PDF · SLA sweeper"]
  Worker --> DB
  Worker --> S3
```

Three processes from one codebase: the web app, the API and a worker. The worker consumes the
transactional outbox, so an email or a webhook is sent only after the database transaction that
created it has committed.

Multi-tenancy is enforced in the data access layer. The organisation id comes from the session,
never from a request body, and every customer read is filtered by the signed-in subject.

## Stack

| Layer | Choice |
| --- | --- |
| Web | Nuxt 4, Vue 3, Pinia, Tailwind CSS 4 |
| API | NestJS 12, TypeScript 6 |
| Data | MySQL 8.4, Drizzle ORM |
| Async | Redis 7, BullMQ 6 |
| Files | S3-compatible storage |
| Auth | Cookie sessions, CSRF double-submit, scrypt |
| Tests | Vitest, Playwright |

## Run it

Node 22 or newer and Docker are required.

```sh
npm ci
docker compose up -d mysql redis s3
npm run db:migrate
npm run db:seed
npm run dev:api     # http://localhost:3001/api/v1
npm run dev:web     # http://localhost:3000
```

Swagger lives at `http://localhost:3001/api/docs`. For the full container stack:

```sh
docker compose up -d --build
docker compose --profile worker up -d worker
```

### Demo accounts

Organisation **Meridian Home Services**. Password for every account: `Aftercare!2026`.

| Role | Account |
| --- | --- |
| Owner | `owner@meridian.test` |
| Service manager | `manager@meridian.test` |
| CS agent | `agent@meridian.test` |
| Dispatcher | `dispatcher@meridian.test` |
| Technician | `tech1@meridian.test` |
| Warehouse | `warehouse@meridian.test` |
| Customer | `customer1@example.test` |

The seed is deterministic. Running it twice produces the same rows.

## Design decisions

**Warranty eligibility is code.** A language model can draft a reply, but it cannot decide
whether a claim is covered. The rule engine returns a result and the reasons behind it.

**State lives on the server.** Case and work-order transitions are validated against a shared
map, the caller's permissions and the current version. Two tabs cannot race into an invalid
state.

**SLA time is business time.** A four-hour response target means four working hours in
Asia/Bangkok, not four wall-clock hours across a holiday.

**Stock is a ledger.** A balance is a projection of movements. Corrections are new movements,
which keeps the audit trail intact.

**Sessions are cookies.** The web app is same-origin and server-rendered, so an HttpOnly cookie
with a CSRF token is simpler and safer than storing a bearer token in the browser.

## Tests

Current results on the delivery build:

| Suite | Result |
| --- | --- |
| API (unit, integration, live HTTP) | 12 files, 109 tests |
| Web unit | 25 tests |
| Browser journeys (Playwright) | 13 passed, 4 skipped, 0 failed |
| Demo walkthrough | 22 checks across all 16 modules |
| Typecheck and production build | pass in all four workspaces |

```sh
npm run typecheck
npm run test -w @aftercare/db
npm run test -w @aftercare/web
npm run test -w @aftercare/api      # needs the API running with NODE_ENV=test
npx playwright test
node scripts/demo-journey.mjs       # read-only walkthrough against seed data
```

The four skipped browser journeys are deliberate: two would leave rows in the demo dataset
because the product has no case-delete endpoint, one read path is covered by the API suite, and
technician offline sync has its own harness.

## Repository

```
apps/api         NestJS API, worker entry point, OpenAPI
apps/web         Nuxt app: operations console, customer portal, technician PWA
packages/db      Drizzle schema, migrations, deterministic seed
packages/shared  enums, permissions, state machines, shared types
e2e              Playwright journeys
scripts          seed, backup, restore, database reset, demo walkthrough
docs             architecture, API contract, database, security, testing, design
```

## Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [API contract](docs/architecture/API_CONTRACT.md)
- [Database design](docs/architecture/DATABASE_DESIGN.md)
- [Security](docs/SECURITY.md)
- [Testing](docs/TESTING.md)
- [Deployment](docs/DEPLOYMENT.md)
- [Operations](docs/OPERATIONS.md)
- [Changelog](CHANGELOG.md)

## Known limits

- Supplier and purchase-request endpoints are specified but not built. Stock, transfers,
  reservations and reorder suggestions are.
- Email uses a console adapter by default. Real SMTP delivery needs credentials and has not been
  exercised against a live mail server.
- The AI assistant needs an OpenAI-compatible or Anthropic provider. Without one it returns a
  clear 503; the configured path was tested against a local mock provider.
- The demo seed contains one organisation. Cross-tenant isolation is covered by API tests rather
  than by two seeded companies.
- CI runs the same commands locally; the workflow has not yet run on GitHub.

## Status

The product runs end to end locally with a clean seed: 77 tables, 214 API paths, 16 modules. QA,
security and design gates passed on the delivery build, with five low-severity security items
documented in [PROJECT_STATUS.md](PROJECT_STATUS.md).

Source is published for review. No license is granted for reuse.
