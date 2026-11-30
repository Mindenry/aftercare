import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  date,
  foreignKey,
  index,
  int,
  mysqlTable,
  text,
  uniqueIndex,
  varchar,
  type AnyMySqlColumn,
} from 'drizzle-orm/mysql-core';
import { createdAt, money, pk, ts, updatedAt, uuid } from './_shared.js';
import { organizations, users } from './identity.js';
import { workOrders } from './service.js';
import { files } from './catalog.js';

export const warehouses = mysqlTable(
  'warehouses',
  {
    id: pk(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    code: varchar('code', { length: 40 }).notNull(),
    name: varchar('name', { length: 160 }).notNull(),
    address: varchar('address', { length: 255 }),
    city: varchar('city', { length: 120 }),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex('uq_warehouses_org_code').on(t.organizationId, t.code),
    index('idx_warehouses_org_active').on(t.organizationId, t.isActive),
  ],
);

export const warehouseLocations = mysqlTable(
  'warehouse_locations',
  {
    id: pk(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    warehouseId: uuid('warehouse_id')
      .notNull()
      .references(() => warehouses.id, { onDelete: 'cascade' }),
    code: varchar('code', { length: 40 }).notNull(),
    name: varchar('name', { length: 120 }).notNull(),
  },
  (t) => [
    uniqueIndex('uq_warehouse_locations_code').on(t.warehouseId, t.code),
    index('idx_warehouse_locations_org').on(t.organizationId),
  ],
);

export const parts = mysqlTable(
  'parts',
  {
    id: pk(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    sku: varchar('sku', { length: 64 }).notNull(),
    name: varchar('name', { length: 200 }).notNull(),
    description: text('description'),
    category: varchar('category', { length: 80 }),
    unit: varchar('unit', { length: 20 }).notNull().default('pcs'),
    unitCost: money('unit_cost').notNull().default('0.00'),
    salePrice: money('sale_price').notNull().default('0.00'),
    reorderPoint: int('reorder_point', { unsigned: true }).notNull().default(0),
    reorderQty: int('reorder_qty', { unsigned: true }).notNull().default(0),
    isActive: boolean('is_active').notNull().default(true),
    imageFileId: uuid('image_file_id').references((): AnyMySqlColumn => files.id, {
      onDelete: 'set null',
    }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex('uq_parts_org_sku').on(t.organizationId, t.sku),
    index('idx_parts_org_category').on(t.organizationId, t.category),
    index('idx_parts_org_active').on(t.organizationId, t.isActive),
  ],
);

export const inventoryBalances = mysqlTable(
  'inventory_balances',
  {
    id: pk(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    warehouseId: uuid('warehouse_id')
      .notNull()
      .references(() => warehouses.id, { onDelete: 'restrict' }),
    partId: uuid('part_id')
      .notNull()
      .references(() => parts.id, { onDelete: 'restrict' }),
    quantityOnHand: int('quantity_on_hand', { unsigned: true }).notNull().default(0),
    quantityReserved: int('quantity_reserved', { unsigned: true }).notNull().default(0),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex('uq_inventory_balances_wh_part').on(t.warehouseId, t.partId),
    index('idx_inventory_balances_org_part').on(t.organizationId, t.partId),
    check(
      'chk_inventory_balances_on_hand',
      sql`${t.quantityOnHand} >= 0`,
    ),
    check(
      'chk_inventory_balances_reserved',
      sql`${t.quantityReserved} >= 0 AND ${t.quantityReserved} <= ${t.quantityOnHand}`,
    ),
  ],
);

/** Append-only stock ledger. The source of truth; balances are a projection. */
export const inventoryMovements = mysqlTable(
  'inventory_movements',
  {
    id: pk(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    warehouseId: uuid('warehouse_id')
      .notNull()
      .references(() => warehouses.id, { onDelete: 'restrict' }),
    partId: uuid('part_id')
      .notNull()
      .references(() => parts.id, { onDelete: 'restrict' }),
    type: varchar('type', { length: 20 }).notNull(),
    quantity: int('quantity').notNull(),
    unitCost: money('unit_cost').notNull().default('0.00'),
    referenceType: varchar('reference_type', { length: 40 }),
    referenceId: varchar('reference_id', { length: 36 }),
    balanceAfter: int('balance_after').notNull(),
    note: varchar('note', { length: 255 }),
    createdBy: uuid('created_by').references((): AnyMySqlColumn => users.id, {
      onDelete: 'set null',
    }),
    createdAt: createdAt(),
  },
  (t) => [
    index('idx_inventory_movements_org_part_created').on(
      t.organizationId,
      t.partId,
      t.createdAt,
    ),
    index('idx_inventory_movements_org_wh_created').on(
      t.organizationId,
      t.warehouseId,
      t.createdAt,
    ),
    index('idx_inventory_movements_reference').on(t.referenceType, t.referenceId),
    check(
      'chk_inventory_movements_type',
      sql`${t.type} IN ('RECEIPT','ISSUE','RESERVE','RELEASE','CONSUME','RETURN','TRANSFER_OUT','TRANSFER_IN','ADJUSTMENT')`,
    ),
  ],
);

export const inventoryReservations = mysqlTable(
  'inventory_reservations',
  {
    id: pk(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    warehouseId: uuid('warehouse_id')
      .notNull()
      .references(() => warehouses.id, { onDelete: 'restrict' }),
    partId: uuid('part_id')
      .notNull()
      .references(() => parts.id, { onDelete: 'restrict' }),
    workOrderId: uuid('work_order_id').references((): AnyMySqlColumn => workOrders.id, {
      onDelete: 'set null',
    }),
    quantity: int('quantity', { unsigned: true }).notNull(),
    status: varchar('status', { length: 12 }).notNull().default('ACTIVE'),
    expiresAt: ts('expires_at'),
    createdBy: uuid('created_by').references((): AnyMySqlColumn => users.id, {
      onDelete: 'set null',
    }),
    createdAt: createdAt(),
    releasedAt: ts('released_at'),
  },
  (t) => [
    index('idx_inventory_reservations_org_status_expires').on(
      t.organizationId,
      t.status,
      t.expiresAt,
    ),
    index('idx_inventory_reservations_wo').on(t.workOrderId),
    index('idx_inventory_reservations_part').on(t.partId),
    check(
      'chk_inventory_reservations_status',
      sql`${t.status} IN ('ACTIVE','RELEASED','CONSUMED','EXPIRED')`,
    ),
    check('chk_inventory_reservations_qty', sql`${t.quantity} > 0`),
  ],
);

export const suppliers = mysqlTable(
  'suppliers',
  {
    id: pk(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    name: varchar('name', { length: 160 }).notNull(),
    code: varchar('code', { length: 40 }).notNull(),
    contactName: varchar('contact_name', { length: 120 }),
    email: varchar('email', { length: 255 }),
    phone: varchar('phone', { length: 40 }),
    address: varchar('address', { length: 255 }),
    status: varchar('status', { length: 16 }).notNull().default('ACTIVE'),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('uq_suppliers_org_code').on(t.organizationId, t.code),
    index('idx_suppliers_org_status').on(t.organizationId, t.status),
    check(
      'chk_suppliers_status',
      sql`${t.status} IN ('ACTIVE','INACTIVE','BLOCKED')`,
    ),
  ],
);

export const purchaseRequests = mysqlTable(
  'purchase_requests',
  {
    id: pk(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    requestNumber: varchar('request_number', { length: 40 }).notNull(),
    supplierId: uuid('supplier_id').references(() => suppliers.id, { onDelete: 'restrict' }),
    warehouseId: uuid('warehouse_id').references(() => warehouses.id, {
      onDelete: 'restrict',
    }),
    status: varchar('status', { length: 16 }).notNull().default('DRAFT'),
    requestedBy: uuid('requested_by').references((): AnyMySqlColumn => users.id, {
      onDelete: 'set null',
    }),
    approvedBy: uuid('approved_by').references((): AnyMySqlColumn => users.id, {
      onDelete: 'set null',
    }),
    totalAmount: money('total_amount').notNull().default('0.00'),
    currency: varchar('currency', { length: 3 }).notNull().default('THB'),
    neededBy: date('needed_by', { mode: 'string' }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex('uq_purchase_requests_org_number').on(t.organizationId, t.requestNumber),
    index('idx_purchase_requests_org_status').on(t.organizationId, t.status),
    index('idx_purchase_requests_org_created').on(t.organizationId, t.createdAt),
    check(
      'chk_purchase_requests_status',
      sql`${t.status} IN ('DRAFT','SUBMITTED','APPROVED','ORDERED','RECEIVED','CANCELLED')`,
    ),
  ],
);

export const purchaseRequestItems = mysqlTable(
  'purchase_request_items',
  {
    id: pk(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    purchaseRequestId: uuid('purchase_request_id').notNull(),
    partId: uuid('part_id')
      .notNull()
      .references(() => parts.id, { onDelete: 'restrict' }),
    quantity: int('quantity', { unsigned: true }).notNull(),
    unitCost: money('unit_cost').notNull().default('0.00'),
  },
  (t) => [
    foreignKey({
      name: 'fk_purchase_request_items_request',
      columns: [t.purchaseRequestId],
      foreignColumns: [purchaseRequests.id],
    })
      .onDelete('cascade')
      .onUpdate('no action'),
    index('idx_purchase_request_items_request').on(t.purchaseRequestId),
    index('idx_purchase_request_items_part').on(t.partId),
    check('chk_purchase_request_items_qty', sql`${t.quantity} > 0`),
  ],
);

/** Lines are recorded as TRANSFER_OUT / TRANSFER_IN movements (ADR-0004). */
export const inventoryTransfers = mysqlTable(
  'inventory_transfers',
  {
    id: pk(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    fromWarehouseId: uuid('from_warehouse_id')
      .notNull()
      .references(() => warehouses.id, { onDelete: 'restrict' }),
    toWarehouseId: uuid('to_warehouse_id')
      .notNull()
      .references(() => warehouses.id, { onDelete: 'restrict' }),
    status: varchar('status', { length: 16 }).notNull().default('DRAFT'),
    createdBy: uuid('created_by').references((): AnyMySqlColumn => users.id, {
      onDelete: 'set null',
    }),
    createdAt: createdAt(),
  },
  (t) => [
    index('idx_inventory_transfers_org_status').on(t.organizationId, t.status),
    index('idx_inventory_transfers_org_created').on(t.organizationId, t.createdAt),
    check(
      'chk_inventory_transfers_status',
      sql`${t.status} IN ('DRAFT','IN_TRANSIT','RECEIVED','CANCELLED')`,
    ),
  ],
);

