import { Inject, Injectable } from '@nestjs/common';
import type { SessionUser } from '@aftercare/shared';
import { ALL_PERMISSIONS, type Permission } from '@aftercare/shared';
import { and, asc, eq, inArray, isNull, or, sql } from 'drizzle-orm';
import {
  permissions as permissionsTable,
  rolePermissions,
  roles,
  userRoles,
  type Database,
} from '@aftercare/db';
import { ApiException } from '../common/api-error';
import { DB } from '../common/platform/tokens';
import { newId } from '../common/ids';
import { markAudited } from '../common/async-context';
import { AuditService } from '../audit/audit.service';
import { TenancyService } from '../tenancy/tenancy.service';
import { normalizePagination, pageOf } from '../common/pagination';
import {
  SYSTEM_ROLE_KEYS,
  assertPermissionCeiling,
} from '../common/role-policy';
import type {
  CreateRoleDto,
  ListRolesQueryDto,
  SetRolePermissionsDto,
  UpdateRoleDto,
} from './dto/role.dto';

const KNOWN_PERMISSIONS = new Set<string>(ALL_PERMISSIONS);

@Injectable()
export class RolesService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly tenancy: TenancyService,
    private readonly audit: AuditService,
  ) {}

  async list(user: SessionUser, query: ListRolesQueryDto) {
    const organizationId = this.tenancy.organizationId(user);
    const pagination = normalizePagination(query, 'name');
    const includeSystem = query.includeSystem !== 'false';

    const orgCondition = includeSystem
      ? or(eq(roles.organizationId, organizationId), isNull(roles.organizationId))
      : eq(roles.organizationId, organizationId);

    const where = and(orgCondition, sql`1 = 1`);
    const [rows, total] = await Promise.all([
      this.db
        .select()
        .from(roles)
        .where(where)
        .orderBy(asc(roles.name))
        .limit(pagination.pageSize)
        .offset(pagination.offset),
      this.db.select({ count: sql<number>`count(*)` }).from(roles).where(where),
    ]);

    const withPermissions = await this.attachPermissions(rows);
    return pageOf(withPermissions, Number(total[0]?.count ?? 0), pagination);
  }

  async get(user: SessionUser, id: string) {
    const organizationId = this.tenancy.organizationId(user);
    const [row] = await this.db
      .select()
      .from(roles)
      .where(
        and(
          eq(roles.id, id),
          or(eq(roles.organizationId, organizationId), isNull(roles.organizationId)),
        ),
      )
      .limit(1);
    if (!row) throw new ApiException('NOT_FOUND', 404, 'Role not found');
    const [withPermissions] = await this.attachPermissions([row]);
    return withPermissions;
  }

  async create(user: SessionUser, dto: CreateRoleDto) {
    const organizationId = this.tenancy.organizationId(user);
    // B-01/F-05: system keys are reserved and a role may not exceed the caller.
    if (SYSTEM_ROLE_KEYS.has(dto.key)) {
      throw new ApiException('VALIDATION_FAILED', 400, 'Role key is reserved by the platform', {
        field: 'key',
      });
    }
    this.assertPermissions(dto.permissions);
    assertPermissionCeiling(user, dto.permissions);
    const id = newId();

    const [existing] = await this.db
      .select({ id: roles.id })
      .from(roles)
      .where(and(eq(roles.organizationId, organizationId), eq(roles.key, dto.key)))
      .limit(1);
    if (existing) {
      throw new ApiException('CONFLICT', 409, 'Role key already exists', { field: 'key' });
    }

    await this.db.transaction(async (tx) => {
      await tx.insert(roles).values({
        id,
        organizationId,
        key: dto.key,
        name: dto.name,
        description: dto.description ?? null,
        isSystem: false,
      });
      await this.insertPermissions(tx as unknown as Database, id, dto.permissions);
      await this.audit.record(
        {
          action: 'role.created',
          organizationId,
          entityType: 'role',
          entityId: id,
          after: dto,
        },
        tx as unknown as Pick<Database, 'insert'>,
      );
    });
    markAudited();
    return this.get(user, id);
  }

  async update(user: SessionUser, id: string, dto: UpdateRoleDto) {
    const organizationId = this.tenancy.organizationId(user);
    const before = await this.get(user, id);
    if (before.isSystem || before.organizationId === null) {
      throw new ApiException('CONFLICT', 409, 'System roles are immutable');
    }
    if (dto.permissions) {
      this.assertPermissions(dto.permissions);
      assertPermissionCeiling(user, dto.permissions);
    }

    await this.db.transaction(async (tx) => {
      await tx
        .update(roles)
        .set({
          ...(dto.name !== undefined ? { name: dto.name } : {}),
          ...(dto.description !== undefined ? { description: dto.description } : {}),
        })
        .where(and(eq(roles.id, id), eq(roles.organizationId, organizationId)));
      if (dto.permissions) {
        await tx.delete(rolePermissions).where(eq(rolePermissions.roleId, id));
        await this.insertPermissions(tx as unknown as Database, id, dto.permissions);
      }
      await this.audit.record(
        {
          action: 'role.updated',
          organizationId,
          entityType: 'role',
          entityId: id,
          before: { name: before.name, permissions: before.permissions },
          after: dto,
        },
        tx as unknown as Pick<Database, 'insert'>,
      );
    });
    markAudited();
    return this.get(user, id);
  }

  async setPermissions(user: SessionUser, id: string, dto: SetRolePermissionsDto) {
    return this.update(user, id, { permissions: dto.permissions });
  }

  async remove(user: SessionUser, id: string): Promise<void> {
    const organizationId = this.tenancy.organizationId(user);
    const before = await this.get(user, id);
    if (before.isSystem || before.organizationId === null) {
      throw new ApiException('CONFLICT', 409, 'System roles are immutable');
    }

    const [assigned] = await this.db
      .select({ count: sql<number>`count(*)` })
      .from(userRoles)
      .where(eq(userRoles.roleId, id));
    if (Number(assigned?.count ?? 0) > 0) {
      throw new ApiException('CONFLICT', 409, 'Role is assigned to users');
    }

    await this.db
      .delete(roles)
      .where(and(eq(roles.id, id), eq(roles.organizationId, organizationId)));
    await this.audit.record({
      action: 'role.deleted',
      organizationId,
      entityType: 'role',
      entityId: id,
      before,
    });
    markAudited();
  }

  async listPermissions(user: SessionUser) {
    this.tenancy.organizationId(user);
    const rows = await this.db
      .select()
      .from(permissionsTable)
      .orderBy(asc(permissionsTable.key));
    return pageOf(rows, rows.length, normalizePagination({ pageSize: 100 }, 'key'));
  }

  private assertPermissions(keys: string[]): void {
    const unknown = keys.filter((key) => !KNOWN_PERMISSIONS.has(key));
    if (unknown.length > 0) {
      throw new ApiException('VALIDATION_FAILED', 400, 'Unknown permission key', {
        field: 'permissions',
        unknown,
      });
    }
  }

  private async insertPermissions(db: Database, roleId: string, keys: string[]): Promise<void> {
    if (keys.length === 0) return;
    const rows = await db
      .select({ id: permissionsTable.id })
      .from(permissionsTable)
      .where(inArray(permissionsTable.key, keys));
    if (rows.length !== keys.length) {
      throw new ApiException('VALIDATION_FAILED', 400, 'Permission catalog is incomplete', {
        field: 'permissions',
      });
    }
    await db.insert(rolePermissions).values(
      rows.map((row) => ({ roleId, permissionId: row.id })),
    );
  }

  private async attachPermissions<T extends { id: string }>(rows: T[]) {
    if (rows.length === 0) return rows.map((row) => ({ ...row, permissions: [] as string[] }));
    const grants = await this.db
      .select({ roleId: rolePermissions.roleId, key: permissionsTable.key })
      .from(rolePermissions)
      .innerJoin(permissionsTable, eq(rolePermissions.permissionId, permissionsTable.id))
      .where(
        inArray(
          rolePermissions.roleId,
          rows.map((row) => row.id),
        ),
      );

    return rows.map((row) => ({
      ...row,
      permissions: grants.filter((grant) => grant.roleId === row.id).map((grant) => grant.key),
    }));
  }
}
