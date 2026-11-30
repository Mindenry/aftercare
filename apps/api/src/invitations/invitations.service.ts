import { Inject, Injectable } from '@nestjs/common';
import type { SessionUser } from '@aftercare/shared';
import { createHash } from 'node:crypto';
import { and, desc, eq, or, sql } from 'drizzle-orm';
import {
  invitations,
  permissions as permissionsTable,
  rolePermissions,
  roles,
  users,
  type Database,
} from '@aftercare/db';
import { ApiException } from '../common/api-error';
import { DB } from '../common/platform/tokens';
import { assertCanGrantRole } from '../common/role-policy';
import { newId } from '../common/ids';
import { markAudited } from '../common/async-context';
import { AuditService } from '../audit/audit.service';
import { TenancyService } from '../tenancy/tenancy.service';
import { SessionService } from '../auth/session.service';
import { IdentityCatalogService } from '../identity/identity-catalog.service';
import { normalizePagination, pageOf } from '../common/pagination';
import type { CreateInvitationDto, ListInvitationsQueryDto } from './dto/invitation.dto';

const INVITATION_TTL_MS = 7 * 24 * 3600 * 1000;

@Injectable()
export class InvitationsService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly tenancy: TenancyService,
    private readonly audit: AuditService,
    private readonly catalog: IdentityCatalogService,
  ) {}

  async list(user: SessionUser, query: ListInvitationsQueryDto) {
    const organizationId = this.tenancy.organizationId(user);
    const pagination = normalizePagination(query, 'createdAt');

    const conditions = [eq(invitations.organizationId, organizationId)];
    if (query.status) conditions.push(eq(invitations.status, query.status));
    const where = and(...conditions);

    const [rows, total] = await Promise.all([
      this.db
        .select({
          id: invitations.id,
          email: invitations.email,
          status: invitations.status,
          expiresAt: invitations.expiresAt,
          acceptedAt: invitations.acceptedAt,
          createdAt: invitations.createdAt,
          roleId: roles.id,
          roleKey: roles.key,
          roleName: roles.name,
        })
        .from(invitations)
        .innerJoin(roles, eq(invitations.roleId, roles.id))
        .where(where)
        .orderBy(desc(invitations.createdAt))
        .limit(pagination.pageSize)
        .offset(pagination.offset),
      this.db.select({ count: sql<number>`count(*)` }).from(invitations).where(where),
    ]);

    return pageOf(
      rows.map((row) => this.present(row)),
      Number(total[0]?.count ?? 0),
      pagination,
    );
  }

  async create(user: SessionUser, dto: CreateInvitationDto) {
    const organizationId = this.tenancy.organizationId(user);
    const email = dto.email.trim().toLowerCase();

    const role = await this.catalog.findRoleForOrganization(dto.roleId, organizationId);
    if (!role) {
      throw new ApiException('VALIDATION_FAILED', 400, 'Role does not belong to this organization', {
        field: 'roleId',
      });
    }

    // B-01/F-05: invitations obey the same ceiling as assignment. A custom
    // role is bounded by the permissions it actually carries.
    const permissionKeys = await this.db
      .select({ key: permissionsTable.key })
      .from(rolePermissions)
      .innerJoin(permissionsTable, eq(rolePermissions.permissionId, permissionsTable.id))
      .where(eq(rolePermissions.roleId, role.id));
    assertCanGrantRole(user, role.key, permissionKeys.map((row) => row.key));

    const [activeUser] = await this.db
      .select({ id: users.id })
      .from(users)
      .where(
        and(
          eq(users.organizationId, organizationId),
          eq(users.email, email),
          or(eq(users.status, 'ACTIVE'), eq(users.status, 'SUSPENDED'))!,
        ),
      )
      .limit(1);
    if (activeUser) {
      throw new ApiException('CONFLICT', 409, 'A user with this email already exists');
    }

    const pending = await this.catalog.pendingInvitation(organizationId, email);
    if (pending) {
      throw new ApiException('CONFLICT', 409, 'A pending invitation already exists');
    }

    const token = SessionService.newToken();
    const id = newId();
    const expiresAt = new Date(Date.now() + INVITATION_TTL_MS);

    await this.db.insert(invitations).values({
      id,
      organizationId,
      email,
      roleId: dto.roleId,
      tokenHash: createHash('sha256').update(token).digest('hex'),
      invitedBy: user.id,
      expiresAt,
      status: 'PENDING',
    });

    await this.audit.record({
      action: 'invitation.created',
      organizationId,
      entityType: 'invitation',
      entityId: id,
      after: { email, role: role.key },
    });
    markAudited();

    // Returned once so a development client can complete the flow; the mail
    // adapter will carry it in a link once email delivery is wired.
    return { ...(await this.get(user, id)), token };
  }

  async get(user: SessionUser, id: string) {
    const organizationId = this.tenancy.organizationId(user);
    const [row] = await this.db
      .select({
        id: invitations.id,
        email: invitations.email,
        status: invitations.status,
        expiresAt: invitations.expiresAt,
        acceptedAt: invitations.acceptedAt,
        createdAt: invitations.createdAt,
        roleId: roles.id,
        roleKey: roles.key,
        roleName: roles.name,
      })
      .from(invitations)
      .innerJoin(roles, eq(invitations.roleId, roles.id))
      .where(and(eq(invitations.id, id), eq(invitations.organizationId, organizationId)))
      .limit(1);
    if (!row) throw new ApiException('NOT_FOUND', 404, 'Invitation not found');
    return this.present(row);
  }

  async resend(user: SessionUser, id: string) {
    const organizationId = this.tenancy.organizationId(user);
    const [row] = await this.db
      .select({ status: invitations.status, email: invitations.email })
      .from(invitations)
      .where(and(eq(invitations.id, id), eq(invitations.organizationId, organizationId)))
      .limit(1);
    if (!row) throw new ApiException('NOT_FOUND', 404, 'Invitation not found');
    if (row.status !== 'PENDING') {
      throw new ApiException('CONFLICT', 409, 'Only pending invitations can be resent');
    }

    const token = SessionService.newToken();
    await this.db
      .update(invitations)
      .set({
        tokenHash: createHash('sha256').update(token).digest('hex'),
        expiresAt: new Date(Date.now() + INVITATION_TTL_MS),
      })
      .where(and(eq(invitations.id, id), eq(invitations.organizationId, organizationId)));

    await this.audit.record({
      action: 'invitation.resent',
      organizationId,
      entityType: 'invitation',
      entityId: id,
      after: { email: row.email },
    });
    markAudited();

    return { ...(await this.get(user, id)), token };
  }

  async remove(user: SessionUser, id: string): Promise<void> {
    const organizationId = this.tenancy.organizationId(user);
    const before = await this.get(user, id);
    await this.db
      .update(invitations)
      .set({ status: 'REVOKED' })
      .where(and(eq(invitations.id, id), eq(invitations.organizationId, organizationId)));
    await this.audit.record({
      action: 'invitation.revoked',
      organizationId,
      entityType: 'invitation',
      entityId: id,
      before,
    });
    markAudited();
  }

  private present(row: {
    id: string;
    email: string;
    status: string;
    expiresAt: Date;
    acceptedAt: Date | null;
    createdAt: Date;
    roleId: string;
    roleKey: string;
    roleName: string;
  }) {
    return {
      id: row.id,
      email: row.email,
      status: row.status,
      expiresAt: row.expiresAt,
      acceptedAt: row.acceptedAt,
      createdAt: row.createdAt,
      role: { id: row.roleId, key: row.roleKey, name: row.roleName },
    };
  }
}
