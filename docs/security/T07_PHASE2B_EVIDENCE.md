# AFTERCARE-001-T07 phase 2b — evidence

2026-11-30, FORGE. Every number below comes from a command run in this working
tree. Gate verdicts remain with SENTINEL, AEGIS and ORACLE.

## Commands and results

```
npm run typecheck -w @aftercare/api   -> pass (tsc --noEmit)
npm run build -w @aftercare/api       -> pass (nest build)
npx vitest run (API_URL=:3401)        -> 10 files, 100 tests passed
OpenAPI /api/docs-json                -> 214 paths
```

The suite includes the previous 89 tests and 11 new phase 2b tests in
`test/phase2b.test.ts` and `test/phase2b-ai.test.ts`. The live suite ran against
a fresh `dist` on `http://localhost:3401` with `NODE_ENV=test`, not the stale
`:3001` process.

## Worker proof

Started `node apps/api/dist/worker.js` with `NODE_ENV=test` and
`MAIL_DRIVER=console`:

```
[OutboxWorkerService] Outbox worker started on queue aftercare-outbox
[Worker] AFTERCARE outbox worker is running
[SlaService] Escalated SLA 221545b0-… at level 2
[DeliveryService] Email queued in console transport (12 char subject)
```

An `email.send` outbox row written before the run ended as:

```
{"status":"PROCESSED","attempts":1,"lastError":null}
```

The probe row was deleted afterwards.

## What phase 2b adds

| Area | Implemented |
|---|---|
| Inventory | warehouses, locations, parts, balances, append-only ledger, receive/issue/return/adjustment, reservations, transfers, low-stock, reorder suggestions; `SELECT ... FOR UPDATE` on balances; idempotency keys; audit on every mutation |
| SLA | calendars, holidays, policies, escalation rules, instances, business-minute due dates, pause/resume/recalculate, manual sweep, worker sweep and escalation notification |
| Reports | overview, cases, work-orders, SLA, warranty, inventory, technicians, customers, CSV export with stored file and short-lived URL |
| Portal | profile, summary, products/documents, registrations, cases/comments/attachments, appointments, work orders/confirmation/feedback, reports/PDF, notifications, knowledge |
| Knowledge | categories, articles, publish/archive, documents, versions, search, public list/detail, link to case via the article document |
| AI | providers, models, chat, sessions, executions, feedback, tools, usage, readiness; OpenAI-compatible and Anthropic shapes over `fetch`; 60-second cap; `AI_ENABLED=false` returns 503 |
| Audit | list, filter, read, CSV export and export retrieval |
| Email/webhook | nodemailer console/SMTP adapter, outbox consumer, webhook CRUD, rotate secret, signed test delivery, HMAC-SHA256 over `<timestamp>.<body>`, retry through outbox attempts |

## Business-time checks (from the test run)

Calendar Asia/Bangkok, Mon–Fri 09:00–18:00:

```
Friday 17:30 + 120 business minutes        -> Monday 10:30
same, Monday is a holiday                  -> Tuesday 10:30
Saturday 12:00 + 60 business minutes       -> Monday 10:00
```

## Contract differences

Recorded in `docs/architecture/API_CONTRACT.md` section 10. The notable ones:

- Suppliers and purchase requests are deferred; no endpoints in this wave.
- Report export is CSV only (`xlsx` returns 400) and generated synchronously.
- Public knowledge requires an `organization` slug.
- Added operational endpoints: `POST /sla/sweep`, `POST /webhooks/:id/test`,
  `GET /audit-logs/exports/:jobId`, `GET /portal/summary`, `GET /ai/readiness`.
- Knowledge links to a case by attaching the article's first document through
  `case_attachments`, because the schema has no case-article join table.

## Residue

- Test organisations are removed in `afterAll`, including inventory, SLA,
  knowledge, AI and webhook rows created by the tests.
- The worker sweep escalated one seeded SLA instance and wrote the matching
  notification, outbox row and audit rows. That is the sweeper's real behaviour
  on the dated demo seed, not a test fixture.
- Seeded-org logins added session rows; the portal test case, its comments and
  the completed work-order fixture were deleted.
- The API used for evidence is running on `:3401` with `NODE_ENV=test`.
