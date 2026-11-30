import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import {
  invitations,
  organizations,
  passwordResetTokens,
  roles,
  userRoles,
  users,
  verifyPassword,
  hashPassword,
  type Database,
} from '@aftercare/db';
import type { SessionUser } from '@aftercare/shared';
import { ApiException } from '../common/api-error';
import { DB } from '../common/platform/tokens';
import { newId } from '../common/ids';
import { markAudited } from '../common/async-context';
import { AuditService } from '../audit/audit.service';
import { IdentityCatalogService } from '../identity/identity-catalog.service';
import { SessionService } from './session.service';
import type {
  AcceptInvitationDto,
  ChangePasswordDto,
  ForgotPasswordDto,
  LoginDto,
  RegisterDto,
  ResetPasswordDto,
} from './dto/auth.dto';

const COMMON_PASSWORDS = new Set([
  'password1234',
  '123456789012',
  'qwertyuiop12',
  'letmein12345',
  'aftercare2026',
]);

interface IssuedSession {
  user: SessionUser;
  token: string;
  csrfToken: string;
  expiresAt: Date;
}

@Injectable()
export class AuthService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly sessions: SessionService,
    private readonly catalog: IdentityCatalogService,
    private readonly audit: AuditService,
    private readonly config: ConfigService,
  ) {}

  private get secureCookies(): boolean {
    const nodeEnv = this.config.get<string>('NODE_ENV');
    return this.config.get<boolean>('COOKIE_SECURE') === true || nodeEnv === 'production';
  }

  get cookieSecurity(): boolean {
    return this.secureCookies;
  }

  private assertPasswordPolicy(password: string): void {
    if (password.length < 12 || password.length > 128) {
      throw new ApiException('VALIDATION_FAILED', 400, 'Password must be 12 to 128 characters', {
        field: 'password',
      });
    }
    if (COMMON_PASSWORDS.has(password.toLowerCase())) {
      throw new ApiException('VALIDATION_FAILED', 400, 'Password is too common', {
        field: 'password',
      });
    }
  }

  private slugify(name: string): string {
    return (
      name
        .toLowerCase()
        .normalize('NFKD')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 64) || 'organization'
    );
  }

  async register(dto: RegisterDto, ip?: string, userAgent?: string): Promise<IssuedSession> {
    this.assertPasswordPolicy(dto.password);
    const email = dto.email.trim().toLowerCase();

    const slug = dto.organizationSlug ?? (await this.uniqueSlug(this.slugify(dto.organizationName)));
    const ownerRoleId = await this.catalog.systemRoleId('ORG_OWNER');
    const organizationId = newId();
    const userId = newId();
    const passwordHash = hashPassword(dto.password);

    try {
      await this.db.transaction(async (tx) => {
        await tx.insert(organizations).values({
          id: organizationId,
          name: dto.organizationName.trim(),
          slug,
          timezone: dto.timezone ?? 'Asia/Bangkok',
          currency: dto.currency ?? 'THB',
          status: 'ACTIVE',
        });
        await tx.insert(users).values({
          id: userId,
          organizationId,
          email,
          passwordHash,
          firstName: dto.firstName.trim(),
          lastName: dto.lastName.trim(),
          status: 'ACTIVE',
          timezone: dto.timezone ?? 'Asia/Bangkok',
        });
        await tx.insert(userRoles).values({
          userId,
          roleId: ownerRoleId,
          assignedBy: userId,
        });
        await this.audit.record(
          {
            action: 'auth.registered',
            organizationId,
            actorUserId: userId,
            entityType: 'organization',
            entityId: organizationId,
            after: { name: dto.organizationName, slug, email },
            ip: ip ?? null,
            userAgent: userAgent ?? null,
          },
          tx as unknown as Pick<Database, 'insert'>,
        );
      });
    } catch (error) {
      if (isDuplicate(error)) {
        throw new ApiException('CONFLICT', 409, 'Organization slug is already in use', {
          field: 'organizationSlug',
        });
      }
      throw error;
    }

    markAudited();
    const user = await this.loadSessionUser(userId);
    const session = await this.sessions.createSession(userId, ip, userAgent);
    return { user, ...session };
  }

  private async uniqueSlug(base: string): Promise<string> {
    let candidate = base;
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const [existing] = await this.db
        .select({ id: organizations.id })
        .from(organizations)
        .where(eq(organizations.slug, candidate))
        .limit(1);
      if (!existing) return candidate;
      candidate = `${base}-${Math.random().toString(36).slice(2, 6)}`;
    }
    throw new ApiException('CONFLICT', 409, 'Could not allocate an organization slug');
  }

  async login(dto: LoginDto, ip?: string, userAgent?: string): Promise<IssuedSession> {
    const email = dto.email.trim().toLowerCase();
    const matches = await this.sessions.findUserByEmail(email, dto.organizationSlug);

    if (matches.length === 0) {
      await this.audit.record({
        action: 'auth.login_failed',
        entityType: 'user',
        entityId: null,
        after: { email, reason: 'unknown_email' },
        ip: ip ?? null,
        userAgent: userAgent ?? null,
      });
      throw new ApiException('INVALID_CREDENTIALS', 401, 'Email or password is incorrect');
    }

    if (matches.length > 1) {
      throw new ApiException(
        'VALIDATION_FAILED',
        400,
        'organizationSlug is required for this email',
        { field: 'organizationSlug' },
      );
    }

    const match = matches[0]!;
    if (match.orgStatus !== 'ACTIVE') {
      throw new ApiException('FORBIDDEN', 403, 'Organization is suspended');
    }
    if (match.status !== 'ACTIVE' || !verifyPassword(dto.password, match.passwordHash)) {
      await this.audit.record({
        action: 'auth.login_failed',
        organizationId: match.organizationId,
        actorUserId: match.userId,
        entityType: 'user',
        entityId: match.userId,
        after: { email, reason: 'bad_password_or_inactive' },
        ip: ip ?? null,
        userAgent: userAgent ?? null,
      });
      throw new ApiException('INVALID_CREDENTIALS', 401, 'Email or password is incorrect');
    }

    const user = await this.loadSessionUser(match.userId);
    const session = await this.sessions.createSession(match.userId, ip, userAgent);

    await this.db.update(users).set({ lastLoginAt: new Date() }).where(eq(users.id, match.userId));
    await this.audit.record({
      action: 'auth.login',
      organizationId: match.organizationId,
      actorUserId: match.userId,
      entityType: 'session',
      entityId: session.sessionId,
      ip: ip ?? null,
      userAgent: userAgent ?? null,
    });
    markAudited();

    return { user, ...session };
  }

  async logout(sessionId: string, userId: string, organizationId: string): Promise<void> {
    await this.sessions.revoke(sessionId);
    await this.audit.record({
      action: 'auth.logout',
      organizationId,
      actorUserId: userId,
      entityType: 'session',
      entityId: sessionId,
    });
    markAudited();
  }

  async me(userId: string): Promise<SessionUser> {
    return this.loadSessionUser(userId);
  }

  async forgotPassword(dto: ForgotPasswordDto): Promise<void> {
    const email = dto.email.trim().toLowerCase();
    const matches = await this.sessions.findUserByEmail(email, dto.organizationSlug);
    const match = matches.length === 1 ? matches[0] : undefined;

    if (match && match.status === 'ACTIVE') {
      const token = SessionService.newToken();
      const tokenHash = createHash('sha256').update(token).digest('hex');
      await this.db.insert(passwordResetTokens).values({
        id: newId(),
        userId: match.userId,
        tokenHash,
        expiresAt: new Date(Date.now() + 30 * 60 * 1000),
      });
      await this.audit.record({
        action: 'auth.password_reset_requested',
        organizationId: match.organizationId,
        actorUserId: match.userId,
        entityType: 'user',
        entityId: match.userId,
      });
      // No mail adapter is wired in phase 1; the token is never logged.
    }

    // Always the same response to avoid account enumeration.
  }

  async resetPassword(dto: ResetPasswordDto): Promise<void> {
    this.assertPasswordPolicy(dto.password);
    const tokenHash = createHash('sha256').update(dto.token).digest('hex');
    const [row] = await this.db
      .select({
        id: passwordResetTokens.id,
        userId: passwordResetTokens.userId,
        expiresAt: passwordResetTokens.expiresAt,
        usedAt: passwordResetTokens.usedAt,
        organizationId: users.organizationId,
      })
      .from(passwordResetTokens)
      .innerJoin(users, eq(passwordResetTokens.userId, users.id))
      .where(eq(passwordResetTokens.tokenHash, tokenHash))
      .limit(1);

    if (!row || row.usedAt || row.expiresAt.getTime() <= Date.now()) {
      throw new ApiException('VALIDATION_FAILED', 400, 'Reset token is invalid or expired', {
        field: 'token',
      });
    }

    const passwordHash = hashPassword(dto.password);
    await this.db.transaction(async (tx) => {
      await tx
        .update(users)
        .set({ passwordHash, updatedAt: new Date() })
        .where(eq(users.id, row.userId));
      await tx
        .update(passwordResetTokens)
        .set({ usedAt: new Date() })
        .where(eq(passwordResetTokens.id, row.id));
    });

    await this.sessions.revokeAllForUser(row.userId);
    await this.audit.record({
      action: 'auth.password_reset',
      organizationId: row.organizationId,
      actorUserId: row.userId,
      entityType: 'user',
      entityId: row.userId,
    });
    markAudited();
  }

  async changePassword(
    userId: string,
    sessionId: string,
    organizationId: string,
    dto: ChangePasswordDto,
  ): Promise<void> {
    this.assertPasswordPolicy(dto.newPassword);
    const [row] = await this.db
      .select({ passwordHash: users.passwordHash })
      .from(users)
      .where(and(eq(users.id, userId), eq(users.organizationId, organizationId)))
      .limit(1);

    if (!row || !verifyPassword(dto.currentPassword, row.passwordHash)) {
      throw new ApiException('INVALID_CREDENTIALS', 401, 'Current password is incorrect');
    }

    await this.db
      .update(users)
      .set({ passwordHash: hashPassword(dto.newPassword), updatedAt: new Date() })
      .where(eq(users.id, userId));
    await this.sessions.revokeAllForUser(userId, sessionId);

    await this.audit.record({
      action: 'auth.password_changed',
      organizationId,
      actorUserId: userId,
      entityType: 'user',
      entityId: userId,
    });
    markAudited();
  }

  async acceptInvitation(
    dto: AcceptInvitationDto,
    ip?: string,
    userAgent?: string,
  ): Promise<IssuedSession> {
    this.assertPasswordPolicy(dto.password);
    const tokenHash = createHash('sha256').update(dto.token).digest('hex');
    const [invitation] = await this.db
      .select()
      .from(invitations)
      .where(eq(invitations.tokenHash, tokenHash))
      .limit(1);

    if (
      !invitation ||
      invitation.status !== 'PENDING' ||
      invitation.acceptedAt ||
      invitation.expiresAt.getTime() <= Date.now()
    ) {
      throw new ApiException('VALIDATION_FAILED', 400, 'Invitation is invalid or expired', {
        field: 'token',
      });
    }

    const existing = await this.findUserByEmail(invitation.organizationId, invitation.email);
    if (existing && existing.status === 'ACTIVE') {
      throw new ApiException('CONFLICT', 409, 'User is already active');
    }

    const userId = existing?.id ?? newId();
    const passwordHash = hashPassword(dto.password);

    await this.db.transaction(async (tx) => {
      if (existing) {
        await tx
          .update(users)
          .set({
            firstName: dto.firstName.trim(),
            lastName: dto.lastName.trim(),
            passwordHash,
            status: 'ACTIVE',
            updatedAt: new Date(),
          })
          .where(eq(users.id, existing.id));
      } else {
        await tx.insert(users).values({
          id: userId,
          organizationId: invitation.organizationId,
          email: invitation.email,
          passwordHash,
          firstName: dto.firstName.trim(),
          lastName: dto.lastName.trim(),
          status: 'ACTIVE',
        });
      }

      const [assigned] = await tx
        .select({ userId: userRoles.userId })
        .from(userRoles)
        .where(and(eq(userRoles.userId, userId), eq(userRoles.roleId, invitation.roleId)))
        .limit(1);
      if (!assigned) {
        await tx.insert(userRoles).values({
          userId,
          roleId: invitation.roleId,
          assignedBy: invitation.invitedBy ?? null,
        });
      }

      await tx
        .update(invitations)
        .set({ status: 'ACCEPTED', acceptedAt: new Date() })
        .where(eq(invitations.id, invitation.id));

      await this.audit.record(
        {
          action: 'auth.invitation_accepted',
          organizationId: invitation.organizationId,
          actorUserId: userId,
          entityType: 'invitation',
          entityId: invitation.id,
          after: { email: invitation.email },
        },
        tx as unknown as Pick<Database, 'insert'>,
      );
    });

    markAudited();
    const user = await this.loadSessionUser(userId);
    const session = await this.sessions.createSession(userId, ip, userAgent);
    return { user, ...session };
  }

  async findUserByEmail(organizationId: string, email: string) {
    const [row] = await this.db
      .select({ id: users.id, status: users.status })
      .from(users)
      .where(and(eq(users.organizationId, organizationId), eq(users.email, email)))
      .limit(1);
    return row ?? null;
  }

  private async loadSessionUser(userId: string): Promise<SessionUser> {
    const [row] = await this.db
      .select({
        id: users.id,
        organizationId: users.organizationId,
        email: users.email,
        firstName: users.firstName,
        lastName: users.lastName,
        status: users.status,
        isPlatformAdmin: users.isPlatformAdmin,
        timezone: users.timezone,
        organizationName: organizations.name,
      })
      .from(users)
      .innerJoin(organizations, eq(users.organizationId, organizations.id))
      .where(eq(users.id, userId))
      .limit(1);

    if (!row) throw new ApiException('NOT_FOUND', 404, 'User not found');
    return this.sessions.buildSessionUser(row);
  }

  async listSessions(userId: string, currentSessionId: string) {
    return this.sessions.listForUser(userId, currentSessionId);
  }

  async revokeSession(userId: string, sessionId: string): Promise<void> {
    const owned = await this.sessions.findOwnedSession(userId, sessionId);
    if (!owned) throw new ApiException('NOT_FOUND', 404, 'Session not found');
    await this.sessions.revoke(sessionId);
  }

  async pendingRoles(roleId: string, organizationId: string) {
    const [row] = await this.db
      .select({ id: roles.id })
      .from(roles)
      .where(and(eq(roles.id, roleId), eq(roles.organizationId, organizationId)))
      .limit(1);
    return row ?? null;
  }
}

function isDuplicate(error: unknown): boolean {
  return Boolean(
    error &&
      typeof error === 'object' &&
      'code' in error &&
      (error as { code?: string }).code === 'ER_DUP_ENTRY',
  );
}
