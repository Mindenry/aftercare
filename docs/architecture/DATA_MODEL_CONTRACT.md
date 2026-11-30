# Data Model Contract v1

Binding table/column names for VAULT (implementation) and FORGE (queries). DB is MySQL 8.4, snake_case, `id` = UUID v4 `varchar(36)`, `created_at`/`updated_at` = `datetime(3)` UTC. Every tenant table has `organization_id varchar(36) NOT NULL` + index and FK. Money = `decimal(14,2)`. Soft delete only where stated.

## Identity

- `organizations` — id, name, slug (unique), timezone (default `Asia/Bangkok`), currency, logo_file_id, status(ACTIVE/SUSPENDED), settings json, created_at, updated_at
- `departments` — id, organization_id, name, code, created_at
- `users` — id, organization_id, email, password_hash, first_name, last_name, phone, status(ACTIVE/INVITED/SUSPENDED), is_platform_admin bool, timezone, last_login_at, created_at, updated_at; unique(organization_id,email)
- `roles` — id, organization_id (null = system), key, name, description, is_system; unique(organization_id,key) not enforceable with nulls, enforce in app + unique(key) for system rows
- `permissions` — id, key (unique), resource, action, description
- `role_permissions` — role_id, permission_id (pk both)
- `user_roles` — user_id, role_id (pk both), assigned_by, assigned_at
- `sessions` — id, user_id, token_hash (unique), ip, user_agent, expires_at, revoked_at, created_at, last_seen_at
- `invitations` — id, organization_id, email, role_id, token_hash, invited_by, expires_at, accepted_at, status
- `password_reset_tokens` — id, user_id, token_hash, expires_at, used_at
- `audit_logs` — id, organization_id, actor_user_id, action, entity_type, entity_id, before json, after json, request_id, ip, user_agent, created_at (append-only)

## Catalog

- `brands` — id, organization_id, name, slug, logo_file_id
- `product_categories` — id, organization_id, parent_id, name, slug, description
- `product_models` — id, organization_id, brand_id, category_id, name, model_code, description, specs json, image_file_id; unique(organization_id, model_code)
- `products` — id, organization_id, product_model_id, sku, serial_number, status(IN_STOCK/SOLD/RETURNED/SCRAPPED), manufactured_at, attributes json, qr_token (unique), created_at; unique(organization_id, serial_number)
- `product_documents` — id, organization_id, product_model_id, file_id, title, kind(MANUAL/SPEC/DATASHEET), visibility
- `product_registrations` — id, organization_id, product_id, customer_user_id, purchase_date, dealer_name, invoice_number, status(PENDING/ACTIVE/REJECTED/TRANSFERRED), registered_at, warranty_start_date, warranty_end_date, transferred_from_user_id
- `files` — id, organization_id, storage_key, bucket, original_name, mime_type, size_bytes, checksum, uploaded_by, created_at

## Warranty

- `warranty_policies` — id, organization_id, name, code, duration_months, start_from(PURCHASE_DATE/MANUFACTURE_DATE/REGISTRATION_DATE), terms text, exclusions json, covers_parts bool, covers_labor bool, max_claims, is_active; unique(organization_id, code)
- `warranty_registrations` — id, organization_id, product_registration_id, policy_id, start_date, end_date, status(ACTIVE/EXPIRED/VOID), source(AUTO/MANUAL/EXTENDED), created_at
- `service_contracts` — id, organization_id, customer_user_id, product_id, policy_id, contract_number (unique), start_date, end_date, price, currency, status, terms
- `warranty_claims` — id, organization_id, case_id, product_id, customer_user_id, status(PENDING/APPROVED/REJECTED/PARTIAL), claimed_at, amount_approved, currency
- `warranty_decisions` — id, organization_id, claim_id, eligible bool, rule_trace json, reasons json, decided_by, decided_at (immutable)

## Service

- `service_cases` — id, organization_id, case_number, customer_user_id, product_id, registration_id, subject, description, category, priority, severity, status, source(PORTAL/PHONE/EMAIL/WALK_IN), assigned_to, sla_instance_id, first_response_at, resolved_at, closed_at, version int default 0, created_by, created_at, updated_at; unique(organization_id, case_number)
- `case_status_history` — id, organization_id, case_id, from_status, to_status, changed_by, reason, created_at
- `case_comments` — id, organization_id, case_id, author_user_id, visibility(INTERNAL/CUSTOMER), body, created_at
- `case_attachments` — id, organization_id, case_id, file_id, created_at
- `work_orders` — id, organization_id, wo_number, case_id, title, type(REPAIR/INSTALL/MAINTENANCE/INSPECTION), status, priority, description, service_address, service_city, service_postal_code, service_lat decimal(10,7), service_lng decimal(10,7), technician_id, scheduled_start, scheduled_end, estimated_minutes, actual_minutes, customer_confirmed_at, completed_at, version int default 0, created_by, created_at, updated_at; unique(organization_id, wo_number)
- `work_order_status_history` — id, organization_id, work_order_id, from_status, to_status, changed_by, reason, created_at
- `work_order_tasks` — id, organization_id, work_order_id, title, description, sort_order, is_done, done_at, done_by
- `work_order_parts` — id, organization_id, work_order_id, part_id, quantity, reservation_id, unit_cost, status(PLANNED/RESERVED/CONSUMED/RETURNED)
- `repair_diagnoses` — id, organization_id, work_order_id, symptoms, findings, diagnosis, recommended_action, created_by, created_at
- `repair_results` — id, organization_id, work_order_id, work_performed, root_cause, resolution, labor_minutes, parts_cost, created_by, created_at
- `service_appointments` — id, organization_id, work_order_id, technician_id, start_at, end_at, status, timezone, notes, created_by
- `service_reports` — id, organization_id, work_order_id (unique), report_number, summary, work_summary, recommendations, customer_signature_file_id, pdf_file_id, published_at, created_at
- `service_feedback` — id, organization_id, case_id, work_order_id, customer_user_id, rating tinyint, comment, created_at

## Technicians

- `skills` — id, organization_id, name, code, category; unique(organization_id, code)
- `technicians` — id, organization_id, user_id (unique), employee_code, status(ACTIVE/ON_LEAVE/INACTIVE), phone, level(JUNIOR/TECHNICIAN/SENIOR/LEAD), hourly_cost, current_lat, current_lng, rating decimal(3,2); unique(organization_id, employee_code)
- `technician_skills` — technician_id, skill_id, level tinyint 1-5, certified_at (pk technician, skill)
- `certifications` — id, organization_id, technician_id, name, issuer, issued_at, expires_at, file_id
- `technician_availability` — id, organization_id, technician_id, weekday tinyint 0-6, start_time time, end_time time, is_available; unique(technician_id, weekday)
- `technician_time_off` — id, organization_id, technician_id, start_at, end_at, reason, status
- `service_territories` — id, organization_id, name, region, center_lat, center_lng, radius_km
- `technician_territories` — technician_id, territory_id (pk both)
- `technician_assignments` — id, organization_id, work_order_id, technician_id, assigned_by, assigned_at, method(MANUAL/AUTO), score decimal(5,2), reasons json, status(ACTIVE/REPLACED/CANCELLED)

## Inventory

- `warehouses` — id, organization_id, code, name, address, city, is_active; unique(organization_id, code)
- `warehouse_locations` — id, organization_id, warehouse_id, code, name
- `parts` — id, organization_id, sku, name, description, category, unit, unit_cost, sale_price, reorder_point, reorder_qty, is_active, image_file_id; unique(organization_id, sku)
- `inventory_balances` — id, organization_id, warehouse_id, part_id, quantity_on_hand int, quantity_reserved int, updated_at; unique(warehouse_id, part_id); CHECK quantity_on_hand >= 0 and quantity_reserved >= 0
- `inventory_movements` — id, organization_id, warehouse_id, part_id, type, quantity int (signed), unit_cost, reference_type, reference_id, balance_after int, note, created_by, created_at (append-only)
- `inventory_reservations` — id, organization_id, warehouse_id, part_id, work_order_id, quantity, status(ACTIVE/RELEASED/CONSUMED/EXPIRED), expires_at, created_by, created_at, released_at
- `suppliers` — id, organization_id, name, code, contact_name, email, phone, address, status
- `purchase_requests` — id, organization_id, request_number, supplier_id, warehouse_id, status(DRAFT/SUBMITTED/APPROVED/ORDERED/RECEIVED/CANCELLED), requested_by, approved_by, total_amount, currency, needed_by, created_at
- `purchase_request_items` — id, organization_id, purchase_request_id, part_id, quantity, unit_cost
- `inventory_transfers` — id, organization_id, from_warehouse_id, to_warehouse_id, status(DRAFT/IN_TRANSIT/RECEIVED/CANCELLED), created_by, created_at

## SLA

- `business_calendars` — id, organization_id, name, timezone, workdays json e.g. [1,2,3,4,5], start_time, end_time, is_default
- `business_holidays` — id, organization_id, calendar_id, holiday_date, name
- `sla_policies` — id, organization_id, name, priority, response_minutes, resolution_minutes, calendar_id, applies_to_category, is_active
- `sla_instances` — id, organization_id, case_id (unique), policy_id, response_due_at, resolution_due_at, first_response_at, resolved_at, status(ON_TRACK/AT_RISK/BREACHED/MET), breached_at, paused_at, paused_minutes
- `escalation_rules` — id, organization_id, policy_id, level, trigger_after_minutes, notify_role, action

## Notifications

- `notification_templates` — id, organization_id, code, channel(IN_APP/EMAIL/WEBHOOK), subject, body, is_active
- `notifications` — id, organization_id, user_id, type, title, body, link, read_at, created_at
- `notification_deliveries` — id, organization_id, notification_id, channel, recipient, status(PENDING/SENT/FAILED), attempts, last_error, sent_at
- `notification_preferences` — id, organization_id, user_id, channel, type, enabled; unique(user_id, channel, type)
- `webhook_endpoints` — id, organization_id, url, secret, events json, is_active
- `outbox_events` — id, organization_id, aggregate_type, aggregate_id, event_type, payload json, status(PENDING/PROCESSED/FAILED), attempts, available_at, processed_at, last_error

## Knowledge

- `knowledge_categories` — id, organization_id, parent_id, name, slug, description
- `knowledge_articles` — id, organization_id, category_id, product_model_id, title, slug, summary, body_markdown, status(DRAFT/PUBLISHED/ARCHIVED), visibility(INTERNAL/PUBLIC), version, author_id, published_at, created_at, updated_at
- `knowledge_documents` — id, organization_id, article_id, file_id, title, kind
- `document_versions` — id, organization_id, document_id, version, file_id, changelog, created_by, created_at

## AI

- `ai_providers` — id, organization_id, name, kind(OPENAI_COMPATIBLE/ANTHROPIC/OTHER), base_url, credential_ref (env var name, never the secret), is_active
- `ai_models` — id, organization_id, provider_id, name, max_tokens, input_cost_per_1k, output_cost_per_1k, is_default
- `ai_sessions` — id, organization_id, user_id, title, created_at
- `ai_executions` — id, organization_id, session_id, user_id, model_id, feature, input_tokens, output_tokens, cost_usd decimal(10,6), latency_ms, status, prompt_excerpt, response_excerpt, error, created_at
- `ai_tool_calls` — id, organization_id, execution_id, tool_name, arguments json, result_summary, status, created_at
- `ai_evaluations` — id, organization_id, execution_id, rating, notes, created_by, created_at

## Rules

- Foreign keys on every `*_id`; `ON DELETE RESTRICT` for business rows, `CASCADE` only for pure child rows (status history, checklist items).
- Index every FK plus common filters: `(organization_id, status)`, `(organization_id, created_at)`, `(organization_id, customer_user_id)`, case/wo number.
- `audit_logs`, `inventory_movements`, `warranty_decisions`, `*_status_history` are append-only.
- Seed data must be deterministic and idempotent (`npm run db:seed` twice = same state).
