import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  decimal,
  index,
  int,
  mysqlTable,
  text,
  tinyint,
  uniqueIndex,
  varchar,
  type AnyMySqlColumn,
} from 'drizzle-orm/mysql-core';
import { createdAt, money, pk, ts, updatedAt, uuid } from './_shared.js';
import { organizations, users } from './identity.js';
import { files, productRegistrations, products } from './catalog.js';
import { inventoryReservations, parts } from './inventory.js';
import { slaInstances } from './sla.js';
import { technicians } from './technicians.js';

/**
 * Service domain. Two pointers are soft references because a declared FK would
 * close a create-order cycle:
 * - `service_cases.sla_instance_id` (sla_instances.case_id points back)
 * - `work_order_parts.reservation_id` (inventory_reservations.work_order_id points back)
 * Both are indexed and enforced by the owning service in code.
 */
export const serviceCases = mysqlTable(
  'service_cases',
  {
    id: pk(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    caseNumber: varchar('case_number', { length: 40 }).notNull(),
    customerUserId: uuid('customer_user_id')
      .notNull()
      .references((): AnyMySqlColumn => users.id, { onDelete: 'restrict' }),
    productId: uuid('product_id').references((): AnyMySqlColumn => products.id, {
      onDelete: 'restrict',
    }),
    registrationId: uuid('registration_id').references(
      (): AnyMySqlColumn => productRegistrations.id,
      { onDelete: 'set null' },
    ),
    subject: varchar('subject', { length: 200 }).notNull(),
    description: text('description'),
    category: varchar('category', { length: 24 }).notNull().default('REPAIR'),
    priority: varchar('priority', { length: 12 }).notNull().default('MEDIUM'),
    severity: varchar('severity', { length: 12 }),
    status: varchar('status', { length: 24 }).notNull().default('NEW'),
    source: varchar('source', { length: 12 }).notNull().default('PORTAL'),
    assignedTo: uuid('assigned_to').references((): AnyMySqlColumn => users.id, {
      onDelete: 'set null',
    }),
    slaInstanceId: uuid('sla_instance_id').references((): AnyMySqlColumn => slaInstances.id, {
      onDelete: 'set null',
    }),
    firstResponseAt: ts('first_response_at'),
    resolvedAt: ts('resolved_at'),
    closedAt: ts('closed_at'),
    version: int('version', { unsigned: true }).notNull().default(0),
    createdBy: uuid('created_by').references((): AnyMySqlColumn => users.id, {
      onDelete: 'set null',
    }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex('uq_service_cases_org_number').on(t.organizationId, t.caseNumber),
    index('idx_service_cases_org_status').on(t.organizationId, t.status),
    index('idx_service_cases_org_created').on(t.organizationId, t.createdAt),
    index('idx_service_cases_org_customer').on(t.organizationId, t.customerUserId),
    index('idx_service_cases_org_assignee').on(t.organizationId, t.assignedTo),
    index('idx_service_cases_org_priority').on(t.organizationId, t.priority),
    index('idx_service_cases_sla').on(t.slaInstanceId),
    check(
      'chk_service_cases_category',
      sql`${t.category} IN ('REPAIR','INSTALLATION','MAINTENANCE','INSPECTION','WARRANTY_CLAIM','COMPLAINT','OTHER')`,
    ),
    check('chk_service_cases_priority', sql`${t.priority} IN ('LOW','MEDIUM','HIGH','URGENT')`),
    check(
      'chk_service_cases_severity',
      sql`${t.severity} IN ('MINOR','MODERATE','MAJOR','CRITICAL')`,
    ),
    check(
      'chk_service_cases_status',
      sql`${t.status} IN ('NEW','TRIAGED','APPROVED','IN_PROGRESS','WAITING_FOR_CUSTOMER','WAITING_FOR_PARTS','ESCALATED','RESOLVED','CLOSED','REJECTED','CANCELLED','REOPENED')`,
    ),
    check(
      'chk_service_cases_source',
      sql`${t.source} IN ('PORTAL','PHONE','EMAIL','WALK_IN')`,
    ),
  ],
);

/** Append-only case transition log. */
export const caseStatusHistory = mysqlTable(
  'case_status_history',
  {
    id: pk(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    caseId: uuid('case_id')
      .notNull()
      .references(() => serviceCases.id, { onDelete: 'cascade' }),
    fromStatus: varchar('from_status', { length: 24 }),
    toStatus: varchar('to_status', { length: 24 }).notNull(),
    changedBy: uuid('changed_by').references((): AnyMySqlColumn => users.id, {
      onDelete: 'set null',
    }),
    reason: varchar('reason', { length: 255 }),
    createdAt: createdAt(),
  },
  (t) => [
    index('idx_case_status_history_case_created').on(t.caseId, t.createdAt),
    index('idx_case_status_history_org_created').on(t.organizationId, t.createdAt),
  ],
);

export const caseComments = mysqlTable(
  'case_comments',
  {
    id: pk(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    caseId: uuid('case_id')
      .notNull()
      .references(() => serviceCases.id, { onDelete: 'cascade' }),
    authorUserId: uuid('author_user_id').references((): AnyMySqlColumn => users.id, {
      onDelete: 'set null',
    }),
    visibility: varchar('visibility', { length: 12 }).notNull().default('INTERNAL'),
    body: text('body').notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    index('idx_case_comments_case_created').on(t.caseId, t.createdAt),
    check('chk_case_comments_visibility', sql`${t.visibility} IN ('INTERNAL','CUSTOMER')`),
  ],
);

export const caseAttachments = mysqlTable(
  'case_attachments',
  {
    id: pk(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    caseId: uuid('case_id')
      .notNull()
      .references(() => serviceCases.id, { onDelete: 'cascade' }),
    fileId: uuid('file_id')
      .notNull()
      .references((): AnyMySqlColumn => files.id, { onDelete: 'restrict' }),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('uq_case_attachments_case_file').on(t.caseId, t.fileId),
    index('idx_case_attachments_file').on(t.fileId),
  ],
);

export const workOrders = mysqlTable(
  'work_orders',
  {
    id: pk(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    woNumber: varchar('wo_number', { length: 40 }).notNull(),
    caseId: uuid('case_id').references((): AnyMySqlColumn => serviceCases.id, {
      onDelete: 'restrict',
    }),
    title: varchar('title', { length: 200 }).notNull(),
    type: varchar('type', { length: 20 }).notNull().default('REPAIR'),
    status: varchar('status', { length: 24 }).notNull().default('DRAFT'),
    priority: varchar('priority', { length: 12 }).notNull().default('MEDIUM'),
    description: text('description'),
    serviceAddress: varchar('service_address', { length: 255 }),
    serviceCity: varchar('service_city', { length: 120 }),
    servicePostalCode: varchar('service_postal_code', { length: 20 }),
    serviceLat: decimal('service_lat', { precision: 10, scale: 7 }),
    serviceLng: decimal('service_lng', { precision: 10, scale: 7 }),
    technicianId: uuid('technician_id').references((): AnyMySqlColumn => technicians.id, {
      onDelete: 'set null',
    }),
    scheduledStart: ts('scheduled_start'),
    scheduledEnd: ts('scheduled_end'),
    estimatedMinutes: int('estimated_minutes', { unsigned: true }),
    actualMinutes: int('actual_minutes', { unsigned: true }),
    customerConfirmedAt: ts('customer_confirmed_at'),
    completedAt: ts('completed_at'),
    version: int('version', { unsigned: true }).notNull().default(0),
    createdBy: uuid('created_by').references((): AnyMySqlColumn => users.id, {
      onDelete: 'set null',
    }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex('uq_work_orders_org_number').on(t.organizationId, t.woNumber),
    index('idx_work_orders_org_status').on(t.organizationId, t.status),
    index('idx_work_orders_org_scheduled').on(t.organizationId, t.scheduledStart),
    index('idx_work_orders_org_technician').on(t.organizationId, t.technicianId),
    index('idx_work_orders_case').on(t.caseId),
    index('idx_work_orders_org_created').on(t.organizationId, t.createdAt),
    check(
      'chk_work_orders_type',
      sql`${t.type} IN ('REPAIR','INSTALL','MAINTENANCE','INSPECTION')`,
    ),
    check(
      'chk_work_orders_status',
      sql`${t.status} IN ('DRAFT','READY','ASSIGNED','ACCEPTED','EN_ROUTE','ON_SITE','IN_PROGRESS','PAUSED','PENDING_INSPECTION','FAILED_INSPECTION','REOPENED','COMPLETED','CANCELLED')`,
    ),
    check('chk_work_orders_priority', sql`${t.priority} IN ('LOW','MEDIUM','HIGH','URGENT')`),
  ],
);

/** Append-only work order transition log. */
export const workOrderStatusHistory = mysqlTable(
  'work_order_status_history',
  {
    id: pk(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    workOrderId: uuid('work_order_id')
      .notNull()
      .references(() => workOrders.id, { onDelete: 'cascade' }),
    fromStatus: varchar('from_status', { length: 24 }),
    toStatus: varchar('to_status', { length: 24 }).notNull(),
    changedBy: uuid('changed_by').references((): AnyMySqlColumn => users.id, {
      onDelete: 'set null',
    }),
    reason: varchar('reason', { length: 255 }),
    createdAt: createdAt(),
  },
  (t) => [
    index('idx_wo_status_history_wo_created').on(t.workOrderId, t.createdAt),
    index('idx_wo_status_history_org_created').on(t.organizationId, t.createdAt),
  ],
);

export const workOrderTasks = mysqlTable(
  'work_order_tasks',
  {
    id: pk(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    workOrderId: uuid('work_order_id')
      .notNull()
      .references(() => workOrders.id, { onDelete: 'cascade' }),
    title: varchar('title', { length: 200 }).notNull(),
    description: text('description'),
    sortOrder: int('sort_order', { unsigned: true }).notNull().default(0),
    isDone: boolean('is_done').notNull().default(false),
    doneAt: ts('done_at'),
    doneBy: uuid('done_by').references((): AnyMySqlColumn => users.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
  },
  (t) => [index('idx_work_order_tasks_wo').on(t.workOrderId, t.sortOrder)],
);

export const workOrderParts = mysqlTable(
  'work_order_parts',
  {
    id: pk(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    workOrderId: uuid('work_order_id')
      .notNull()
      .references(() => workOrders.id, { onDelete: 'cascade' }),
    partId: uuid('part_id')
      .notNull()
      .references((): AnyMySqlColumn => parts.id, { onDelete: 'restrict' }),
    quantity: int('quantity', { unsigned: true }).notNull().default(1),
    reservationId: uuid('reservation_id').references(
      (): AnyMySqlColumn => inventoryReservations.id,
      { onDelete: 'set null' },
    ),
    unitCost: money('unit_cost').notNull().default('0.00'),
    status: varchar('status', { length: 16 }).notNull().default('PLANNED'),
    createdAt: createdAt(),
  },
  (t) => [
    index('idx_work_order_parts_wo').on(t.workOrderId),
    index('idx_work_order_parts_part').on(t.partId),
    index('idx_work_order_parts_reservation').on(t.reservationId),
    check(
      'chk_work_order_parts_status',
      sql`${t.status} IN ('PLANNED','RESERVED','CONSUMED','RETURNED')`,
    ),
    check('chk_work_order_parts_qty', sql`${t.quantity} > 0`),
  ],
);

export const repairDiagnoses = mysqlTable(
  'repair_diagnoses',
  {
    id: pk(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    workOrderId: uuid('work_order_id')
      .notNull()
      .references(() => workOrders.id, { onDelete: 'cascade' }),
    symptoms: text('symptoms'),
    findings: text('findings'),
    diagnosis: text('diagnosis'),
    recommendedAction: text('recommended_action'),
    createdBy: uuid('created_by').references((): AnyMySqlColumn => users.id, {
      onDelete: 'set null',
    }),
    createdAt: createdAt(),
  },
  (t) => [index('idx_repair_diagnoses_wo').on(t.workOrderId, t.createdAt)],
);

export const repairResults = mysqlTable(
  'repair_results',
  {
    id: pk(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    workOrderId: uuid('work_order_id')
      .notNull()
      .references(() => workOrders.id, { onDelete: 'cascade' }),
    workPerformed: text('work_performed'),
    rootCause: text('root_cause'),
    resolution: text('resolution'),
    laborMinutes: int('labor_minutes', { unsigned: true }),
    partsCost: money('parts_cost').notNull().default('0.00'),
    createdBy: uuid('created_by').references((): AnyMySqlColumn => users.id, {
      onDelete: 'set null',
    }),
    createdAt: createdAt(),
  },
  (t) => [index('idx_repair_results_wo').on(t.workOrderId, t.createdAt)],
);

export const serviceAppointments = mysqlTable(
  'service_appointments',
  {
    id: pk(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    workOrderId: uuid('work_order_id')
      .notNull()
      .references(() => workOrders.id, { onDelete: 'cascade' }),
    technicianId: uuid('technician_id').references((): AnyMySqlColumn => technicians.id, {
      onDelete: 'set null',
    }),
    startAt: ts('start_at').notNull(),
    endAt: ts('end_at').notNull(),
    status: varchar('status', { length: 16 }).notNull().default('SCHEDULED'),
    timezone: varchar('timezone', { length: 64 }).notNull().default('Asia/Bangkok'),
    notes: text('notes'),
    createdBy: uuid('created_by').references((): AnyMySqlColumn => users.id, {
      onDelete: 'set null',
    }),
    createdAt: createdAt(),
  },
  (t) => [
    index('idx_service_appointments_tech_start').on(t.technicianId, t.startAt),
    index('idx_service_appointments_wo').on(t.workOrderId),
    index('idx_service_appointments_org_status').on(t.organizationId, t.status),
    check(
      'chk_service_appointments_status',
      sql`${t.status} IN ('SCHEDULED','CONFIRMED','IN_PROGRESS','COMPLETED','CANCELLED','NO_SHOW')`,
    ),
  ],
);

export const serviceReports = mysqlTable(
  'service_reports',
  {
    id: pk(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    workOrderId: uuid('work_order_id')
      .notNull()
      .references(() => workOrders.id, { onDelete: 'restrict' }),
    reportNumber: varchar('report_number', { length: 40 }).notNull(),
    summary: text('summary'),
    workSummary: text('work_summary'),
    recommendations: text('recommendations'),
    customerSignatureFileId: uuid('customer_signature_file_id').references(
      (): AnyMySqlColumn => files.id,
      { onDelete: 'set null' },
    ),
    pdfFileId: uuid('pdf_file_id').references((): AnyMySqlColumn => files.id, {
      onDelete: 'set null',
    }),
    publishedAt: ts('published_at'),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('uq_service_reports_work_order').on(t.workOrderId),
    uniqueIndex('uq_service_reports_org_number').on(t.organizationId, t.reportNumber),
    index('idx_service_reports_org_published').on(t.organizationId, t.publishedAt),
  ],
);

export const serviceFeedback = mysqlTable(
  'service_feedback',
  {
    id: pk(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    caseId: uuid('case_id').references((): AnyMySqlColumn => serviceCases.id, {
      onDelete: 'set null',
    }),
    workOrderId: uuid('work_order_id').references((): AnyMySqlColumn => workOrders.id, {
      onDelete: 'set null',
    }),
    customerUserId: uuid('customer_user_id').references((): AnyMySqlColumn => users.id, {
      onDelete: 'set null',
    }),
    rating: tinyint('rating', { unsigned: true }).notNull(),
    comment: text('comment'),
    createdAt: createdAt(),
  },
  (t) => [
    index('idx_service_feedback_org_created').on(t.organizationId, t.createdAt),
    index('idx_service_feedback_wo').on(t.workOrderId),
    check('chk_service_feedback_rating', sql`${t.rating} BETWEEN 1 AND 5`),
  ],
);
