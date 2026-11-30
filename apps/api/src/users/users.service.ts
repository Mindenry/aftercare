import { Inject, Injectable } from '@nestjs/common';
import type { SessionUser } from '@aftercare/shared';
import { and, asc, desc, eq, inArray, like, or, sql } from 'drizzle-orm';
import {
  permissions as permissionsTable,
  rolePermissions,
  roles,
  sessions,
  userRoles,
  users,
  type Database,
} from '@aftercare/db';
import { ApiException } from '../common/api-error';
import { DB } from '../common/platform/tokens';
import { assertCanGrantRole } from '../common/role-policy';
import { markAudited } from '../common/async-context';
import { AuditService } from '../audit/audit.service';
import { TenancyService } from '../tenancy/tenancy.service';
import {
  assertSort,
  normalizePagination,
  PageResult,
  pageOf,
  type PaginationInput,
} from '../common/pagination';
import type { AssignRolesDto, ListUsersQueryDto, SuspendUserDto, UpdateUserDto } from './dto/user.dto';

const SORT_FIELDS = ['createdAt', 'email', 'firstName', 'lastName', 'status', 'lastLoginAt'] as const;

@Injectable()
export class UsersService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly tenancy: TenancyService,
    private readonly audit: AuditService,
  ) {}

  async list(user: SessionUser, query: ListUsersQueryDto): Promise<PageResult<unknown>> {
    const pagination = normalizePagination(query as PaginationInput, 'createdAt');
    assertSort(pagination.sort, SORT_FIELDS);
    const organizationId = this.tenancy.organizationId(user);

    const conditions = [eq(users.organizationId, organizationId)];
    if (query.status) conditions.push(eq(users.status, query.status));
    if (query.search) {
      const term = `%${query.search}%`;
      const search = or(
        like(users.email, term),
        like(users.firstName, term),
        like(users.lastName, term),
      );
      if (search) conditions.push(search);
    }
    if (query.roleId) {
      conditions.push(
        sql`EXISTS (SELECT 1 FROM user_roles ur WHERE ur.user_id = ${users.id} AND ur.role_id = ${query.roleId})`,
      );
    }

    const where = and(...conditions);
    const sortColumn =
      pagination.sort === 'email'
        ? users.email
        : pagination.sort === 'firstName'
          ? users.firstName
          : pagination.sort === 'lastName'
            ? users.lastName
            : pagination.sort === 'status'
              ? users.status
              : pagination.sort === 'lastLoginAt'
                ? users.lastLoginAt
                : users.createdAt;

    const [rows, totalRows] = await Promise.all([
      this.db
        .select({
          id: users.id,
          email: users.email,
          firstName: users.firstName,
          lastName: users.lastName,
          phone: users.phone,
          status: users.status,
          timezone: users.timezone,
          isPlatformAdmin: users.isPlatformAdmin,
          lastLoginAt: users.lastLoginAt,
          createdAt: users.createdAt,
          updatedAt: users.updatedAt,
        })
        .from(users)
        .where(where)
        .orderBy(pagination.order === 'asc' ? asc(sortColumn) : desc(sortColumn))
        .limit(pagination.pageSize)
        .offset(pagination.offset),
      this.db.select({ count: sql<number>`count(*)` }).from(users).where(where),
    ]);

    const withRoles = await this.attachRoles(rows);
    return pageOf(withRoles, Number(totalRows[0]?.count ?? 0), pagination);
  }

  async get(user: SessionUser, id: string) {
    const organizationId = this.tenancy.organizationId(user);
    const [row] = await this.db
      .select({
        id: users.id,
        email: users.email,
        firstName: users.firstName,
        lastName: users.lastName,
        phone: users.phone,
        status: users.status,
        timezone: users.timezone,
        isPlatformAdmin: users.isPlatformAdmin,
        lastLoginAt: users.lastLoginAt,
        createdAt: users.createdAt,
        updatedAt: users.updatedAt,
      })
      .from(users)
      .where(and(eq(users.id, id), eq(users.organizationId, organizationId)))
      .limit(1);

    if (!row) throw new ApiException('NOT_FOUND', 404, 'User not found');
    const [withRoles] = await this.attachRoles([row]);
    return withRoles;
  }

  async update(user: SessionUser, id: string, dto: UpdateUserDto) {
    const organizationId = this.tenancy.organizationId(user);
    const before = await this.findRaw(organizationId, id);

    await this.db
      .update(users)
      .set({
        ...(dto.firstName !== undefined ? { firstName: dto.firstName } : {}),
        ...(dto.lastName !== undefined ? { lastName: dto.lastName } : {}),
        ...(dto.phone !== undefined ? { phone: dto.phone } : {}),
        ...(dto.timezone !== undefined ? { timezone: dto.timezone } : {}),
        updatedAt: new Date(),
      })
      .where(and(eq(users.id, id), eq(users.organizationId, organizationId)));

    await this.audit.record({
      action: 'user.updated',
      organizationId,
      entityType: 'user',
      entityId: id,
      before,
      after: dto,
    });
    markAudited();
    return this.get(user, id);
  }

  async updateMe(user: SessionUser, dto: UpdateUserDto) {
    return this.update(user, user.id, dto);
  }

  async suspend(user: SessionUser, id: string, dto: SuspendUserDto) {
    if (user.id === id) {
      throw new ApiException('CONFLICT', 409, 'You cannot suspend your own account');
    }
    const organizationId = this.tenancy.organizationId(user);
    const before = await this.findRaw(organizationId, id);

    await this.db.transaction(async (tx) => {
      await tx
        .update(users)
        .set({ status: 'SUSPENDED', updatedAt: new Date() })
        .where(and(eq(users.id, id), eq(users.organizationId, organizationId)));
      await tx
        .update(sessions)
        .set({ revokedAt: new Date() })
        .where(and(eq(sessions.userId, id), sql`${sessions.revokedAt} IS NULL`));
      await this.audit.record(
        {
          action: 'user.suspended',
          organizationId,
          entityType: 'user',
          entityId: id,
          before,
          after: { status: 'SUSPENDED', reason: dto.reason },
        },
        tx as unknown as Pick<Database, 'insert'>,
      );
    });
    markAudited();
    return this.get(user, id);
  }

  async activate(user: SessionUser, id: string) {
    const organizationId = this.tenancy.organizationId(user);
    const before = await this.findRaw(organizationId, id);
    await this.db
      .update(users)
      .set({ status: 'ACTIVE', updatedAt: new Date() })
      .where(and(eq(users.id, id), eq(users.organizationId, organizationId)));
    await this.audit.record({
      action: 'user.activated',
      organizationId,
      entityType: 'user',
      entityId: id,
      before,
      after: { status: 'ACTIVE' },
    });
    markAudited();
    return this.get(user, id);
  }

  async replaceRoles(user: SessionUser, id: string, dto: AssignRolesDto) {
    const organizationId = this.tenancy.organizationId(user);
    await this.findRaw(organizationId, id);
    const beforeRoles = await this.roleKeysFor(id);

    const fullRoles = await this.db
      .select({ id: roles.id, key: roles.key, organizationId: roles.organizationId })
      .from(roles)
      .where(inArray(roles.id, dto.roleIds));

    if (fullRoles.length !== dto.roleIds.length) {
      throw new ApiException('VALIDATION_FAILED', 400, 'One or more role ids are unknown', {
        field: 'roleIds',
      });
    }

    const foreign = fullRoles.filter(
      (role) => role.organizationId !== null && role.organizationId !== organizationId,
    );
    if (foreign.length > 0) {
      throw new ApiException('VALIDATION_FAILED', 400, 'Role belongs to another organization', {
        field: 'roleIds',
      });
    }
    if (!user.isPlatformAdmin && fullRoles.some((role) => role.key === 'PLATFORM_ADMIN')) {
      throw new ApiException('FORBIDDEN', 403, 'Only a platform admin can grant PLATFORM_ADMIN');
    }

    // B-01/F-05: every granted role must sit at or below the caller's ceiling.
    const permissionRows = await this.db
      .select({ roleId: rolePermissions.roleId, key: permissionsTable.key })
      .from(rolePermissions)
      .innerJoin(permissionsTable, eq(rolePermissions.permissionId, permissionsTable.id))
      .where(inArray(rolePermissions.roleId, fullRoles.map((role) => role.id)));
    for (const role of fullRoles) {
      assertCanGrantRole(
        user,
        role.key,
        permissionRows.filter((row) => row.roleId === role.id).map((row) => row.key),
      );
    }

    if (beforeRoles.includes('ORG_OWNER') && !fullRoles.some((role) => role.key === 'ORG_OWNER')) {
      throw new ApiException('CONFLICT', 409, 'The last owner role cannot be removed');
    }

    await this.db.transaction(async (tx) => {
      await tx.delete(userRoles).where(eq(userRoles.userId, id));
      if (dto.roleIds.length > 0) {
        await tx.insert(userRoles).values(
          dto.roleIds.map((roleId) => ({
            userId: id,
            roleId,
            assignedBy: user.id,
            assignedAt: new Date(),
          })),
        );
      }
      await this.audit.record(
        {
          action: 'user.roles_replaced',
          organizationId,
          entityType: 'user',
          entityId: id,
          before: { roles: beforeRoles },
          after: { roles: fullRoles.map((role) => role.key) },
        },
        tx as unknown as Pick<Database, 'insert'>,
      );
    });
    markAudited();
    return this.get(user, id);
  }

  async removeRole(user: SessionUser, id: string, roleId: string) {
    const organizationId = this.tenancy.organizationId(user);
    await this.findRaw(organizationId, id);
    const beforeRoles = await this.roleKeysFor(id);

    const [role] = await this.db
      .select({ key: roles.key })
      .from(roles)
      .where(eq(roles.id, roleId))
      .limit(1);
    if (!role) throw new ApiException('NOT_FOUND', 404, 'Role not found');
    if (role.key === 'ORG_OWNER') {
      const owners = await this.countOwners(organizationId);
      if (owners <= 1) {
        throw new ApiException('CONFLICT', 409, 'The last owner role cannot be removed');
      }
    }

    await this.db.transaction(async (tx) => {
      await tx
        .delete(userRoles)
        .where(and(eq(userRoles.userId, id), eq(userRoles.roleId, roleId)));
      await this.audit.record(
        {
          action: 'user.role_removed',
          organizationId,
          entityType: 'user',
          entityId: id,
          before: { roles: beforeRoles },
          after: { removedRole: role.key },
        },
        tx as unknown as Pick<Database, 'insert'>,
      );
    });
    markAudited();
    return this.get(user, id);
  }

  private async findRaw(organizationId: string, id: string) {
    const [row] = await this.db
      .select()
      .from(users)
      .where(and(eq(users.id, id), eq(users.organizationId, organizationId)))
      .limit(1);
    if (!row) throw new ApiException('NOT_FOUND', 404, 'User not found');
    return {
      id: row.id,
      email: row.email,
      firstName: row.firstName,
      lastName: row.lastName,
      phone: row.phone,
      status: row.status,
      timezone: row.timezone,
    };
  }

  private async roleKeysFor(userId: string): Promise<string[]> {
    const rows = await this.db
      .select({ key: roles.key })
      .from(userRoles)
      .innerJoin(roles, eq(userRoles.roleId, roles.id))
      .where(eq(userRoles.userId, userId));
    return rows.map((row) => row.key);
  }

  private async countOwners(organizationId: string): Promise<number> {
    const [row] = await this.db
      .select({ count: sql<number>`count(distinct ${userRoles.userId})` })
      .from(userRoles)
      .innerJoin(roles, eq(userRoles.roleId, roles.id))
      .innerJoin(users, eq(userRoles.userId, users.id))
      .where(and(eq(roles.key, 'ORG_OWNER'), eq(users.organizationId, organizationId)));
    return Number(row?.count ?? 0);
  }

  private async attachRoles<T extends { id: string }>(rows: T[]) {
    if (rows.length === 0) return rows.map((row) => ({ ...row, roles: [] }));
    const assignments = await this.db
      .select({ userId: userRoles.userId, id: roles.id, key: roles.key, name: roles.name })
      .from(userRoles)
      .innerJoin(roles, eq(userRoles.roleId, roles.id))
      .where(
        inArray(
          userRoles.userId,
          rows.map((row) => row.id),
        ),
      );

    return rows.map((row) => ({
      ...row,
      roles: assignments
        .filter((assignment) => assignment.userId === row.id)
        .map((assignment) => ({ id: assignment.id, key: assignment.key, name: assignment.name })),
    }));
  }
}
