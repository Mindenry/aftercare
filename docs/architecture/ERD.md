# AFTERCARE ERD

Version 1.0, 2026-11-30. Owner: VAULT. Companion to `DATABASE_DESIGN.md`.

76 tables. Every id is `uuid` (`varchar(36)`), every timestamp is `datetime(3)` UTC, every money column is `decimal(14,2)`. Only key and reference columns are shown; the full column list is in `packages/db/src/schema/*.ts` and `DATA_MODEL_CONTRACT.md`. A box drawn without attributes is a cross-domain reference whose fields appear in its own diagram.

## 1. Identity

```mermaid
erDiagram
  ORGANIZATIONS ||--o{ DEPARTMENTS : "has"
  ORGANIZATIONS ||--o{ USERS : "has"
  ORGANIZATIONS ||--o{ ROLES : "may define"
  ORGANIZATIONS ||--o{ FILES : "owns"
  ORGANIZATIONS ||--o{ AUDIT_LOGS : "records"
  ORGANIZATIONS ||--o| FILES : "logo"
  ROLES ||--o{ ROLE_PERMISSIONS : "grants"
  PERMISSIONS ||--o{ ROLE_PERMISSIONS : "granted by"
  USERS ||--o{ USER_ROLES : "holds"
  ROLES ||--o{ USER_ROLES : "assigned to"
  USERS ||--o{ SESSIONS : "opens"
  USERS ||--o{ PASSWORD_RESET_TOKENS : "requests"
  USERS ||--o{ INVITATIONS : "invites"
  ROLES ||--o{ INVITATIONS : "preset role"
  USERS ||--o{ AUDIT_LOGS : "acts"
  USERS ||--o{ FILES : "uploads"

  ORGANIZATIONS {
    uuid id PK
    varchar name
    varchar slug UK
    varchar timezone
    varchar currency
    varchar status
    json settings
    uuid logo_file_id FK
  }
  DEPARTMENTS {
    uuid id PK
    uuid organization_id FK
    varchar name
    varchar code
  }
  USERS {
    uuid id PK
    uuid organization_id FK
    varchar email
    varchar password_hash
    varchar status
    bool is_platform_admin
    datetime last_login_at
  }
  ROLES {
    uuid id PK
    uuid organization_id FK
    varchar key
    varchar name
    bool is_system
  }
  PERMISSIONS {
    uuid id PK
    varchar key UK
    varchar resource
    varchar action
  }
  ROLE_PERMISSIONS {
    uuid role_id PK, FK
    uuid permission_id PK, FK
  }
  USER_ROLES {
    uuid user_id PK, FK
    uuid role_id PK, FK
    uuid assigned_by FK
    datetime assigned_at
  }
  SESSIONS {
    uuid id PK
    uuid user_id FK
    varchar token_hash UK
    datetime expires_at
    datetime revoked_at
    datetime last_seen_at
  }
  INVITATIONS {
    uuid id PK
    uuid organization_id FK
    varchar email
    uuid role_id FK
    varchar token_hash UK
    datetime expires_at
    varchar status
  }
  PASSWORD_RESET_TOKENS {
    uuid id PK
    uuid user_id FK
    varchar token_hash UK
    datetime expires_at
    datetime used_at
  }
  AUDIT_LOGS {
    uuid id PK
    uuid organization_id FK
    uuid actor_user_id FK
    varchar action
    varchar entity_type
    varchar entity_id
    json before
    json after
    varchar request_id
  }
  FILES {
    uuid id PK
    uuid organization_id FK
    varchar bucket
    varchar storage_key
    varchar mime_type
    bigint size_bytes
    uuid uploaded_by FK
  }
```

`roles.organization_id` is nullable: system roles are shared, tenant roles are not. `audit_logs.organization_id` is nullable so failed logins can be recorded before a tenant is resolved.

## 2. Catalog and warranty

```mermaid
erDiagram
  ORGANIZATIONS ||--o{ BRANDS : "sells"
  BRANDS ||--o{ PRODUCT_MODELS : "manufactures"
  PRODUCT_CATEGORIES ||--o{ PRODUCT_MODELS : "classifies"
  PRODUCT_CATEGORIES ||--o{ PRODUCT_CATEGORIES : "parent"
  PRODUCT_MODELS ||--o{ PRODUCTS : "instances"
  PRODUCT_MODELS ||--o{ PRODUCT_DOCUMENTS : "documents"
  FILES ||--o{ PRODUCT_DOCUMENTS : "file"
  PRODUCTS ||--o{ PRODUCT_REGISTRATIONS : "registered as"
  USERS ||--o{ PRODUCT_REGISTRATIONS : "owns"
  PRODUCT_REGISTRATIONS ||--o{ WARRANTY_REGISTRATIONS : "covered by"
  WARRANTY_POLICIES ||--o{ WARRANTY_REGISTRATIONS : "defines"
  WARRANTY_POLICIES ||--o{ SERVICE_CONTRACTS : "underpins"
  PRODUCTS ||--o{ SERVICE_CONTRACTS : "covered product"
  USERS ||--o{ SERVICE_CONTRACTS : "buys"
  SERVICE_CASES ||--o{ WARRANTY_CLAIMS : "raises"
  PRODUCTS ||--o{ WARRANTY_CLAIMS : "claimed product"
  USERS ||--o{ WARRANTY_CLAIMS : "claims"
  WARRANTY_CLAIMS ||--o{ WARRANTY_DECISIONS : "decided by"

  BRANDS {
    uuid id PK
    uuid organization_id FK
    varchar name
    varchar slug
    uuid logo_file_id FK
  }
  PRODUCT_CATEGORIES {
    uuid id PK
    uuid organization_id FK
    uuid parent_id FK
    varchar name
    varchar slug
  }
  PRODUCT_MODELS {
    uuid id PK
    uuid organization_id FK
    uuid brand_id FK
    uuid category_id FK
    varchar model_code
    json specs
    uuid image_file_id FK
  }
  PRODUCTS {
    uuid id PK
    uuid organization_id FK
    uuid product_model_id FK
    varchar sku
    varchar serial_number
    varchar status
    varchar qr_token UK
  }
  PRODUCT_DOCUMENTS {
    uuid id PK
    uuid organization_id FK
    uuid product_model_id FK
    uuid file_id FK
    varchar kind
    varchar visibility
  }
  PRODUCT_REGISTRATIONS {
    uuid id PK
    uuid organization_id FK
    uuid product_id FK
    uuid customer_user_id FK
    date purchase_date
    varchar status
    date warranty_start_date
    date warranty_end_date
    uuid transferred_from_user_id FK
  }
  WARRANTY_POLICIES {
    uuid id PK
    uuid organization_id FK
    varchar code
    int duration_months
    varchar start_from
    bool covers_parts
    bool covers_labor
    int max_claims
  }
  WARRANTY_REGISTRATIONS {
    uuid id PK
    uuid organization_id FK
    uuid product_registration_id FK
    uuid policy_id FK
    date start_date
    date end_date
    varchar status
    varchar source
  }
  SERVICE_CONTRACTS {
    uuid id PK
    uuid organization_id FK
    uuid customer_user_id FK
    uuid product_id FK
    uuid policy_id FK
    varchar contract_number UK
    date start_date
    date end_date
    decimal price
    varchar status
  }
  WARRANTY_CLAIMS {
    uuid id PK
    uuid organization_id FK
    uuid case_id FK
    uuid product_id FK
    uuid customer_user_id FK
    varchar status
    decimal amount_approved
    varchar currency
  }
  WARRANTY_DECISIONS {
    uuid id PK
    uuid organization_id FK
    uuid claim_id FK
    bool eligible
    json rule_trace
    json reasons
    uuid decided_by FK
    datetime decided_at
  }
```

`warranty_decisions` is append-only and immutable. A product transfers ownership by writing a new `product_registrations` row and marking the old one `TRANSFERRED`.

## 3. Service delivery

```mermaid
erDiagram
  SERVICE_CASES ||--o{ CASE_STATUS_HISTORY : "logs"
  SERVICE_CASES ||--o{ CASE_COMMENTS : "discusses"
  SERVICE_CASES ||--o{ CASE_ATTACHMENTS : "attaches"
  SERVICE_CASES ||--o| SLA_INSTANCES : "clocked by"
  SERVICE_CASES ||--o{ WORK_ORDERS : "executed as"
  SERVICE_CASES ||--o{ SERVICE_FEEDBACK : "rated by"
  WORK_ORDERS ||--o{ WORK_ORDER_STATUS_HISTORY : "logs"
  WORK_ORDERS ||--o{ WORK_ORDER_TASKS : "checklist"
  WORK_ORDERS ||--o{ WORK_ORDER_PARTS : "uses"
  WORK_ORDERS ||--o{ REPAIR_DIAGNOSES : "diagnosed"
  WORK_ORDERS ||--o{ REPAIR_RESULTS : "resolved by"
  WORK_ORDERS ||--o{ SERVICE_APPOINTMENTS : "scheduled"
  WORK_ORDERS ||--o| SERVICE_REPORTS : "reported by"
  WORK_ORDERS ||--o{ SERVICE_FEEDBACK : "rated by"
  USERS ||--o{ SERVICE_CASES : "customer or assignee"
  USERS ||--o{ WORK_ORDERS : "technician actor"
  FILES ||--o{ CASE_ATTACHMENTS : "file"
  FILES ||--o{ SERVICE_REPORTS : "pdf or signature"

  SERVICE_CASES {
    uuid id PK
    uuid organization_id FK
    varchar case_number
    uuid customer_user_id FK
    uuid product_id FK
    uuid registration_id FK
    varchar category
    varchar priority
    varchar severity
    varchar status
    varchar source
    uuid assigned_to FK
    uuid sla_instance_id FK
    datetime first_response_at
    datetime resolved_at
    datetime closed_at
    int version
  }
  CASE_STATUS_HISTORY {
    uuid id PK
    uuid organization_id FK
    uuid case_id FK
    varchar from_status
    varchar to_status
    uuid changed_by FK
    datetime created_at
  }
  CASE_COMMENTS {
    uuid id PK
    uuid organization_id FK
    uuid case_id FK
    uuid author_user_id FK
    varchar visibility
    text body
  }
  CASE_ATTACHMENTS {
    uuid id PK
    uuid organization_id FK
    uuid case_id FK
    uuid file_id FK
  }
  WORK_ORDERS {
    uuid id PK
    uuid organization_id FK
    varchar wo_number
    uuid case_id FK
    varchar type
    varchar status
    varchar priority
    uuid technician_id FK
    datetime scheduled_start
    datetime scheduled_end
    int estimated_minutes
    int actual_minutes
    datetime completed_at
    int version
  }
  WORK_ORDER_STATUS_HISTORY {
    uuid id PK
    uuid organization_id FK
    uuid work_order_id FK
    varchar from_status
    varchar to_status
    uuid changed_by FK
    datetime created_at
  }
  WORK_ORDER_TASKS {
    uuid id PK
    uuid organization_id FK
    uuid work_order_id FK
    varchar title
    int sort_order
    bool is_done
    datetime done_at
  }
  WORK_ORDER_PARTS {
    uuid id PK
    uuid organization_id FK
    uuid work_order_id FK
    uuid part_id FK
    int quantity
    uuid reservation_id FK
    decimal unit_cost
    varchar status
  }
  REPAIR_DIAGNOSES {
    uuid id PK
    uuid organization_id FK
    uuid work_order_id FK
    text symptoms
    text findings
    text diagnosis
    text recommended_action
  }
  REPAIR_RESULTS {
    uuid id PK
    uuid organization_id FK
    uuid work_order_id FK
    text work_performed
    text root_cause
    text resolution
    int labor_minutes
    decimal parts_cost
  }
  SERVICE_APPOINTMENTS {
    uuid id PK
    uuid organization_id FK
    uuid work_order_id FK
    uuid technician_id FK
    datetime start_at
    datetime end_at
    varchar status
    varchar timezone
  }
  SERVICE_REPORTS {
    uuid id PK
    uuid organization_id FK
    uuid work_order_id FK
    varchar report_number
    text summary
    uuid customer_signature_file_id FK
    uuid pdf_file_id FK
    datetime published_at
  }
  SERVICE_FEEDBACK {
    uuid id PK
    uuid organization_id FK
    uuid case_id FK
    uuid work_order_id FK
    uuid customer_user_id FK
    tinyint rating
    text comment
  }
  SLA_INSTANCES {
    uuid id PK
    uuid organization_id FK
    uuid case_id FK
    uuid policy_id FK
    datetime response_due_at
    datetime resolution_due_at
    varchar status
    datetime breached_at
    int paused_minutes
  }
```

`service_cases.sla_instance_id` and `sla_instances.case_id` are a deliberate mutual pair: one case has one clock, and the case keeps a fast pointer to it. Both are foreign keys; inserts set the case pointer after the SLA row exists.

## 4. Technicians and dispatch

```mermaid
erDiagram
  USERS ||--o| TECHNICIANS : "profile"
  TECHNICIANS ||--o{ TECHNICIAN_SKILLS : "has"
  SKILLS ||--o{ TECHNICIAN_SKILLS : "held by"
  TECHNICIANS ||--o{ CERTIFICATIONS : "certified"
  TECHNICIANS ||--o{ TECHNICIAN_AVAILABILITY : "available"
  TECHNICIANS ||--o{ TECHNICIAN_TIME_OFF : "away"
  SERVICE_TERRITORIES ||--o{ TECHNICIAN_TERRITORIES : "covered by"
  TECHNICIANS ||--o{ TECHNICIAN_TERRITORIES : "covers"
  WORK_ORDERS ||--o{ TECHNICIAN_ASSIGNMENTS : "assigned"
  TECHNICIANS ||--o{ TECHNICIAN_ASSIGNMENTS : "receives"
  FILES ||--o{ CERTIFICATIONS : "evidence"

  SKILLS {
    uuid id PK
    uuid organization_id FK
    varchar code
    varchar name
    varchar category
  }
  TECHNICIANS {
    uuid id PK
    uuid organization_id FK
    uuid user_id FK
    varchar employee_code
    varchar status
    varchar level
    decimal hourly_cost
    decimal rating
  }
  TECHNICIAN_SKILLS {
    uuid technician_id PK, FK
    uuid skill_id PK, FK
    tinyint level
    date certified_at
  }
  CERTIFICATIONS {
    uuid id PK
    uuid organization_id FK
    uuid technician_id FK
    varchar name
    date issued_at
    date expires_at
    uuid file_id FK
  }
  TECHNICIAN_AVAILABILITY {
    uuid id PK
    uuid organization_id FK
    uuid technician_id FK
    tinyint weekday
    time start_time
    time end_time
    bool is_available
  }
  TECHNICIAN_TIME_OFF {
    uuid id PK
    uuid organization_id FK
    uuid technician_id FK
    datetime start_at
    datetime end_at
    varchar status
  }
  SERVICE_TERRITORIES {
    uuid id PK
    uuid organization_id FK
    varchar name
    varchar region
    decimal center_lat
    decimal center_lng
    decimal radius_km
  }
  TECHNICIAN_TERRITORIES {
    uuid technician_id PK, FK
    uuid territory_id PK, FK
  }
  TECHNICIAN_ASSIGNMENTS {
    uuid id PK
    uuid organization_id FK
    uuid work_order_id FK
    uuid technician_id FK
    uuid assigned_by FK
    varchar method
    decimal score
    json reasons
    varchar status
  }
```

Assignment history is additive: reassignment writes a new row and marks the previous one `REPLACED`, so dispatch history survives.

## 5. Inventory and purchasing

```mermaid
erDiagram
  WAREHOUSES ||--o{ WAREHOUSE_LOCATIONS : "contains"
  WAREHOUSES ||--o{ INVENTORY_BALANCES : "holds"
  PARTS ||--o{ INVENTORY_BALANCES : "counted as"
  WAREHOUSES ||--o{ INVENTORY_MOVEMENTS : "ledger"
  PARTS ||--o{ INVENTORY_MOVEMENTS : "moved"
  WAREHOUSES ||--o{ INVENTORY_RESERVATIONS : "reserves"
  PARTS ||--o{ INVENTORY_RESERVATIONS : "reserved"
  WORK_ORDERS ||--o{ INVENTORY_RESERVATIONS : "holds parts"
  PARTS ||--o{ WORK_ORDER_PARTS : "used on"
  SUPPLIERS ||--o{ PURCHASE_REQUESTS : "fulfills"
  PURCHASE_REQUESTS ||--o{ PURCHASE_REQUEST_ITEMS : "lines"
  PARTS ||--o{ PURCHASE_REQUEST_ITEMS : "ordered"
  WAREHOUSES ||--o{ INVENTORY_TRANSFERS : "from or to"

  WAREHOUSES {
    uuid id PK
    uuid organization_id FK
    varchar code
    varchar name
    bool is_active
  }
  WAREHOUSE_LOCATIONS {
    uuid id PK
    uuid organization_id FK
    uuid warehouse_id FK
    varchar code
    varchar name
  }
  PARTS {
    uuid id PK
    uuid organization_id FK
    varchar sku
    varchar name
    varchar category
    varchar unit
    decimal unit_cost
    decimal sale_price
    int reorder_point
    int reorder_qty
    bool is_active
  }
  INVENTORY_BALANCES {
    uuid id PK
    uuid organization_id FK
    uuid warehouse_id FK
    uuid part_id FK
    int quantity_on_hand
    int quantity_reserved
    datetime updated_at
  }
  INVENTORY_MOVEMENTS {
    uuid id PK
    uuid organization_id FK
    uuid warehouse_id FK
    uuid part_id FK
    varchar type
    int quantity
    decimal unit_cost
    varchar reference_type
    varchar reference_id
    int balance_after
    uuid created_by FK
  }
  INVENTORY_RESERVATIONS {
    uuid id PK
    uuid organization_id FK
    uuid warehouse_id FK
    uuid part_id FK
    uuid work_order_id FK
    int quantity
    varchar status
    datetime expires_at
    datetime released_at
  }
  SUPPLIERS {
    uuid id PK
    uuid organization_id FK
    varchar code
    varchar name
    varchar status
  }
  PURCHASE_REQUESTS {
    uuid id PK
    uuid organization_id FK
    varchar request_number
    uuid supplier_id FK
    uuid warehouse_id FK
    varchar status
    uuid requested_by FK
    uuid approved_by FK
    decimal total_amount
    date needed_by
  }
  PURCHASE_REQUEST_ITEMS {
    uuid id PK
    uuid organization_id FK
    uuid purchase_request_id FK
    uuid part_id FK
    int quantity
    decimal unit_cost
  }
  INVENTORY_TRANSFERS {
    uuid id PK
    uuid organization_id FK
    uuid from_warehouse_id FK
    uuid to_warehouse_id FK
    varchar status
    uuid created_by FK
  }
```

`inventory_movements` is append-only and holds signed quantities plus `balance_after`. `inventory_balances` is a projection updated in the same transaction. A transfer has no line table; `TRANSFER_OUT` and `TRANSFER_IN` movements are its lines.

## 6. SLA, notifications and outbox

```mermaid
erDiagram
  ORGANIZATIONS ||--o{ BUSINESS_CALENDARS : "defines"
  BUSINESS_CALENDARS ||--o{ BUSINESS_HOLIDAYS : "excludes"
  BUSINESS_CALENDARS ||--o{ SLA_POLICIES : "times"
  SLA_POLICIES ||--o{ SLA_INSTANCES : "applied as"
  SLA_POLICIES ||--o{ ESCALATION_RULES : "escalates by"
  SERVICE_CASES ||--o| SLA_INSTANCES : "measured"
  USERS ||--o{ NOTIFICATIONS : "receives"
  NOTIFICATIONS ||--o{ NOTIFICATION_DELIVERIES : "delivered by"
  USERS ||--o{ NOTIFICATION_PREFERENCES : "opts in or out"
  ORGANIZATIONS ||--o{ WEBHOOK_ENDPOINTS : "registers"
  ORGANIZATIONS ||--o{ OUTBOX_EVENTS : "emits"

  BUSINESS_CALENDARS {
    uuid id PK
    uuid organization_id FK
    varchar name
    varchar timezone
    json workdays
    time start_time
    time end_time
    bool is_default
  }
  BUSINESS_HOLIDAYS {
    uuid id PK
    uuid organization_id FK
    uuid calendar_id FK
    date holiday_date
    varchar name
  }
  SLA_POLICIES {
    uuid id PK
    uuid organization_id FK
    varchar name
    varchar priority
    int response_minutes
    int resolution_minutes
    uuid calendar_id FK
    bool is_active
  }
  SLA_INSTANCES {
    uuid id PK
    uuid organization_id FK
    uuid case_id FK
    uuid policy_id FK
    datetime response_due_at
    datetime resolution_due_at
    datetime first_response_at
    datetime resolved_at
    varchar status
    datetime breached_at
    int paused_minutes
  }
  ESCALATION_RULES {
    uuid id PK
    uuid organization_id FK
    uuid policy_id FK
    tinyint level
    int trigger_after_minutes
    varchar notify_role
    varchar action
  }
  NOTIFICATION_TEMPLATES {
    uuid id PK
    uuid organization_id FK
    varchar code
    varchar channel
    varchar subject
    text body
    bool is_active
  }
  NOTIFICATIONS {
    uuid id PK
    uuid organization_id FK
    uuid user_id FK
    varchar type
    varchar title
    text body
    varchar link
    datetime read_at
  }
  NOTIFICATION_DELIVERIES {
    uuid id PK
    uuid organization_id FK
    uuid notification_id FK
    varchar channel
    varchar recipient
    varchar status
    int attempts
    text last_error
    datetime sent_at
  }
  NOTIFICATION_PREFERENCES {
    uuid id PK
    uuid organization_id FK
    uuid user_id FK
    varchar channel
    varchar type
    bool enabled
  }
  WEBHOOK_ENDPOINTS {
    uuid id PK
    uuid organization_id FK
    varchar url
    varchar secret
    json events
    bool is_active
  }
  OUTBOX_EVENTS {
    uuid id PK
    uuid organization_id FK
    varchar aggregate_type
    varchar aggregate_id
    varchar event_type
    json payload
    varchar status
    int attempts
    datetime available_at
    datetime processed_at
  }
```

`outbox_events.aggregate_id` is polymorphic on purpose (case, work order, notification). `notification_deliveries` is unique per notification and channel, which makes replay safe.

## 7. Knowledge and AI

```mermaid
erDiagram
  KNOWLEDGE_CATEGORIES ||--o{ KNOWLEDGE_ARTICLES : "groups"
  PRODUCT_MODELS ||--o{ KNOWLEDGE_ARTICLES : "about"
  USERS ||--o{ KNOWLEDGE_ARTICLES : "authors"
  KNOWLEDGE_ARTICLES ||--o{ KNOWLEDGE_DOCUMENTS : "attaches"
  FILES ||--o{ KNOWLEDGE_DOCUMENTS : "file"
  KNOWLEDGE_DOCUMENTS ||--o{ DOCUMENT_VERSIONS : "versions"
  AI_PROVIDERS ||--o{ AI_MODELS : "serves"
  USERS ||--o{ AI_SESSIONS : "starts"
  AI_SESSIONS ||--o{ AI_EXECUTIONS : "runs"
  AI_MODELS ||--o{ AI_EXECUTIONS : "answers with"
  AI_EXECUTIONS ||--o{ AI_TOOL_CALLS : "calls"
  AI_EXECUTIONS ||--o{ AI_EVALUATIONS : "rated by"

  KNOWLEDGE_CATEGORIES {
    uuid id PK
    uuid organization_id FK
    uuid parent_id FK
    varchar name
    varchar slug
  }
  KNOWLEDGE_ARTICLES {
    uuid id PK
    uuid organization_id FK
    uuid category_id FK
    uuid product_model_id FK
    varchar title
    varchar slug
    mediumtext body_markdown
    varchar status
    varchar visibility
    int version
    uuid author_id FK
    datetime published_at
  }
  KNOWLEDGE_DOCUMENTS {
    uuid id PK
    uuid organization_id FK
    uuid article_id FK
    uuid file_id FK
    varchar title
    varchar kind
  }
  DOCUMENT_VERSIONS {
    uuid id PK
    uuid organization_id FK
    uuid document_id FK
    int version
    uuid file_id FK
    text changelog
    uuid created_by FK
  }
  AI_PROVIDERS {
    uuid id PK
    uuid organization_id FK
    varchar name
    varchar kind
    varchar base_url
    varchar credential_ref
    bool is_active
  }
  AI_MODELS {
    uuid id PK
    uuid organization_id FK
    uuid provider_id FK
    varchar name
    int max_tokens
    decimal input_cost_per_1k
    decimal output_cost_per_1k
    bool is_default
  }
  AI_SESSIONS {
    uuid id PK
    uuid organization_id FK
    uuid user_id FK
    varchar title
  }
  AI_EXECUTIONS {
    uuid id PK
    uuid organization_id FK
    uuid session_id FK
    uuid user_id FK
    uuid model_id FK
    varchar feature
    int input_tokens
    int output_tokens
    decimal cost_usd
    int latency_ms
    varchar status
    text prompt_excerpt
    text response_excerpt
  }
  AI_TOOL_CALLS {
    uuid id PK
    uuid organization_id FK
    uuid execution_id FK
    varchar tool_name
    json arguments
    text result_summary
    varchar status
  }
  AI_EVALUATIONS {
    uuid id PK
    uuid organization_id FK
    uuid execution_id FK
    tinyint rating
    text notes
    uuid created_by FK
  }
```

`ai_providers.credential_ref` stores the name of an environment variable, never the key. AI tables are empty in the demo seed because `AI_ENABLED=false`.

## 8. Cross-domain relationships

The diagrams are split for readability; these links connect them:

| From | To | Meaning |
|---|---|---|
| `products.id` | `product_registrations.product_id` | unit ownership |
| `product_registrations.id` | `service_cases.registration_id` | case tied to a registration |
| `service_cases.id` | `warranty_claims.case_id` | claim raised by a case |
| `service_cases.id` | `sla_instances.case_id` | one SLA clock per case |
| `work_orders.id` | `inventory_reservations.work_order_id` | parts held for a job |
| `inventory_reservations.id` | `work_order_parts.reservation_id` | reservation consumed by a line |
| `parts.id` | `work_order_parts.part_id` | part planned or used |
| `technicians.id` | `work_orders.technician_id` | current field owner |
| `technicians.id` | `technician_assignments.technician_id` | assignment history |
| `files.id` | report, attachment, certification, document file columns | stored objects |

## 9. Transaction boundaries

Full detail is in `DATABASE_DESIGN.md` §10. The short version:

| Operation | Must be one transaction |
|---|---|
| Create or transition a case | case (+version), status history, SLA instance, outbox, audit |
| Create, assign or complete a work order | work order (+version), status history, assignment/appointment, outbox, audit |
| Reserve, consume or return stock | reservation, balance (locked), movement, work-order part, outbox, audit |
| Receive a purchase or transfer | purchase/transfer status, balances, movements, outbox |
| Decide a warranty claim | claim status, immutable decision, outbox, audit |
| Accept an invitation | user, role grant, invitation, session, audit |

Rules that apply to every boundary:

1. No network call inside a transaction. Outbox rows are the handoff to the worker.
2. Lock the organization row first when a human number is allocated.
3. Lock inventory balances in ascending `part_id` order.
4. Use `version` on cases and work orders for optimistic concurrency; zero affected rows means `412`.
5. Append-only tables are insert-only; a correction is a new row, never an update.
