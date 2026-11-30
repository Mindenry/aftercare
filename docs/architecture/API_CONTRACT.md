# AFTERCARE API Contract v1

Status: binding, 2026-11-30. Owner ORACLE, reviewer AEGIS.
Base URL: `/api/v1`. Swagger: `/api/docs`. WebSocket namespace: `/ws`.
Sources of truth: `packages/shared/src/identity.ts` for permission names, `packages/shared/src/domain.ts` for state machines, `docs/architecture/DATA_MODEL_CONTRACT.md` for tables. If this document, a shared enum and the data model disagree, stop and reconcile: shared files are authoritative for enum and permission names, the data model is authoritative for tables and columns.

This contract is written so `apps/api` can be implemented without asking product questions. Anything not listed here is not part of v1.

## 1. Scope

One API serves three audiences:

| Audience | Path area | Authorization model |
|---|---|---|
| Customer | `/portal/*` | Session plus ownership of the product, case, work order or report |
| Staff | everything else except `/auth`, `/public`, `/admin` | Session plus permission plus organization scope |
| Platform admin | `/admin/*` | Session with `is_platform_admin`, explicit organization parameter, audited |

Public endpoints are marked `public`. Everything else requires a valid session cookie.

## 2. Conventions

### 2.1 Envelope

Success:

```json
{
  "data": {},
  "meta": { "page": 1, "pageSize": 25, "total": 120, "totalPages": 5, "hasNext": true, "hasPrev": false }
}
```

`meta` is present on list endpoints and on endpoints that return a computed summary. A single resource returns `{ "data": { ... } }`. A `204` has no body.

Error:

```json
{
  "error": {
    "code": "VALIDATION_FAILED",
    "message": "Request body is invalid",
    "details": [{ "path": "email", "message": "Invalid email" }],
    "requestId": "9f2c1a7e-..."
  }
}
```

Codes are exactly `ErrorCode` from `@aftercare/shared`: `VALIDATION_FAILED`, `UNAUTHENTICATED`, `INVALID_CREDENTIALS`, `FORBIDDEN`, `NOT_FOUND`, `CONFLICT`, `INVALID_TRANSITION`, `INSUFFICIENT_STOCK`, `RATE_LIMITED`, `PRECONDITION_FAILED`, `INTERNAL_ERROR`, `SERVICE_UNAVAILABLE`.

Default errors on every authenticated endpoint, not repeated in every table: `400 VALIDATION_FAILED`, `401 UNAUTHENTICATED`, `403 FORBIDDEN`, `429 RATE_LIMITED`, `500 INTERNAL_ERROR`. Tables add only the notable ones: `404`, `409`, `412`, `503`.

### 2.2 List query

| Parameter | Type | Default | Rules |
|---|---|---|---|
| `page` | integer | 1 | 1-based |
| `pageSize` | integer | 25 | 1..100, clamped; `meta.pageSize` echoes the effective value |
| `sort` | string | resource default | whitelisted field per resource; unknown field is `400` |
| `order` | `asc` or `desc` | `desc` | applied to `sort` |
| `search` | string | - | resource-specific fields, case-insensitive prefix or full-text as noted |
| `updatedSince` | ISO date | - | returns rows with `updated_at > updatedSince`, for technician sync |
| `include` | comma list | - | allowed expansions per resource; unknown value is `400` |

Module filters are listed per endpoint. Unknown query keys are stripped by validation for reads; unknown sort and include values are rejected.

List responses use `Page<T>` and always include `total`. Deep pagination beyond 10,000 rows is not supported; use export or a narrower filter. That limit returns `400 VALIDATION_FAILED` with `details.reason = "page_window_exceeded"`.

### 2.3 Values

- IDs are UUID v4 strings.
- Dates and timestamps are ISO-8601 UTC with milliseconds, for example `2026-11-30T04:15:00.000Z`.
- Dates without time are `YYYY-MM-DD`.
- Money is a decimal string with two decimals, for example `"1250.00"`. Never a JSON number.
- Coordinates are numbers with up to 7 decimals.
- Enums are uppercase strings from `@aftercare/shared`.
- `null` means absent; omitted fields in a PATCH mean unchanged.
- PATCH bodies reject unknown fields with `400`.

Route ordering: literal segments must be registered before parameter routes. This affects `/users/me` before `/users/:id`, `/technicians/me` before `/technicians/:id`, `/products/lookup` before `/products/:id`, `/inventory/parts/low-stock` before `/inventory/parts/:id`, and `/sla/calendars/:id/holidays` before any `/sla/calendars/:id` catch-all.

### 2.4 Optimistic concurrency

`service_cases` and `work_orders` carry `version`. A mutating request on those resources sends:

```
If-Match: "3"
```

If the header is missing on a mutation, the API returns `400 VALIDATION_FAILED` with `details.field = "If-Match"`. If it does not match the current row, the API returns `412 PRECONDITION_FAILED` with `details.currentVersion`. On success the response contains the incremented `version`.

Other resources do not use versions; unique constraints and status guards handle conflicts.

### 2.5 Idempotency

`Idempotency-Key` is required on:

- `POST /work-orders`
- `POST /inventory/movements`
- `POST /inventory/reservations`
- `POST /inventory/reservations/:id/consume`
- `POST /inventory/transfers/:id/receive`
- `POST /purchase-requests/:id/receive`
- `POST /work-orders/:id/report/publish`

The key is scoped to organization, user and route, stored in Redis for 24 hours with the response. A replay returns the stored response with `Idempotency-Replayed: true`. A replay with a different body returns `409 CONFLICT` with `details.reason = "idempotency_key_reuse"`. Missing key returns `400 VALIDATION_FAILED`.

Stock correctness never depends on Redis: every movement is validated against a locked balance row.

### 2.6 Rate limits

| Scope | Limit |
|---|---|
| Global per IP | 100 requests/minute |
| `POST /auth/login`, `POST /auth/forgot-password`, `POST /auth/reset-password` | 10/minute per IP and per submitted email |
| `POST /files/presign` | 60/minute per user |
| `POST /reports/export`, `POST /audit-logs/export` | 10/minute per user |
| `POST /ai/chat` | 20/minute per user |
| `GET /public/knowledge*` | 60/minute per IP |

Responses include `x-ratelimit-limit`, `x-ratelimit-remaining`, `x-ratelimit-reset` and, on `429`, `Retry-After`. CORS must expose these headers so browser clients can read them.

### 2.7 Permissions and ownership

The Permission column contains an exact key from `@aftercare/shared`, or one of:

- `public` - no session.
- `auth` - any valid session; the service enforces ownership.
- `auth + ownership` - customer portal; the row must belong to the session user.
- `platform admin` - `is_platform_admin = true`; bypasses permissions, never bypasses audit.
- `auth (self)` - the user may act only on their own user row or sessions.

A permission check is necessary but not sufficient where a state machine or role map applies. Those cases are called out in section 5.

## 3. Resource representations

Fields are camelCase versions of the contract columns. Sensitive columns are never returned: `password_hash`, `token_hash`, `secret`, `credential_ref`, `storage_key` in list views. Every representation may include `createdAt` and `updatedAt` when the table has them.

| Model | Source table(s) | Adds / omits |
|---|---|---|
| `SessionUser` | users, organizations, roles, role_permissions | `{ id, email, firstName, lastName, organizationId, organizationName, roles[], permissions[], isPlatformAdmin, timezone }` |
| `Organization` | organizations | `settings` returned to admins only |
| `Department` | departments | `{ id, name, code, createdAt }` |
| `User` | users, user_roles | `roles[]`; never the password hash |
| `Role` | roles, role_permissions | `permissions[]` as keys |
| `Invitation` | invitations | `role`, `status`, `expiresAt`, `acceptedAt` |
| `File` | files | metadata only; no `storageKey` outside detail |
| `Brand` | brands | - |
| `ProductCategory` | product_categories | `children[]` when `include=tree` |
| `ProductModel` | product_models | `brand`, `category` summaries |
| `Product` | products | `model` summary, `warrantyStatus` when `include=warranty` |
| `ProductDocument` | product_documents, files | `file` summary |
| `Registration` | product_registrations, warranty_registrations | `product`, `customer`, `warranty` summary |
| `WarrantyPolicy` | warranty_policies | `exclusions` as JSON |
| `WarrantyRegistration` | warranty_registrations | `policy` summary |
| `ServiceContract` | service_contracts | - |
| `WarrantyClaim` | warranty_claims | `latestDecision` when decided |
| `WarrantyDecision` | warranty_decisions | immutable; includes `ruleTrace` |
| `SlaSummary` | sla_instances | `{ id, status, responseDueAt, resolutionDueAt, firstResponseAt, resolvedAt, breachedAt, pausedAt, pausedMinutes }` |
| `Case` | service_cases | `customer`, `product`, `assignee`, `sla` summaries |
| `CaseDetail` | Case plus relations | `comments`, `attachments`, `history`, `workOrders` when requested |
| `CaseComment` | case_comments | `author` summary |
| `CaseAttachment` | case_attachments, files | `file` |
| `StatusHistory` | case_status_history or work_order_status_history | `changedBy` summary |
| `WorkOrder` | work_orders | `technician`, `case` summaries |
| `WorkOrderDetail` | WorkOrder plus relations | `tasks`, `parts`, `diagnoses`, `result`, `appointments`, `report`, `history` |
| `WorkOrderTask` | work_order_tasks | - |
| `WorkOrderPart` | work_order_parts, parts | `part` summary |
| `Diagnosis` | repair_diagnoses | - |
| `RepairResult` | repair_results | - |
| `Appointment` | service_appointments | `workOrder`, `technician` summaries |
| `ServiceReport` | service_reports | `pdfUrl` short-lived when published |
| `ServiceFeedback` | service_feedback | - |
| `Technician` | technicians, users | `user`, `skills[]`, `territories[]` |
| `Skill` | skills | - |
| `Certification` | certifications | - |
| `Availability` | technician_availability | - |
| `TimeOff` | technician_time_off | - |
| `Territory` | service_territories | - |
| `Assignment` | technician_assignments | `technician`, `reasons[]` |
| `Recommendation` | computed | `{ technician, score, distanceKm, skillMatch, available, load, reasons[] }` |
| `Warehouse` | warehouses | - |
| `WarehouseLocation` | warehouse_locations | - |
| `Part` | parts | - |
| `InventoryBalance` | inventory_balances | `available = quantityOnHand - quantityReserved` |
| `Movement` | inventory_movements | append-only |
| `Reservation` | inventory_reservations | - |
| `Transfer` | inventory_transfers, movements | `lines[]` derived from `TRANSFER_OUT` movements |
| `Supplier` | suppliers | - |
| `PurchaseRequest` | purchase_requests, items | `items[]` |
| `SlaCalendar` | business_calendars, holidays | `holidays[]` when included |
| `BusinessHoliday` | business_holidays | - |
| `SlaPolicy` | sla_policies, escalation_rules | `escalations[]` |
| `EscalationRule` | escalation_rules | - |
| `SlaInstance` | sla_instances | - |
| `Notification` | notifications | - |
| `NotificationPreference` | notification_preferences | - |
| `NotificationDelivery` | notification_deliveries | - |
| `NotificationTemplate` | notification_templates | - |
| `WebhookEndpoint` | webhook_endpoints | `secret` only in the create response |
| `OutboxEvent` | outbox_events | - |
| `KnowledgeCategory` | knowledge_categories | - |
| `KnowledgeArticle` | knowledge_articles | full body on detail only |
| `KnowledgeDocument` | knowledge_documents | - |
| `DocumentVersion` | document_versions | - |
| `ReportOverview` | computed | `{ range, kpis, series }` |
| `ExportJob` | computed, files | `{ id, type, status, fileId, url, createdAt }` |
| `AiProvider` | ai_providers | `credentialRef` is the env var name, never a secret |
| `AiModel` | ai_models | - |
| `AiSession` | ai_sessions | `executionCount` optional |
| `AiExecution` | ai_executions, tool_calls | `toolCalls[]` |
| `AiEvaluation` | ai_evaluations | - |
| `AuditLog` | audit_logs | `before` and `after` redacted |

`Page<T>` is `{ data: T[], meta: PageMeta }` as defined in `packages/shared/src/api.ts`.

## 4. Endpoints

### 4.1 Meta and health

Health endpoints and Swagger sit at the root, outside `/api/v1`.

| Method | Path | Permission | Key request / query | Response | Notable errors |
|---|---|---|---|---|---|
| GET | `/health/live` | public | - | `{ status: "ok", uptimeSeconds }` | - |
| GET | `/health/ready` | public | - | `{ status: "ok", checks: { db, redis, s3 } }` | `503 SERVICE_UNAVAILABLE` naming the failed dependency |
| GET | `/meta/bootstrap` | auth | - | `{ enums, caseTransitions, workOrderTransitions, permissions, serverTime, features }` | - |
| GET | `/api/docs` | public in dev, platform admin in production | - | Swagger UI | - |

`features` reports `{ ai: boolean, email: boolean, webhooks: boolean }` so the UI can hide what is not configured instead of failing.

### 4.2 Auth and session

| Method | Path | Permission | Key request / query | Response | Notable errors |
|---|---|---|---|---|---|
| POST | `/auth/register` | public | `{ organizationName, organizationSlug?, firstName, lastName, email, password, timezone?, currency? }` | `SessionUser` plus cookies; creates organization and `ORG_OWNER` | `409 CONFLICT` slug in use |
| POST | `/auth/login` | public | `{ email, password, organizationSlug? }` | `SessionUser` plus cookies | `401 INVALID_CREDENTIALS`; `400 VALIDATION_FAILED` when `organizationSlug` is required |
| POST | `/auth/logout` | auth | - | `204` | - |
| GET | `/auth/me` | auth | - | `SessionUser` | - |
| GET | `/auth/csrf` | public | - | `{ csrfToken }` and sets `aftercare_csrf` | - |
| POST | `/auth/forgot-password` | public | `{ email, organizationSlug? }` | `202 { accepted: true }` always | - |
| POST | `/auth/reset-password` | public | `{ token, password }` | `204`; revokes all sessions | `400 VALIDATION_FAILED` invalid or expired token |
| POST | `/auth/change-password` | auth | `{ currentPassword, newPassword }` | `204`; revokes other sessions | `401 INVALID_CREDENTIALS` |
| POST | `/auth/accept-invitation` | public | `{ token, firstName, lastName, password }` | `SessionUser` plus cookies | `400 VALIDATION_FAILED` expired or used token |
| GET | `/auth/sessions` | auth (self) | - | `Page<{ id, ip, userAgent, createdAt, lastSeenAt, expiresAt, current }>` | - |
| DELETE | `/auth/sessions/:id` | auth (self) | - | `204` | `404 NOT_FOUND` not own session |

Registration creates a new organization; joining an existing organization happens only through an invitation token. `password` must be 12 to 128 characters and is checked against a short deny list of common passwords. The response sets both cookies, so the user lands signed in.

### 4.3 Organizations and departments

| Method | Path | Permission | Key request / query | Response | Notable errors |
|---|---|---|---|---|---|
| GET | `/organizations/current` | `org:read` | - | `Organization` | - |
| PATCH | `/organizations/current` | `org:update` | `{ name?, timezone?, currency?, logoFileId?, settings? }` | `Organization` | `400 VALIDATION_FAILED` unknown setting key; slug is immutable |
| GET | `/departments` | `org:read` | `?search; page` | `Page<Department>` | - |
| POST | `/departments` | `org:update` | `{ name, code }` | `Department` | `409 CONFLICT` duplicate code |
| GET | `/departments/:id` | `org:read` | - | `Department` | `404` |
| PATCH | `/departments/:id` | `org:update` | `{ name?, code? }` | `Department` | `409 CONFLICT` |
| DELETE | `/departments/:id` | `org:update` | - | `204` | `404` |

`settings` accepts only known keys: `defaultWarrantyPolicyId`, `defaultSlaPolicyId`, `defaultWarehouseId`, `reservationTtlHours`, `businessCalendarId`, `counters`. Unknown keys are rejected. Counters are read-only through the API.

`Department` is `{ id, name, code, createdAt }`. There is no user-to-department membership table in v1, so departments are an organizational label used by reports, not an authorization boundary.

### 4.4 Users, roles and invitations

| Method | Path | Permission | Key request / query | Response | Notable errors |
|---|---|---|---|---|---|
| GET | `/users` | `user:read` | `?status,roleId,search; page,sort` | `Page<User>` | - |
| GET | `/users/:id` | `user:read` | - | `User` | `404` |
| PATCH | `/users/:id` | `user:update` | `{ firstName?, lastName?, phone?, timezone? }` | `User` | `409 CONFLICT` email is changed only by invitation |
| PATCH | `/users/me` | auth (self) | `{ firstName?, lastName?, phone?, timezone? }` | `User` | - |
| POST | `/users/:id/suspend` | `user:update` | `{ reason }` | `User`; revokes sessions | `409 CONFLICT` self-suspend |
| POST | `/users/:id/activate` | `user:update` | - | `User` | `404` |
| PUT | `/users/:id/roles` | `role:assign` | `{ roleIds: string[] }` | `User` with roles | `400 VALIDATION_FAILED` unknown or foreign role; `409 CONFLICT` removing the last owner |
| DELETE | `/users/:id/roles/:roleId` | `role:assign` | - | `User` | `409 CONFLICT` last owner |
| GET | `/invitations` | `user:read` | `?status; page` | `Page<Invitation>` | - |
| POST | `/invitations` | `user:invite` and `role:assign` | `{ email, roleId }` | `Invitation`; queues email | `409 CONFLICT` active user or pending invitation |
| POST | `/invitations/:id/resend` | `user:invite` | - | `Invitation` with a new token | `409 CONFLICT` accepted invitation |
| DELETE | `/invitations/:id` | `user:invite` | - | `204` | `404` |
| GET | `/roles` | `role:read` | `?includeSystem` | `Page<Role>` | - |
| GET | `/roles/:id` | `role:read` | - | `Role` | `404` |
| POST | `/roles` | `role:assign` | `{ key, name, description, permissions[] }` | `Role`; `isSystem = false` | `409 CONFLICT` duplicate key; `400` unknown permission |
| PATCH | `/roles/:id` | `role:assign` | `{ name?, description?, permissions? }` | `Role` | `409 CONFLICT` system role is immutable |
| DELETE | `/roles/:id` | `role:assign` | - | `204` | `409 CONFLICT` system role or assigned users |
| PUT | `/roles/:id/permissions` | `role:assign` | `{ permissions: string[] }` | `Role` | `409 CONFLICT` system role |
| GET | `/permissions` | `role:read` | - | `Page<{ key, resource, action, description }>` | - |

Invitations may grant organization-scoped roles and non-platform system roles. `PLATFORM_ADMIN` is never invitable, and an `ORG_ADMIN` cannot grant `ORG_OWNER`; only an owner can create another owner.

Role creation reuses `role:assign` because `@aftercare/shared` defines no dedicated role write permission. Only organization-scoped, non-system roles can be created or edited. A custom role key cannot equal a system role key from `ROLES`; that rule prevents a custom role from inheriting a system role's permission set. System keys are exactly the `ROLES` values.

### 4.5 Files

| Method | Path | Permission | Key request / query | Response | Notable errors |
|---|---|---|---|---|---|
| POST | `/files/presign` | auth | `{ purpose, fileName, mimeType, sizeBytes, entityType?, entityId? }` | `{ fileId, uploadUrl, method: "PUT", headers, expiresAt }` | `400 VALIDATION_FAILED` mime or size; `403 FORBIDDEN` entity not in organization |
| POST | `/files/complete` | auth | `{ fileId }` | `File` | `409 CONFLICT` object missing; `400` checksum or size mismatch |
| GET | `/files/:id` | auth | - | `File` | `404` |
| GET | `/files/:id/download-url` | auth | - | `{ url, expiresAt }` | `403 FORBIDDEN` no access to the owning entity |

`purpose` is one of `case-attachment`, `product-document`, `report-signature`, `report-pdf`, `knowledge-document`, `certification`, `organization-logo`, `import`. Each purpose maps to an entity permission checked at presign and at download. Upload URLs expire in 15 minutes, download URLs in 10 minutes. The upload intent lives in Redis for 1 hour; an object uploaded without a completed `files` row is removed by the daily orphan job after 24 hours.

### 4.6 Catalog

| Method | Path | Permission | Key request / query | Response | Notable errors |
|---|---|---|---|---|---|
| GET | `/brands` | `product:read` | `?search; page` | `Page<Brand>` | - |
| POST | `/brands` | `product:write` | `{ name, slug?, logoFileId? }` | `Brand` | `409 CONFLICT` slug |
| GET | `/brands/:id` | `product:read` | - | `Brand` | `404` |
| PATCH | `/brands/:id` | `product:write` | `{ name?, slug?, logoFileId? }` | `Brand` | `409 CONFLICT` |
| DELETE | `/brands/:id` | `product:write` | - | `204` | `409 CONFLICT` models exist |
| GET | `/product-categories` | `product:read` | `?parentId,search,include=tree` | `Page<ProductCategory>` or tree | - |
| POST | `/product-categories` | `product:write` | `{ name, slug?, parentId?, description? }` | `ProductCategory` | `409 CONFLICT` slug; `400` parent cycle |
| GET | `/product-categories/:id` | `product:read` | - | `ProductCategory` | `404` |
| PATCH | `/product-categories/:id` | `product:write` | `{ name?, slug?, parentId?, description? }` | `ProductCategory` | `400` parent cycle |
| DELETE | `/product-categories/:id` | `product:write` | - | `204` | `409 CONFLICT` children or models |
| GET | `/product-models` | `product:read` | `?brandId,categoryId,search; page` | `Page<ProductModel>` | - |
| POST | `/product-models` | `product:write` | `{ brandId, categoryId?, name, modelCode, description?, specs?, imageFileId? }` | `ProductModel` | `409 CONFLICT` model code |
| GET | `/product-models/:id` | `product:read` | `?include=documents` | `ProductModel` | `404` |
| PATCH | `/product-models/:id` | `product:write` | `{ name?, categoryId?, description?, specs?, imageFileId? }` | `ProductModel` | `409 CONFLICT` model code |
| DELETE | `/product-models/:id` | `product:write` | - | `204` | `409 CONFLICT` products exist |
| GET | `/product-models/:id/documents` | `product:read` | - | `Page<ProductDocument>` | - |
| POST | `/product-models/:id/documents` | `product:write` | `{ fileId, title, kind, visibility }` | `ProductDocument` | `400` file not completed |
| DELETE | `/product-models/:id/documents/:documentId` | `product:write` | - | `204` | `404` |
| GET | `/products` | `product:read` | `?modelId,status,serial,search; page` | `Page<Product>` | - |
| POST | `/products` | `product:write` | `{ productModelId, sku, serialNumber, manufacturedAt?, attributes? }` | `Product` | `409 CONFLICT` serial or QR collision |
| GET | `/products/:id` | `product:read` | `?include=warranty,registrations` | `Product` | `404` |
| PATCH | `/products/:id` | `product:write` | `{ sku?, status?, manufacturedAt?, attributes? }` | `Product` | `409 CONFLICT`; serial immutable |
| DELETE | `/products/:id` | `product:write` | - | `204` | `409 CONFLICT` registrations or cases exist |
| GET | `/products/lookup` | `product:read` | `?serial=` or `?qrToken=` | `Product` | `404` |

`product.attributes` is free-form JSON but `warrantyPolicyCode`, `color` and `capacity` are reserved keys. Product document `visibility` is `INTERNAL` or `PUBLIC`; customers see `PUBLIC` documents only. A product QR token is generated on create and is unique. Deleting a product is allowed only when it has no registrations, cases or movements; otherwise use status `SCRAPPED`.

### 4.7 Product registrations

| Method | Path | Permission | Key request / query | Response | Notable errors |
|---|---|---|---|---|---|
| GET | `/registrations` | `registration:read` | `?status,customerUserId,productId,warrantyStatus,search; page,sort` | `Page<Registration>` | - |
| POST | `/registrations` | `registration:write` | `{ productId, customerUserId, purchaseDate, dealerName?, invoiceNumber?, policyId? }` | `Registration`; creates warranty when a policy resolves | `409 CONFLICT` active registration exists; `404` product or customer; `400` policy inactive |
| GET | `/registrations/:id` | `registration:read` | `?include=warranty` | `Registration` | `404` |
| PATCH | `/registrations/:id` | `registration:write` | `{ dealerName?, invoiceNumber?, purchaseDate? }` | `Registration`; recomputes warranty dates | `409 CONFLICT` warranty already claimed |
| POST | `/registrations/:id/approve` | `registration:write` | `{ note? }` | `Registration`; status `ACTIVE` | `409 CONFLICT` not `PENDING` |
| POST | `/registrations/:id/reject` | `registration:write` | `{ reason }` | `Registration`; status `REJECTED` | `409 CONFLICT` not `PENDING` |
| POST | `/registrations/:id/transfer` | `registration:write` | `{ toCustomerUserId, note? }` | New `Registration`; old row `TRANSFERRED` | `409 CONFLICT` already transferred or wrong owner |
| GET | `/registrations/:id/warranty` | `warranty:read` | - | `{ registrations: WarrantyRegistration[], active: WarrantyRegistration \| null }` | `404` |

Registration rules:

- The product must be `SOLD` or `IN_STOCK`; registering an `IN_STOCK` product marks it `SOLD` in the same transaction.
- Policy resolution order: explicit `policyId`; else `organizations.settings.defaultWarrantyPolicyId`; else no warranty row and the registration stays `PENDING` until a warranty officer attaches one. `source` is `MANUAL`, `AUTO` or `EXTENDED`.
- Transfer keeps the original warranty dates. If the policy exclusions contain `{ "transferable": false }`, the transfer is rejected with `409 CONFLICT`.
- `purchaseDate` cannot be in the future.

### 4.8 Warranty

| Method | Path | Permission | Key request / query | Response | Notable errors |
|---|---|---|---|---|---|
| GET | `/warranty/policies` | `warranty:read` | `?isActive,search; page` | `Page<WarrantyPolicy>` | - |
| POST | `/warranty/policies` | `warranty:write` | `{ name, code, durationMonths, startFrom, terms?, exclusions?, coversParts, coversLabor, maxClaims?, isActive? }` | `WarrantyPolicy` | `409 CONFLICT` code |
| GET | `/warranty/policies/:id` | `warranty:read` | - | `WarrantyPolicy` | `404` |
| PATCH | `/warranty/policies/:id` | `warranty:write` | same fields, partial | `WarrantyPolicy` | `409 CONFLICT`; `400` duration below 1 |
| DELETE | `/warranty/policies/:id` | `warranty:write` | - | `204` | `409 CONFLICT` registrations or contracts exist |
| GET | `/warranty/registrations` | `warranty:read` | `?status,policyId,productRegistrationId,customerUserId,expiringBefore; page` | `Page<WarrantyRegistration>` | - |
| POST | `/warranty/registrations` | `warranty:write` | `{ productRegistrationId, policyId, source: "MANUAL" \| "EXTENDED", startDate?, endDate? }` | `WarrantyRegistration` | `409 CONFLICT` overlapping active warranty; `400` policy inactive |
| GET | `/warranty/registrations/:id` | `warranty:read` | - | `WarrantyRegistration` | `404` |
| PATCH | `/warranty/registrations/:id` | `warranty:write` | `{ endDate }` | `WarrantyRegistration` | `409 CONFLICT` only `EXTENDED` rows may change dates |
| POST | `/warranty/registrations/:id/void` | `warranty:write` | `{ reason }` | `WarrantyRegistration`; status `VOID` | `409 CONFLICT` already void |
| POST | `/warranty/eligibility` | `warranty:read` | `{ productRegistrationId, claimDate?, category, partIds?, laborRequested? }` | `EligibilityResult`; no persistence | `404`; `400` unknown category |
| GET | `/warranty/registrations/:id/eligibility` | `warranty:read` | `?claimDate,category` | `EligibilityResult` | `404` |
| GET | `/warranty/contracts` | `warranty:read` | `?customerUserId,productId,status; page` | `Page<ServiceContract>` | - |
| POST | `/warranty/contracts` | `warranty:write` | `{ customerUserId, productId, policyId, contractNumber?, startDate, endDate, price, currency, terms? }` | `ServiceContract` | `409 CONFLICT` contract number |
| GET | `/warranty/contracts/:id` | `warranty:read` | - | `ServiceContract` | `404` |
| PATCH | `/warranty/contracts/:id` | `warranty:write` | `{ endDate?, status?, terms? }` | `ServiceContract` | `409 CONFLICT` cancelled |
| POST | `/warranty/contracts/:id/cancel` | `warranty:write` | `{ reason }` | `ServiceContract` | `409 CONFLICT` already cancelled |
| GET | `/warranty/claims` | `warranty:read` | `?status,caseId,productId,customerUserId,from,to; page` | `Page<WarrantyClaim>` | - |
| POST | `/warranty/claims` | `warranty:write` | `{ caseId, productRegistrationId, category, partIds?, laborRequested?, notes? }` | `WarrantyClaim` plus current `EligibilityResult` | `409 CONFLICT` open claim for the same case; `404` |
| GET | `/warranty/claims/:id` | `warranty:read` | `?include=decision` | `WarrantyClaim` | `404` |
| POST | `/warranty/claims/:id/decide` | `warranty:decide` | `{ outcome: "APPROVED" \| "REJECTED" \| "PARTIAL", amountApproved?, reasonCodes[], notes? }` | `WarrantyClaim` plus immutable `WarrantyDecision` | `409 CONFLICT` already decided; `400` amount rules |
| GET | `/warranty/claims/:id/decisions` | `warranty:read` | - | `Page<WarrantyDecision>` | - |
| GET | `/warranty/decisions/:id` | `warranty:read` | - | `WarrantyDecision` | `404` |

`EligibilityResult` is `{ eligible, policyId, policyCode, startDate, endDate, reasons: [{ code, message }], ruleTrace: [{ rule, input, outcome, message }] }`.

Warranty rules enforced by the API:

- Only `warranty:decide` may create a decision; a claim is decided once. A second decision is `409 CONFLICT`.
- `APPROVED` requires `amountApproved` greater than or equal to zero; `REJECTED` requires a reason code and no approved amount; `PARTIAL` requires an amount greater than zero. The claim table has no claimed-amount column, so the approved amount is the recorded figure and the reason codes explain what was not covered.
- The decision stores the rule trace evaluated at decision time. Editing the policy later does not rewrite history.
- A `VOID` warranty cannot produce an eligible result. An expired warranty produces `eligible: false` with reason `WARRANTY_EXPIRED`.
- No endpoint updates or deletes a decision. No endpoint changes a claim back to `PENDING`.

### 4.9 Cases

| Method | Path | Permission | Key request / query | Response | Notable errors |
|---|---|---|---|---|---|
| GET | `/cases` | `case:read` | `?status,priority,severity,category,assignedTo,customerUserId,productId,slaStatus,from,to,search; page,sort` | `Page<Case>` | - |
| POST | `/cases` | `case:create` | `{ customerUserId, productId?, registrationId?, subject, description, category, priority, severity?, source?, assigneeUserId?, attachmentFileIds? }` | `CaseDetail`; starts SLA | `404`; `409 CONFLICT` duplicate open case for the same product and category within 24 h |
| GET | `/cases/:id` | `case:read` | `?include=comments,attachments,history,workOrders,sla` | `CaseDetail` | `404` |
| PATCH | `/cases/:id` | `case:write` | `{ subject?, description?, priority?, severity?, category? }` + `If-Match` | `Case` | `412`; `409 CONFLICT` closed case |
| POST | `/cases/:id/transition` | `case:write`; `case:close` for `CLOSED`, `case:escalate` for `ESCALATED` | `{ to, reason?, note? }` + `If-Match` | `Case` with new `version` | `409 INVALID_TRANSITION`; `412`; `403` role not allowed |
| POST | `/cases/:id/assign` | `case:assign` | `{ assigneeUserId, note? }` + `If-Match` | `Case` | `404`; `409 CONFLICT` assignee inactive |
| GET | `/cases/:id/history` | `case:read` | `?page` | `Page<StatusHistory>` | - |
| GET | `/cases/:id/comments` | `case:read` | `?visibility; page` | `Page<CaseComment>`; customers see `CUSTOMER` only | - |
| POST | `/cases/:id/comments` | `case:write` | `{ body, visibility }` | `CaseComment`; sets `first_response_at` when `CUSTOMER` | `409 CONFLICT` closed case |
| GET | `/cases/:id/attachments` | `case:read` | - | `Page<CaseAttachment>` | - |
| POST | `/cases/:id/attachments` | `case:write` | `{ fileIds: string[] }` | `CaseAttachment[]` | `400` file not completed; `409 CONFLICT` closed case |
| DELETE | `/cases/:id/attachments/:attachmentId` | `case:write` | - | `204` | `404`; `409` closed case |
| GET | `/cases/:id/sla` | `sla:read` | - | `SlaInstance` | `404` no SLA policy applied |

Case creation in one transaction: number from the organization counter, `service_cases` row, `case_status_history` `NEW`, SLA instance when a policy matches, attachment rows, `case.created` outbox event.

Rules:

- `source` defaults to `PORTAL` for `/portal` and `PHONE` for staff, unless supplied.
- Status and assignment are not PATCH fields. Status changes go through `/cases/:id/transition`; assignment goes through `/cases/:id/assign` with `case:assign`.
- A case in `CLOSED` or `CANCELLED` rejects edits and comments with `409 CONFLICT`; transitions are the only way out, and only to the states allowed by `CASE_TRANSITIONS`.
- Comment visibility is `INTERNAL` or `CUSTOMER`. Portal users can post only `CUSTOMER` and can read only `CUSTOMER`.
- Attachments are additive rows. File deletion is an orphan cleanup concern, not a case operation.
- `assigneeUserId` on create and the assignment target must be an active user in the organization with `case:read`.
- A customer-visible comment or a transition to `TRIAGED` records `first_response_at` once.

### 4.10 Work orders

| Method | Path | Permission | Key request / query | Response | Notable errors |
|---|---|---|---|---|---|
| GET | `/work-orders` | `work_order:read` | `?status,type,priority,technicianId,caseId,mine,from,to,updatedSince,search; page,sort` | `Page<WorkOrder>` | - |
| POST | `/work-orders` | `work_order:write` | `{ caseId?, title, type, priority, description?, serviceAddress, serviceCity?, servicePostalCode?, serviceLat?, serviceLng?, scheduledStart?, scheduledEnd?, estimatedMinutes?, taskTitles? }` + `Idempotency-Key` | `WorkOrderDetail` | `409 CONFLICT` number collision; `404` case |
| GET | `/work-orders/:id` | `work_order:read` | `?include=tasks,parts,diagnoses,result,appointments,report,history` | `WorkOrderDetail` | `404` |
| PATCH | `/work-orders/:id` | `work_order:write` | `{ title?, description?, priority?, serviceAddress?, serviceCity?, servicePostalCode?, serviceLat?, serviceLng?, scheduledStart?, scheduledEnd?, estimatedMinutes? }` + `If-Match` | `WorkOrder` | `412`; `409 CONFLICT` completed or cancelled |
| POST | `/work-orders/:id/transition` | depends on target, see 5.2 | `{ to, reason?, note? }` + `If-Match` | `WorkOrder` with new `version` | `409 INVALID_TRANSITION`; `412`; `403` role not allowed |
| GET | `/work-orders/:id/history` | `work_order:read` | `?page` | `Page<StatusHistory>` | - |
| POST | `/work-orders/:id/inspection` | `work_order:inspect` | `{ result: "PASS" \| "FAIL", notes, version }` | `WorkOrder`; `PASS` to `COMPLETED`, `FAIL` to `FAILED_INSPECTION` | `409 INVALID_TRANSITION`; `412`; `409 CONFLICT` not `PENDING_INSPECTION` |
| GET | `/work-orders/:id/tasks` | `work_order:read` | - | `Page<WorkOrderTask>` | - |
| POST | `/work-orders/:id/tasks` | `work_order:write` | `{ title, description?, sortOrder? }` | `WorkOrderTask` | `409 CONFLICT` completed |
| PATCH | `/work-orders/:id/tasks/:taskId` | `work_order:write` | `{ title?, description?, sortOrder? }` | `WorkOrderTask` | `404`; `409` completed |
| DELETE | `/work-orders/:id/tasks/:taskId` | `work_order:write` | - | `204` | `404`; `409` completed |
| POST | `/work-orders/:id/tasks/:taskId/complete` | `work_order:execute` | `{ isDone: boolean }` | `WorkOrderTask` | `404`; `409` wrong technician |
| GET | `/work-orders/:id/diagnoses` | `work_order:read` | - | `Page<Diagnosis>` | - |
| POST | `/work-orders/:id/diagnoses` | `work_order:execute` | `{ symptoms, findings, diagnosis, recommendedAction }` | `Diagnosis` | `409 CONFLICT` work order completed |
| GET | `/work-orders/:id/results` | `work_order:read` | - | `Page<RepairResult>` | - |
| POST | `/work-orders/:id/results` | `work_order:execute` | `{ workPerformed, rootCause, resolution, laborMinutes, partsCost? }` | `RepairResult` | `409 CONFLICT` result already exists |
| PATCH | `/work-orders/:id/results/:resultId` | `work_order:execute` | `{ workPerformed?, rootCause?, resolution?, laborMinutes?, partsCost? }` | `RepairResult` | `404`; `409` completed |
| GET | `/work-orders/:id/parts` | `work_order:read` | - | `Page<WorkOrderPart>` | - |
| POST | `/work-orders/:id/parts` | `work_order:write` and `inventory:reserve` | `{ partId, quantity, warehouseId }` | `WorkOrderPart` with reservation | `409 INSUFFICIENT_STOCK`; `404` |
| DELETE | `/work-orders/:id/parts/:workOrderPartId` | `work_order:write` | `{ reason? }` | `204`; releases reservation | `409 CONFLICT` consumed part |
| POST | `/work-orders/:id/parts/:workOrderPartId/consume` | `inventory:consume` | `{ quantity? }` | `WorkOrderPart` | `409 INSUFFICIENT_STOCK`; `409` not reserved |
| POST | `/work-orders/:id/parts/:workOrderPartId/return` | `inventory:consume` | `{ quantity, note? }` | `WorkOrderPart` | `409 CONFLICT` already returned |
| GET | `/work-orders/:id/report` | `work_order:read` | - | `ServiceReport` | `404` not created |
| POST | `/work-orders/:id/report` | `work_order:execute` | `{ summary, workSummary, recommendations? }` | `ServiceReport` draft | `409 CONFLICT` report exists |
| PATCH | `/work-orders/:id/report` | `work_order:execute` | `{ summary?, workSummary?, recommendations? }` | `ServiceReport` | `409 CONFLICT` published |
| POST | `/work-orders/:id/report/publish` | `work_order:inspect` | `{ signatureFileId? }` + `Idempotency-Key` | `202 { jobId }`; PDF renders in worker | `409 CONFLICT` not inspected; `400` signature missing when required |
| GET | `/work-orders/:id/report/pdf-url` | `work_order:read` | - | `{ url, expiresAt }` | `404` not published |
| POST | `/work-orders/:id/confirmation` | `auth + ownership` or `work_order:write` | `{ accepted: boolean, signatureFileId?, note? }` | `WorkOrder` with `customerConfirmedAt` | `409 CONFLICT` not `PENDING_INSPECTION` or `COMPLETED` |

Work-order rules:

- `POST /work-orders` requires `caseId` for type `REPAIR`; other types may be standalone.
- `taskTitles` creates checklist rows in the same transaction, in order.
- The assigned technician is set only through `POST /work-orders/:id/assignments` or a dispatch action, never through PATCH.
- `diagnoses` are append-only. A correction is a new diagnosis, so the repair history is preserved.
- One `repair_results` row per work order is active. The service checks before insert.
- `consume` decreases on-hand and reserved; `return` writes a `RETURN` movement back to stock. Both are transactional with the balance row lock.
- `report/publish` requires `PENDING_INSPECTION` already passed to `COMPLETED` and a `repair_results` row. The PDF is rendered by the `reports-render` queue and stored through the file adapter; `report.pdf_file_id` is set when done.
- On transition to `COMPLETED`, `actual_minutes` is set from `repair_results.labor_minutes` when present, otherwise from the elapsed time between `ON_SITE` and completion. The value is read-only through the API.
- Customer confirmation is recorded, not a hard gate for `COMPLETED`, because `WORK_ORDER_TRANSITIONS` does not require it. A missing confirmation is visible in the work-order detail and in audit.
- A `COMPLETED` or `CANCELLED` work order accepts no task, part, diagnosis or result mutations.

### 4.11 Technicians

`/technicians/me` is declared before `/technicians/:id` so the literal route wins.

| Method | Path | Permission | Key request / query | Response | Notable errors |
|---|---|---|---|---|---|
| GET | `/technicians` | `technician:read` | `?status,skillId,territoryId,availableAt,search; page,sort` | `Page<Technician>` | - |
| POST | `/technicians` | `technician:write` | `{ userId, employeeCode, level, phone?, hourlyCost?, skillIds? }` | `Technician` | `409 CONFLICT` user already a technician or employee code |
| GET | `/technicians/me` | `work_order:read` | - | `Technician` plus today summary | `404` caller is not a technician |
| PATCH | `/technicians/me` | auth (self) | `{ phone?, currentLat?, currentLng? }` | `Technician` | `404` caller is not a technician |
| GET | `/technicians/me/today` | `work_order:read` | `?date` | `{ technician, appointments[], workOrders[], unreadNotifications }` | - |
| GET | `/technicians/:id` | `technician:read` | `?include=skills,territories,availability` | `Technician` | `404` |
| PATCH | `/technicians/:id` | `technician:write` | `{ status?, phone?, level?, hourlyCost?, currentLat?, currentLng? }` | `Technician` | `409 CONFLICT` inactive with open jobs |
| GET | `/skills` | `technician:read` | `?category,search; page` | `Page<Skill>` | - |
| POST | `/skills` | `technician:write` | `{ name, code, category? }` | `Skill` | `409 CONFLICT` code |
| PATCH | `/skills/:id` | `technician:write` | `{ name?, code?, category? }` | `Skill` | `409 CONFLICT` |
| DELETE | `/skills/:id` | `technician:write` | - | `204` | `409 CONFLICT` assigned to technicians |
| PUT | `/technicians/:id/skills` | `technician:write` | `{ skills: [{ skillId, level, certifiedAt? }] }` | `Technician` | `400` level outside 1 to 5; `404` |
| DELETE | `/technicians/:id/skills/:skillId` | `technician:write` | - | `204` | `404` |
| GET | `/technicians/:id/certifications` | `technician:read` | - | `Page<Certification>` | - |
| POST | `/technicians/:id/certifications` | `technician:write` | `{ name, issuer, issuedAt, expiresAt?, fileId? }` | `Certification` | `400` expiry before issue |
| DELETE | `/technicians/:id/certifications/:certificationId` | `technician:write` | - | `204` | `404` |
| GET | `/technicians/:id/availability` | `technician:read` | - | `Availability[]` (7 rows) | - |
| PUT | `/technicians/:id/availability` | `technician:write` | `{ days: [{ weekday, startTime, endTime, isAvailable }] }` | `Availability[]` | `400` weekday outside 0 to 6 or end before start |
| GET | `/technicians/:id/time-off` | `technician:read` | `?from,to,status` | `Page<TimeOff>` | - |
| POST | `/technicians/:id/time-off` | `technician:write` | `{ startAt, endAt, reason?, status? }` | `TimeOff`; default `APPROVED` | `409 CONFLICT` overlaps an appointment |
| PATCH | `/technicians/:id/time-off/:timeOffId` | `technician:write` | `{ status: "PENDING" \| "APPROVED" \| "REJECTED" }` | `TimeOff` | `409 CONFLICT` changing past time off |
| DELETE | `/technicians/:id/time-off/:timeOffId` | `technician:write` | - | `204` | `409 CONFLICT` approved time off in the past |
| GET | `/territories` | `dispatch:read` | `?search; page` | `Page<Territory>` | - |
| POST | `/territories` | `dispatch:write` | `{ name, region?, centerLat, centerLng, radiusKm }` | `Territory` | `400` radius outside 1 to 500 |
| PATCH | `/territories/:id` | `dispatch:write` | partial | `Territory` | `404` |
| DELETE | `/territories/:id` | `dispatch:write` | - | `204` | `409 CONFLICT` assigned technicians |
| PUT | `/technicians/:id/territories` | `dispatch:write` | `{ territoryIds: string[] }` | `Technician` | `400` foreign territory |

Rules:

- Creating a technician requires a user in the organization who already has the `TECHNICIAN` role. The endpoint does not grant roles; use `role:assign` first.
- `PATCH /technicians/me` lets a technician update their own phone and current location. Every other field is changed through `technician:write`.
- Availability has at most one row per weekday. Time off does not delete appointments; it blocks new bookings and raises a conflict flag on the board.
- Skills drive dispatch scoring. Level 1 to 5, certification date optional.

### 4.12 Dispatch and appointments

| Method | Path | Permission | Key request / query | Response | Notable errors |
|---|---|---|---|---|---|
| GET | `/dispatch/board` | `dispatch:read` | `?date,territoryId,skillId` | `{ date, technicians: [{ technician, appointments[], workOrders[], utilization }], unassigned: WorkOrder[] }` | - |
| GET | `/dispatch/calendar` | `dispatch:read` | `?from,to,technicianId,territoryId` | `{ range, events: [{ id, kind, startAt, endAt, workOrderId, technicianId, status }] }` | `400` range above 62 days |
| GET | `/dispatch/recommendations` | `dispatch:read` | `?workOrderId,limit=5` | `Recommendation[]` ordered by score | `404`; `409 CONFLICT` work order already completed |
| POST | `/work-orders/:id/assignments` | `work_order:assign` | `{ technicianId, method: "MANUAL" \| "AUTO", note? }` + `If-Match` | `Assignment`; work order becomes `ASSIGNED` | `409 CONFLICT` technician unavailable; `412` |
| GET | `/work-orders/:id/assignments` | `work_order:read` | `?status` | `Page<Assignment>` | - |
| DELETE | `/work-orders/:id/assignments/:assignmentId` | `work_order:assign` | `{ reason }` | `Assignment` status `CANCELLED`; work order returns to `READY` | `409 CONFLICT` job already started |
| GET | `/appointments` | `dispatch:read` | `?from,to,technicianId,workOrderId,status; page` | `Page<Appointment>` | - |
| POST | `/appointments` | `dispatch:write` | `{ workOrderId, technicianId, startAt, endAt, timezone?, notes? }` | `Appointment` | `409 CONFLICT` overlapping appointment or time off |
| GET | `/appointments/:id` | `dispatch:read` | - | `Appointment` | `404` |
| PATCH | `/appointments/:id` | `dispatch:write` | `{ startAt?, endAt?, technicianId?, notes? }` | `Appointment` | `409 CONFLICT` overlap |
| POST | `/appointments/:id/transition` | `dispatch:write` | `{ status: "CONFIRMED" \| "IN_PROGRESS" \| "COMPLETED" \| "CANCELLED" \| "NO_SHOW", reason? }` | `Appointment` | `409 INVALID_TRANSITION`; `409 CONFLICT` cancelled |

Assignment rules:

- Assigning replaces the active assignment: the prior row becomes `REPLACED`, the new row is `ACTIVE`, and the work order history records the change.
- A successful assignment sets `work_orders.technician_id` in the same transaction. The assignment row is the history; the column is the current technician.
- `AUTO` requires a recommendation call first; the request may pass the chosen technician, and the stored `score` and `reasons` come from the same scoring function.
- A technician cannot hold two active jobs whose scheduled windows overlap, and cannot be assigned during approved time off.
- The work order must be in `READY` or `REOPENED` to accept a new assignment.
- Appointment statuses follow `APPOINTMENT_STATUSES`; a cancelled appointment frees the slot but does not delete the row.
- `service_appointments` is the booking record. Creating or changing an appointment updates `work_orders.scheduled_start` and `scheduled_end` in the same transaction; those columns are the denormalized values used by lists and the dispatch board.

Assignment endpoints are owned by `DispatchModule` even though two of them are mounted under `/work-orders`. The work-order module exposes the state change; dispatch owns `technician_assignments`.

### 4.13 Inventory

| Method | Path | Permission | Key request / query | Response | Notable errors |
|---|---|---|---|---|---|
| GET | `/inventory/warehouses` | `inventory:read` | `?isActive,search; page` | `Page<Warehouse>` | - |
| POST | `/inventory/warehouses` | `inventory:write` | `{ code, name, address?, city?, isActive? }` | `Warehouse` | `409 CONFLICT` code |
| GET | `/inventory/warehouses/:id` | `inventory:read` | `?include=locations` | `Warehouse` | `404` |
| PATCH | `/inventory/warehouses/:id` | `inventory:write` | partial | `Warehouse` | `404` |
| DELETE | `/inventory/warehouses/:id` | `inventory:write` | - | `204` | `409 CONFLICT` stock or movements exist |
| GET | `/inventory/warehouses/:id/locations` | `inventory:read` | - | `Page<WarehouseLocation>` | - |
| POST | `/inventory/warehouses/:id/locations` | `inventory:write` | `{ code, name }` | `WarehouseLocation` | `409 CONFLICT` code |
| PATCH | `/inventory/locations/:id` | `inventory:write` | `{ code?, name? }` | `WarehouseLocation` | `404` |
| DELETE | `/inventory/locations/:id` | `inventory:write` | - | `204` | `409 CONFLICT` stock exists |
| GET | `/inventory/parts` | `inventory:read` | `?category,isActive,belowReorder,search; page,sort` | `Page<Part>` | - |
| POST | `/inventory/parts` | `inventory:write` | `{ sku, name, description?, category?, unit, unitCost, salePrice?, reorderPoint?, reorderQty?, imageFileId? }` | `Part` | `409 CONFLICT` SKU |
| GET | `/inventory/parts/:id` | `inventory:read` | `?include=balances` | `Part` | `404` |
| PATCH | `/inventory/parts/:id` | `inventory:write` | partial | `Part` | `409 CONFLICT` SKU |
| DELETE | `/inventory/parts/:id` | `inventory:write` | - | `204` | `409 CONFLICT` stock or movements exist |
| GET | `/inventory/parts/low-stock` | `inventory:read` | `?warehouseId` | `Page<{ part, warehouse, balance, shortfall }>` | - |
| GET | `/inventory/balances` | `inventory:read` | `?warehouseId,partId,belowReorder; page` | `Page<InventoryBalance>` | - |
| GET | `/inventory/movements` | `inventory:read` | `?warehouseId,partId,type,referenceId,from,to; page,sort` | `Page<Movement>` | - |
| POST | `/inventory/movements` | `inventory:write` | `{ warehouseId, partId, type: "RECEIPT" \| "ISSUE" \| "ADJUSTMENT" \| "RETURN", quantity, unitCost?, referenceType?, referenceId?, note? }` + `Idempotency-Key` | `Movement` plus new balance | `409 INSUFFICIENT_STOCK`; `400` signed quantity wrong for type |
| GET | `/inventory/reservations` | `inventory:read` | `?warehouseId,partId,workOrderId,status,expiringBefore; page` | `Page<Reservation>` | - |
| POST | `/inventory/reservations` | `inventory:reserve` | `{ warehouseId, partId, workOrderId, quantity, expiresAt? }` + `Idempotency-Key` | `Reservation` | `409 INSUFFICIENT_STOCK`; `404` |
| POST | `/inventory/reservations/:id/release` | `inventory:reserve` | `{ note? }` | `Reservation` status `RELEASED` | `409 CONFLICT` not active |
| POST | `/inventory/reservations/:id/consume` | `inventory:consume` | `{ quantity?, note? }` + `Idempotency-Key` | `Reservation` and `Movement` | `409 INSUFFICIENT_STOCK`; `409 CONFLICT` not active |
| GET | `/inventory/transfers` | `inventory:read` | `?status,fromWarehouseId,toWarehouseId; page` | `Page<Transfer>` | - |
| POST | `/inventory/transfers` | `inventory:write` | `{ fromWarehouseId, toWarehouseId, items: [{ partId, quantity }] }` + `Idempotency-Key` | `Transfer` in `IN_TRANSIT` with `lines[]` | `409 INSUFFICIENT_STOCK`; `400` same warehouse |
| GET | `/inventory/transfers/:id` | `inventory:read` | - | `Transfer` with `lines[]` | `404` |
| POST | `/inventory/transfers/:id/receive` | `inventory:write` | `{ note? }` + `Idempotency-Key` | `Transfer` status `RECEIVED` | `409 CONFLICT` not in transit; `409` stock conflict |
| GET | `/inventory/reorder-suggestions` | `inventory:read` | `?warehouseId` | `Page<{ part, warehouse, onHand, reorderPoint, suggestedQuantity }>` | - |
| GET | `/suppliers` | `inventory:read` | `?status,search; page` | `Page<Supplier>` | - |
| POST | `/suppliers` | `inventory:write` | `{ name, code, contactName?, email?, phone?, address?, status? }` | `Supplier` | `409 CONFLICT` code |
| PATCH | `/suppliers/:id` | `inventory:write` | partial | `Supplier` | `404` |
| DELETE | `/suppliers/:id` | `inventory:write` | - | `204` | `409 CONFLICT` purchase requests exist |
| GET | `/purchase-requests` | `inventory:read` | `?status,supplierId,warehouseId,from,to; page` | `Page<PurchaseRequest>` | - |
| POST | `/purchase-requests` | `inventory:write` | `{ supplierId, warehouseId, neededBy?, items: [{ partId, quantity, unitCost }] }` | `PurchaseRequest` draft | `404`; `400` empty items |
| GET | `/purchase-requests/:id` | `inventory:read` | - | `PurchaseRequest` | `404` |
| PATCH | `/purchase-requests/:id` | `inventory:write` | `{ neededBy?, items? }` | `PurchaseRequest` | `409 CONFLICT` not draft |
| POST | `/purchase-requests/:id/submit` | `inventory:write` | - | `PurchaseRequest` | `409 CONFLICT` not draft |
| POST | `/purchase-requests/:id/approve` | `inventory:write` | `{ note? }` | `PurchaseRequest` | `409 CONFLICT` not submitted; `409` approver is requester |
| POST | `/purchase-requests/:id/order` | `inventory:write` | `{ note? }` | `PurchaseRequest` | `409 CONFLICT` not approved |
| POST | `/purchase-requests/:id/receive` | `inventory:write` | `{ items: [{ itemId, quantity }] }` + `Idempotency-Key` | `PurchaseRequest` and `Movement[]` | `409 CONFLICT` not ordered; `400` over-receipt |
| POST | `/purchase-requests/:id/cancel` | `inventory:write` | `{ reason }` | `PurchaseRequest` | `409 CONFLICT` received |

Inventory rules:

- `type` dictates sign and effect: `RECEIPT` and `RETURN` increase on hand; `ISSUE` decreases on hand; `ADJUSTMENT` takes a signed `quantity` and requires a note. `RESERVE`, `RELEASE`, `CONSUME`, `TRANSFER_OUT`, `TRANSFER_IN` are created only by their dedicated endpoints, never by `POST /inventory/movements`.
- A reservation checks `quantity_on_hand - quantity_reserved >= requested` under `SELECT ... FOR UPDATE`, then increases `quantity_reserved`.
- Consume decreases both counters and writes a `CONSUME` movement with `balance_after`.
- Transfers have no line table by contract. `POST /inventory/transfers` writes the transfer in `IN_TRANSIT` and one `TRANSFER_OUT` movement per line in the same transaction, with `reference_type = "inventory_transfer"` and `reference_id = transfer.id`. `receive` reads those movements and writes matching `TRANSFER_IN` rows. The UI renders `lines[]` from the movements. The schema's `DRAFT` and `CANCELLED` values are unused in v1 because there is nowhere to persist draft lines; a future line table can add a draft workflow.
- A purchase request approver must differ from the requester. Receiving writes `RECEIPT` movements and recomputes `total_amount` from received units.
- Balances never go negative; the database checks and the service guard both fire.

### 4.14 SLA

| Method | Path | Permission | Key request / query | Response | Notable errors |
|---|---|---|---|---|---|
| GET | `/sla/calendars` | `sla:read` | `?isDefault; page` | `Page<SlaCalendar>` | - |
| POST | `/sla/calendars` | `sla:write` | `{ name, timezone, workdays, startTime, endTime, isDefault? }` | `SlaCalendar` | `400` workdays empty or outside 0 to 6 |
| GET | `/sla/calendars/:id` | `sla:read` | `?include=holidays` | `SlaCalendar` | `404` |
| PATCH | `/sla/calendars/:id` | `sla:write` | partial | `SlaCalendar` | `409 CONFLICT` default calendar in use by open instances |
| DELETE | `/sla/calendars/:id` | `sla:write` | - | `204` | `409 CONFLICT` policies reference it |
| GET | `/sla/calendars/:id/holidays` | `sla:read` | `?year` | `Page<BusinessHoliday>` | - |
| POST | `/sla/calendars/:id/holidays` | `sla:write` | `{ holidayDate, name }` | `BusinessHoliday` | `409 CONFLICT` duplicate date |
| DELETE | `/sla/calendars/:id/holidays/:holidayId` | `sla:write` | - | `204` | `404` |
| GET | `/sla/policies` | `sla:read` | `?isActive,priority; page` | `Page<SlaPolicy>` | - |
| POST | `/sla/policies` | `sla:write` | `{ name, priority, responseMinutes, resolutionMinutes, calendarId, appliesToCategory?, isActive? }` | `SlaPolicy` | `409 CONFLICT` overlapping active policy for the same priority and category |
| GET | `/sla/policies/:id` | `sla:read` | `?include=escalations` | `SlaPolicy` | `404` |
| PATCH | `/sla/policies/:id` | `sla:write` | partial | `SlaPolicy` | `409 CONFLICT` |
| DELETE | `/sla/policies/:id` | `sla:write` | - | `204` | `409 CONFLICT` open instances use it |
| GET | `/sla/policies/:id/escalations` | `sla:read` | - | `Page<EscalationRule>` | - |
| POST | `/sla/policies/:id/escalations` | `sla:write` | `{ level, triggerAfterMinutes, notifyRole, action }` | `EscalationRule` | `409 CONFLICT` duplicate level |
| PATCH | `/sla/escalations/:ruleId` | `sla:write` | partial | `EscalationRule` | `404` |
| DELETE | `/sla/escalations/:ruleId` | `sla:write` | - | `204` | `404` |
| GET | `/sla/instances` | `sla:read` | `?status,policyId,caseId,dueBefore,breached; page,sort` | `Page<SlaInstance>` | - |
| GET | `/sla/instances/:id` | `sla:read` | - | `SlaInstance` | `404` |
| POST | `/sla/instances/:id/pause` | `sla:write` | `{ reason }` | `SlaInstance` | `409 CONFLICT` already paused or met |
| POST | `/sla/instances/:id/resume` | `sla:write` | - | `SlaInstance` with shifted due times | `409 CONFLICT` not paused |
| POST | `/sla/instances/:id/recalculate` | `sla:write` | `{ reason }` | `SlaInstance` | `409 CONFLICT` met or breached |

SLA rules:

- A case has exactly one SLA instance (`sla_instances.case_id` is unique). Reopening a case resets that instance's clock with new due times; the previous state is captured in `case_status_history` and the audit log. A case that had no policy gets an instance only when a policy is applied.
- Policy selection at case creation: active policy matching `priority` and `appliesToCategory` (null matches any), highest priority wins. No match means no instance, and the case shows "No SLA".
- Business minutes respect workdays, working hours and holidays in the calendar timezone.
- Case transitions to `WAITING_FOR_CUSTOMER` or `WAITING_FOR_PARTS` pause automatically; leaving those states resumes. Manual pause is for exceptional cases and is audited.
- `AT_RISK` is set at 75 percent of resolution minutes consumed; `BREACHED` when the due time passes; `MET` when resolved before the due time.

### 4.15 Notifications

| Method | Path | Permission | Key request / query | Response | Notable errors |
|---|---|---|---|---|---|
| GET | `/notifications` | `notification:read` | `?unread,type,from,to; page` | `Page<Notification>`; own rows only | - |
| PATCH | `/notifications/:id/read` | `notification:read` | `{ read: boolean }` | `Notification` | `404` not own |
| POST | `/notifications/read-all` | `notification:read` | `{ before? }` | `{ updated: number }` | - |
| GET | `/notification-preferences` | `notification:read` | - | `NotificationPreference[]` | - |
| PUT | `/notification-preferences` | `notification:read` | `{ preferences: [{ channel, type, enabled }] }` | `NotificationPreference[]` | `400` unknown channel or type |
| GET | `/notification-templates` | `org:update` | `?channel,isActive; page` | `Page<NotificationTemplate>` | - |
| POST | `/notification-templates` | `org:update` | `{ code, channel, subject?, body, isActive? }` | `NotificationTemplate` | `409 CONFLICT` code |
| GET | `/notification-templates/:id` | `org:update` | - | `NotificationTemplate` | `404` |
| PATCH | `/notification-templates/:id` | `org:update` | partial | `NotificationTemplate` | `404` |
| DELETE | `/notification-templates/:id` | `org:update` | - | `204` | `409 CONFLICT` recent deliveries exist |
| GET | `/webhooks` | `org:update` | - | `Page<WebhookEndpoint>`; no secrets | - |
| POST | `/webhooks` | `org:update` | `{ url, events, isActive? }` | `WebhookEndpoint` plus `secret` once | `400` non-HTTPS in production or blocked host |
| PATCH | `/webhooks/:id` | `org:update` | `{ url?, events?, isActive? }` | `WebhookEndpoint` | `404` |
| DELETE | `/webhooks/:id` | `org:update` | - | `204` | `404` |
| POST | `/webhooks/:id/rotate-secret` | `org:update` | - | `WebhookEndpoint` plus new `secret` once | `404` |
| GET | `/notification-deliveries` | `org:update` | `?status,channel,from,to; page` | `Page<NotificationDelivery>` | - |

Rules:

- `notify()` writes an `outbox_events` row in the caller's transaction. The worker creates `notifications` and `notification_deliveries`, then sends.
- Channels are `IN_APP`, `EMAIL`, `WEBHOOK`. A channel that is not configured is recorded as `FAILED` with `last_error = "channel_not_configured"`, and in-app delivery still succeeds.
- A user can disable optional types but not security notifications (password changed, session revoked, role changed). Attempting to disable those returns `400`.
- Webhook URLs are validated for scheme, DNS resolution and private address ranges before save and again before each delivery. Redirects are not followed.
- Template codes are referenced by the domain. Deleting a template used by the last 30 days is blocked.

### 4.16 Knowledge

| Method | Path | Permission | Key request / query | Response | Notable errors |
|---|---|---|---|---|---|
| GET | `/knowledge/categories` | `knowledge:read` | `?parentId,include=tree` | `Page<KnowledgeCategory>` | - |
| POST | `/knowledge/categories` | `knowledge:write` | `{ name, slug?, parentId?, description? }` | `KnowledgeCategory` | `409 CONFLICT` slug |
| PATCH | `/knowledge/categories/:id` | `knowledge:write` | partial | `KnowledgeCategory` | `400` cycle |
| DELETE | `/knowledge/categories/:id` | `knowledge:write` | - | `204` | `409 CONFLICT` articles or children |
| GET | `/knowledge/articles` | `knowledge:read` | `?status,visibility,categoryId,productModelId,search; page,sort` | `Page<KnowledgeArticle>`; summary only | - |
| POST | `/knowledge/articles` | `knowledge:write` | `{ categoryId?, productModelId?, title, slug?, summary?, bodyMarkdown, visibility }` | `KnowledgeArticle` draft | `409 CONFLICT` slug |
| GET | `/knowledge/articles/:id` | `knowledge:read` | - | `KnowledgeArticle` with body | `404` |
| PATCH | `/knowledge/articles/:id` | `knowledge:write` | partial | `KnowledgeArticle`; increments `version` | `409 CONFLICT` archived |
| DELETE | `/knowledge/articles/:id` | `knowledge:write` | - | `204` | `409 CONFLICT` published |
| POST | `/knowledge/articles/:id/publish` | `knowledge:write` | - | `KnowledgeArticle` | `409 CONFLICT` already published or empty body |
| POST | `/knowledge/articles/:id/archive` | `knowledge:write` | `{ reason? }` | `KnowledgeArticle` | `409 CONFLICT` draft |
| GET | `/knowledge/articles/:id/documents` | `knowledge:read` | - | `Page<KnowledgeDocument>` | - |
| POST | `/knowledge/articles/:id/documents` | `knowledge:write` | `{ fileId, title, kind }` | `KnowledgeDocument` | `400` file not complete |
| DELETE | `/knowledge/documents/:documentId` | `knowledge:write` | - | `204` | `404` |
| GET | `/knowledge/documents/:documentId/versions` | `knowledge:read` | - | `Page<DocumentVersion>` | - |
| POST | `/knowledge/documents/:documentId/versions` | `knowledge:write` | `{ fileId, changelog }` | `DocumentVersion` | `400` file not complete |
| GET | `/public/knowledge` | public | `?q,categoryId,productModelId; page` | `Page<KnowledgeArticle>`; `PUBLISHED` and `PUBLIC` only | - |
| GET | `/public/knowledge/:slug` | public | - | `KnowledgeArticle` | `404` |

Article publish sets `published_at` once and is idempotent; a newer revision increments `version` but keeps the slug. Public endpoints never expose `INTERNAL` content; the filter is applied in the query, not after pagination.

### 4.17 Reports

| Method | Path | Permission | Key request / query | Response | Notable errors |
|---|---|---|---|---|---|
| GET | `/reports/overview` | `report:read` | `?from,to,timezone?` | `ReportOverview` with cases, work orders, SLA, warranty, inventory KPIs | `400` range above 366 days |
| GET | `/reports/cases` | `report:read` | `?from,to,groupBy=status,category,priority,source` | `{ totals, series }` | `400` unknown groupBy |
| GET | `/reports/work-orders` | `report:read` | `?from,to,groupBy=status,type,technician` | `{ totals, series, firstTimeFixRate, averageMinutes }` | - |
| GET | `/reports/sla` | `report:read` | `?from,to,policyId` | `{ instances, met, breached, atRisk, averageResponseMinutes, breachRate }` | - |
| GET | `/reports/warranty` | `report:read` | `?from,to,policyId` | `{ claims, approved, rejected, partial, approvedAmount, topReasons }` | - |
| GET | `/reports/inventory` | `report:read` | `?warehouseId,from,to` | `{ onHandValue, lowStock, movementsByType, shrinkage }` | - |
| GET | `/reports/technicians` | `report:read` | `?from,to,technicianId` | `{ jobs, completed, averageMinutes, rating, utilization }` | - |
| GET | `/reports/customers` | `report:read` | `?from,to` | `{ newCustomers, repeatCases, satisfaction }` | - |
| POST | `/reports/export` | `report:read` | `{ type, format: "csv" \| "xlsx", filters }` | `202 { jobId }` | `429`; `400` unknown type |
| GET | `/reports/exports/:jobId` | `report:read` | - | `ExportJob` with `fileId` and short-lived `url` when ready | `404` |

Report ranges default to the last 30 days in the organization timezone. Every figure is computed from the organization's rows only. `type` is one of `cases`, `work-orders`, `sla`, `warranty`, `inventory`, `technicians`, `audit`. Export files are written through the file adapter to a private key and expire after 7 days. Export jobs are retained in BullMQ for 7 days; the job result holds the `fileId`, and no export table is added.

### 4.18 AI assistant

| Method | Path | Permission | Key request / query | Response | Notable errors |
|---|---|---|---|---|---|
| GET | `/ai/providers` | `ai:admin` | - | `Page<AiProvider>` | - |
| POST | `/ai/providers` | `ai:admin` | `{ name, kind, baseUrl, credentialRef, isActive? }` | `AiProvider` | `400` unknown credential env var |
| PATCH | `/ai/providers/:id` | `ai:admin` | partial | `AiProvider` | `404` |
| DELETE | `/ai/providers/:id` | `ai:admin` | - | `204` | `409 CONFLICT` executions reference it |
| GET | `/ai/models` | `ai:admin` | `?providerId,isDefault` | `Page<AiModel>` | - |
| POST | `/ai/models` | `ai:admin` | `{ providerId, name, maxTokens, inputCostPer1k, outputCostPer1k, isDefault? }` | `AiModel` | `409 CONFLICT` duplicate default |
| PATCH | `/ai/models/:id` | `ai:admin` | partial | `AiModel` | `404` |
| DELETE | `/ai/models/:id` | `ai:admin` | - | `204` | `409 CONFLICT` default model |
| POST | `/ai/chat` | `ai:use` | `{ sessionId?, message, context?: { caseId?, workOrderId?, knowledgeArticleId? } }` | `{ executionId, sessionId, message, toolCalls[], usage }` | `503 SERVICE_UNAVAILABLE` no provider; `409 CONFLICT` context outside organization; `429` |
| GET | `/ai/sessions` | `ai:use` | `?page` | `Page<AiSession>`; own only | - |
| GET | `/ai/sessions/:id` | `ai:use` | - | `AiSession` | `404` not own |
| DELETE | `/ai/sessions/:id` | `ai:use` | - | `204` | `404` not own |
| GET | `/ai/sessions/:id/executions` | `ai:use` | `?page` | `Page<AiExecution>`; own only | - |
| POST | `/ai/executions/:id/feedback` | `ai:use` | `{ rating: 1..5, notes? }` | `AiEvaluation` | `404` not own |
| GET | `/ai/tools` | `ai:use` | - | `{ tools: [{ name, description, inputSchema, readOnly: true }] }` | - |
| GET | `/ai/usage` | `ai:admin` | `?from,to,userId,feature` | `{ executions, inputTokens, outputTokens, costUsd }` | - |

AI rules:

- With no active provider the chat endpoint returns `503 SERVICE_UNAVAILABLE` with `message = "AI is not configured"` and `details.retryable = false`. No other feature depends on it.
- The tool layer exposes only reads: case summary, work-order summary, product and warranty lookup, inventory availability, knowledge search, SLA status. There is no tool that writes, decides warranty, changes stock, sends messages or closes work.
- The provider adapter normalizes OpenAI-compatible, Anthropic and "other" chat-completions shapes. The model is chosen from `ai_models`; the credential is read from the environment variable named in `credential_ref`.
- Requests are capped at 60 seconds and at the model's `max_tokens`. A timeout records a failed `ai_execution` and returns `503 SERVICE_UNAVAILABLE` with `details.retryable = true`.
- Prompts and responses are stored as capped excerpts (2,000 characters) for audit and quality review; full content is not persisted.
- `ai:admin` configures providers. `ai:use` talks to the assistant. An organization can disable AI with `organizations.settings.aiEnabled = false`; chat then returns `503`.

### 4.19 Audit

| Method | Path | Permission | Key request / query | Response | Notable errors |
|---|---|---|---|---|---|
| GET | `/audit-logs` | `audit:read` | `?actorUserId,action,entityType,entityId,requestId,from,to; page,sort` | `Page<AuditLog>` | - |
| GET | `/audit-logs/:id` | `audit:read` | - | `AuditLog` | `404` |
| POST | `/audit-logs/export` | `audit:read` | `{ from, to, filters? }` | `202 { jobId }` | `429`; `400` range above 366 days |

There is no create, update or delete endpoint. Audit rows are readable only inside the organization. Platform admins read across organizations only through the admin surface and the action is itself audited.

### 4.20 Customer portal

Portal endpoints use `auth + ownership`: the service filters by the session user, and a row that belongs to another customer returns `404`. Staff members may use the portal surface only for their own customer rows; staff operations use the staff endpoints.

| Method | Path | Permission | Key request / query | Response | Notable errors |
|---|---|---|---|---|---|
| GET | `/portal/profile` | auth (self) | - | `User` | - |
| PATCH | `/portal/profile` | auth (self) | `{ firstName?, lastName?, phone?, timezone? }` | `User` | - |
| GET | `/portal/products` | auth + ownership | `?search; page` | `Page<Product>` with active warranty | - |
| GET | `/portal/products/:id` | auth + ownership | - | `Product` with registration and documents | `404` not own |
| GET | `/portal/products/:id/documents` | auth + ownership | - | `Page<ProductDocument>`; `visibility = PUBLIC` | - |
| GET | `/portal/registrations` | auth + ownership | `?status; page` | `Page<Registration>` | - |
| POST | `/portal/registrations` | auth (self) | `{ productId, purchaseDate, dealerName?, invoiceNumber?, invoiceFileId? }` | `Registration`; status `PENDING` | `409 CONFLICT` already registered |
| GET | `/portal/cases` | auth + ownership | `?status; page` | `Page<Case>` | - |
| POST | `/portal/cases` | `case:create` | `{ productId?, registrationId?, subject, description, category, attachmentFileIds? }` | `CaseDetail` | `409 CONFLICT` duplicate open case |
| GET | `/portal/cases/:id` | auth + ownership | `?include=comments,attachments,workOrders` | `CaseDetail`; `CUSTOMER` comments only | `404` |
| GET | `/portal/cases/:id/comments` | auth + ownership | `?page` | `Page<CaseComment>`; `CUSTOMER` only | - |
| POST | `/portal/cases/:id/comments` | auth + ownership | `{ body }` | `CaseComment`; forced `CUSTOMER` | `409 CONFLICT` closed |
| POST | `/portal/cases/:id/attachments` | auth + ownership | `{ fileIds }` | `CaseAttachment[]` | `400`; `409` closed |
| GET | `/portal/appointments` | auth + ownership | `?from,to,status; page` | `Page<Appointment>` | - |
| GET | `/portal/work-orders` | auth + ownership | `?status; page` | `Page<WorkOrder>` | - |
| GET | `/portal/work-orders/:id` | auth + ownership | `?include=report,parts` | `WorkOrderDetail`; internal fields hidden | `404` |
| POST | `/portal/work-orders/:id/confirmation` | auth + ownership | `{ accepted, signatureFileId?, note? }` | `WorkOrder` | `409 CONFLICT` wrong state |
| POST | `/portal/work-orders/:id/feedback` | auth + ownership | `{ rating: 1..5, comment? }` | `ServiceFeedback` | `409 CONFLICT` already submitted; `409` not completed |
| GET | `/portal/reports` | auth + ownership | `?page` | `Page<ServiceReport>` published only | - |
| GET | `/portal/reports/:id/pdf-url` | auth + ownership | - | `{ url, expiresAt }` | `404` not published |
| GET | `/portal/notifications` | `notification:read` | `?unread; page` | `Page<Notification>`; own only | - |
| PATCH | `/portal/notifications/:id/read` | `notification:read` | `{ read: boolean }` | `Notification` | `404` |
| GET | `/portal/knowledge` | auth | `?q,categoryId,productModelId; page` | `Page<KnowledgeArticle>`; `PUBLIC` published only | - |
| GET | `/portal/knowledge/:slug` | auth | - | `KnowledgeArticle` | `404` |

Portal visibility rules: internal comments, internal attachments, cost fields, technician notes, diagnosis and internal history are removed from the response mapper, not hidden by the client. A portal work order exposes status, schedule, technician first name, customer-visible tasks, parts names and quantities without cost, the published report and confirmation state.

### 4.21 Platform administration

| Method | Path | Permission | Key request / query | Response | Notable errors |
|---|---|---|---|---|---|
| GET | `/admin/organizations` | platform admin | `?status,search; page` | `Page<Organization>` | - |
| GET | `/admin/organizations/:id` | platform admin | `?include=usage` | `Organization` with user and case counts | `404` |
| POST | `/admin/organizations/:id/suspend` | platform admin | `{ reason }` | `Organization`; revokes all sessions | `409 CONFLICT` already suspended |
| POST | `/admin/organizations/:id/activate` | platform admin | - | `Organization` | `404` |
| GET | `/admin/outbox` | platform admin | `?status,availableBefore; page` | `Page<OutboxEvent>` | - |
| POST | `/admin/outbox/:id/retry` | platform admin | - | `OutboxEvent` | `409 CONFLICT` not failed |
| GET | `/admin/queues` | platform admin | - | `{ queues: [{ name, waiting, active, completed, failed, delayed }] }` | - |
| POST | `/admin/queues/:name/retry-failed` | platform admin | - | `{ retried: number }` | `404` unknown queue |
| GET | `/admin/audit-logs` | platform admin | `?organizationId,actorUserId,action,entityType,entityId,from,to; page` | `Page<AuditLog>` across organizations | `400` missing organizationId is allowed only for a bounded date range |

Every admin request carries the target organization explicitly and is audited with `actor.platformAdmin = true`. Platform admins cannot read tenant file contents through the admin surface; they can see metadata and audit rows.

## 5. State transition permissions

The role side of every transition comes from `CASE_TRANSITIONS` and `WORK_ORDER_TRANSITIONS` in `packages/shared`. The API applies both the route permission below and the role map. A role that is not listed for the edge gets `403 FORBIDDEN`; a target that is not an edge gets `409 INVALID_TRANSITION`.

A transition is allowed only when both checks pass. As of 2026-11-30 the shared maps and `ROLE_PERMISSIONS` are aligned: `CS_AGENT` has `case:close` and `case:escalate`, `SERVICE_MANAGER` has `work_order:execute`, and `DISPATCHER` is no longer listed on `ASSIGNED` to `ACCEPTED`. A script over every edge in `CASE_TRANSITIONS` and `WORK_ORDER_TRANSITIONS` reports 0 role/permission violations. The API still checks both the route permission and the role map; a future map change that outruns a permission grant must be resolved in shared before release.

### 5.1 Case transitions

| Target | Permission | Notes |
|---|---|---|
| `CLOSED` | `case:close` | also allowed from `ESCALATED`, `REJECTED` |
| `ESCALATED` | `case:escalate` | requires a reason |
| Assignment changes | `case:assign` | separate endpoint, not a status edge |
| any other target | `case:write` | role map still applies |

### 5.2 Work-order transitions

| Target | Permission | Notes |
|---|---|---|
| `COMPLETED`, `FAILED_INSPECTION` | `work_order:inspect` | inspection endpoint is the normal route |
| `ASSIGNED` | `work_order:assign` | reached through the assignment endpoint |
| `ACCEPTED`, `EN_ROUTE`, `ON_SITE`, `IN_PROGRESS`, `PAUSED`, `PENDING_INSPECTION` | `work_order:execute` | technician-owned edges |
| `READY`, `CANCELLED`, `REOPENED` | `work_order:write` | dispatch or operations |

A technician may act only on a work order assigned to them. A dispatcher may reassign but may not execute. A manager may inspect but does not silently execute technician edges.

## 6. WebSocket events

Namespace `/ws`, handshake authenticated by the session cookie. The server joins:

- `org:{organizationId}` for staff
- `user:{userId}` for every authenticated user
- `portal:{userId}` for customers
- `case:{caseId}` and `work-order:{workOrderId}` when the client subscribes and has access

Client to server: `subscribe` `{ room }`, `unsubscribe` `{ room }`. The server validates access before joining and rejects unknown rooms.

| Event | Room | Payload |
|---|---|---|
| `case.created` | `org`, `portal` | `{ caseId, caseNumber, status, priority, customerUserId }` |
| `case.updated` | `case`, `org` | `{ caseId, version, changed[] }` |
| `case.transitioned` | `case`, `org`, `portal` | `{ caseId, from, to, at }` |
| `work_order.assigned` | `work-order`, `user:{technicianUserId}`, `org` | `{ workOrderId, technicianId, assignmentId }` |
| `work_order.transitioned` | `work-order`, `org`, `portal` | `{ workOrderId, from, to, at }` |
| `appointment.changed` | `work-order`, `user:{technicianUserId}`, `org` | `{ appointmentId, workOrderId, status, startAt, endAt }` |
| `inventory.low_stock` | `org` | `{ warehouseId, partId, onHand, reorderPoint }` |
| `sla.at_risk` | `org` | `{ instanceId, caseId, dueAt, minutesRemaining }` |
| `sla.breached` | `org` | `{ instanceId, caseId, dueAt }` |
| `report.published` | `work-order`, `portal`, `org` | `{ workOrderId, reportId, reportNumber }` |
| `notification.created` | `user:{userId}` | `{ notificationId, type, title, link }` |
| `ai.execution_completed` | `user:{userId}` | `{ executionId, sessionId, status }` |

Delivery is at-least-once. A client that reconnects fetches the current resource or calls the list endpoint with `updatedSince`. Event order across rooms is not guaranteed.

## 7. Module coverage

Every module named in the task has endpoints above:

| Module | Section |
|---|---|
| Auth and session | 4.2 |
| Organizations, departments | 4.3 |
| Users, roles, invitations | 4.4 |
| Products and catalog, files | 4.5, 4.6 |
| Registrations | 4.7 |
| Warranty policies, eligibility, claims, decisions | 4.8 |
| Cases, comments, attachments, transitions, SLA view | 4.9 |
| Work orders, tasks, diagnosis, results, inspection, report, confirmation | 4.10 |
| Technicians, skills, availability, territories, recommendations | 4.11, 4.12 |
| Dispatch and appointments | 4.12 |
| Inventory, parts, balances, movements, reservations, transfers, suppliers, purchase requests | 4.13 |
| SLA policies and instances | 4.14 |
| Notifications and webhooks | 4.15 |
| Knowledge | 4.16 |
| Reports | 4.17 |
| AI assistant | 4.18 |
| Audit | 4.19 |
| Customer portal | 4.20 |
| Platform administration | 4.21 |
| Realtime events | 6 |

## 8. Deliberate exclusions

These are not in v1 and have no endpoints:

- Payments, invoicing and refunds. `warranty_claims.amount_approved` records an approved amount; no money moves.
- Customer self-service account deletion; an owner or admin suspends a user.
- Custom fields beyond the `attributes` and `settings` JSON columns.
- Bulk import endpoints. Data loading is a seed or a script, not a public API.
- File deletion. Files are orphan-cleaned by maintenance.
- Cross-organization reporting for anyone except platform admin.
- WebSocket write commands. All writes go through REST so permissions, CSRF, audit and idempotency stay in one place.

## 9. Open points for the implementer

These are known gaps that do not block implementation but must be resolved before release:

1. `@aftercare/shared` has no dedicated role write permission, so custom role creation borrows `role:assign`. If product wants separate rights, add the permission to shared and change one guard.
2. `inventory_transfers` has no line table; lines are reconstructed from `TRANSFER_OUT` movements. If partial transfers become a requirement, add a line table in a later migration.
3. `service_feedback` has no unique constraint on work order; the service enforces one feedback per work order and per customer.
4. `warranty_policies` has no product-model mapping. Policy selection is explicit or from the organization default; see ADR-0005.
5. Email delivery depends on an SMTP provider that is not yet chosen. The API records failed deliveries instead of pretending they were sent.
6. Resolved 2026-11-30: `packages/shared` now exports `PRODUCT_STATUSES` for physical units (`IN_STOCK`, `SOLD`, `RETURNED`, `SCRAPPED`) and `PRODUCT_MODEL_STATUSES` for catalog models (`ACTIVE`, `DISCONTINUED`, `RECALLED`). `products.status` uses the unit enum. `product_models` has no status column in v1, so the model enum is reserved for a future column; it is not accepted by any endpoint.
7. `product_documents.visibility` has no enum in the data model. v1 uses `INTERNAL` and `PUBLIC`, with customers seeing `PUBLIC` only.
8. `service_contracts.contract_number` is marked unique without organization scope. v1 treats it as unique per organization; VAULT should add `unique(organization_id, contract_number)` rather than a global unique.
9. `inventory_transfers` has no line table and no draft persistence. v1 creates transfers directly in `IN_TRANSIT`; a draft workflow needs a line table in a later release.


## 10. Phase 2b implementation notes (2026-11-30)

This section records what the phase 2b build actually implements where it differs from the tables above. The tables remain the target; these are the shipped deltas.

- Inventory implements warehouses, locations, parts, balances, the append-only movement ledger (`RECEIPT`, `ISSUE`, `RETURN`, `ADJUSTMENT`), reservations (`RESERVE`, `RELEASE`, `CONSUME`), transfers (`IN_TRANSIT` then `RECEIVED`), low-stock and reorder suggestions. Suppliers and purchase requests are **not** implemented in this wave; their contract rows are deferred.
- `POST /inventory/movements`, reservations, transfers and transfer receipt require `Idempotency-Key`. Balances are locked with `SELECT ... FOR UPDATE`; oversell returns `409 INSUFFICIENT_STOCK`.
- Transfer lines are reconstructed from `TRANSFER_OUT` / `TRANSFER_IN` movements, as ADR-0004 describes. There is no line table.
- SLA implements calendars, holidays, policies, escalation rules and instances with business-minute due dates in the calendar timezone. `POST /sla/sweep` is an operational manual trigger; the worker runs the same sweep every poll (AT_RISK at 75%, BREACHED after due, escalation notification once per transition).
- Reports implement `overview`, `cases`, `work-orders`, `sla`, `warranty`, `inventory`, `technicians`, `customers` and CSV export. Export is generated synchronously and stored through the file adapter; `jobId` is the file id. `format=xlsx` returns `400 VALIDATION_FAILED` because no spreadsheet writer is installed. `GET /reports/exports/:jobId` returns the short-lived URL.
- Audit implements `GET /audit-logs`, `GET /audit-logs/:id`, `POST /audit-logs/export` and an added `GET /audit-logs/exports/:jobId` so the export is retrievable.
- Customer portal implements every `/portal/*` row in section 4.20 plus `GET /portal/summary` (open cases, active warranties, open work orders) for the dashboard.
- Knowledge implements categories, articles, publish/archive, documents, document versions, public list/detail and `POST /knowledge/articles/:id/link-case`. Because the schema has no case-article join table, linking attaches the article's first knowledge document to the case through `case_attachments`; the link is idempotent and audited.
- Public knowledge requires an `organization` slug query parameter on both public routes. This keeps the public surface tenant-scoped without a new table.
- AI implements providers, models, chat, sessions, executions, feedback, tools, usage and an added `GET /ai/readiness`. With `AI_ENABLED=false` or no active provider, chat returns `503 SERVICE_UNAVAILABLE` and `details.retryable=false`. The adapter supports OpenAI-compatible and Anthropic shapes over `fetch` with a 60-second cap.
- Notifications implement webhook endpoints (`GET/POST/PATCH/DELETE`, rotate secret) and an added `POST /webhooks/:id/test` for a signed test delivery. The outbox worker consumes `email.send` and fans other events out to subscribed webhooks with HMAC-SHA256 over `<timestamp>.<body>`.

### Fix wave 3 (2026-11-30)

- `GET /products/:id` checks ownership for customer sessions and filters `include=registrations,warranty` to the caller's registrations; another customer's product returns `404`.
- Knowledge list/detail for `CUSTOMER` is constrained in SQL to `status = PUBLISHED` and `visibility = PUBLIC`; draft and internal rows return `404`. Staff queries keep their filters.
- File `presign` and `complete` accept `case:create`, `work_order:write` and `work_order:execute`. Entity ownership still applies: a customer is limited to its own case, and a technician to a work order assigned to that technician profile.
- `GET /warranty/registrations/:id/eligibility` takes a product registration id. It now resolves that registration (with customer scope) before evaluating, so an owned registration returns `200` and a foreign one `404`.
- Webhook URLs are validated at save and again before every delivery: the host is resolved with DNS, and loopback (except an explicit local test receiver in non-production), private, link-local, CGNAT, multicast and IPv6 ULA/link-local addresses are rejected. `POST /webhooks` is mounted.
- Rate-limited responses return `RATE_LIMITED` with `message = "Too many requests"` and `x-ratelimit-limit`, `x-ratelimit-remaining`, `x-ratelimit-reset` plus `retry-after`. Normal responses use the same `x-ratelimit-*` names.
- `SESSION_SECRET` peppers the stored session token hash and `CSRF_SECRET` derives CSRF tokens, so neither configured secret is unused. Role and permission changes already write audit rows (`role.created`, `role.updated`, `user.roles_replaced`).

- `POST /files/complete` is an uploader action: it returns the row created by that upload before any entity attachment exists, and only the user who presigned the upload may complete it (`404` otherwise). Entity visibility still gates metadata and download after attachment.
