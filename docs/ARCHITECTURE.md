# AFTERCARE Architecture

Version 1.0, 2026-11-30. Owner ORACLE, reviewer AEGIS.
Binding for `apps/api`, `apps/web`, `packages/db` and `packages/shared`. The endpoint-level detail is in [API_CONTRACT.md](architecture/API_CONTRACT.md); the table and column contract is [DATA_MODEL_CONTRACT.md](architecture/DATA_MODEL_CONTRACT.md); the decisions behind this document are in [ADR/](architecture/ADR/).

## 1. Drivers and shape

AFTERCARE serves four surfaces from one backend: a customer portal, an operations console, a technician PWA, and public/auth pages. The domain is warranty and field service for organizations that sell, install and repair physical products.

The forces that decide the architecture:

| Force | Consequence |
|---|---|
| One product team, one deployable, one database | Modular monolith, not microservices |
| Warranty eligibility must be explainable and repeatable | Deterministic rules engine with a stored rule trace, no model call in the decision path |
| Stock, money and state transitions must not drift | Single MySQL primary, explicit transactions, append-only ledgers |
| Multi-tenant data with enterprise buyers | Organization scope enforced server-side on every query, not by UI |
| Technicians work on unreliable networks | Idempotent mutations, pull-based sync by `updatedSince`, PWA shell |
| AI is optional and untrusted | Provider abstraction, read-only tools, graceful `SERVICE_UNAVAILABLE` |
| Audit is a product feature | Append-only audit log written by the API, separate from application logs |

The style is a **modular monolith**: three processes (web, api, worker) built from one repository and one domain model, with hard module boundaries inside the API. A module may be extracted later, but nothing in v1 pays the distributed-systems tax.

**Non-goals for v1:** microservices, event sourcing, CQRS read stores, multi-region active-active, per-tenant database sharding, real-time collaborative editing, payment processing.

## 2. System context

```mermaid
flowchart LR
  subgraph Clients
    P[Customer portal<br/>Nuxt SSR + browser]
    O[Operations console<br/>Nuxt SSR + browser]
    T[Technician PWA<br/>Nuxt + service worker]
  end

  W[apps/web<br/>Nuxt 4 server :3000]
  A[apps/api<br/>NestJS 12 :3001]
  K[apps/api worker<br/>BullMQ consumer]
  DB[(MySQL 8.4 :3306)]
  R[(Redis 7 :6379)]
  S[(S3 :8333<br/>SeaweedFS local)]
  M[Email / webhook receivers]
  AI[External AI provider<br/>optional]

  P --> W
  O --> W
  T --> W
  W -->|/api/v1 JSON + cookies<br/>Socket.IO| A
  A --> DB
  A --> R
  A --> S
  A -.->|publish after commit| R
  R --> K
  K --> DB
  K --> S
  K --> M
  A -.->|server-side calls only| AI
```

External services are optional except MySQL, Redis and S3. With no email provider, in-app notifications still work and email deliveries are recorded as failed with a reason. With no AI provider, every AI endpoint returns `SERVICE_UNAVAILABLE` and the rest of the product is unaffected.

## 3. Process topology

| Process | Entry | Port | Responsibilities | State |
|---|---|---|---|---|
| `web` | `apps/web/.output/server/index.mjs` | 3000 | Nuxt SSR, static assets, `/api` proxy in dev, PWA manifest and service worker | Stateless |
| `api` | `apps/api/dist/main.js` | 3001 | REST `/api/v1`, Swagger `/api/docs`, Socket.IO gateway, auth, all synchronous domain work | Stateless; session state in MySQL, counters in Redis |
| `worker` | `apps/api/dist/worker.js` | none | BullMQ consumers: outbox dispatch, notifications, SLA ticks, report rendering, reservation expiry, webhooks | Stateless; BullMQ locks in Redis |

All three run the same Node 22 image family. The API and worker share `@aftercare/db`, `@aftercare/shared` and the same configuration schema; they differ only in bootstrap.

Rules that keep the split honest:

1. The API request path does no work that can exceed two seconds except a synchronous AI call, which is capped at 60 seconds.
2. PDF rendering, email, webhooks, outbox dispatch and SLA evaluation run only in the worker.
3. The worker never serves tenant HTTP traffic. It exposes no public port.
4. No process keeps authoritative state in memory. Restarting any process loses nothing.

```mermaid
flowchart TB
  LB[Reverse proxy / TLS] --> WEB[web :3000]
  LB --> API[api :3001]
  WEB -->|SSR fetch| API
  API --> MYSQL[(MySQL primary)]
  API --> REDIS[(Redis)]
  API --> S3[(S3 bucket aftercare)]
  API -->|Socket.IO| BROWSER[Browsers]
  WORKER[worker] --> MYSQL
  WORKER --> REDIS
  WORKER --> S3
  WORKER -->|SMTP / HTTPS webhook| OUT[External receivers]
  REDIS -->|BullMQ jobs| WORKER
  WORKER -->|domain events on Redis pub/sub| API
  API -->|emit to rooms| BROWSER
```

## 4. Modules

The API is divided into modules with explicit ownership of tables. A module owns its tables; no other module writes them.

| Module | Owns | Exposes to other modules | Publishes |
|---|---|---|---|
| `PlatformModule` | none | config, DB pool, Redis, S3 client, logger, clock, health | - |
| `IdentityModule` | organizations, departments, users, roles, permissions, role_permissions, user_roles, sessions, invitations, password_reset_tokens | `CurrentUser`, permission resolution, user lookup, org settings | `user.invited`, `user.suspended`, `session.revoked` |
| `FilesModule` | files | presign, verify, signed download, orphan cleanup | - |
| `CatalogModule` | brands, product_categories, product_models, products, product_documents | product and model lookup by id/serial/qr | `product.scrapped` |
| `RegistrationModule` | product_registrations | registration lookup, ownership transfer | `registration.activated`, `registration.transferred` |
| `WarrantyModule` | warranty_policies, warranty_registrations, service_contracts, warranty_claims, warranty_decisions | `evaluateEligibility()`, `decideClaim()` | `warranty.decided` |
| `CasesModule` | service_cases, case_status_history, case_comments, case_attachments | `getCase()`, `assertCaseOpen()` | `case.created`, `case.transitioned` |
| `WorkOrdersModule` | work_orders, work_order_status_history, work_order_tasks, work_order_parts, repair_diagnoses, repair_results, service_reports | `getWorkOrder()`, `assertExecutable()` | `work_order.assigned`, `work_order.transitioned`, `work_order.completed`, `report.published` |
| `TechniciansModule` | technicians, skills, technician_skills, certifications, technician_availability, technician_time_off, service_territories, technician_territories | `findAvailable()`, `scoreTechnicians()` | `technician.status_changed` |
| `DispatchModule` | technician_assignments, service_appointments, service_feedback | assignment and appointment operations, board queries | `appointment.changed`, `assignment.changed` |
| `InventoryModule` | warehouses, warehouse_locations, parts, inventory_balances, inventory_movements, inventory_reservations, suppliers, purchase_requests, purchase_request_items, inventory_transfers | `reserve()`, `release()`, `consume()`, balance reads | `inventory.low_stock`, `inventory.reservation_expired`, `inventory.received` |
| `SlaModule` | business_calendars, business_holidays, sla_policies, sla_instances, escalation_rules | `startClock()`, `pause()`, `resume()`, `onFirstResponse()`, `onResolved()` | `sla.at_risk`, `sla.breached` |
| `NotificationsModule` | notification_templates, notifications, notification_deliveries, notification_preferences, webhook_endpoints, outbox_events | `notify()` writes outbox in caller transaction | `notification.requested` |
| `KnowledgeModule` | knowledge_categories, knowledge_articles, knowledge_documents, document_versions | article lookup, public search | `knowledge.published` |
| `ReportsModule` | none (read-only) | KPI and export queries | `report.export_ready` |
| `AiModule` | ai_providers, ai_models, ai_sessions, ai_executions, ai_tool_calls, ai_evaluations | `assistant()` | `ai.execution_completed` |
| `AuditModule` | audit_logs | `record()` used by interceptor | - |
| `PortalModule` | none | customer-facing composition, ownership scoping | - |
| `AdminModule` | none | platform-admin cross-tenant operations, outbox and queue operations | - |

`AuditModule` is written to by an interceptor, not imported by domain code. `ReportsModule` reads across modules through SQL read-only queries; it never writes and never participates in a business transaction. That is the single allowed exception to table ownership, documented in ADR-0001.

### 4.1 Dependency direction

```mermaid
flowchart LR
  SHARED[packages/shared<br/>enums, permissions, types]
  PLATFORM[Platform]
  IDENTITY[Identity]
  FILES[Files]
  CATALOG[Catalog]
  REG[Registration]
  WARRANTY[Warranty]
  CASES[Cases]
  WO[Work orders]
  TECH[Technicians]
  DISPATCH[Dispatch]
  INV[Inventory]
  SLA[SLA]
  NOTIF[Notifications]
  KNOW[Knowledge]
  AI[AI]
  REPORT[Reports]
  AUDIT[Audit]

  PLATFORM --> SHARED
  IDENTITY --> PLATFORM
  FILES --> PLATFORM
  CATALOG --> PLATFORM
  CATALOG --> FILES
  REG --> CATALOG
  REG --> WARRANTY
  WARRANTY --> REG
  WARRANTY --> CATALOG
  CASES --> WARRANTY
  CASES --> REG
  CASES --> SLA
  WO --> CASES
  WO --> TECH
  WO --> INV
  WO --> FILES
  DISPATCH --> WO
  DISPATCH --> TECH
  INV --> PLATFORM
  SLA --> NOTIF
  NOTIF --> IDENTITY
  KNOW --> FILES
  AI --> CASES
  AI --> WO
  AI --> KNOW
  REPORT --> PLATFORM
  AUDIT --> PLATFORM
```

Arrows mean "may call the published provider of". They never mean "may import the other module's repository or schema file".

The rules:

1. A module's controller, service, repository and DTOs are private. Only providers exported from the module are callable.
2. No module imports another module's repository. Cross-module reads go through the owner's service, a read model, or a port interface.
3. Cross-module writes happen through the owner's service inside the caller's transaction where atomicity is required, or through an outbox event where eventual consistency is acceptable.
4. `packages/shared` contains only pure types, enums, permission maps and state machines. It imports no runtime, no database and no NestJS.
5. `packages/db` owns the schema and migrations. Application code imports table definitions and the `db` client, but never runs DDL.

Three dependency cycles exist in the domain and are resolved with ports owned by the consumer:

- Registration needs warranty coverage at activation, and warranty needs registration data for eligibility. `RegistrationModule` declares `WarrantyCoveragePort`, implemented by `WarrantyModule`; `WarrantyModule` declares `RegistrationLookupPort`, implemented by `RegistrationModule`.
- Warranty needs a case id for claims, and cases need warranty eligibility. `WarrantyModule` declares `CaseLookupPort`; `CasesModule` implements it. Nothing in warranty imports cases.
- SLA needs case status and cases need the SLA clock. `SlaModule` exposes the clock operations; cases calls them. SLA reacts to later case events through the outbox, not by importing cases.

### 4.2 Layer contract inside a module

```
controller  -> HTTP only: route, guards, DTO validation, response mapping
service     -> use cases, transactions, permission-aware decisions, outbox writes
repository  -> Drizzle queries, always organization-scoped, no business rules
dto         -> class-validator DTOs with shared enum names only
```

Validation uses Nest `class-validator` DTOs on the API; the Nuxt forms mirror the rules. Zod remains the schema library for configuration and non-HTTP contracts. A DTO never accepts `organizationId` or `actorUserId` from the client.

## 5. Request pipeline, auth and tenancy

### 5.1 Pipeline order

Every request passes the following, in order:

1. `requestId` middleware: read `x-request-id` or generate a UUID, attach to the request and the response.
2. Helmet, CORS with credentials and an exact origin allowlist, JSON body limit 1 MiB.
3. Rate limiter, keyed by IP and, when authenticated, by user.
4. Cookie parser.
5. Session guard: load the session, user, roles and permissions; attach `CurrentUser`; populate `AsyncLocalStorage` with `{ requestId, organizationId, userId, isPlatformAdmin }`. Public routes skip this.
6. CSRF guard on every non-GET, except the exempt public auth routes.
7. Organization guard: resolve the tenant scope. A normal user gets the organization from the session only. A platform admin gets it from the explicit admin route parameter.
8. Permission guard: check the route's declared permission against the union of the user's role permissions. `PLATFORM_ADMIN` bypasses the check but every admin request is audited.
9. Validation pipe: strip unknown keys, reject unknown keys on writes, coerce query strings.
10. Controller, then the success interceptor (envelope, pagination meta) and the audit interceptor.
11. Exception filter: map to the error envelope, including `requestId`.

```mermaid
sequenceDiagram
  participant B as Client
  participant M as Middleware
  participant SG as Session guard
  participant OG as Org guard
  participant PG as Permission guard
  participant H as Handler
  participant DB as MySQL
  participant AU as Audit

  B->>M: request + cookies + x-request-id
  M->>SG: after helmet, CORS, rate limit, cookie parse
  alt public route
    SG-->>H: continue without user
  else authenticated
    SG->>DB: session by token hash, join user and roles
    DB-->>SG: session + user + permissions
    SG->>SG: check expiry, revoked, org status
    SG-->>OG: CurrentUser + AsyncLocalStorage
    OG->>PG: organization scope
    PG->>H: permission granted
  end
  H->>DB: tenant-scoped query
  H->>AU: audit row in same transaction for mutations
  H-->>B: { data, meta } + x-request-id
```

### 5.2 Login and session flow

The session is a server-side record, not a signed token. The cookie carries an opaque 32-byte random value; only its SHA-256 hash is stored in `sessions.token_hash`.

```mermaid
sequenceDiagram
  participant B as Browser
  participant A as API
  participant DB as MySQL
  participant R as Redis

  B->>A: POST /auth/login { email, password, organizationSlug? }
  A->>R: rate limit 10/min per IP + email
  A->>DB: users by email (and org when slug given)
  alt multiple organizations share the email and no slug
    A-->>B: 400 VALIDATION_FAILED { field: organizationSlug }
  else one match
    A->>A: scrypt verify, timing-safe
    A->>DB: insert session (token hash, ip, ua, expires 7d)
    A-->>B: Set-Cookie aftercare_session (httpOnly, SameSite=Lax)<br/>Set-Cookie aftercare_csrf (readable)<br/>{ data: SessionUser }
  end
```

Login lookup: `users` is unique on `(organization_id, email)`, not on email alone. The login body accepts an optional `organizationSlug`. With one matching active user the login proceeds; with several the API returns `VALIDATION_FAILED` with `details.field = "organizationSlug"` and the form asks for the workspace. Invitation links always include the organization, so invited users never see this branch.

Session rules:

- Expiry: 7 days from creation, sliding. `last_seen_at` is updated at most once every 5 minutes to avoid a write per request.
- Revocation: logout, password change, password reset, user suspension and organization suspension all set `revoked_at` and clear the cookie.
- Cookie: `aftercare_session`, `httpOnly`, `SameSite=Lax`, `Secure` when `NODE_ENV=production`, `Path=/`.
- CSRF: `aftercare_csrf` is readable by JavaScript; every non-GET sends `x-csrf-token`. The API compares it with the cookie using a timing-safe compare and also checks `Origin` when present. Login, register, forgot-password and reset-password are exempt because they cannot rely on a prior session.
- Password hashing: `node:crypto` scrypt, N=16384, r=8, p=1, 16-byte salt, 64-byte key. Verification uses `timingSafeEqual`. Hash parameters are stored in the encoded hash so they can be raised later without a flag day.
- Password reset: 32-byte token, SHA-256 hash stored, 30-minute expiry, single use. The endpoint always returns `202` to avoid account enumeration.
- Invitations: 32-byte token, hash stored, 7-day expiry, role fixed at invite time. Acceptance sets the password, activates the user, assigns the role and revokes the invitation in one transaction.
- Session listing and revocation are self-service; a user can revoke their own sessions but not another user's.

### 5.3 Tenancy enforcement

Every tenant table has `organization_id NOT NULL`. The following rules are enforced in code and covered by tests:

1. `organizationId` comes from the session context, never from a body, query or path.
2. Every repository method takes the tenant context as its first argument. The repository helper adds `eq(table.organizationId, ctx.organizationId)` to every query, including joins.
3. A resource fetched by id is filtered by both id and organization. Cross-tenant access returns `404 NOT_FOUND`, not `403`, so ids cannot be enumerated.
4. Related ids in a request body (product, case, work order, warehouse, part) are verified to belong to the same organization before use. A foreign key alone does not prove tenant ownership.
5. Platform admins are the only cross-tenant path. They use `/admin/*` endpoints, must name the target organization explicitly, and every call is audited with `actor.platformAdmin = true`.
6. Organization suspension revokes all sessions and makes login fail with `403 FORBIDDEN`.
7. Tests include a two-organization fixture; at least one test per module proves that a user from organization A cannot read or mutate a row from organization B.

The `sessions` and `password_reset_tokens` tables are not tenant tables. They are reached through the user, and the user carries the organization.

### 5.4 Permissions

Permissions are `<resource>:<action>` and come only from `packages/shared/src/identity.ts`. The database `permissions` and `role_permissions` tables are seeded from that file; the guard reads the union of the user's roles, so an organization can grant a narrower or wider custom role without a code change. System roles are immutable; custom roles are organization-scoped.

The API checks permissions, not roles, except where a state machine names roles explicitly (`CASE_TRANSITIONS`, `WORK_ORDER_TRANSITIONS`). Those maps are the second check: a user needs the route permission and a role allowed by the transition.

## 6. Data access and transactions

- Drizzle ORM 0.45 with `mysql2`. Repositories use the typed schema from `@aftercare/db`.
- MySQL 8.4, InnoDB, `utf8mb4`, `REPEATABLE READ` default isolation.
- All timestamps are `datetime(3)` in UTC. Presentation converts to the organization timezone (default `Asia/Bangkok`); SLA math uses the business calendar timezone.
- Money is `decimal(14,2)` and crosses the API as a string with two decimals. No floating point anywhere in the money path.
- IDs are UUID v4 generated in application code with `crypto.randomUUID()`. There is no auto-increment business key.
- Human numbers (`case_number`, `wo_number`, `report_number`, `request_number`, `contract_number`) are allocated inside the business transaction from a per-organization, per-year counter stored in `organizations.settings.counters`. The organization row is locked with `SELECT ... FOR UPDATE`, the counter is incremented, the number is formatted (`CASE-2026-000123`), and the row is written in the same transaction. A unique index is the final guard.
- Optimistic concurrency: `service_cases.version` and `work_orders.version`. Mutating requests send `If-Match: "<version>"`. The update is `WHERE id = ? AND organization_id = ? AND version = ?` and sets `version = version + 1`; zero affected rows returns `412 PRECONDITION_FAILED` with the current version in `details`.
- Migrations: drizzle-kit generates SQL into `packages/db/migrations`; deployment runs `npm run db:migrate -w @aftercare/db` before the new API starts. Migrations are forward-only. A destructive change ships as expand, backfill, contract across releases.

Transaction boundaries that must be single transactions:

| Operation | Rows touched |
|---|---|
| Create case | `service_cases`, `case_status_history`, `sla_instances`, `outbox_events` |
| Transition case | `service_cases` (version check), `case_status_history`, `sla_instances` where relevant, `outbox_events` |
| Create work order | `work_orders`, `work_order_status_history`, optional tasks, `outbox_events` |
| Reserve stock | `inventory_reservations`, `inventory_balances.quantity_reserved`, `inventory_movements` (`RESERVE`), `outbox_events` |
| Consume stock | `inventory_reservations` status, `inventory_balances` on hand and reserved, `inventory_movements` (`CONSUME`), `work_order_parts` status |
| Receive transfer or purchase | `inventory_transfers` or `purchase_requests`, balances, movements (`TRANSFER_IN` / `RECEIPT`), `outbox_events` |
| Warranty decision | `warranty_claims`, `warranty_decisions` (immutable insert), `outbox_events` |
| Accept invitation | `users`, `user_roles`, `invitations`, `sessions` optional, `audit_logs` |
| Publish report | `service_reports`, `files`, `work_orders` optional, `outbox_events` |

Stock is the strictest case. A movement insert and the balance update share one transaction; the balance row is read with `SELECT ... FOR UPDATE`. `quantity_on_hand` and `quantity_reserved` have `CHECK >= 0` in the schema, and the service also checks before writing. Any attempt to take stock below zero fails with `409 INSUFFICIENT_STOCK` and rolls back the whole transaction.

## 7. Domain engines

### 7.1 Warranty eligibility

Eligibility is a pure function of stored data. It is deterministic, testable with table-driven fixtures, and returns a rule trace that is shown to the warranty officer and stored on the decision.

Inputs: product, product registration, warranty registration, policy, claim date, claimed category, requested parts and labor, prior claims.

Order of evaluation:

1. Registration exists, is `ACTIVE`, and belongs to the organization.
2. A `warranty_registrations` row exists and is not `VOID`.
3. Start date: from `policy.start_from` using purchase date, manufacture date or registration date. End date: start plus `duration_months` with end-of-month clamping.
4. Claim date falls inside `[start_date, end_date]`, inclusive.
5. Policy exclusions do not match the claimed category or part codes.
6. `covers_parts` and `covers_labor` cover what is requested.
7. Approved, non-rejected claim count is below `max_claims` when set.
8. Transfer: a transferred registration keeps the original dates unless the policy exclusions contain `transferable: false`.

The result is `{ eligible, policyId, startDate, endDate, reasons[], ruleTrace[] }`, where each trace entry is `{ rule, input, outcome, message }` in evaluation order. `warranty_decisions` stores it as JSON and is immutable. An LLM is never called in this path.

Policy selection at registration time is explicit or default: the client may pass `policyId`; otherwise the API uses `organizations.settings.defaultWarrantyPolicyId` when set and records `source = AUTO`. Extended warranty is a second `warranty_registrations` row with `source = EXTENDED`; the latest end date wins.

### 7.2 SLA clock

On case creation the SLA module selects the active policy matching priority and category (`applies_to_category` null matches any), creates one `sla_instances` row, and computes response and resolution due times by adding business minutes on the organization calendar: workdays from `business_calendars.workdays`, working hours from start/end time, minus `business_holidays`, in the calendar timezone.

- `first_response_at` is set by the first customer-visible comment or the first transition to `TRIAGED`, whichever comes first.
- Status becomes `AT_RISK` at 75 percent of the resolution window consumed, `BREACHED` when the due time passes, `MET` on resolution before the due time.
- `WAITING_FOR_CUSTOMER` and `WAITING_FOR_PARTS` pause the clock. `paused_minutes` accumulates business minutes; on resume the due times move by the paused business minutes.
- A 60-second worker tick evaluates open instances. It uses `jobId = sla:{instanceId}:{kind}:{dueAt}` so a retry cannot double-notify. Escalation rules fire notifications through the outbox.
- SLA status is derived, not hand-edited. Only pause and resume are explicit endpoints.

### 7.3 State machines

`CASE_TRANSITIONS` and `WORK_ORDER_TRANSITIONS` in `packages/shared` are the only source of allowed transitions and allowed roles. The service:

1. locks the row and checks `version`,
2. checks the permission required by the route,
3. checks the actor's role against the transition map,
4. writes the status history row and the new version,
5. writes the outbox event, all in one transaction.

A rejected transition returns `409 INVALID_TRANSITION` with `details.from`, `details.to` and `details.allowed`. The UI renders actions from the same map, but the API never trusts it.

### 7.4 Inventory ledger

`inventory_movements` is append-only and is the source of truth. `inventory_balances` is a cached projection updated in the same transaction, never edited directly. Movement types: `RECEIPT`, `ISSUE`, `RESERVE`, `RELEASE`, `CONSUME`, `RETURN`, `TRANSFER_OUT`, `TRANSFER_IN`, `ADJUSTMENT`.

A reservation increases `quantity_reserved` and writes a `RESERVE` movement with quantity 0 effect on hand; consumption decreases both on hand and reserved and writes `CONSUME`; release decreases reserved and writes `RELEASE`. Every movement stores `balance_after` so an auditor can replay the ledger.

## 8. Audit and outbox

### 8.1 Audit

`audit_logs` is append-only. There is no update or delete endpoint, and the repository exposes only `insert` and `find`.

Recorded on every authenticated mutation and every authentication event: login success and failure, logout, password change, reset, invitation, role change, organization change, and all business mutations. Each row stores `organization_id`, `actor_user_id` (nullable for failed login), `action` (`case.transitioned`, `inventory.movement_recorded`, `auth.login_failed`, ...), `entity_type`, `entity_id`, `before` and `after` JSON, `request_id`, `ip` and `user_agent`.

Redaction: never store passwords, password hashes, session tokens, CSRF tokens, invitation tokens, webhook secrets, AI credentials or file contents. Store field-level diffs for updates, not whole rows, when a row contains personal data.

A mutating service calls `AuditService.record(tx, ...)` inside its own transaction. The HTTP interceptor does not open a second transaction: it records authentication events and rejected requests after the fact. If the audit insert fails, the business transaction rolls back. Audit write failure is not swallowed; silently losing audit is worse than a failed mutation.

### 8.2 Outbox

Business transactions never publish directly to Redis or email. They insert an `outbox_events` row in the same transaction. A worker job dispatches pending rows.

```mermaid
sequenceDiagram
  participant S as Domain service
  participant DB as MySQL
  participant D as Outbox dispatcher
  participant Q as BullMQ
  participant H as Handler / gateway

  S->>DB: BEGIN
  S->>DB: business rows + status history
  S->>DB: INSERT outbox_events (PENDING)
  S->>DB: COMMIT
  D->>DB: SELECT ... FOR UPDATE SKIP LOCKED LIMIT 100
  D->>Q: add job with jobId = outbox:{eventId}
  D->>DB: status = PROCESSED, processed_at
  Q->>H: consume
  H->>H: notify, webhook, socket emit
```

Dispatch semantics:

- `SELECT ... FOR UPDATE SKIP LOCKED` lets more than one worker drain safely.
- `jobId = outbox:{eventId}` makes enqueue idempotent while the job exists; handlers are also idempotent by event id.
- The dispatcher marks a row `PROCESSED` once the job is enqueued. If Redis or the enqueue fails, it increments `attempts` and sets `available_at` with exponential backoff. After 8 attempts the row becomes `FAILED` and raises an operations alert.
- Handler failures are BullMQ failures, not outbox failures. The queue retries with its own backoff; after its attempts the job is failed and visible under `/admin/queues`, where an operator can retry it. Handlers are idempotent, so a retry is safe.
- Processed rows are deleted after 30 days by a maintenance job; failed rows are kept until resolved.
- Event payloads carry ids and the minimal changed fields, never full personal records.

Event catalog (subject to additive change):

| Event | Producer | Consumers |
|---|---|---|
| `case.created`, `case.transitioned` | Cases | Notifications, SLA, Realtime, Reports cache |
| `work_order.assigned`, `work_order.transitioned`, `work_order.completed` | Work orders | Notifications, Dispatch, Realtime |
| `appointment.changed`, `assignment.changed` | Dispatch | Notifications, Realtime |
| `warranty.decided` | Warranty | Notifications, Cases, Reports |
| `inventory.low_stock`, `inventory.received`, `inventory.reservation_expired` | Inventory | Notifications, Realtime |
| `sla.at_risk`, `sla.breached` | SLA | Notifications, Escalation, Realtime |
| `report.published` | Work orders | Notifications, Portal, Realtime |
| `notification.requested` | Notifications | Delivery worker |

## 9. Queue jobs

One BullMQ queue per workload, one worker process, concurrency set per queue. Redis is a transport and a lock store, not a system of record; every job can be re-run from database state.

| Queue | Trigger | Concurrency | Attempts / backoff | Idempotency |
|---|---|---|---|---|
| `outbox-dispatch` | repeat every 2 s | 1 | 3 / 5 s | `outbox:{eventId}` |
| `notifications` | `notification.requested` | 10 | 5 / exponential 1 s | `notification:{deliveryId}` |
| `webhooks` | event subscription | 5 | 5 / exponential 2 s | `webhook:{deliveryId}` |
| `sla-tick` | repeat every 60 s | 1 | 2 / 10 s | `sla:{instanceId}:{kind}:{dueAt}` |
| `reports-render` | publish request | 2 | 3 / 30 s | `report:{workOrderId}:{reportVersion}` |
| `reservations-expire` | repeat every 5 min | 1 | 2 / 30 s | `reservation:{reservationId}` |
| `warranty-expire` | repeat hourly, org-local midnight check | 1 | 2 / 60 s | `warranty-expire:{orgId}:{yyyy-mm-dd}` |
| `maintenance` | repeat daily 03:00 UTC | 1 | 2 / 60 s | `maintenance:{yyyy-mm-dd}` |

Rules:

- No job holds a database transaction open across network I/O. Read, close, act, write.
- Every consumer is safe to run twice. Status guards (`WHERE status = 'PENDING'`) and unique keys do the work.
- Job payloads contain ids, not row snapshots. The consumer re-reads current state.
- `queue.waitUntilReady()` and graceful shutdown drain in-flight jobs for 30 seconds.
- A dead-letter view is available to platform admins through `/admin/outbox`; failed jobs are retried from there.

## 10. Files and S3

Files never pass through the API as multipart bodies. The client asks for a presigned upload, uploads directly to S3, then registers the object.

```mermaid
sequenceDiagram
  participant C as Client
  participant A as API
  participant S as S3
  participant DB as MySQL

  C->>A: POST /files/presign { purpose, fileName, mimeType, sizeBytes }
  A->>A: validate mime, size, permission, org
  A->>R: store upload intent (fileId, key, size, mime) 1 h
  A-->>C: { fileId, uploadUrl, headers, expiresAt }
  C->>S: PUT uploadUrl (direct)
  C->>A: POST /files/complete { fileId }
  A->>S: HEAD object, verify size and checksum
  A->>DB: INSERT files row
  C->>A: attach fileId to case, report, product document
  A->>DB: attachment row, audited
```

- Bucket `aftercare`, created on boot if missing. Path style is enabled locally (`S3_FORCE_PATH_STYLE=true`).
- The presign call stores an upload intent in Redis (`file-intent:{fileId}`, 1 hour) with the key, expected size and MIME. `complete` verifies the object, inserts the `files` row and deletes the intent. The `files` table has no status column, so the intent is not a database row.
- Key layout: `org/{organizationId}/{purpose}/{yyyy}/{mm}/{fileId}-{safeName}`. The original name is metadata only; the key never contains user input unsanitized.
- Presigned upload TTL 15 minutes, download TTL 10 minutes. Downloads are issued only after an organization and entity permission check.
- No public objects and no public bucket policy. The `files` row is the authorization record.
- Limits: 25 MiB per object, MIME allowlist for images, PDF, plain text, CSV, and Office documents. Rejected types fail at presign and again at complete.
- Checksums are SHA-256, stored on the row. A mismatch deletes the object and fails the request.
- Orphans (object uploaded, row never completed, or row deleted) are removed by the daily maintenance job after 24 hours.
- Local storage is SeaweedFS, because the MinIO community images are unavailable in this environment. The adapter is S3-compatible; production points at AWS S3 or MinIO without code changes. See ADR-0007.
- No antivirus scan in v1. This is a recorded risk: files are served as downloads with `Content-Disposition: attachment` and a restrictive content type, never executed inline.

## 11. API conventions and errors

Base path `/api/v1`. JSON only. All ids are UUID strings. Dates are ISO-8601 UTC. Money is a decimal string.

Success:

```json
{ "data": {}, "meta": { "page": 1, "pageSize": 25, "total": 120, "totalPages": 5, "hasNext": true, "hasPrev": false } }
```

Error:

```json
{ "error": { "code": "VALIDATION_FAILED", "message": "Request body is invalid", "details": [{ "path": "email", "message": "Invalid email" }], "requestId": "9f2c..." } }
```

The error codes are exactly the `ErrorCode` union in `packages/shared/src/api.ts`.

| Code | HTTP | Used when |
|---|---|---|
| `VALIDATION_FAILED` | 400 | DTO validation, malformed query, bad file type |
| `UNAUTHENTICATED` | 401 | No session, expired session, revoked session |
| `INVALID_CREDENTIALS` | 401 | Login or password confirmation failed |
| `FORBIDDEN` | 403 | Authenticated but permission or role denied, organization suspended |
| `NOT_FOUND` | 404 | Missing row, or a row in another organization |
| `CONFLICT` | 409 | Duplicate unique value, appointment overlap, already decided |
| `INVALID_TRANSITION` | 409 | State machine rejects the transition |
| `INSUFFICIENT_STOCK` | 409 | Reservation or consumption would go negative |
| `RATE_LIMITED` | 429 | Throttler limit exceeded |
| `PRECONDITION_FAILED` | 412 | `If-Match` version mismatch |
| `INTERNAL_ERROR` | 500 | Unhandled failure; message is generic |
| `SERVICE_UNAVAILABLE` | 503 | AI not configured, dependency not ready |

Every response echoes `x-request-id`. Internal errors log the stack with the request id; the client receives the id and a generic message.

List conventions are in [API_CONTRACT.md](architecture/API_CONTRACT.md) section 2: `page`, `pageSize` (default 25, max 100), `sort`, `order`, `search`, plus module filters. Unknown sort fields are rejected rather than ignored.

Idempotency: `Idempotency-Key` is required on work-order creation, every stock mutation, purchase receipt and report publication. The key is scoped to organization, user and route, stored in Redis with a 24-hour TTL and the serialized response. A repeat returns the stored response with `Idempotency-Replayed: true`. Redis loss weakens replay protection but cannot corrupt stock: every movement is validated against a locked balance.

Rate limits: 100 requests per minute per IP globally; 10 per minute on login and forgot-password; 60 per minute on presigned uploads; 10 per minute on report exports; 20 per minute per user on AI chat. Limits return `RATE_LIMITED` with `Retry-After`.

## 12. Realtime

Socket.IO runs on the API process, namespace `/ws`, path `/socket.io`. The handshake reuses the session cookie; unauthenticated sockets are disconnected before joining a room.

Rooms:

- `org:{organizationId}` - all staff of an organization
- `user:{userId}` - personal notifications
- `case:{caseId}` - users with case access
- `work-order:{workOrderId}` - assigned technician, dispatcher, manager
- `portal:{customerUserId}` - the customer's own updates

Events: `case.created`, `case.updated`, `case.transitioned`, `work_order.assigned`, `work_order.transitioned`, `appointment.changed`, `inventory.low_stock`, `sla.at_risk`, `sla.breached`, `report.published`, `notification.created`, `ai.execution_completed`.

Delivery is at-least-once and unordered; clients reconcile with a fetch by id or by `updatedSince`. Events are emitted only after the outbox dispatcher processes the committed event, never inline before commit. The worker publishes to Redis channel `aftercare:events`; every API instance subscribes and emits to its local sockets. This keeps one code path for single-node and multi-node.

With more than one API instance, add `@socket.io/redis-adapter` and sticky sessions at the proxy. Until then, run one API instance.

## 13. Observability

Logs: structured JSON to stdout, one line per request and one per job. Fields: `time`, `level`, `service`, `requestId`, `organizationId`, `userId`, `method`, `path`, `status`, `durationMs`, `jobName`, `jobId`, `attempt`. Never log bodies, cookies, authorization headers, tokens, passwords, file contents or AI prompts in full (AI prompt excerpts are stored deliberately in `ai_executions` with a length cap and access control).

Metrics, exposed at `/metrics` on the API and worker behind an internal bind or basic auth:

- `http_requests_total{method,route,status}`
- `http_request_duration_seconds{route}` histogram
- `db_pool_connections{state}`
- `queue_jobs{queue,state}` and `queue_job_duration_seconds{queue}`
- `outbox_backlog` and `outbox_failed`
- `sla_instances{status}` and `sla_breaches_total`
- `ai_executions_total{status}` and `ai_cost_usd_total`

Health: `GET /health/live` returns process liveness with no dependency checks. `GET /health/ready` checks a `SELECT 1`, a Redis `PING` and S3 head-bucket; any failure returns `503` with the failing dependency named. Compose and the load balancer use `/health/ready` for traffic and `/health/live` for restart decisions.

Alerts: readiness failing for 2 minutes, 5xx rate above 1 percent for 5 minutes, outbox backlog above 1000 or any `FAILED` older than 15 minutes, queue failed jobs above 50, SLA breach rate above the configured threshold, disk above 80 percent.

Audit is not observability. Audit answers "who changed what"; logs answer "what did the process do". They are stored separately and have different access rules.

## 14. Security posture

- TLS terminates at the proxy. HSTS in production. Secure cookies in production.
- CORS: exact origin allowlist from `CORS_ORIGINS`, credentials enabled, no wildcard with credentials.
- Helmet defaults, plus a content security policy for the web app. Swagger is disabled in production or protected by platform admin.
- Body limit 1 MiB JSON; file limit 25 MiB; request timeout 30 s; database statement timeout 15 s.
- scrypt passwords, timing-safe comparisons, generic login errors, rate limiting, account lockout after repeated failures is handled by the rate limiter in v1.
- Tenant isolation and IDOR checks are described in section 5.3 and tested per module.
- Webhooks are outbound HTTP to user-supplied URLs: allow only `https` in production, block loopback, link-local and private ranges after DNS resolution, set a 10 s timeout and never follow redirects. This is an SSRF control, not an optional hardening.
- AI tools are read-only and cannot change warranty, stock, money or case state. The tool layer has no write methods at all. See ADR-0008.
- Secrets come from environment variables or the OpenBot Vault. `ai_providers.credential_ref` stores the name of an environment variable, never the secret. Webhook secrets are write-only and returned once at creation.
- Uploaded files are untrusted: MIME allowlist, size limit, checksum, attachment disposition, no inline rendering, no server-side execution.
- Dependency and container scanning run in CI. No secrets in the repository; `.env` is ignored.

## 15. Scaling limits

These are v1 design limits, chosen so the system fails predictably. They are not benchmark results; the load test that validates the throughput target is a separate QA task.

| Limit | v1 value | Reason | Revisit when |
|---|---|---|---|
| API instances | 1 | Socket.IO in-memory adapter, in-memory throttler | Need >1 for availability; add Redis adapter and sticky sessions |
| Worker instances | 1 | Simple operations; BullMQ is already safe to scale | Queue lag above 60 s sustained |
| MySQL | single primary | Transactions and stock correctness | Read volume or reporting load competes with writes |
| DB pool per API | 20 connections | Leaves headroom on a small primary | Pool wait time above 50 ms at p95 |
| Page size | 25 default, 100 max | Bounded memory and query time | A screen genuinely needs more; add export instead |
| JSON body | 1 MiB | Avoid memory abuse | Bulk import becomes a feature |
| File | 25 MiB | Presign path, no streaming through API | Media or video uploads |
| Request timeout | 30 s | Keeps sockets healthy | Long exports; move them to jobs |
| AI request | 60 s | Provider latency, user patience | Streaming chat with cancellation |
| Reservation TTL | 24 h default | Parts held for a scheduled job | Configurable per organization |
| Audit retention | indefinite in v1 | Enterprise audit expectation | Legal retention policy is agreed |
| Processed outbox retention | 30 days | Replay window | A consumer needs a longer replay |

Throughput target: 50 requests per second sustained at p95 under 300 ms for read-heavy console traffic on a 2 vCPU / 2 GB API container, with the worker on the same host. Validate before release; do not quote it as measured until then.

The first bottlenecks, in order: MySQL connection pool and slow reporting queries; Socket.IO fan-out on a single API; report PDF rendering competing with notification jobs; S3 presign throughput. Each has a known next step: read replica for reports, Redis Socket.IO adapter plus a second API, a separate worker queue with higher concurrency, and CDN or direct upload for large files.

## 16. Deployment

Local and small production use Docker Compose:

```mermaid
flowchart LR
  subgraph compose[Docker Compose]
    WEB[web]
    API[api]
    WORKER[worker]
    MYSQL[(mysql)]
    REDIS[(redis)]
    S3[(seaweedfs)]
  end
  WEB --> API
  API --> MYSQL
  API --> REDIS
  API --> S3
  WORKER --> MYSQL
  WORKER --> REDIS
  WORKER --> S3
```

Deploy order: migrate, start worker, start API, start web. A failed migration stops the deploy. The API refuses to start when `DATABASE_URL`, `REDIS_URL`, `SESSION_SECRET` or S3 settings are missing; configuration is validated by Zod at boot.

Rollback: application images roll back; migrations do not. Every migration must be compatible with the previous application version for one release (expand/contract), so a rollback never needs a down migration.

Environment matrix and exact commands live in `docs/DEPLOYMENT.md` (NEXUS). This document defines what the processes need, not how the host is provisioned.

## 17. Open risks

| Risk | Impact | Mitigation / owner |
|---|---|---|
| No antivirus on uploads | Malware distribution | MIME allowlist, attachment disposition, size limit; add scanning before public launch (AEGIS) |
| Redis-backed idempotency | Replay window lost on Redis flush | Stock still guarded by DB transactions; document and monitor Redis persistence (FORGE) |
| Single API instance | Downtime during deploy | Rolling restart, health checks; add Redis adapter before horizontal scaling (NEXUS) |
| Email provider not chosen | Notifications stay in-app | Delivery rows record `FAILED` with reason; product works without email (ATLAS) |
| In-memory rate limiter | Limits per instance | Acceptable at one API; move counters to Redis when scaled (FORGE) |
| No load test yet | Throughput target unproven | QA load test before READY_FOR_RELEASE (SENTINEL) |
| Reporting SQL reads across modules | Coupling to schema | Read-only, reviewed with schema changes; extract read models if it slows writes (ORACLE) |

## 18. Related documents

- [API_CONTRACT.md](architecture/API_CONTRACT.md) - endpoints, permissions, payload shapes, errors, websocket events.
- [DATA_MODEL_CONTRACT.md](architecture/DATA_MODEL_CONTRACT.md) - tables, columns, indexes, append-only rules.
- [ADR/0001](architecture/ADR/0001-modular-monolith.md) through [ADR/0008](architecture/ADR/0008-ai-provider-abstraction.md).
- `docs/PRODUCT_REQUIREMENTS.md` - business rules and acceptance criteria (NOVA).
- `docs/research/TECHNOLOGY_DECISIONS.md` - verified framework versions and traps (SCOUT).
- `docs/DEPLOYMENT.md`, `docs/OPERATIONS.md` - runtime operations (NEXUS).
