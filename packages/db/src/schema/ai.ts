import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  decimal,
  index,
  int,
  json,
  mysqlTable,
  text,
  tinyint,
  varchar,
  type AnyMySqlColumn,
} from 'drizzle-orm/mysql-core';
import { createdAt, pk, ts, uuid } from './_shared.js';
import { organizations, users } from './identity.js';

export const aiProviders = mysqlTable(
  'ai_providers',
  {
    id: pk(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    name: varchar('name', { length: 120 }).notNull(),
    kind: varchar('kind', { length: 24 }).notNull(),
    baseUrl: varchar('base_url', { length: 512 }),
    // Name of the env var that holds the key. Never the secret itself.
    credentialRef: varchar('credential_ref', { length: 120 }),
    isActive: boolean('is_active').notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [
    index('idx_ai_providers_org_active').on(t.organizationId, t.isActive),
    check(
      'chk_ai_providers_kind',
      sql`${t.kind} IN ('OPENAI_COMPATIBLE','ANTHROPIC','OTHER')`,
    ),
  ],
);

export const aiModels = mysqlTable(
  'ai_models',
  {
    id: pk(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    providerId: uuid('provider_id')
      .notNull()
      .references(() => aiProviders.id, { onDelete: 'cascade' }),
    name: varchar('name', { length: 120 }).notNull(),
    maxTokens: int('max_tokens', { unsigned: true }),
    inputCostPer1k: decimal('input_cost_per_1k', { precision: 12, scale: 6 }),
    outputCostPer1k: decimal('output_cost_per_1k', { precision: 12, scale: 6 }),
    isDefault: boolean('is_default').notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [
    index('idx_ai_models_org_provider').on(t.organizationId, t.providerId),
    index('idx_ai_models_provider').on(t.providerId),
  ],
);

export const aiSessions = mysqlTable(
  'ai_sessions',
  {
    id: pk(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    userId: uuid('user_id')
      .notNull()
      .references((): AnyMySqlColumn => users.id, { onDelete: 'cascade' }),
    title: varchar('title', { length: 200 }),
    createdAt: createdAt(),
  },
  (t) => [index('idx_ai_sessions_org_user').on(t.organizationId, t.userId, t.createdAt)],
);

export const aiExecutions = mysqlTable(
  'ai_executions',
  {
    id: pk(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    sessionId: uuid('session_id').references(() => aiSessions.id, { onDelete: 'set null' }),
    userId: uuid('user_id').references((): AnyMySqlColumn => users.id, {
      onDelete: 'set null',
    }),
    modelId: uuid('model_id').references(() => aiModels.id, { onDelete: 'set null' }),
    feature: varchar('feature', { length: 60 }).notNull(),
    inputTokens: int('input_tokens', { unsigned: true }),
    outputTokens: int('output_tokens', { unsigned: true }),
    costUsd: decimal('cost_usd', { precision: 10, scale: 6 }),
    latencyMs: int('latency_ms', { unsigned: true }),
    status: varchar('status', { length: 16 }).notNull().default('SUCCESS'),
    promptExcerpt: text('prompt_excerpt'),
    responseExcerpt: text('response_excerpt'),
    error: text('error'),
    createdAt: createdAt(),
  },
  (t) => [
    index('idx_ai_executions_org_created').on(t.organizationId, t.createdAt),
    index('idx_ai_executions_org_feature').on(t.organizationId, t.feature),
    index('idx_ai_executions_session').on(t.sessionId),
    index('idx_ai_executions_status').on(t.status),
    check(
      'chk_ai_executions_status',
      sql`${t.status} IN ('SUCCESS','ERROR','CANCELLED')`,
    ),
  ],
);

export const aiToolCalls = mysqlTable(
  'ai_tool_calls',
  {
    id: pk(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    executionId: uuid('execution_id')
      .notNull()
      .references(() => aiExecutions.id, { onDelete: 'cascade' }),
    toolName: varchar('tool_name', { length: 120 }).notNull(),
    arguments: json('arguments'),
    resultSummary: text('result_summary'),
    status: varchar('status', { length: 16 }).notNull().default('SUCCESS'),
    createdAt: createdAt(),
  },
  (t) => [
    index('idx_ai_tool_calls_execution').on(t.executionId),
    check('chk_ai_tool_calls_status', sql`${t.status} IN ('SUCCESS','ERROR','DENIED')`),
  ],
);

export const aiEvaluations = mysqlTable(
  'ai_evaluations',
  {
    id: pk(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    executionId: uuid('execution_id')
      .notNull()
      .references(() => aiExecutions.id, { onDelete: 'cascade' }),
    rating: tinyint('rating', { unsigned: true }),
    notes: text('notes'),
    createdBy: uuid('created_by').references((): AnyMySqlColumn => users.id, {
      onDelete: 'set null',
    }),
    createdAt: createdAt(),
  },
  (t) => [
    index('idx_ai_evaluations_execution').on(t.executionId),
    check('chk_ai_evaluations_rating', sql`${t.rating} IS NULL OR ${t.rating} BETWEEN 1 AND 5`),
  ],
);
