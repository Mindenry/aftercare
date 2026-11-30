import { sql } from 'drizzle-orm';
import {
  check,
  index,
  int,
  mediumtext,
  mysqlTable,
  text,
  uniqueIndex,
  varchar,
  type AnyMySqlColumn,
} from 'drizzle-orm/mysql-core';
import { createdAt, pk, ts, updatedAt, uuid } from './_shared.js';
import { organizations, users } from './identity.js';
import { files, productModels } from './catalog.js';

export const knowledgeCategories = mysqlTable(
  'knowledge_categories',
  {
    id: pk(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    parentId: uuid('parent_id').references((): AnyMySqlColumn => knowledgeCategories.id, {
      onDelete: 'restrict',
    }),
    name: varchar('name', { length: 120 }).notNull(),
    slug: varchar('slug', { length: 80 }).notNull(),
    description: text('description'),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('uq_knowledge_categories_org_slug').on(t.organizationId, t.slug),
    index('idx_knowledge_categories_parent').on(t.parentId),
  ],
);

export const knowledgeArticles = mysqlTable(
  'knowledge_articles',
  {
    id: pk(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    categoryId: uuid('category_id').references(() => knowledgeCategories.id, {
      onDelete: 'set null',
    }),
    productModelId: uuid('product_model_id').references(() => productModels.id, {
      onDelete: 'set null',
    }),
    title: varchar('title', { length: 200 }).notNull(),
    slug: varchar('slug', { length: 120 }).notNull(),
    summary: text('summary'),
    bodyMarkdown: mediumtext('body_markdown').notNull(),
    status: varchar('status', { length: 16 }).notNull().default('DRAFT'),
    visibility: varchar('visibility', { length: 12 }).notNull().default('INTERNAL'),
    version: int('version', { unsigned: true }).notNull().default(1),
    authorId: uuid('author_id').references((): AnyMySqlColumn => users.id, {
      onDelete: 'set null',
    }),
    publishedAt: ts('published_at'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex('uq_knowledge_articles_org_slug').on(t.organizationId, t.slug),
    index('idx_knowledge_articles_org_status').on(t.organizationId, t.status),
    index('idx_knowledge_articles_org_visibility').on(t.organizationId, t.visibility),
    index('idx_knowledge_articles_category').on(t.categoryId),
    index('idx_knowledge_articles_model').on(t.productModelId),
    index('idx_knowledge_articles_org_published').on(t.organizationId, t.publishedAt),
    check(
      'chk_knowledge_articles_status',
      sql`${t.status} IN ('DRAFT','PUBLISHED','ARCHIVED')`,
    ),
    check(
      'chk_knowledge_articles_visibility',
      sql`${t.visibility} IN ('INTERNAL','PUBLIC')`,
    ),
  ],
);

export const knowledgeDocuments = mysqlTable(
  'knowledge_documents',
  {
    id: pk(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    articleId: uuid('article_id')
      .notNull()
      .references(() => knowledgeArticles.id, { onDelete: 'cascade' }),
    fileId: uuid('file_id')
      .notNull()
      .references((): AnyMySqlColumn => files.id, { onDelete: 'restrict' }),
    title: varchar('title', { length: 200 }).notNull(),
    kind: varchar('kind', { length: 40 }).notNull().default('ATTACHMENT'),
    createdAt: createdAt(),
  },
  (t) => [
    index('idx_knowledge_documents_article').on(t.articleId),
    index('idx_knowledge_documents_file').on(t.fileId),
  ],
);

export const documentVersions = mysqlTable(
  'document_versions',
  {
    id: pk(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    documentId: uuid('document_id')
      .notNull()
      .references(() => knowledgeDocuments.id, { onDelete: 'cascade' }),
    version: int('version', { unsigned: true }).notNull(),
    fileId: uuid('file_id')
      .notNull()
      .references((): AnyMySqlColumn => files.id, { onDelete: 'restrict' }),
    changelog: text('changelog'),
    createdBy: uuid('created_by').references((): AnyMySqlColumn => users.id, {
      onDelete: 'set null',
    }),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('uq_document_versions_document_version').on(t.documentId, t.version),
    index('idx_document_versions_org_created').on(t.organizationId, t.createdAt),
  ],
);
