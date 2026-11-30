import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  date,
  index,
  int,
  json,
  mysqlTable,
  time,
  tinyint,
  uniqueIndex,
  varchar,
  type AnyMySqlColumn,
} from 'drizzle-orm/mysql-core';
import { createdAt, pk, ts, uuid } from './_shared.js';
import { organizations } from './identity.js';
import { serviceCases } from './service.js';

export const businessCalendars = mysqlTable(
  'business_calendars',
  {
    id: pk(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    name: varchar('name', { length: 120 }).notNull(),
    timezone: varchar('timezone', { length: 64 }).notNull().default('Asia/Bangkok'),
    // [1,2,3,4,5] = Monday..Friday
    workdays: json('workdays').notNull(),
    startTime: time('start_time').notNull(),
    endTime: time('end_time').notNull(),
    isDefault: boolean('is_default').notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [
    index('idx_business_calendars_org_default').on(t.organizationId, t.isDefault),
    check('chk_business_calendars_time', sql`${t.endTime} > ${t.startTime}`),
  ],
);

export const businessHolidays = mysqlTable(
  'business_holidays',
  {
    id: pk(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    calendarId: uuid('calendar_id')
      .notNull()
      .references(() => businessCalendars.id, { onDelete: 'cascade' }),
    holidayDate: date('holiday_date', { mode: 'string' }).notNull(),
    name: varchar('name', { length: 160 }).notNull(),
  },
  (t) => [
    uniqueIndex('uq_business_holidays_calendar_date').on(t.calendarId, t.holidayDate),
    index('idx_business_holidays_org_date').on(t.organizationId, t.holidayDate),
  ],
);

export const slaPolicies = mysqlTable(
  'sla_policies',
  {
    id: pk(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    name: varchar('name', { length: 160 }).notNull(),
    priority: varchar('priority', { length: 12 }).notNull(),
    responseMinutes: int('response_minutes', { unsigned: true }).notNull(),
    resolutionMinutes: int('resolution_minutes', { unsigned: true }).notNull(),
    calendarId: uuid('calendar_id')
      .notNull()
      .references(() => businessCalendars.id, { onDelete: 'restrict' }),
    appliesToCategory: varchar('applies_to_category', { length: 40 }),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: createdAt(),
  },
  (t) => [
    index('idx_sla_policies_org_priority_active').on(t.organizationId, t.priority, t.isActive),
    index('idx_sla_policies_calendar').on(t.calendarId),
    check('chk_sla_policies_priority', sql`${t.priority} IN ('LOW','MEDIUM','HIGH','URGENT')`),
    check('chk_sla_policies_response', sql`${t.responseMinutes} > 0`),
    check('chk_sla_policies_resolution', sql`${t.resolutionMinutes} > 0`),
  ],
);

export const slaInstances = mysqlTable(
  'sla_instances',
  {
    id: pk(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    caseId: uuid('case_id')
      .notNull()
      .references((): AnyMySqlColumn => serviceCases.id, { onDelete: 'cascade' }),
    policyId: uuid('policy_id')
      .notNull()
      .references(() => slaPolicies.id, { onDelete: 'restrict' }),
    responseDueAt: ts('response_due_at'),
    resolutionDueAt: ts('resolution_due_at'),
    firstResponseAt: ts('first_response_at'),
    resolvedAt: ts('resolved_at'),
    status: varchar('status', { length: 12 }).notNull().default('ON_TRACK'),
    breachedAt: ts('breached_at'),
    pausedAt: ts('paused_at'),
    pausedMinutes: int('paused_minutes', { unsigned: true }).notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('uq_sla_instances_case').on(t.caseId),
    index('idx_sla_instances_org_status').on(t.organizationId, t.status),
    index('idx_sla_instances_org_resolution_due').on(t.organizationId, t.resolutionDueAt),
    index('idx_sla_instances_policy').on(t.policyId),
    check(
      'chk_sla_instances_status',
      sql`${t.status} IN ('ON_TRACK','AT_RISK','BREACHED','MET')`,
    ),
  ],
);

export const escalationRules = mysqlTable(
  'escalation_rules',
  {
    id: pk(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    policyId: uuid('policy_id')
      .notNull()
      .references(() => slaPolicies.id, { onDelete: 'cascade' }),
    level: tinyint('level', { unsigned: true }).notNull(),
    triggerAfterMinutes: int('trigger_after_minutes', { unsigned: true }).notNull(),
    notifyRole: varchar('notify_role', { length: 40 }).notNull(),
    action: varchar('action', { length: 40 }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('uq_escalation_rules_policy_level').on(t.policyId, t.level),
    index('idx_escalation_rules_org').on(t.organizationId),
    check('chk_escalation_rules_level', sql`${t.level} >= 1`),
  ],
);
