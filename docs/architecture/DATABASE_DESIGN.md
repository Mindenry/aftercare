# AFTERCARE Database Design

Version 1.0, 2026-11-30. Owner: VAULT. Reviewer: ORACLE.

Implements `docs/architecture/DATA_MODEL_CONTRACT.md` on MySQL 8.4 with Drizzle ORM 0.45. The ERD is in `docs/architecture/ERD.md`.

## 1. Scope

- 76 tables across identity, catalog, warranty, service, technicians, inventory, SLA, notifications, knowledge and AI.
- One generated SQL migration (`packages/db/migrations/0000_*.sql`), applied by `npm run db:migrate`.
- Deterministic, idempotent demo seed for the organization "Meridian Home Services" (Asia/Bangkok, THB).
- No application code. `apps/*` is untouched.

## 2. Decisions this schema depends on

| Decision | Source | Effect on the schema |
|---|---|---|
| MySQL 8.4 + Drizzle ORM 0.45 | ADR-0003 | `mysql-core`, `drizzle-kit` migrations, `mysql2` driver |
| UUID v4 ids from application code | ADR-0003 | `varchar(36)` primary keys, no auto-increment business keys |
| UTC storage, org timezone for display | PROJECT_CHARTER §7 | every timestamp is `datetime(3)`; seed writes UTC |
| Money as decimal strings | PROJECT_CHARTER §5 | `decimal(14,2)`, no floats |
| Append-only inventory ledger | ADR-0004 | `inventory_movements` is the source of truth; balances are a projection |
| Transactional outbox | ADR-0006 | `outbox_events` written in the same transaction as the domain change |
| Deterministic warranty engine | ADR-0005 | `warranty_decisions` stores `eligible`, `rule_trace`, `reasons`, immutable |
| Organization scope on every tenant row | PROJECT_CHARTER §6 | `organization_id NOT NULL` and a leading organization index |

## 3. Package layout and commands

```
packages/db/
  drizzle.config.ts          drizzle-kit config, reads DATABASE_URL from repo .env
  migrations/                generated SQL + meta journal (committed)
  src/client.ts              mysql2 pool + Drizzle client (lazy, UTC)
  src/env.ts                 .env discovery from package, src or dist
  src/migrate.ts             programmatic migrator (drizzle-orm/mysql2/migrator)
  src/password.ts            scrypt hash + verify used by the seed and the API
  src/schema/_shared.ts      uuid, pk, money, timestamp helpers
  src/schema/identity.ts     organizations .. audit_logs
  src/schema/catalog.ts      brands .. product_registrations, files
  src/schema/warranty.ts     policies, registrations, contracts, claims, decisions
  src/schema/service.ts      cases, work orders, repairs, reports, feedback
  src/schema/technicians.ts  skills, technicians, territories, assignments
  src/schema/inventory.ts    warehouses, parts, balances, ledger, purchasing
  src/schema/sla.ts          calendars, holidays, policies, instances, escalations
  src/schema/notifications.ts templates, notifications, deliveries, outbox
  src/schema/knowledge.ts    categories, articles, documents, versions
  src/schema/ai.ts           providers, models, sessions, executions, tools, evals
  src/schema/index.ts        barrel used by drizzle-kit and the API
  src/seed/index.ts          deterministic demo seed
  test/schema.test.ts        table count, deterministic ids, password hashing
```

| Command | What it does |
|---|---|
| `npm run generate -w @aftercare/db` | drizzle-kit diffs the schema and writes SQL into `migrations/` |
| `npm run migrate -w @aftercare/db` | applies pending migrations and records them in `__drizzle_migrations` |
| `npm run seed -w @aftercare/db` | upserts the demo dataset; safe to run repeatedly |
| `npm run build -w @aftercare/db` | `tsc` into `dist/`, emits declarations |
| `npm run typecheck -w @aftercare/db` | type-checks `src/` and `drizzle.config.ts` |

`DATABASE_URL` comes from the repository `.env` (created from `.env.example`, never committed). `client.ts` never opens a socket at import time; the pool is created on first query.

## 4. Type conventions

| Concept | MySQL type | Drizzle definition | Notes |
|---|---|---|---|
| id | `varchar(36)` | `pk()` / `uuid()` | UUID v4 in app code; the seed uses deterministic UUID v5-style ids |
| tenant | `varchar(36) NOT NULL` | `uuid('organization_id')` + FK | always the first column of tenant indexes |
| timestamp | `datetime(3)` | `ts()` with `mode: 'date', fsp: 3` | stored UTC; mysql2 pool uses `timezone: 'Z'` |
| money | `decimal(14,2)` | `money()` | read/written as a string; no float path |
| quantity | `int` or `int unsigned` | `int()` / `int({ unsigned: true })` | ledger quantities are signed; balances are unsigned |
| ratio / rating | `decimal(3,2)`, `decimal(5,2)`, `decimal(10,7)` | `decimal()` | technician rating, assignment score, coordinates |
| enum-like status | `varchar(12..24)` + `CHECK` | `check(... sql\`col IN (...)\`)` | MySQL 8.4 enforces CHECK; values match `@aftercare/shared` |
| free shape | `json` | `json()` | settings, specs, rule traces, event payloads |
| document body | `mediumtext` | `mediumtext()` | knowledge articles only |

Character set is `utf8mb4` with `utf8mb4_0900_ai_ci`. Emails and slugs inherit case-insensitive comparison, so `unique(organization_id, email)` blocks `Owner@` and `owner@` in the same tenant.

## 5. Domain map

| Domain | Tables | Count |
|---|---|---:|
| Identity | organizations, departments, users, roles, permissions, role_permissions, user_roles, sessions, invitations, password_reset_tokens, audit_logs | 11 |
| Catalog | brands, product_categories, product_models, products, product_documents, product_registrations, files | 7 |
| Warranty | warranty_policies, warranty_registrations, service_contracts, warranty_claims, warranty_decisions | 5 |
| Service | service_cases, case_status_history, case_comments, case_attachments, work_orders, work_order_status_history, work_order_tasks, work_order_parts, repair_diagnoses, repair_results, service_appointments, service_reports, service_feedback | 13 |
| Technicians | skills, technicians, technician_skills, certifications, technician_availability, technician_time_off, service_territories, technician_territories, technician_assignments | 9 |
| Inventory | warehouses, warehouse_locations, parts, inventory_balances, inventory_movements, inventory_reservations, suppliers, purchase_requests, purchase_request_items, inventory_transfers | 10 |
| SLA | business_calendars, business_holidays, sla_policies, sla_instances, escalation_rules | 5 |
| Notifications | notification_templates, notifications, notification_deliveries, notification_preferences, webhook_endpoints, outbox_events | 6 |
| Knowledge | knowledge_categories, knowledge_articles, knowledge_documents, document_versions | 4 |
| AI | ai_providers, ai_models, ai_sessions, ai_executions, ai_tool_calls, ai_evaluations | 6 |
| **Total** | | **76** |

## 6. Keys and constraints

### 6.1 Uniqueness

| Table | Constraint |
|---|---|
| organizations | `slug` |
| departments | `(organization_id, code)` |
| users | `(organization_id, email)` |
| permissions | `key` |
| sessions, invitations, password_reset_tokens | `token_hash` (only the hash is stored) |
| brands | `(organization_id, slug)` |
| product_categories | `(organization_id, slug)` |
| product_models | `(organization_id, model_code)` |
| products | `(organization_id, serial_number)`, `qr_token` |
| files | `(bucket, storage_key)` |
| warranty_policies | `(organization_id, code)` |
| service_contracts | `contract_number` |
| service_cases | `(organization_id, case_number)` |
| work_orders | `(organization_id, wo_number)` |
| service_reports | `work_order_id`, `(organization_id, report_number)` |
| skills | `(organization_id, code)` |
| technicians | `user_id`, `(organization_id, employee_code)` |
| technician_availability | `(technician_id, weekday)` |
| warehouses | `(organization_id, code)` |
| warehouse_locations | `(warehouse_id, code)` |
| parts | `(organization_id, sku)` |
| inventory_balances | `(warehouse_id, part_id)` |
| suppliers | `(organization_id, code)` |
| purchase_requests | `(organization_id, request_number)` |
| business_holidays | `(calendar_id, holiday_date)` |
| sla_instances | `case_id` (one clock per case) |
| escalation_rules | `(policy_id, level)` |
| notification_templates | `(organization_id, code, channel)` |
| notification_deliveries | `(notification_id, channel)` (ADR-0006 replay guard) |
| notification_preferences | `(user_id, channel, type)` |
| knowledge_categories, knowledge_articles | `(organization_id, slug)` |
| document_versions | `(document_id, version)` |
| case_attachments | `(case_id, file_id)` |

Composite primary keys: `role_permissions`, `user_roles`, `technician_skills`, `technician_territories`.

### 6.2 Foreign keys

193 foreign keys. Every relational `*_id` is constrained, including file pointers added after the first draft (brand logo, model image, part image, case attachments, certifications, report PDF and signature, knowledge documents, document versions, file uploader) and the two mutual pointers:

- `service_cases.sla_instance_id → sla_instances.id` (`SET NULL`)
- `sla_instances.case_id → service_cases.id` (`CASCADE`) — one clock per case

Because drizzle-kit emits foreign keys as `ALTER TABLE` statements after every `CREATE TABLE`, the cycle is valid and applies cleanly.

`ON DELETE RESTRICT` is the default for business rows. `CASCADE` is used only for rows that cannot exist alone: status history, comments, checklist tasks, repairs, attachments, role grants, skills/territory links, line items, holidays, deliveries, document versions, AI tool calls. `SET NULL` is used for optional actor and pointer columns.

Four columns deliberately have no FK because the target table is polymorphic: `audit_logs.entity_id`, `audit_logs.request_id`, `inventory_movements.reference_id` (work order, reservation, transfer or purchase request), `outbox_events.aggregate_id` (case, work order, notification). They are indexed by `(reference_type, reference_id)` and `(aggregate_type, aggregate_id)`.

### 6.3 Check constraints

61 `CHECK` constraints. Categories:

| Category | Examples |
|---|---|
| Status enums | users, invitations, products, product registrations, warranty registrations, service cases, work orders, work order parts, appointments, inventory movements, reservations, transfers, purchase requests, SLA instances, outbox, AI executions |
| Priority / severity | service cases and work orders (`LOW..URGENT`), SLA policies |
| Category / source / type | case category, case source, work order type, movement type, notification channel, knowledge status and visibility |
| Non-negative stock | `quantity_on_hand >= 0`; `quantity_reserved >= 0 AND quantity_reserved <= quantity_on_hand` |
| Quantities | work order parts and purchase items `> 0`; warranty duration `> 0`; SLA minutes `> 0` |
| Ranges | technician skill level 1–5, feedback rating 1–5, AI evaluation rating 1–5, weekday 0–6, rating 0–5 |
| Time order | availability and calendar `end_time > start_time` |

`quantity_reserved <= quantity_on_hand` is stricter than the contract's "both >= 0". It makes the projection self-consistent: a reserved quantity above the physical count is always a data bug.

### 6.4 Where MySQL cannot express the contract

- **Roles.** The contract wants `UNIQUE(key)` for system roles only. MySQL has no partial unique index. `(organization_id, key)` is indexed and the seed/service enforces one system row per key.
- **case_number, wo_number, report_number, request_number, contract_number.** Uniqueness is per organization except `service_contracts.contract_number`, which the contract declares globally unique. ORACLE flagged the missing tenant scope; the schema keeps the contract as written.
- **Product status.** `products.status` uses the contract values `IN_STOCK/SOLD/RETURNED/SCRAPPED`. `@aftercare/shared` still exports `PRODUCT_STATUSES = ACTIVE/DISCONTINUED/RECALLED`. The contract wins here; the enum must be reconciled in shared before the API uses it for product state.

## 7. Indexing

457 entries in `information_schema.statistics` (a composite index appears once per column, so this is not 457 separate indexes). Strategy:

1. **Tenant first.** Every tenant index starts with `organization_id`, then the filter or sort column: `(organization_id, status)`, `(organization_id, created_at)`, `(organization_id, customer_user_id)`, `(organization_id, priority)`.
2. **Numbers.** Case, work order, report, purchase request and contract numbers carry unique indexes; case and work-order numbers are also reachable by organization.
3. **Dates that drive work.** `work_orders (organization_id, scheduled_start)`, `sla_instances (organization_id, resolution_due_at)`, `warranty_registrations (organization_id, end_date)`, `product_registrations (organization_id, warranty_end_date)`, `outbox_events (status, available_at)`, `inventory_reservations (organization_id, status, expires_at)`.
4. **Ledger access.** `inventory_movements (organization_id, part_id, created_at)` and `(organization_id, warehouse_id, created_at)`; `(reference_type, reference_id)` for tracing a movement to its document.
5. **Child rows.** History and comment tables index `(parent_id, created_at)`; that index also satisfies the FK, so MySQL does not create a duplicate.
6. **Search paths.** `knowledge_articles (organization_id, status/visibility/published_at)`, `notifications (user_id, read_at)`.

Index names stay under MySQL's 64-character identifier limit. Two generated names would have exceeded it, so `warranty_registrations` and `purchase_request_items` use explicit short FK names (`fk_warranty_registrations_registration`, `fk_purchase_request_items_request`).

## 8. Append-only tables

| Table | Why | Write rule |
|---|---|---|
| `audit_logs` | Who changed what, for compliance | insert and find only; no update, no delete |
| `inventory_movements` | Explains every quantity | insert only; balances change in the same transaction |
| `warranty_decisions` | Explains every eligibility result | insert only; a new decision supersedes by time |
| `case_status_history` | Transition evidence | insert only |
| `work_order_status_history` | Transition evidence | insert only |

The schema cannot revoke `UPDATE` on a table by itself. In development the app connects as the schema owner, so the guarantee is the repository API: these tables expose insert/find only. Production should run the API under a role with `INSERT, SELECT` on these five tables and no `UPDATE/DELETE`; migrations run as a separate owner. That split belongs to NEXUS/AEGIS.

The seed respects this: re-running it uses `ON DUPLICATE KEY UPDATE id = id`, a no-op that leaves history and ledger rows byte-identical.

## 9. Tenancy

Every tenant table has `organization_id NOT NULL` with an FK to `organizations.id`. Exceptions, all documented:

- `organizations` itself has no tenant column.
- `permissions`, `roles` (system rows have `organization_id NULL`), `role_permissions`, `user_roles`, `sessions`, `invitations` and `password_reset_tokens` are identity primitives reached through the user.
- `audit_logs.organization_id` is nullable so a failed login can be recorded before a tenant is resolved.

The API must add `eq(table.organizationId, ctx.organizationId)` to every repository query. The schema supports it with a leading `organization_id` index on each tenant table.

## 10. Transaction boundaries

These operations must be one database transaction. No network call (S3, Redis, email) belongs inside them; outbox rows carry the follow-up work.

| Operation | Rows written | Lock order |
|---|---|---|
| Create case | `service_cases`, `case_status_history`, `sla_instances`, `service_cases.sla_instance_id`, `outbox_events`, `audit_logs` | organizations (counter, `FOR UPDATE`) → service_cases |
| Transition case | `service_cases` (`version` check), `case_status_history`, `sla_instances` when the clock changes, `outbox_events`, `audit_logs` | service_cases (`FOR UPDATE`) → sla_instances |
| Create work order | `work_orders`, `work_order_status_history`, optional `work_order_tasks`, `outbox_events`, `audit_logs` | organizations (counter) → work_orders |
| Assign work order | `work_orders`, `technician_assignments`, `work_order_status_history`, `service_appointments` optional, `outbox_events` | work_orders → inventory_balances (only if parts are reserved) |
| Reserve stock | `inventory_reservations`, `inventory_balances.quantity_reserved`, `inventory_movements` (`RESERVE`), `work_order_parts`, `outbox_events`, `audit_logs` | inventory_balances (`FOR UPDATE`, ordered by `part_id`) → inventory_reservations |
| Consume stock | reservation status, `inventory_balances` on hand and reserved, `inventory_movements` (`CONSUME`), `work_order_parts`, `outbox_events` | inventory_balances (`FOR UPDATE`) → inventory_reservations |
| Receive purchase or transfer | `purchase_requests`/`inventory_transfers` status, `inventory_balances`, `inventory_movements` (`RECEIPT`/`TRANSFER_IN`), `outbox_events` | purchase_requests or inventory_transfers → balances ordered by `part_id` |
| Warranty decision | `warranty_claims` status, `warranty_decisions` insert, `outbox_events`, `audit_logs` | warranty_claims (`FOR UPDATE`) → warranty_decisions |
| Publish report | `service_reports`, `files` (optional signature/PDF), `outbox_events`, `audit_logs` | service_reports (unique `work_order_id`) |
| Accept invitation | `users`, `user_roles`, `invitations`, optional `sessions`, `audit_logs` | users → invitations |
| Login | `sessions` insert, `users.last_login_at`, `audit_logs` | users → sessions |

Rules:

1. Allocate human numbers inside the transaction: lock the organization row, read and increment `settings.counters`, write the row. The unique index is the final guard.
2. Optimistic concurrency: `service_cases.version` and `work_orders.version`; the update is `WHERE id = ? AND organization_id = ? AND version = ?` and sets `version = version + 1`. Zero rows means `412 PRECONDITION_FAILED`.
3. Lock balances in ascending `part_id` order when a transaction touches more than one part. This is the only place multiple rows are locked, and the order prevents deadlocks between two repairs taking the same parts.
4. The seed inserts a case and its SLA instance in two steps because the two tables point at each other: case with `sla_instance_id NULL`, SLA with `case_id`, then the case pointer is set. The API service will do the same inside its transaction.
5. A failed CHECK or FK aborts the transaction; the API maps `ER_NO_REFERENCED_ROW_2` to `409 CONFLICT`, `ER_CHECK_CONSTRAINT_VIOLATED` to `422 VALIDATION_FAILED`, and deadlock `ER_LOCK_DEADLOCK` to a retryable `409`.

## 11. Seed

`npm run db:seed` loads the demo tenant.

- **Identity.** 1 organization, 4 departments, 11 system roles, 42 permissions, 211 role-permission grants, 14 users covering all 11 roles (owner, admin, manager, agent, dispatcher, 2 technicians, warehouse manager, inventory staff, warranty officer, 3 customers, platform admin).
- **Catalog.** 3 brands, 3 categories, 6 models, 12 products (all air-conditioning equipment, 5 sold, 1 returned), 5 registrations, 4 warranty registrations (3 active, 1 expired), 4 policies, 2 service contracts.
- **Service.** 8 cases, one in each of NEW, TRIAGED, APPROVED, IN_PROGRESS, WAITING_FOR_PARTS, ESCALATED, RESOLVED, CLOSED; 6 work orders across DRAFT, ASSIGNED, IN_PROGRESS, PENDING_INSPECTION, COMPLETED, CANCELLED; the completed order has a diagnosis, result, tasks, consumed part, appointment, published report and 5-star feedback; 2 warranty claims with immutable decisions.
- **People and stock.** 5 skills, 2 technicians, 7 skill links, 2 certifications, 12 availability rows, 2 territories, 1 approved leave; 2 warehouses, 3 locations, 20 parts, 30 balances, 22 ledger movements, 2 reservations, 2 suppliers, 1 purchase request with 3 lines, 1 transfer in transit.
- **SLA and comms.** 1 business calendar (Mon–Fri 08:30–17:30 Bangkok), 2 holidays, 4 policies, 8 instances, 2 escalation rules; 3 knowledge categories and 4 articles; 1 notification template, 3 notifications, 3 deliveries, 4 preferences, 3 outbox events.

Determinism and idempotency:

- Every id is `uuid5("aftercare.seed.v1:" + key)` implemented with SHA-1 in `src/seed/ids.ts`, so the same key gives the same id on every machine and run.
- All rows are inserted with `ON DUPLICATE KEY UPDATE id = id`. A second run changes no row, including append-only tables.
- Timestamps are fixed around 2026-11-30 so screenshots and tests are stable. The seed does not advance with the wall clock.
- The password comes from `SEED_DEMO_PASSWORD` in `.env` and is hashed with scrypt (`N=16384, r=8, p=1`, 16-byte salt, 64-byte key). Encoded form: `scrypt$16384$8$1$<salt hex>$<key hex>`; `verifyPassword()` is exported for the API. No password is stored in this document or in the repository.
- AI tables are intentionally empty because `AI_ENABLED=false`; the tables exist for the provider abstraction.

## 12. Verification evidence

Commands run on 2026-11-30 against the Docker MySQL at `127.0.0.1:3306`:

| Command | Result |
|---|---|
| `npm run build -w @aftercare/db` | exit 0, `dist/` contains 76 emitted files |
| `npm run typecheck -w @aftercare/db` | exit 0 |
| `npm run test -w @aftercare/db` | 6 tests pass (76 tables present, deterministic ids, scrypt verify) |
| `npm run generate -w @aftercare/db` | `0000_*.sql` (76 tables), then "No schema changes, nothing to migrate" on re-run |
| `npm run migrate -w @aftercare/db` | applied in ~10–12 s, 1 row in `__drizzle_migrations` |
| `npm run seed -w @aftercare/db` | 581 rows; second run 581 rows, 145 ms |
| `information_schema` | 76 tables, 193 FKs, 61 CHECKs, 457 index column entries |
| CHECK test | `quantity_reserved > quantity_on_hand` rejected with `ERROR 3819` |
| Password test | seeded hash matches `SEED_DEMO_PASSWORD`, wrong password rejected |
| `npm run generate` after the last change | no schema changes |

## 13. Limits and follow-ups

1. **Runtime grants.** Append-only is enforced by repository shape in dev, not by MySQL privileges. Split migration and runtime users before any shared environment.
2. **Counter allocation.** `organizations.settings.counters` is seeded and documented, but the allocation code lives in the API. The schema only guarantees the unique human number.
3. **Contract drift to reconcile.** `PRODUCT_STATUSES` in `@aftercare/shared` does not match `products.status`. ORACLE owns the decision; the database follows `DATA_MODEL_CONTRACT.md`.
4. **Global contract number.** `service_contracts.contract_number` is unique across tenants. If multi-tenant contract numbers are wanted, change it to `(organization_id, contract_number)` in a forward migration.
5. **No transfer lines.** `inventory_transfers` has no line table; `TRANSFER_OUT`/`TRANSFER_IN` movements are the line record (ADR-0004). Partial receipts are not modeled.
6. **Visibility vocabulary.** `product_documents.visibility` uses `INTERNAL/PUBLIC` because the contract left the values open. The same pair is used for knowledge articles.
7. **Seed dates are fixed.** That is intentional for deterministic demos; a later "living demo" will need a date-relative mode.
8. **AI data.** Tables and checks are ready, but no provider is configured and no execution rows are seeded.
9. **Read models.** Reporting reads across tables by design (ARCHITECTURE §4). If report queries slow down writes, add read models rather than denormalizing the operational tables.
