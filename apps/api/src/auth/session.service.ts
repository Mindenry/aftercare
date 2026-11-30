import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { and, eq, gt, inArray, isNull, sql } from 'drizzle-orm';
import {
  organizations,
  permissions as permissionsTable,
  rolePermissions,
  roles,
  sessions,
  userRoles,
  users,
  type Database,
} from '@aftercare/db';
import {
  ALL_PERMISSIONS,
  ROLE_PERMISSIONS,
  type Permission,
  type Role,
  type SessionUser,
} from '@aftercare/shared';
import { DB } from '../common/platform/tokens';
import { newId } from '../common/ids';

export const SESSION_COOKIE = 'aftercare_session';
export const CSRF_COOKIE = 'aftercare_csrf';
export const CSRF_HEADER = 'x-csrf-token';

export interface AuthenticatedSession {
  sessionId: string;
  user: SessionUser;
}

interface UserRow {
  id: string;
  organizationId: string;
  email: string;
  firstName: string;
  lastName: string;
  status: string;
  isPlatformAdmin: boolean;
  timezone: string;
}

@Injectable()
export class SessionService {
  private readonly logger = new Logger(SessionService.name);

  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly config: ConfigService,
  ) {}

  static newToken(): string {
    return randomBytes(32).toString('hex');
  }

  /** SESSION_SECRET peppers the stored session hash. */
  private hashToken(token: string): string {
    return createHmac('sha256', this.config.get<string>('SESSION_SECRET') ?? '')
      .update(token)
      .digest('hex');
  }

  /** CSRF_SECRET derives the double-submit token instead of a bare random. */
  issueCsrfToken(): string {
    return createHmac('sha256', this.config.get<string>('CSRF_SECRET') ?? '')
      .update(randomBytes(32))
      .digest('hex');
  }

  get ttlHours(): number {
    return this.config.get<number>('SESSION_TTL_HOURS') ?? 168;
  }

  async createSession(
    userId: string,
    ip?: string | null,
    userAgent?: string | null,
  ): Promise<{ sessionId: string; token: string; csrfToken: string; expiresAt: Date }> {
    const token = SessionService.newToken();
    const csrfToken = this.issueCsrfToken();
    const expiresAt = new Date(Date.now() + this.ttlHours * 3600 * 1000);
    const sessionId = newId();

    await this.db.insert(sessions).values({
      id: sessionId,
      userId,
      tokenHash: this.hashToken(token),
      ip: ip ?? null,
      userAgent: userAgent?.slice(0, 512) ?? null,
      expiresAt,
      lastSeenAt: new Date(),
    });

    return { sessionId, token, csrfToken, expiresAt };
  }

  /**
   * Resolves a raw cookie token to a SessionUser. Cross-tenant access is not a
   * concern here: the session already belongs to one user in one organization.
   */
  async authenticate(
    token: string,
    ip?: string | null,
    userAgent?: string | null,
  ): Promise<AuthenticatedSession | null> {
    const tokenHash = this.hashToken(token);
    const [row] = await this.db
      .select({
        sessionId: sessions.id,
        expiresAt: sessions.expiresAt,
        revokedAt: sessions.revokedAt,
        lastSeenAt: sessions.lastSeenAt,
        userId: users.id,
        organizationId: users.organizationId,
        email: users.email,
        firstName: users.firstName,
        lastName: users.lastName,
        status: users.status,
        isPlatformAdmin: users.isPlatformAdmin,
        timezone: users.timezone,
        organizationName: organizations.name,
        organizationStatus: organizations.status,
      })
      .from(sessions)
      .innerJoin(users, eq(sessions.userId, users.id))
      .innerJoin(organizations, eq(users.organizationId, organizations.id))
      .where(eq(sessions.tokenHash, tokenHash))
      .limit(1);

    if (!row) return null;
    if (row.revokedAt) return null;
    if (row.expiresAt.getTime() <= Date.now()) return null;
    if (row.status !== 'ACTIVE') return null;
    if (row.organizationStatus !== 'ACTIVE') return null;

    const user: SessionUser = await this.buildSessionUser({ ...row, id: row.userId });
    await this.touch(row.sessionId, row.lastSeenAt, ip, userAgent);

    return { sessionId: row.sessionId, user };
  }

  async buildSessionUser(row: UserRow & { organizationName: string }): Promise<SessionUser> {
    const roleRows = await this.db
      .select({
        roleId: roles.id,
        key: roles.key,
        isSystem: roles.isSystem,
        organizationId: roles.organizationId,
      })
      .from(userRoles)
      .innerJoin(roles, eq(userRoles.roleId, roles.id))
      .where(eq(userRoles.userId, row.id));

    const roleKeys = roleRows.map((entry) => entry.key);
    const permissionKeys = new Set<string>();

    // B-01: only the seeded system roles (is_system and no organisation) map to
    // the baseline grants. An organisation role named ORG_OWNER must not
    // inherit ORG_OWNER permissions; it only gets rows from role_permissions.
    for (const entry of roleRows) {
      if (!entry.isSystem || entry.organizationId !== null) continue;
      if (entry.key === 'PLATFORM_ADMIN' && !row.isPlatformAdmin) continue;
      const granted = ROLE_PERMISSIONS[entry.key as Role];
      if (granted) for (const permission of granted) permissionKeys.add(permission);
    }

    if (roleRows.length > 0) {
      const dbPermissions = await this.db
        .select({ key: permissionsTable.key })
        .from(rolePermissions)
        .innerJoin(permissionsTable, eq(rolePermissions.permissionId, permissionsTable.id))
        .where(
          inArray(
            rolePermissions.roleId,
            roleRows.map((entry) => entry.roleId),
          ),
        );
      for (const entry of dbPermissions) permissionKeys.add(entry.key);
    }

    const resolvedPermissions = row.isPlatformAdmin
      ? (ALL_PERMISSIONS as Permission[])
      : (Array.from(permissionKeys) as Permission[]);

    return {
      id: row.id,
      email: row.email,
      firstName: row.firstName,
      lastName: row.lastName,
      organizationId: row.organizationId,
      organizationName: row.organizationName,
      roles: roleKeys,
      permissions: resolvedPermissions,
      isPlatformAdmin: row.isPlatformAdmin,
      timezone: row.timezone,
    };
  }

  async touch(
    sessionId: string,
    lastSeenAt: Date | null,
    ip?: string | null,
    userAgent?: string | null,
  ): Promise<void> {
    const fiveMinutes = 5 * 60 * 1000;
    const now = Date.now();
    if (lastSeenAt && now - lastSeenAt.getTime() < fiveMinutes) return;

    try {
      await this.db
        .update(sessions)
        .set({
          lastSeenAt: new Date(now),
          expiresAt: new Date(now + this.ttlHours * 3600 * 1000),
          ...(ip ? { ip } : {}),
          ...(userAgent ? { userAgent: userAgent.slice(0, 512) } : {}),
        })
        .where(eq(sessions.id, sessionId));
    } catch (error) {
      // A failed touch must never break an authenticated read.
      this.logger.warn(
        `Session touch failed: ${error instanceof Error ? error.message : 'unknown error'}`,
      );
    }
  }

  async revoke(sessionId: string): Promise<void> {
    await this.db
      .update(sessions)
      .set({ revokedAt: new Date() })
      .where(and(eq(sessions.id, sessionId), isNull(sessions.revokedAt)));
  }

  async revokeAllForUser(userId: string, exceptSessionId?: string): Promise<void> {
    const condition = exceptSessionId
      ? and(eq(sessions.userId, userId), isNull(sessions.revokedAt), sql`${sessions.id} <> ${exceptSessionId}`)
      : and(eq(sessions.userId, userId), isNull(sessions.revokedAt));
    await this.db.update(sessions).set({ revokedAt: new Date() }).where(condition);
  }

  async listForUser(userId: string, currentSessionId: string) {
    const rows = await this.db
      .select({
        id: sessions.id,
        ip: sessions.ip,
        userAgent: sessions.userAgent,
        createdAt: sessions.createdAt,
        lastSeenAt: sessions.lastSeenAt,
        expiresAt: sessions.expiresAt,
      })
      .from(sessions)
      .where(and(eq(sessions.userId, userId), isNull(sessions.revokedAt), gt(sessions.expiresAt, new Date())))
      .orderBy(sql`${sessions.createdAt} DESC`);

    return rows.map((row) => ({ ...row, current: row.id === currentSessionId }));
  }

  async findOwnedSession(userId: string, sessionId: string): Promise<boolean> {
    const [row] = await this.db
      .select({ id: sessions.id })
      .from(sessions)
      .where(and(eq(sessions.id, sessionId), eq(sessions.userId, userId)))
      .limit(1);
    return Boolean(row);
  }

  static safeEqual(a: string, b: string): boolean {
    const left = Buffer.from(a);
    const right = Buffer.from(b);
    if (left.length !== right.length) return false;
    return timingSafeEqual(left, right);
  }

  async findUserByEmail(email: string, organizationSlug?: string) {
    if (organizationSlug) {
      const [row] = await this.db
        .select({
          userId: users.id,
          organizationId: users.organizationId,
          passwordHash: users.passwordHash,
          status: users.status,
          orgStatus: organizations.status,
        })
        .from(users)
        .innerJoin(organizations, eq(users.organizationId, organizations.id))
        .where(and(eq(users.email, email), eq(organizations.slug, organizationSlug)))
        .limit(1);
      return row ? [row] : [];
    }

    return this.db
      .select({
        userId: users.id,
        organizationId: users.organizationId,
        passwordHash: users.passwordHash,
        status: users.status,
        orgStatus: organizations.status,
      })
      .from(users)
      .innerJoin(organizations, eq(users.organizationId, organizations.id))
      .where(eq(users.email, email));
  }
}
