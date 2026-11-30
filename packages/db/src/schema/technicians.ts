import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  date,
  decimal,
  index,
  json,
  mysqlTable,
  primaryKey,
  time,
  tinyint,
  uniqueIndex,
  varchar,
  type AnyMySqlColumn,
} from 'drizzle-orm/mysql-core';
import { createdAt, money, pk, ts, uuid } from './_shared.js';
import { organizations, users } from './identity.js';
import { workOrders } from './service.js';
import { files } from './catalog.js';

export const skills = mysqlTable(
  'skills',
  {
    id: pk(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    name: varchar('name', { length: 120 }).notNull(),
    code: varchar('code', { length: 40 }).notNull(),
    category: varchar('category', { length: 60 }),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('uq_skills_org_code').on(t.organizationId, t.code),
    index('idx_skills_org_category').on(t.organizationId, t.category),
  ],
);

export const technicians = mysqlTable(
  'technicians',
  {
    id: pk(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    userId: uuid('user_id')
      .notNull()
      .references((): AnyMySqlColumn => users.id, { onDelete: 'restrict' }),
    employeeCode: varchar('employee_code', { length: 40 }).notNull(),
    status: varchar('status', { length: 16 }).notNull().default('ACTIVE'),
    phone: varchar('phone', { length: 40 }),
    level: varchar('level', { length: 16 }).notNull().default('TECHNICIAN'),
    hourlyCost: money('hourly_cost').notNull().default('0.00'),
    currentLat: decimal('current_lat', { precision: 10, scale: 7 }),
    currentLng: decimal('current_lng', { precision: 10, scale: 7 }),
    rating: decimal('rating', { precision: 3, scale: 2 }),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('uq_technicians_user').on(t.userId),
    uniqueIndex('uq_technicians_org_employee').on(t.organizationId, t.employeeCode),
    index('idx_technicians_org_status').on(t.organizationId, t.status),
    check(
      'chk_technicians_status',
      sql`${t.status} IN ('ACTIVE','ON_LEAVE','INACTIVE')`,
    ),
    check(
      'chk_technicians_level',
      sql`${t.level} IN ('JUNIOR','TECHNICIAN','SENIOR','LEAD')`,
    ),
    check('chk_technicians_rating', sql`${t.rating} IS NULL OR ${t.rating} BETWEEN 0 AND 5`),
  ],
);

export const technicianSkills = mysqlTable(
  'technician_skills',
  {
    technicianId: uuid('technician_id')
      .notNull()
      .references(() => technicians.id, { onDelete: 'cascade' }),
    skillId: uuid('skill_id')
      .notNull()
      .references(() => skills.id, { onDelete: 'cascade' }),
    level: tinyint('level', { unsigned: true }).notNull().default(1),
    certifiedAt: date('certified_at', { mode: 'string' }),
  },
  (t) => [
    primaryKey({ columns: [t.technicianId, t.skillId], name: 'pk_technician_skills' }),
    index('idx_technician_skills_skill').on(t.skillId),
    check('chk_technician_skills_level', sql`${t.level} BETWEEN 1 AND 5`),
  ],
);

export const certifications = mysqlTable(
  'certifications',
  {
    id: pk(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    technicianId: uuid('technician_id')
      .notNull()
      .references(() => technicians.id, { onDelete: 'cascade' }),
    name: varchar('name', { length: 160 }).notNull(),
    issuer: varchar('issuer', { length: 160 }),
    issuedAt: date('issued_at', { mode: 'string' }),
    expiresAt: date('expires_at', { mode: 'string' }),
    fileId: uuid('file_id').references((): AnyMySqlColumn => files.id, {
      onDelete: 'set null',
    }),
    createdAt: createdAt(),
  },
  (t) => [
    index('idx_certifications_tech').on(t.technicianId),
    index('idx_certifications_org_expires').on(t.organizationId, t.expiresAt),
  ],
);

export const technicianAvailability = mysqlTable(
  'technician_availability',
  {
    id: pk(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    technicianId: uuid('technician_id')
      .notNull()
      .references(() => technicians.id, { onDelete: 'cascade' }),
    weekday: tinyint('weekday', { unsigned: true }).notNull(),
    startTime: time('start_time').notNull(),
    endTime: time('end_time').notNull(),
    isAvailable: boolean('is_available').notNull().default(true),
  },
  (t) => [
    uniqueIndex('uq_technician_availability_weekday').on(t.technicianId, t.weekday),
    check('chk_technician_availability_weekday', sql`${t.weekday} BETWEEN 0 AND 6`),
    check('chk_technician_availability_time', sql`${t.endTime} > ${t.startTime}`),
  ],
);

export const technicianTimeOff = mysqlTable(
  'technician_time_off',
  {
    id: pk(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    technicianId: uuid('technician_id')
      .notNull()
      .references(() => technicians.id, { onDelete: 'cascade' }),
    startAt: ts('start_at').notNull(),
    endAt: ts('end_at').notNull(),
    reason: varchar('reason', { length: 255 }),
    status: varchar('status', { length: 16 }).notNull().default('PENDING'),
    createdAt: createdAt(),
  },
  (t) => [
    index('idx_technician_time_off_tech_start').on(t.technicianId, t.startAt),
    index('idx_technician_time_off_org_status').on(t.organizationId, t.status),
    check(
      'chk_technician_time_off_status',
      sql`${t.status} IN ('PENDING','APPROVED','REJECTED')`,
    ),
  ],
);

export const serviceTerritories = mysqlTable(
  'service_territories',
  {
    id: pk(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    name: varchar('name', { length: 120 }).notNull(),
    region: varchar('region', { length: 120 }),
    centerLat: decimal('center_lat', { precision: 10, scale: 7 }),
    centerLng: decimal('center_lng', { precision: 10, scale: 7 }),
    radiusKm: decimal('radius_km', { precision: 8, scale: 2 }),
    createdAt: createdAt(),
  },
  (t) => [index('idx_service_territories_org_name').on(t.organizationId, t.name)],
);

export const technicianTerritories = mysqlTable(
  'technician_territories',
  {
    technicianId: uuid('technician_id')
      .notNull()
      .references(() => technicians.id, { onDelete: 'cascade' }),
    territoryId: uuid('territory_id')
      .notNull()
      .references(() => serviceTerritories.id, { onDelete: 'cascade' }),
  },
  (t) => [
    primaryKey({ columns: [t.technicianId, t.territoryId], name: 'pk_technician_territories' }),
    index('idx_technician_territories_territory').on(t.territoryId),
  ],
);

export const technicianAssignments = mysqlTable(
  'technician_assignments',
  {
    id: pk(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    workOrderId: uuid('work_order_id')
      .notNull()
      .references((): AnyMySqlColumn => workOrders.id, { onDelete: 'cascade' }),
    technicianId: uuid('technician_id')
      .notNull()
      .references(() => technicians.id, { onDelete: 'restrict' }),
    assignedBy: uuid('assigned_by').references((): AnyMySqlColumn => users.id, {
      onDelete: 'set null',
    }),
    assignedAt: ts('assigned_at').notNull().default(sql`CURRENT_TIMESTAMP(3)`),
    method: varchar('method', { length: 12 }).notNull().default('MANUAL'),
    score: decimal('score', { precision: 5, scale: 2 }),
    reasons: json('reasons'),
    status: varchar('status', { length: 12 }).notNull().default('ACTIVE'),
  },
  (t) => [
    index('idx_technician_assignments_wo').on(t.workOrderId),
    index('idx_technician_assignments_tech').on(t.technicianId),
    index('idx_technician_assignments_org_status').on(t.organizationId, t.status),
    check('chk_technician_assignments_method', sql`${t.method} IN ('MANUAL','AUTO')`),
    check(
      'chk_technician_assignments_status',
      sql`${t.status} IN ('ACTIVE','REPLACED','CANCELLED')`,
    ),
  ],
);
