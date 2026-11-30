import { sql } from 'drizzle-orm';
import {
  bigint,
  check,
  date,
  index,
  json,
  mysqlTable,
  text,
  uniqueIndex,
  varchar,
  type AnyMySqlColumn,
} from 'drizzle-orm/mysql-core';
import { createdAt, money, pk, ts, uuid } from './_shared.js';
import { organizations, users } from './identity.js';

export const brands = mysqlTable(
  'brands',
  {
    id: pk(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    name: varchar('name', { length: 120 }).notNull(),
    slug: varchar('slug', { length: 80 }).notNull(),
    logoFileId: uuid('logo_file_id').references((): AnyMySqlColumn => files.id, {
      onDelete: 'set null',
    }),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex('uq_brands_org_slug').on(t.organizationId, t.slug)],
);

export const productCategories = mysqlTable(
  'product_categories',
  {
    id: pk(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    parentId: uuid('parent_id').references((): AnyMySqlColumn => productCategories.id, {
      onDelete: 'restrict',
    }),
    name: varchar('name', { length: 120 }).notNull(),
    slug: varchar('slug', { length: 80 }).notNull(),
    description: text('description'),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('uq_product_categories_org_slug').on(t.organizationId, t.slug),
    index('idx_product_categories_parent').on(t.parentId),
  ],
);

export const productModels = mysqlTable(
  'product_models',
  {
    id: pk(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    brandId: uuid('brand_id')
      .notNull()
      .references(() => brands.id, { onDelete: 'restrict' }),
    categoryId: uuid('category_id').references(() => productCategories.id, {
      onDelete: 'restrict',
    }),
    name: varchar('name', { length: 160 }).notNull(),
    modelCode: varchar('model_code', { length: 60 }).notNull(),
    description: text('description'),
    specs: json('specs'),
    imageFileId: uuid('image_file_id').references((): AnyMySqlColumn => files.id, {
      onDelete: 'set null',
    }),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('uq_product_models_org_code').on(t.organizationId, t.modelCode),
    index('idx_product_models_org_brand').on(t.organizationId, t.brandId),
    index('idx_product_models_category').on(t.categoryId),
  ],
);

export const products = mysqlTable(
  'products',
  {
    id: pk(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    productModelId: uuid('product_model_id')
      .notNull()
      .references(() => productModels.id, { onDelete: 'restrict' }),
    sku: varchar('sku', { length: 64 }).notNull(),
    serialNumber: varchar('serial_number', { length: 120 }).notNull(),
    status: varchar('status', { length: 16 }).notNull().default('IN_STOCK'),
    manufacturedAt: ts('manufactured_at'),
    attributes: json('attributes'),
    qrToken: varchar('qr_token', { length: 64 }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('uq_products_org_serial').on(t.organizationId, t.serialNumber),
    uniqueIndex('uq_products_qr_token').on(t.qrToken),
    index('idx_products_org_status').on(t.organizationId, t.status),
    index('idx_products_org_model').on(t.organizationId, t.productModelId),
    index('idx_products_org_created').on(t.organizationId, t.createdAt),
    check(
      'chk_products_status',
      sql`${t.status} IN ('IN_STOCK','SOLD','RETURNED','SCRAPPED')`,
    ),
  ],
);

export const productDocuments = mysqlTable(
  'product_documents',
  {
    id: pk(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    productModelId: uuid('product_model_id')
      .notNull()
      .references(() => productModels.id, { onDelete: 'restrict' }),
    fileId: uuid('file_id')
      .notNull()
      .references((): AnyMySqlColumn => files.id, { onDelete: 'restrict' }),
    title: varchar('title', { length: 200 }).notNull(),
    kind: varchar('kind', { length: 20 }).notNull(),
    // The contract leaves visibility open; INTERNAL/PUBLIC is the API representation.
    visibility: varchar('visibility', { length: 16 }).notNull().default('INTERNAL'),
    createdAt: createdAt(),
  },
  (t) => [
    index('idx_product_documents_model').on(t.productModelId),
    check('chk_product_documents_kind', sql`${t.kind} IN ('MANUAL','SPEC','DATASHEET')`),
    check('chk_product_documents_visibility', sql`${t.visibility} IN ('INTERNAL','PUBLIC')`),
  ],
);

export const files = mysqlTable(
  'files',
  {
    id: pk(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    storageKey: varchar('storage_key', { length: 512 }).notNull(),
    bucket: varchar('bucket', { length: 120 }).notNull(),
    originalName: varchar('original_name', { length: 255 }).notNull(),
    mimeType: varchar('mime_type', { length: 120 }).notNull(),
    sizeBytes: bigint('size_bytes', { mode: 'number', unsigned: true }).notNull(),
    checksum: varchar('checksum', { length: 64 }),
    uploadedBy: uuid('uploaded_by').references((): AnyMySqlColumn => users.id, {
      onDelete: 'set null',
    }),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('uq_files_bucket_key').on(t.bucket, t.storageKey),
    index('idx_files_org_created').on(t.organizationId, t.createdAt),
  ],
);

/**
 * Product ownership. A transfer writes a new row and marks the previous one
 * TRANSFERRED, so a product may have history (no unique on product_id).
 */
export const productRegistrations = mysqlTable(
  'product_registrations',
  {
    id: pk(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'restrict' }),
    customerUserId: uuid('customer_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    purchaseDate: date('purchase_date', { mode: 'string' }).notNull(),
    dealerName: varchar('dealer_name', { length: 160 }),
    invoiceNumber: varchar('invoice_number', { length: 80 }),
    status: varchar('status', { length: 16 }).notNull().default('PENDING'),
    registeredAt: ts('registered_at').notNull().default(sql`CURRENT_TIMESTAMP(3)`),
    warrantyStartDate: date('warranty_start_date', { mode: 'string' }),
    warrantyEndDate: date('warranty_end_date', { mode: 'string' }),
    transferredFromUserId: uuid('transferred_from_user_id').references(
      (): AnyMySqlColumn => users.id,
      { onDelete: 'set null' },
    ),
    createdAt: createdAt(),
  },
  (t) => [
    index('idx_product_registrations_org_customer').on(t.organizationId, t.customerUserId),
    index('idx_product_registrations_org_status').on(t.organizationId, t.status),
    index('idx_product_registrations_product').on(t.productId),
    index('idx_product_registrations_end').on(t.organizationId, t.warrantyEndDate),
    check(
      'chk_product_registrations_status',
      sql`${t.status} IN ('PENDING','ACTIVE','REJECTED','TRANSFERRED')`,
    ),
  ],
);
