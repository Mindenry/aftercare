import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  json,
  mysqlTable,
  primaryKey,
  text,
  uniqueIndex,
  varchar,
  type AnyMySqlColumn,
} from 'drizzle-orm/mysql-core';
import { createdAt, pk, ts, updatedAt, uuid } from './_shared.js';
import { files } from './catalog.js';

/**
 * Identity domain: organizations, users, roles, sessions, invitations, audit.
 * `organizations.logo_file_id` is a soft reference to `files` (the files table
 * references organizations, so a declared FK would create a cycle).
 */
export const organizations = mysqlTable(
  'organizations',
  {
    id: pk(),
    name: varchar('name', { length: 160 }).notNull(),
    slug: varchar('slug', { length: 80 }).notNull(),
    timezone: varchar('timezone', { length: 64 }).notNull().default('Asia/Bangkok'),
    currency: varchar('currency', { length: 3 }).notNull().default('THB'),
    logoFileId: uuid('logo_file_id').references((): AnyMySqlColumn => files.id, {
      onDelete: 'set null',
    }),
    status: varchar('status', { length: 16 }).notNull().default('ACTIVE'),
    settings: json('settings'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex('uq_organizations_slug').on(t.slug),
    index('idx_organizations_status').on(t.status),
    check('chk_organizations_status', sql`${t.status} IN ('ACTIVE','SUSPENDED')`),
  ],
);

export const departments = mysqlTable(
  'departments',
  {
    id: pk(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    name: varchar('name', { length: 120 }).notNull(),
    code: varchar('code', { length: 40 }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('uq_departments_org_code').on(t.organizationId, t.code),
    index('idx_departments_org_name').on(t.organizationId, t.name),
  ],
);

export const users = mysqlTable(
  'users',
  {
    id: pk(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    email: varchar('email', { length: 255 }).notNull(),
    passwordHash: varchar('password_hash', { length: 255 }).notNull(),
    firstName: varchar('first_name', { length: 80 }).notNull(),
    lastName: varchar('last_name', { length: 80 }).notNull(),
    phone: varchar('phone', { length: 40 }),
    status: varchar('status', { length: 16 }).notNull().default('ACTIVE'),
    isPlatformAdmin: boolean('is_platform_admin').notNull().default(false),
    timezone: varchar('timezone', { length: 64 }).notNull().default('Asia/Bangkok'),
    lastLoginAt: ts('last_login_at'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex('uq_users_org_email').on(t.organizationId, t.email),
    index('idx_users_org_status').on(t.organizationId, t.status),
    index('idx_users_org_created').on(t.organizationId, t.createdAt),
    check('chk_users_status', sql`${t.status} IN ('ACTIVE','INVITED','SUSPENDED')`),
  ],
);

/**
 * Roles are either system roles (`organization_id` NULL, shared by every tenant)
 * or tenant-defined. MySQL cannot express "unique key only where organization_id
 * IS NULL", so `(organization_id, key)` is the index and the system-row uniqueness
 * is enforced by the seed and the identity service.
 */
export const roles = mysqlTable(
  'roles',
  {
    id: pk(),
    organizationId: uuid('organization_id').references(() => organizations.id, {
      onDelete: 'restrict',
    }),
    key: varchar('key', { length: 40 }).notNull(),
    name: varchar('name', { length: 120 }).notNull(),
    description: text('description'),
    isSystem: boolean('is_system').notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [
    index('idx_roles_org_key').on(t.organizationId, t.key),
    index('idx_roles_is_system').on(t.isSystem),
  ],
);

export const permissions = mysqlTable(
  'permissions',
  {
    id: pk(),
    key: varchar('key', { length: 80 }).notNull(),
    resource: varchar('resource', { length: 40 }).notNull(),
    action: varchar('action', { length: 40 }).notNull(),
    description: text('description'),
  },
  (t) => [
    uniqueIndex('uq_permissions_key').on(t.key),
    index('idx_permissions_resource').on(t.resource),
  ],
);

export const rolePermissions = mysqlTable(
  'role_permissions',
  {
    roleId: uuid('role_id')
      .notNull()
      .references(() => roles.id, { onDelete: 'cascade' }),
    permissionId: uuid('permission_id')
      .notNull()
      .references(() => permissions.id, { onDelete: 'cascade' }),
  },
  (t) => [
    primaryKey({ columns: [t.roleId, t.permissionId], name: 'pk_role_permissions' }),
    index('idx_role_permissions_permission').on(t.permissionId),
  ],
);

export const userRoles = mysqlTable(
  'user_roles',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    roleId: uuid('role_id')
      .notNull()
      .references(() => roles.id, { onDelete: 'cascade' }),
    assignedBy: uuid('assigned_by').references(() => users.id, { onDelete: 'set null' }),
    assignedAt: ts('assigned_at').notNull().default(sql`CURRENT_TIMESTAMP(3)`),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.roleId], name: 'pk_user_roles' }),
    index('idx_user_roles_role').on(t.roleId),
  ],
);

export const sessions = mysqlTable(
  'sessions',
  {
    id: pk(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: varchar('token_hash', { length: 64 }).notNull(),
    ip: varchar('ip', { length: 45 }),
    userAgent: varchar('user_agent', { length: 512 }),
    expiresAt: ts('expires_at').notNull(),
    revokedAt: ts('revoked_at'),
    createdAt: createdAt(),
    lastSeenAt: ts('last_seen_at'),
  },
  (t) => [
    uniqueIndex('uq_sessions_token_hash').on(t.tokenHash),
    index('idx_sessions_user').on(t.userId),
    index('idx_sessions_expires').on(t.expiresAt),
  ],
);

export const invitations = mysqlTable(
  'invitations',
  {
    id: pk(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    email: varchar('email', { length: 255 }).notNull(),
    roleId: uuid('role_id')
      .notNull()
      .references(() => roles.id, { onDelete: 'restrict' }),
    tokenHash: varchar('token_hash', { length: 64 }).notNull(),
    invitedBy: uuid('invited_by').references(() => users.id, { onDelete: 'set null' }),
    expiresAt: ts('expires_at').notNull(),
    acceptedAt: ts('accepted_at'),
    status: varchar('status', { length: 16 }).notNull().default('PENDING'),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('uq_invitations_token_hash').on(t.tokenHash),
    index('idx_invitations_org_email').on(t.organizationId, t.email),
    index('idx_invitations_org_status').on(t.organizationId, t.status),
    check('chk_invitations_status', sql`${t.status} IN ('PENDING','ACCEPTED','EXPIRED','REVOKED')`),
  ],
);

export const passwordResetTokens = mysqlTable(
  'password_reset_tokens',
  {
    id: pk(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: varchar('token_hash', { length: 64 }).notNull(),
    expiresAt: ts('expires_at').notNull(),
    usedAt: ts('used_at'),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('uq_password_reset_tokens_hash').on(t.tokenHash),
    index('idx_password_reset_tokens_user').on(t.userId),
  ],
);

/**
 * Append-only. Nullable organization/actor because pre-authentication events
 * (failed login, password reset request) have no resolved tenant or user.
 */
export const auditLogs = mysqlTable(
  'audit_logs',
  {
    id: pk(),
    organizationId: uuid('organization_id').references(() => organizations.id, {
      onDelete: 'restrict',
    }),
    actorUserId: uuid('actor_user_id').references(() => users.id, { onDelete: 'set null' }),
    action: varchar('action', { length: 80 }).notNull(),
    entityType: varchar('entity_type', { length: 60 }),
    entityId: varchar('entity_id', { length: 36 }),
    before: json('before'),
    after: json('after'),
    requestId: varchar('request_id', { length: 64 }),
    ip: varchar('ip', { length: 45 }),
    userAgent: varchar('user_agent', { length: 512 }),
    createdAt: createdAt(),
  },
  (t) => [
    index('idx_audit_logs_org_created').on(t.organizationId, t.createdAt),
    index('idx_audit_logs_org_entity').on(t.organizationId, t.entityType, t.entityId),
    index('idx_audit_logs_actor').on(t.actorUserId),
    index('idx_audit_logs_action').on(t.action),
  ],
);
