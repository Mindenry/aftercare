import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  date,
  foreignKey,
  index,
  int,
  json,
  mysqlTable,
  text,
  uniqueIndex,
  varchar,
} from 'drizzle-orm/mysql-core';
import { createdAt, money, pk, ts, updatedAt, uuid } from './_shared.js';
import { organizations, users } from './identity.js';
import { productRegistrations, products } from './catalog.js';
import { serviceCases } from './service.js';

export const warrantyPolicies = mysqlTable(
  'warranty_policies',
  {
    id: pk(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    name: varchar('name', { length: 160 }).notNull(),
    code: varchar('code', { length: 40 }).notNull(),
    durationMonths: int('duration_months', { unsigned: true }).notNull(),
    startFrom: varchar('start_from', { length: 24 }).notNull().default('PURCHASE_DATE'),
    terms: text('terms'),
    exclusions: json('exclusions'),
    coversParts: boolean('covers_parts').notNull().default(true),
    coversLabor: boolean('covers_labor').notNull().default(true),
    maxClaims: int('max_claims', { unsigned: true }),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex('uq_warranty_policies_org_code').on(t.organizationId, t.code),
    index('idx_warranty_policies_org_active').on(t.organizationId, t.isActive),
    check(
      'chk_warranty_policies_start_from',
      sql`${t.startFrom} IN ('PURCHASE_DATE','MANUFACTURE_DATE','REGISTRATION_DATE')`,
    ),
    check('chk_warranty_policies_duration', sql`${t.durationMonths} > 0`),
  ],
);

export const warrantyRegistrations = mysqlTable(
  'warranty_registrations',
  {
    id: pk(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    productRegistrationId: uuid('product_registration_id').notNull(),
    policyId: uuid('policy_id')
      .notNull()
      .references(() => warrantyPolicies.id, { onDelete: 'restrict' }),
    startDate: date('start_date', { mode: 'string' }).notNull(),
    endDate: date('end_date', { mode: 'string' }).notNull(),
    status: varchar('status', { length: 16 }).notNull().default('ACTIVE'),
    source: varchar('source', { length: 16 }).notNull().default('AUTO'),
    createdAt: createdAt(),
  },
  (t) => [
    foreignKey({
      name: 'fk_warranty_registrations_registration',
      columns: [t.productRegistrationId],
      foreignColumns: [productRegistrations.id],
    })
      .onDelete('restrict')
      .onUpdate('no action'),
    index('idx_warranty_registrations_org_status').on(t.organizationId, t.status),
    index('idx_warranty_registrations_org_end').on(t.organizationId, t.endDate),
    index('idx_warranty_registrations_registration').on(t.productRegistrationId),
    index('idx_warranty_registrations_policy').on(t.policyId),
    check(
      'chk_warranty_registrations_status',
      sql`${t.status} IN ('ACTIVE','EXPIRED','VOID')`,
    ),
    check('chk_warranty_registrations_source', sql`${t.source} IN ('AUTO','MANUAL','EXTENDED')`),
  ],
);

export const serviceContracts = mysqlTable(
  'service_contracts',
  {
    id: pk(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    customerUserId: uuid('customer_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'restrict' }),
    policyId: uuid('policy_id').references(() => warrantyPolicies.id, {
      onDelete: 'restrict',
    }),
    contractNumber: varchar('contract_number', { length: 60 }).notNull(),
    startDate: date('start_date', { mode: 'string' }).notNull(),
    endDate: date('end_date', { mode: 'string' }).notNull(),
    price: money('price').notNull().default('0.00'),
    currency: varchar('currency', { length: 3 }).notNull().default('THB'),
    status: varchar('status', { length: 16 }).notNull().default('ACTIVE'),
    terms: text('terms'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    // Contract-level unique; ORACLE flagged the missing tenant scope as an open point.
    uniqueIndex('uq_service_contracts_number').on(t.contractNumber),
    index('idx_service_contracts_org_customer').on(t.organizationId, t.customerUserId),
    index('idx_service_contracts_org_status').on(t.organizationId, t.status),
    index('idx_service_contracts_org_end').on(t.organizationId, t.endDate),
    check('chk_service_contracts_status', sql`${t.status} IN ('ACTIVE','EXPIRED','CANCELLED')`),
  ],
);

export const warrantyClaims = mysqlTable(
  'warranty_claims',
  {
    id: pk(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    caseId: uuid('case_id')
      .notNull()
      .references(() => serviceCases.id, { onDelete: 'restrict' }),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'restrict' }),
    customerUserId: uuid('customer_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    status: varchar('status', { length: 16 }).notNull().default('PENDING'),
    claimedAt: ts('claimed_at').notNull().default(sql`CURRENT_TIMESTAMP(3)`),
    amountApproved: money('amount_approved').notNull().default('0.00'),
    currency: varchar('currency', { length: 3 }).notNull().default('THB'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('idx_warranty_claims_org_status').on(t.organizationId, t.status),
    index('idx_warranty_claims_case').on(t.caseId),
    index('idx_warranty_claims_org_customer').on(t.organizationId, t.customerUserId),
    index('idx_warranty_claims_org_claimed').on(t.organizationId, t.claimedAt),
    check(
      'chk_warranty_claims_status',
      sql`${t.status} IN ('PENDING','APPROVED','REJECTED','PARTIAL')`,
    ),
  ],
);

/** Immutable warranty decision with the rule trace used to reach it. */
export const warrantyDecisions = mysqlTable(
  'warranty_decisions',
  {
    id: pk(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    claimId: uuid('claim_id')
      .notNull()
      .references(() => warrantyClaims.id, { onDelete: 'restrict' }),
    eligible: boolean('eligible').notNull(),
    ruleTrace: json('rule_trace').notNull(),
    reasons: json('reasons'),
    decidedBy: uuid('decided_by').references(() => users.id, { onDelete: 'set null' }),
    decidedAt: ts('decided_at').notNull().default(sql`CURRENT_TIMESTAMP(3)`),
  },
  (t) => [
    index('idx_warranty_decisions_claim').on(t.claimId),
    index('idx_warranty_decisions_org_decided').on(t.organizationId, t.decidedAt),
  ],
);
