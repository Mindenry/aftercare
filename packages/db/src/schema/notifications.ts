import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  int,
  json,
  mysqlTable,
  text,
  uniqueIndex,
  varchar,
  type AnyMySqlColumn,
} from 'drizzle-orm/mysql-core';
import { createdAt, pk, ts, uuid } from './_shared.js';
import { organizations, users } from './identity.js';

export const notificationTemplates = mysqlTable(
  'notification_templates',
  {
    id: pk(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    code: varchar('code', { length: 80 }).notNull(),
    channel: varchar('channel', { length: 12 }).notNull(),
    subject: varchar('subject', { length: 200 }),
    body: text('body').notNull(),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('uq_notification_templates_org_code_channel').on(
      t.organizationId,
      t.code,
      t.channel,
    ),
    check(
      'chk_notification_templates_channel',
      sql`${t.channel} IN ('IN_APP','EMAIL','WEBHOOK')`,
    ),
  ],
);

export const notifications = mysqlTable(
  'notifications',
  {
    id: pk(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    userId: uuid('user_id')
      .notNull()
      .references((): AnyMySqlColumn => users.id, { onDelete: 'cascade' }),
    type: varchar('type', { length: 60 }).notNull(),
    title: varchar('title', { length: 200 }).notNull(),
    body: text('body'),
    link: varchar('link', { length: 512 }),
    readAt: ts('read_at'),
    createdAt: createdAt(),
  },
  (t) => [
    index('idx_notifications_user_read').on(t.userId, t.readAt),
    index('idx_notifications_org_created').on(t.organizationId, t.createdAt),
    index('idx_notifications_org_type').on(t.organizationId, t.type),
  ],
);

export const notificationDeliveries = mysqlTable(
  'notification_deliveries',
  {
    id: pk(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    notificationId: uuid('notification_id')
      .notNull()
      .references(() => notifications.id, { onDelete: 'cascade' }),
    channel: varchar('channel', { length: 12 }).notNull(),
    recipient: varchar('recipient', { length: 255 }).notNull(),
    status: varchar('status', { length: 12 }).notNull().default('PENDING'),
    attempts: int('attempts', { unsigned: true }).notNull().default(0),
    lastError: text('last_error'),
    sentAt: ts('sent_at'),
    createdAt: createdAt(),
  },
  (t) => [
    // ADR-0006: one delivery per notification and channel makes replays safe.
    uniqueIndex('uq_notification_deliveries_notification_channel').on(
      t.notificationId,
      t.channel,
    ),
    index('idx_notification_deliveries_org_status').on(t.organizationId, t.status),
    check(
      'chk_notification_deliveries_channel',
      sql`${t.channel} IN ('IN_APP','EMAIL','WEBHOOK')`,
    ),
    check(
      'chk_notification_deliveries_status',
      sql`${t.status} IN ('PENDING','SENT','FAILED')`,
    ),
  ],
);

export const notificationPreferences = mysqlTable(
  'notification_preferences',
  {
    id: pk(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    userId: uuid('user_id')
      .notNull()
      .references((): AnyMySqlColumn => users.id, { onDelete: 'cascade' }),
    channel: varchar('channel', { length: 12 }).notNull(),
    type: varchar('type', { length: 60 }).notNull(),
    enabled: boolean('enabled').notNull().default(true),
  },
  (t) => [
    uniqueIndex('uq_notification_preferences_user_channel_type').on(
      t.userId,
      t.channel,
      t.type,
    ),
    check(
      'chk_notification_preferences_channel',
      sql`${t.channel} IN ('IN_APP','EMAIL','WEBHOOK')`,
    ),
  ],
);

export const webhookEndpoints = mysqlTable(
  'webhook_endpoints',
  {
    id: pk(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    url: varchar('url', { length: 512 }).notNull(),
    secret: varchar('secret', { length: 255 }).notNull(),
    events: json('events').notNull(),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: createdAt(),
  },
  (t) => [index('idx_webhook_endpoints_org_active').on(t.organizationId, t.isActive)],
);

/** Transactional outbox consumed by the worker (ADR-0006). */
export const outboxEvents = mysqlTable(
  'outbox_events',
  {
    id: pk(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    aggregateType: varchar('aggregate_type', { length: 60 }).notNull(),
    aggregateId: varchar('aggregate_id', { length: 36 }).notNull(),
    eventType: varchar('event_type', { length: 80 }).notNull(),
    payload: json('payload').notNull(),
    status: varchar('status', { length: 12 }).notNull().default('PENDING'),
    attempts: int('attempts', { unsigned: true }).notNull().default(0),
    availableAt: ts('available_at').notNull().default(sql`CURRENT_TIMESTAMP(3)`),
    processedAt: ts('processed_at'),
    lastError: text('last_error'),
    createdAt: createdAt(),
  },
  (t) => [
    index('idx_outbox_events_status_available').on(t.status, t.availableAt),
    index('idx_outbox_events_org_event').on(t.organizationId, t.eventType),
    index('idx_outbox_events_aggregate').on(t.aggregateType, t.aggregateId),
    check(
      'chk_outbox_events_status',
      sql`${t.status} IN ('PENDING','PROCESSED','FAILED')`,
    ),
  ],
);
