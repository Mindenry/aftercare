# AFTERCARE Foundation Review

Task: AFTERCARE-001-T13 phase 1 + phase 2/3 fix-wave review + contract reconciliation
Owner: ORACLE. Reviewer: ATLAS. Security gate: AEGIS (separate task).
Date: 2026-11-30. Repo: `C:/Users/Administrator/OpenBot/Shared/projects/aftercare`.

## Verdict

| Area | Verdict | Blocking findings |
|---|---|---|
| VAULT schema and migration (T06) | **APPROVE** | 0 schema-blocking; 5 non-blocking notes |
| FORGE API foundation (T07 phase 1) | **APPROVE (round 3)** | B-01..B-04 closed; R-04 low catalog-list residual |
| Phase 2/3 fix wave | **APPROVE** | B-02/B-04/F-15/F-17 closed; see phase 3 table |
| Contract reconciliation | **DONE** | API contract and architecture updated; code unchanged by ORACLE |

The schema remains a faithful implementation of the data model contract: 76 domain tables, 193 foreign keys, 61 check constraints, correct decimal and UTC choices, every tenant table carrying `organization_id` with an FK and an organization-leading index, and the append-only tables shaped as append-only. Round 3 closes the role escalation (B-01), case creation (B-03), the customer catalog/knowledge leaks in detail (B-02), the file permission regression (B-04), eligibility (F-15) and the webhook private-address control (F-17). One low residual remains: the staff product list and serial lookup still return all catalog units to a customer.

**Release recommendation: APPROVE with one non-blocking catalog-list residual (R-04).** The schema does not need a redesign.

## Phase 3 status (round 3)

Tested snapshot: git HEAD `37849922b145f356483f8c5e00e8f0411372c2d8`, build after `npm run build -w @aftercare/api`, `apps/api/dist/main.js` SHA-256 `B939C87892AC1D35AB8B74436B97163B5CA4EB906ED4CBDF3AACEA1A26EB85FE`, API `:3951` with `NODE_ENV=test` (not NEXUS ports 3000/3001), health `{db:ok,redis:ok,s3:ok}`.

| Finding | Round 3 status | Evidence |
|---|---|---|
| B-01 role / invitation escalation | **CLOSED** | Reserved `ORG_OWNER` create `400`; `PLATFORM_ADMIN` invite `403`; role with `org:update` by admin `403`; `ORG_OWNER` assignment `403`; admin permissions exclude `org:update`. |
| B-02 customer row isolation | **CLOSED** | Foreign case/registration/claim/eligibility `404`; foreign product detail `404`; own product include returns 1 registration + 1 warranty; customer knowledge list is 1 `PUBLISHED/PUBLIC`; internal and draft article `404`. Residual R-04 below is catalog-list metadata, not customer-linked data. |
| B-03 case creation | **CLOSED** | `POST /cases` `201` with `slaInstanceId`; case inserted with null SLA, then instance, then link in one transaction. |
| B-04 file authorization | **CLOSED** | Customer own-case presign `201`, foreign `404`; technician own work-order presign `201`, foreign `404`; complete/attach/download flow `201/201/200`; foreign download `404`; delete customer `403`. |
| F-15 eligibility | **CLOSED** | Product-registration eligibility own `200` `eligible=true`; foreign `404`; expired staff case remains `WARRANTY_EXPIRED` per AEGIS. |
| F-17 webhook private address | **CLOSED** | `http://10.0.0.5` and `http://169.254.169.254` both `400`; public HTTPS `201` per AEGIS. |
| R-04 catalog list/lookup | **OPEN (low, non-blocking)** | Customer `GET /products` returns 12 units with serials/qr tokens; `GET /products/lookup?serial=FTKM25-2025-0002` returns the foreign product `200`. Detail and `include` are correctly scoped. |

## Method and environment

Read: `PROJECT_CHARTER.md`, `docs/ARCHITECTURE.md`, `docs/architecture/API_CONTRACT.md`, `docs/architecture/DATA_MODEL_CONTRACT.md`, all `packages/db/src/schema/*.ts`, `packages/db/migrations/0000_odd_reaper.sql`, `packages/shared/src/*.ts`, and the API source under `apps/api/src`.

Runtime: MySQL 8.4.13 (`aftercare-mysql-1`), Redis 7.4.12, SeaweedFS on 8333. Phase 1 used a dev API on `127.0.0.1:3001`; round 3 used a fresh build on `127.0.0.1:3951` with `NODE_ENV=test`, not NEXUS ports 3000/3001. Seed organization slug `meridian-home`; login `owner@meridian.test` with the seed password from the charter works. ORACLE edited no application code. No `npm install`, lockfile change or migration was run; the API build was run for the round 3 snapshot.

Evidence probe scripts live outside the repo at `C:/Users/Administrator/AppData/Local/Temp/opencode/`. They contain no secrets.

## 1. Schema review

### 1.1 What was checked

Live `information_schema` queries against the applied database, cross-read with the Drizzle schema and the migration.

| Check | Result |
|---|---|
| Domain tables | 76 (`__drizzle_migrations` excluded) |
| Foreign keys | 193 |
| CHECK constraints | 61 |
| Unique indexes | 117 |
| Tables with `organization_id` but no FK to `organizations` | 0 |
| Tables with `organization_id` but no organization-leading index | 0 |
| `datetime` columns with precision other than 3 | 0 |
| Money columns at `decimal(14,2)` | 10 of 10 |
| Append-only tables with an `updated_at` | 0 |
| Database triggers enforcing append-only | 0 |
| Tenant columns on join tables | absent by design: `role_permissions`, `user_roles`, `technician_skills`, `technician_territories` |
| Global tables without tenant column | `organizations`, `permissions`, `sessions`, `password_reset_tokens` |

The 10 money columns are `inventory_movements.unit_cost`, `parts.unit_cost`, `parts.sale_price`, `purchase_request_items.unit_cost`, `purchase_requests.total_amount`, `repair_results.parts_cost`, `service_contracts.price`, `technicians.hourly_cost`, `warranty_claims.amount_approved`, `work_order_parts.unit_cost`. AI cost, score, rating and coordinate columns use their own precision deliberately.

Append-only rows:

- `audit_logs`: id, org, actor, action, entity, before/after, request id, ip, user agent, created_at.
- `inventory_movements`: ledger columns including signed quantity and `balance_after`, created_at.
- `warranty_decisions`: claim, eligible, rule trace, reasons, decided_by, decided_at.
- `case_status_history`, `work_order_status_history`: transition columns and created_at.

CASCADE is limited to child rows (comments, attachments, checklist items, assignments, deliveries, join rows). Organization FKs are all `RESTRICT`.

### 1.2 Schema findings

**S-01 (non-blocking, fix before multi-tenant onboarding): `service_contracts.contract_number` is globally unique, not per organization.**
`packages/db/src/schema/warranty.ts:116` declares `uniqueIndex('uq_service_contracts_number').on(t.contractNumber)`. Live index `uq_service_contracts_number` has `non_unique=0` on `contract_number` only. Two organizations using `SC-2026-001` collide. The contract says unique per organization; the correct index is `(organization_id, contract_number)`.

**S-02 (non-blocking alone, contributes to B-01): `roles` has no unique key on `(organization_id, key)`.**
`packages/db/src/schema/identity.ts:108-111` declares `index('idx_roles_org_key')`, not a unique index. Live `idx_roles_org_key` has `non_unique=1`. The service checks before insert, but a race can create duplicate keys. System-row uniqueness is also application-only. This is the schema side of the role-key finding.

**S-03 (non-blocking, production hardening): append-only is a repository convention, not a database guarantee.**
The five append-only tables have no `updated_at` and the API has no update/delete routes for them, but `information_schema.triggers` reports 0 triggers and the application connects as a user that can update. T06 already records this. Production should use separate DB users or triggers for `audit_logs`, `inventory_movements`, `warranty_decisions` and the status histories.

**S-04 (low): `product_models` has no status column despite `PRODUCT_MODEL_STATUSES`.**
`packages/shared/src/domain.ts:208-211` now separates unit and model statuses correctly. `products.status` uses the unit enum and the DB CHECK matches it. `product_models` has 0 `status` columns, so the model enum is unused. Either add the column in a later migration or remove the enum until it is used.

**S-05 (low, documentation and D-01 root): the schema comment calls two references soft, but they are hard FKs.**
`packages/db/src/schema/service.ts:22-27` says `service_cases.sla_instance_id` and `work_order_parts.reservation_id` are soft references. Both declare `.references(...)` (`service.ts:57` and `service.ts:283`), and the migration creates `service_cases_sla_instance_id_sla_instances_id_fk` at `0000_odd_reaper.sql:1173`. The hard FK is correct; the comment is wrong. It also means the case insert order matters, which is B-03.

**Schema verdict: APPROVE.** No schema change blocks phase 1. S-01 must be fixed before a second organization uses contract numbers; S-02 should be fixed alongside B-01.

## 2. API foundation review

### 2.1 Tenancy

The phase-1 services consistently derive the tenant from the session:

- `apps/api/src/tenancy/tenancy.service.ts:12-26` takes only the session user and an optional requested id; a normal user with a different requested id gets `404`.
- `apps/api/src/users/users.service.ts:38,99,124,158,187,206,266` filters by `organizationId` on list, get, update, suspend, activate, roles and remove-role.
- `apps/api/src/roles/roles.service.ts:37,62,79,118,158,186` filters roles by organization or system scope.
- `apps/api/src/invitations/invitations.service.ts:29,66,126,148,181` filters by organization.
- `apps/api/src/departments/departments.service.ts:27,50,61,91,123` filters by organization.
- `apps/api/src/organizations/organizations.service.ts:30,54` uses the session organization.
- A grep over every `*.dto.ts` for `organizationId` returns 0 matches, so no client body can name a tenant.

No unguarded phase-1 query and no client-supplied organization id was found. The cross-tenant 404 behavior is implemented in `TenancyService.organizationId`. I did not create a second live organization to repeat cross-org access; the seeded database has one organization. The code pattern is consistent, and T11 already recorded a cross-tenant check.

The tenancy gap is not organization scope; it is row scope for the `CUSTOMER` role (B-02).

### 2.2 Session and CSRF

- Password hashing is scrypt from `@aftercare/db`; login is live and returns `200`.
- `sessions.token_hash` is SHA-256, unique; the cookie is `httpOnly`, `SameSite=Lax`, `Secure` when configured (`apps/api/src/auth/cookies.ts:15-29`).
- Login creates a new token; logout, password change, password reset, suspension and organization suspension revoke sessions.
- `SessionService.authenticate` rejects revoked, expired, non-active user and non-active organization (`session.service.ts:122-126`).
- CSRF is double-submit with an Origin allowlist (`common/guards/csrf.guard.ts:35-49`). Public auth routes are exempt as designed.
- `x-request-id` is read or generated and echoed (`common/request-id.middleware.ts:13-21`); a live login response carried `x-request-id`.

No session fixation or CSRF bypass was found in the reviewed code.

### 2.3 Error envelope and validation

- `AllExceptionsFilter` emits `{ error: { code, message, details, requestId } }` and hides 500 internals (`common/filters/all-exceptions.filter.ts:52-114`).
- Validation uses Nest `class-validator` with `forbidNonWhitelisted` on bodies (`common/validation.pipe.ts:8-24`), not Zod. This is a legitimate implementation choice; `docs/ARCHITECTURE.md` was corrected to say so.
- A payload-too-large error (413) is not in `STATUS_TO_CODE` and would be reported as `INTERNAL_ERROR` with status 413. Low.

### 2.4 Audit

Services that call `markAudited()` write the domain audit row in the same transaction. Examples: case create/transition, registration create/update, warranty decisions, work-order transitions, stock movements. The fallback `AuditInterceptor` does not: it calls the audit service with `void ... .catch(...)` (`common/interceptors/audit.interceptor.ts:44-59`), so a failed fallback audit is logged and the mutation still succeeds. `docs/ARCHITECTURE.md:394` says audit failure must roll back. That is N-01.

### 2.5 RBAC and permissions

The global guards are registered in the correct order in `app.module.ts:64-71`: throttler, session, CSRF, permissions. The `PermissionsGuard` checks every declared permission and lets platform admins bypass the permission list (`permissions.guard.ts:24-38`). No staff controller is public. Files is the exception: `files.controller.ts` has no permission decorator at all (N-04/B-04).

The transition maps and role permissions now align. A script iterating every edge in `CASE_TRANSITIONS` and `WORK_ORDER_TRANSITIONS` against `ROLE_PERMISSIONS` reports **0 violations**. `CS_AGENT` has `case:close` and `case:escalate`; `SERVICE_MANAGER` has `work_order:execute`; `DISPATCHER` has no `work_order:execute` and is no longer on `ASSIGNED` to `ACCEPTED`.

## 3. Original blocking findings and phase 3 verification

The four findings below are the phase 1 record. The code has changed since; the phase 3 status table above is current. Read the round 3 detail after B-04 before acting on the phase 1 text.

### B-01 (CRITICAL): role key, role assignment and invitation allow privilege escalation

Three paths combine:

1. `apps/api/src/roles/roles.service.ts:78-115` creates an organization role from the caller's `key` after checking only duplicates in the same organization. It does not reject system keys.
2. `apps/api/src/auth/session.service.ts:144-147` grants permissions from `ROLE_PERMISSIONS[key]` for every role key, including an organization role whose key is `ORG_OWNER`.
3. `apps/api/src/users/users.service.ts:229-231` blocks only `PLATFORM_ADMIN` when assigning roles; it does not block `ORG_OWNER`. `PUT /users/:id/roles` is guarded by `role:assign` (`users.controller.ts:80-81`), which `ORG_ADMIN` has.
4. `apps/api/src/invitations/invitations.service.ts:69-74` accepts any system role for an invitation. `POST /invitations` requires both `user:invite` and `role:assign` (`invitations.controller.ts:29-30`), which `ORG_ADMIN` has.

Live evidence:

- Logged in as `admin@meridian.test` (`ORG_ADMIN`), created a role with `key = ORG_OWNER` and `permissions = ["knowledge:read"]`: `201`, response id `6016df4b-...`. Deleted it: `204`; DB count 0.
- Logged in as the same admin, created an invitation with the system `PLATFORM_ADMIN` role id `9d52dfd7-...`: `201`. The invitation was revoked and its row deleted after the probe.

Impact: an `ORG_ADMIN` can create and assign an `ORG_OWNER`-keyed role, or invite an `ORG_OWNER` or `PLATFORM_ADMIN` account. The session resolver then applies the system role's permission set by key. This defeats the deliberate `org:update` restriction on `ORG_ADMIN`. `PLATFORM_ADMIN` does not set `is_platform_admin`, so it does not cross tenants, but it grants every permission inside the tenant.

Fix:

- Reject reserved keys in `POST /roles` and `PATCH /roles` (compare against `ROLES` and system role rows).
- In `PUT /users/:id/roles` and invitations, only an `ORG_OWNER` may grant `ORG_OWNER`; only a platform admin may grant `PLATFORM_ADMIN`. Prefer a server-side policy function used by both paths.
- Do not derive permissions from a role key alone. Resolve system roles by `is_system = true AND organization_id IS NULL`, and organization roles only from `role_permissions`.
- Add a unique index on `(organization_id, key)` and a partial-equivalent guard for system rows.
- Add tests: `ORG_ADMIN` cannot create `ORG_OWNER`, cannot assign `ORG_OWNER`, cannot invite `ORG_OWNER` or `PLATFORM_ADMIN`.

### B-02 (CRITICAL): customer row-level isolation is missing

The `CUSTOMER` role has `case:read`, `registration:read` and `warranty:read` (`packages/shared/src/identity.ts:178-187`). The corresponding services filter only by organization:

- `apps/api/src/cases/cases.service.ts:60-89` lists every case in the organization; it never filters by `customerUserId`.
- `apps/api/src/cases/cases.service.ts:195-199` fetches a case by id and organization only; comments and attachments follow by `caseId`.
- `apps/api/src/registrations/registrations.service.ts:40-81` lists every registration in the organization.
- `apps/api/src/warranty/warranty.service.ts:129-142` lists every warranty registration in the organization.
- `POST /cases` accepts any `customerUserId` in the organization (`cases.service.ts:91-95`) and `CASE_CREATE` is held by `CUSTOMER`.

Live evidence, logged in as `customer1@example.test`:

- `GET /api/v1/cases?pageSize=10`: `200`, total 8, returned 8, containing cases for three distinct customer ids.
- `GET /api/v1/cases/ed0b1a47-8392-526c-8aae-aa01cb56d544` (owned by `customer2`): `200`, `CASE-2026-0003`, `customerUserId = 1f1907c5-...`.
- `GET /api/v1/registrations?pageSize=10`: `200`, total 5, three customer ids.
- `GET /api/v1/warranty/registrations?pageSize=10`: `200`, total 4.

Impact: any authenticated customer can read other customers' cases, customer-visible comments, attachments, registrations and warranty data in the same organization, and can create a case in another customer's name once B-03 is fixed. This is a cross-customer privacy breach, not a theoretical IDOR.

Fix:

- Use the `/portal/*` surface for customer reads with a mandatory `customerUserId = session user` predicate, or add an actor-aware scope to the staff services.
- Reject a customer-supplied `customerUserId` that does not equal the session user; force it in the service.
- Add two-customer tests for list, detail, comments, attachments, registrations and warranty.
- Do not rely on the UI hiding staff routes.

### B-03 (CRITICAL): case creation returns 500 because the case is inserted before its SLA instance

`apps/api/src/cases/cases.service.ts:122-138` inserts `service_cases` with `slaInstanceId: slaId`; the matching `sla_instances` row is inserted later at `:148-157`. The database enforces `service_cases_sla_instance_id_sla_instances_id_fk` (`0000_odd_reaper.sql:1173`), so the first insert fails with MySQL 1452 whenever a policy matches.

Live evidence:

- `POST /api/v1/cases` as the seeded owner, priority `HIGH`, category `REPAIR`: `500 INTERNAL_ERROR`, request id `2f60d24f-...`.
- `GET /api/v1/cases?search=<probe subject>`: `200`, total 0. The transaction rolled back.
- Direct SQL with a random `sla_instance_id`: `ERROR 1452 (23000) ... service_cases_sla_instance_id_sla_instances_id_fk`; rollback left 0 `FK-PROBE` rows.

This is the same defect SENTINEL recorded as D-01 in `docs/TESTING.md`; it remains present in the current source. Every seeded priority has an active SLA policy, so the main case-creation path is broken.

Fix: insert the SLA instance first, then the case with `sla_instance_id`, or insert the case with `sla_instance_id = NULL`, insert the SLA, then update the case, all in one transaction. Add a live test that creates a case with a matching policy and asserts 201.

### B-04 (HIGH): file presign, download and delete have no entity authorization

`apps/api/src/files/files.controller.ts:22-45` has no `@Permissions` decorator on any route. `apps/api/src/files/files.service.ts:67-111` validates purpose, MIME and size but never checks `entityType`/`entityId` or the caller's permission for the target case, report, product or knowledge article. `:162-189` lets any authenticated user in the organization fetch metadata and a signed download URL for any file id. `:191-205` lets any authenticated user delete any file row in the organization.

Live evidence:

- Logged in as `customer1@example.test`, `POST /api/v1/files/presign` with `{ purpose: "report-pdf", fileName: "probe.pdf", mimeType: "application/pdf", sizeBytes: 100 }`: `201`, with a presigned S3 URL and a new file id. A customer has no report or work-order write permission.

Impact: any authenticated user can mint upload intents for report, product, knowledge or certification files, and can download or delete another customer's attachment if they know or obtain the file id. The UUID is not a secret; case attachment listings expose file ids to customers through the case leak in B-02.

Fix:

- Define a purpose-to-permission map and check it at presign: case attachment requires `case:write` or ownership; product document requires `product:write`; report PDF/signature requires `work_order:inspect` or ownership; knowledge requires `knowledge:write`; organization logo requires `org:update`; certification requires `technician:write`.
- Check the entity belongs to the organization and the actor can access it at presign, complete, download and delete.
- Restrict `DELETE /files/:id` to the uploader or an admin permission; otherwise remove the route.
- Add a two-customer file test.

### Phase 3 verification detail

**B-01 CLOSED.** `apps/api/src/common/role-policy.ts:4-61` defines reserved system keys, role levels, `assertCanGrantRole` and `assertPermissionCeiling`. `apps/api/src/roles/roles.service.ts:85-91` rejects reserved keys and checks the permission ceiling; `apps/api/src/users/users.service.ts:232-248` applies the same policy on role assignment; `apps/api/src/invitations/invitations.service.ts:85-91` applies it to invitations; `apps/api/src/auth/session.service.ts:149-157` grants baseline permissions only for system roles with `organizationId = null`. Live admin probe: `reservedRole=400`, `platformInvite=403`, `ceilingRole=403`, `assignOwner=403`, `admin hasOrgUpdate=false`. Admin roles stayed `Organization Administrator`; probe roles/invitations were cleaned.

**B-02 CLOSED.** Cases, registrations, warranties, claims and case files are pinned by the session customer (`cases.service.ts:75-78,218-220,474-478`, `registrations.service.ts:44-48,177-179`, `warranty.service.ts:134-135,196-197,311-312,357-358`, `files.service.ts:179-190`). Product detail is ownership-checked and `include` is filtered (`catalog.service.ts:397-432`); knowledge list/detail force `PUBLISHED` + `PUBLIC` for customers (`knowledge.service.ts:145-180,211-225`). Live: customer1 case/registration/claim/eligibility foreign `404`; foreign product detail `404`; own product include returned 1 registration and 1 warranty; knowledge total 1 (`PUBLISHED/PUBLIC`); internal article `404`; draft article `404`.

Residual R-04 (low, non-blocking, not customer-linked): `GET /products` still returns all 12 catalog units to a customer with `product:read`, and `GET /products/lookup?serial=FTKM25-2025-0002` returns a foreign product `200` (`catalog.service.ts:356-370,456-462`). The detail/ownership leak and the registration include leak are closed. Either restrict the staff list/lookup to staff, or add the customer registration predicate. This does not expose another customer's registration, warranty, case or file.

**B-03 CLOSED.** `apps/api/src/cases/cases.service.ts:142-159` inserts the case with `slaInstanceId: null`, `:168-179` inserts the SLA instance and then links it, all inside the transaction at `:138`. Live owner `POST /api/v1/cases` returned `201`, with a non-null `slaInstanceId`; the probe case was deleted and no residue remained.

**B-04 CLOSED.** `apps/api/src/files/files.controller.ts:28-49` includes `CASE_CREATE` and `WORK_ORDER_WRITE/EXECUTE`; `files.service.ts:87-159` checks entity organization and customer ownership; `:165-190` checks customer file visibility; `:250-319` completes an uploader-owned file before attachment; `:311-321` signs a safe attachment download; `:323-327` forbids customer deletion. Live: customer own-case presign `201`, foreign `404`; technician own work-order presign `201`, foreign `404`; customer presign → PUT `200` → complete `201` → attach `201` → download `200`; foreign download `404`; cleanup `204`. Owner SVG/HTML `400`; TTL `900` seconds; 11 MiB `400` with `MAX_UPLOAD_MB=10`. F-18/D-05 is closed by the complete flow.

**F-15 CLOSED.** `warranty.service.ts:230-239` now resolves the product-registration id before evaluating. Live customer1 own product registration `200` `eligible=true`; foreign product registration `404`.

**F-17 CLOSED.** Webhooks are mounted and URL-checked on save and delivery (`notifications/webhooks.service.ts:35-40,51,78,111-114`). Live `http://10.0.0.5/hook` and `http://169.254.169.254/latest/meta-data` returned `400`; public HTTPS is accepted per AEGIS.

## 4. Non-blocking findings

Phase 3 status of the original non-blocking findings:

| Finding | Status | Note |
|---|---|---|
| N-01 audit fallback swallow | **OPEN** | `apps/api/src/common/interceptors/audit.interceptor.ts:44-59` still uses `void ... .catch(...)`; service-level audit rows are present, fallback failures are not. |
| N-02 password reset/change atomicity | **OPEN** | `apps/api/src/auth/auth.service.ts:296-314` and `:337-346` still revoke/audit outside the password transaction. |
| N-03 PATCH case `assignedTo` | **OPEN** | `apps/api/src/cases/cases.service.ts:250,258` still accepts `assignedTo` under `case:write`. |
| N-04 invitation token response | **OPEN** | `apps/api/src/invitations/invitations.service.ts:138-139,193-194` still return the raw token; the email adapter is still not wired for invitations. |
| N-05 pagination/sort/rate headers | **PARTIAL** | `pagination.ts:35-40` now clamps 1..100 and `cases.service.ts:66-74` honors sort; the contract pageSize row was updated. Rate-limit headers exist as `x-ratelimit-*`; CORS still exposes `RateLimit-*` (`bootstrap.ts`). |
| N-06 per-email throttle/trust proxy | **OPEN** | The throttler skips entirely when `NODE_ENV=test` (`throttler.guard.ts:10-12`); no per-email bucket. |
| N-07 contract number uniqueness | **OPEN** | Schema unchanged; see S-01. |
| N-08 roles unique key | **OPEN** | Schema unchanged; app policy now blocks the exploit. |
| N-09 append-only DB enforcement | **OPEN** | No DB triggers; production hardening. |
| N-10 product model status | **OPEN** | No `product_models.status` column; enum unused. |

### N-01 (MEDIUM): fallback audit failures are swallowed

`apps/api/src/common/interceptors/audit.interceptor.ts:44-59` writes the fallback row with `void this.audit.record(...).catch(...)`. A mutation that did not call `markAudited()` can succeed with no audit row. This contradicts `docs/ARCHITECTURE.md:394` and the append-only audit promise. Either make `markAudited()` mandatory and remove the fallback, or make the fallback await the write and fail the request. Add a test that makes the audit insert fail.

### N-02 (MEDIUM): password reset and password change are not atomic with session revocation

`apps/api/src/auth/auth.service.ts:294-314` updates the password and marks the token used in a transaction, then revokes sessions and writes audit outside it. `:334-347` updates the password, revokes other sessions and audits outside a transaction. A failure after the password update leaves old sessions live or the change unaudited. Wrap the password update, token consumption, session revocation and audit in one transaction.

### N-03 (MEDIUM): PATCH `/cases/:id` still accepts `assignedTo` under `case:write`

The contract was corrected to remove `assignedTo` from PATCH, but `apps/api/src/cases/cases.service.ts:250,258` still accepts it, and the controller requires only `case:write` (`cases.controller.ts:131-132`). `CS_AGENT` has `case:write` but not `case:assign`, so it can reassign a case through PATCH and bypass the dedicated permission. Remove `assignedTo` from `UpdateCaseDto` and update the service.

### N-04 (MEDIUM): invitation tokens are returned in the API response and email is not wired

`apps/api/src/invitations/invitations.service.ts:138-139` returns the raw invitation token, and `:193-194` does the same on resend. The email adapter is still not wired for invitations (`:138` comment), so this is a development shortcut. In production, a token in a response body can end up in client logs or browser history. Deliver the token by email, return `202` without the token, and keep the raw token only behind an explicit development flag.

### N-05 (LOW): pagination, sorting and rate-limit headers drift from the contract

- `apps/api/src/common/pagination.ts:35-40` now clamps `pageSize` to 1..100 and the contract row was updated; live `pageSize=200` returned `200`, `meta.pageSize=100`.
- `apps/api/src/cases/cases.service.ts:66-74` now applies an allowlisted `sort` and `order`; T11 D-03 is fixed. Live `sort=caseNumber&order=asc` started at `CASE-2026-0001`.
- The live login response carried `x-ratelimit-limit`, `x-ratelimit-remaining` and `x-ratelimit-reset`, not the `RateLimit-*` names the contract advertised before this review. `bootstrap.ts:34` still exposes only `RateLimit-*`, so a browser cannot read the actual headers. The contract was aligned to `x-ratelimit-*`; expose those names in CORS.
- `apps/api/src/common/filters/all-exceptions.filter.ts:14-23` has no mapping for 413; a body-limit rejection returns status 413 with code `INTERNAL_ERROR`.

### N-06 (LOW): no per-email login throttle and no proxy trust configuration

`auth.controller.ts:59` applies `@Throttle` per IP only; the contract says 10/minute per IP and per submitted email. `bootstrap.ts:22-35` never sets Express `trust proxy`, so behind the expected reverse proxy `request.ip` is the proxy address and the global per-IP limit can collapse to one bucket. Set `trust proxy` from an explicit allowlist and key the login throttle by IP plus normalized email.

### N-07 (MEDIUM, schema): `service_contracts.contract_number` is globally unique

See S-01. Fix the index before a second organization uses contract numbers.

### N-08 (LOW, schema): roles have no unique `(organization_id, key)`

See S-02. Fix with B-01.

### N-09 (LOW, schema): append-only tables have no database enforcement

See S-03. Keep as a production hardening item.

### N-10 (LOW, schema): `product_models` has no status column

See S-04. Either add the column or leave `PRODUCT_MODEL_STATUSES` unused and documented.

## 5. Contract reconciliation applied

The following eight documentation changes were made; no application or schema code changed.

| File | Change | Reason |
|---|---|---|
| `docs/architecture/API_CONTRACT.md` | Time-off statuses are `PENDING`, `APPROVED`, `REJECTED` | Schema check and `technician.dto.ts:95-99` use `REJECTED`; the contract said `CANCELLED` |
| `docs/architecture/API_CONTRACT.md` | Removed `assignedTo` from `PATCH /cases/:id`; assignment is only `/cases/:id/assign` | `case:write` must not bypass `case:assign` (N-03) |
| `docs/architecture/API_CONTRACT.md` | Section 5 now records the confirmed transition/role alignment | Shared enums changed; script reports 0 violations |
| `docs/architecture/API_CONTRACT.md` | Section 9 item 6 records the resolved `PRODUCT_STATUSES` split | Shared now has unit and model enums; `products.status` uses the unit enum |
| `docs/architecture/API_CONTRACT.md` | Custom role keys cannot equal system keys; invitations cannot grant `PLATFORM_ADMIN` or owner to an admin | Security requirements exposed by B-01 |
| `docs/architecture/API_CONTRACT.md` | Role-limit headers are documented as `x-ratelimit-*` | Live API and Nest throttler use those names; CORS must expose them |
| `docs/architecture/API_CONTRACT.md` | `pageSize` is documented as 1..100 clamped | D-04 implementation clamps rather than substituting 25 |
| `docs/ARCHITECTURE.md` | DTO validation is described as Nest `class-validator`, not Zod | Implementation uses `class-validator`; Zod remains for configuration and non-HTTP contracts |

The transition alignment is confirmed, not just accepted:

- `CASE_TRANSITIONS` and `WORK_ORDER_TRANSITIONS` were iterated against `ROLE_PERMISSIONS` with the target-permission mapping from the contract. Result: `{ "violations": [] }`.
- `CS_AGENT` permissions include `case:close` and `case:escalate`; `SERVICE_MANAGER` includes `work_order:execute`; `DISPATCHER` does not include `work_order:execute`.
- The API checks the role map and the target permission in `cases.service.ts:249-259` and `work-orders.service.ts:208-219`.

## 6. Acceptance check

| Criterion | Result |
|---|---|
| Schema reviewed against the contract and migration | Yes: 76 tables, 193 FKs, 61 checks, tenant FK/index coverage, decimal/UTC, append-only shape |
| Schema verdict recorded | APPROVE, with S-01 to S-05 |
| Phase-1 API reviewed | Yes: tenancy, guards, session/CSRF, error envelope, audit, RBAC |
| Unguarded queries or client org ids | No phase-1 query or DTO org id found. Round 3 fixed cases/registrations/warranty/files detail; R-04 product list/lookup remains low/non-blocking. |
| Permission gaps recorded | Yes: B-01 closed; B-04 closed; N-03 open |
| Contract drift reconciled | Yes: eight documentation changes above |
| `PRODUCT_STATUSES` resolved | Yes: shared split into unit and model enums; contract updated |
| Transition/permission alignment confirmed | Yes: 0 violations in the script; confirmed for `CS_AGENT`, `SERVICE_MANAGER`, `DISPATCHER` |
| Round 3 fix wave verified | Yes, on build `B939C878...` at `:3951`; B-01..B-04/F-15/F-17 closed, R-04 low residual |
| Every finding has evidence | Yes: file:line plus a live request, SQL query or source check |
| Verdict explicit | Schema APPROVE; API **APPROVE** with R-04 non-blocking |

## 7. Limits and cleanup

- The seeded database has one organization, so I did not independently repeat an organization-to-organization access test. The phase-1 code uses one tenancy helper and no DTO org id; T11 already recorded a cross-tenant check. I did test customer-to-customer access, which is the larger gap.
- The phase 1 API was a development build on 3001; round 3 used a fresh build on 3951. I did not test production TLS, a reverse proxy, SMTP, webhook delivery, or a browser. Round 3 did complete a real S3 upload/download: customer presign `201`, PUT `200`, complete `201`, attach `201`, customer download `200`, customer2 `404`, owner delete `204`.
- I did not run the full Vitest or Playwright suites. SENTINEL's round 3 run reports 105/105 API tests and 14/3 Playwright; that is relayed, not independently rerun by ORACLE. I ran targeted live probes for B-01 through B-04, catalog/knowledge detail, customer/technician presign, complete, eligibility and webhook private addresses.
- Cleanup: the phase 1 failed case rolled back; the phase 1 role/invitation probes were deleted; the round 2 probe case/file were deleted; the round 3 probe file/attachment were deleted; no role or invitation was created in round 3. Seed business rows are unchanged. Review logins added normal session and `auth.login` audit rows; presign intents expire from Redis with no `files` row.
- No repo file outside `docs/reviews/`, `docs/architecture/API_CONTRACT.md` and `docs/ARCHITECTURE.md` was written by ORACLE. No application code, package, lockfile or migration was changed. Probe scripts are in `C:/Users/Administrator/AppData/Local/Temp/opencode/`.

## 8. Reproduction commands

Schema counts:

```sh
docker exec -e MYSQL_PWD=aftercare_dev aftercare-mysql-1 mysql -u aftercare aftercare -N -e \
"SELECT COUNT(*) FROM information_schema.tables WHERE table_schema='aftercare' AND table_name<>'__drizzle_migrations'; \
 SELECT COUNT(*) FROM information_schema.referential_constraints WHERE constraint_schema='aftercare'; \
 SELECT COUNT(*) FROM information_schema.table_constraints WHERE constraint_schema='aftercare' AND constraint_type='CHECK';"
```

Live case-creation failure:

```sh
node C:/Users/Administrator/AppData/Local/Temp/opencode/probe-case-create.mjs
```

Customer scope leak:

```sh
node C:/Users/Administrator/AppData/Local/Temp/opencode/probe-customer-scope.mjs
```

Role key and invitation probes:

```sh
node C:/Users/Administrator/AppData/Local/Temp/opencode/probe-role-key.mjs
node C:/Users/Administrator/AppData/Local/Temp/opencode/probe-invite-role.mjs
```

Transition alignment:

```sh
node --input-type=module -e "import { CASE_TRANSITIONS, WORK_ORDER_TRANSITIONS, ROLE_PERMISSIONS, PERMISSIONS } from './packages/shared/dist/index.js'; /* mapping as in section 5 */"
```

The exact script is short enough to repeat in the review record if needed; the recorded result is `{"violations":[]}`.

Round 3 snapshot and probes (API `:3951`, `NODE_ENV=test`):

```sh
npm run build -w @aftercare/api
node apps/api/dist/main.js   # with API_PORT=3951 NODE_ENV=test
node C:/Users/Administrator/AppData/Local/Temp/opencode/t13r3-probe.mjs
node C:/Users/Administrator/AppData/Local/Temp/opencode/t13r3-f18.mjs
```

The probe output is recorded in the phase 3 table and detail above. The build hash was read with `Get-FileHash apps/api/dist/main.js -Algorithm SHA256`.

## 9. Next actions

1. FORGE closes the low R-04 residual: restrict `GET /products` and `/products/lookup` to staff, or apply the customer registration predicate. Detail and `include` are already scoped.
2. FORGE closes N-01 through N-04 when convenient; none of those block the data-isolation verdict.
3. VAULT fixes S-01/S-02 in a forward migration; product-model status remains a separate decision.
4. SENTINEL and AEGIS rerun their suites on the frozen dist. MOBILE re-runs the technician photo flow, which now has the correct file permissions.
5. ATLAS records the release decision. The foundation is **APPROVED with R-04 low residual**, not blocked.
