import { Inject, Injectable } from '@nestjs/common';
import type { SessionUser } from '@aftercare/shared';
import { and, asc, eq, like, sql } from 'drizzle-orm';
import { departments, type Database } from '@aftercare/db';
import { ApiException } from '../common/api-error';
import { DB } from '../common/platform/tokens';
import { newId } from '../common/ids';
import { markAudited } from '../common/async-context';
import { AuditService } from '../audit/audit.service';
import { TenancyService } from '../tenancy/tenancy.service';
import { normalizePagination, pageOf } from '../common/pagination';
import type {
  CreateDepartmentDto,
  ListDepartmentsQueryDto,
  UpdateDepartmentDto,
} from './dto/department.dto';

@Injectable()
export class DepartmentsService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly tenancy: TenancyService,
    private readonly audit: AuditService,
  ) {}

  async list(user: SessionUser, query: ListDepartmentsQueryDto) {
    const organizationId = this.tenancy.organizationId(user);
    const pagination = normalizePagination(query, 'name');
    const conditions = [eq(departments.organizationId, organizationId)];
    if (query.search) {
      conditions.push(like(departments.name, `%${query.search}%`));
    }
    const where = and(...conditions);

    const [rows, total] = await Promise.all([
      this.db
        .select()
        .from(departments)
        .where(where)
        .orderBy(asc(departments.name))
        .limit(pagination.pageSize)
        .offset(pagination.offset),
      this.db.select({ count: sql<number>`count(*)` }).from(departments).where(where),
    ]);

    return pageOf(rows, Number(total[0]?.count ?? 0), pagination);
  }

  async get(user: SessionUser, id: string) {
    const organizationId = this.tenancy.organizationId(user);
    const [row] = await this.db
      .select()
      .from(departments)
      .where(and(eq(departments.id, id), eq(departments.organizationId, organizationId)))
      .limit(1);
    if (!row) throw new ApiException('NOT_FOUND', 404, 'Department not found');
    return row;
  }

  async create(user: SessionUser, dto: CreateDepartmentDto) {
    const organizationId = this.tenancy.organizationId(user);
    const id = newId();
    try {
      await this.db.insert(departments).values({
        id,
        organizationId,
        name: dto.name.trim(),
        code: dto.code,
      });
    } catch (error) {
      if (isDuplicate(error)) {
        throw new ApiException('CONFLICT', 409, 'Department code already exists', {
          field: 'code',
        });
      }
      throw error;
    }

    await this.audit.record({
      action: 'department.created',
      organizationId,
      entityType: 'department',
      entityId: id,
      after: dto,
    });
    markAudited();
    return this.get(user, id);
  }

  async update(user: SessionUser, id: string, dto: UpdateDepartmentDto) {
    const organizationId = this.tenancy.organizationId(user);
    const before = await this.get(user, id);
    try {
      await this.db
        .update(departments)
        .set({
          ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
          ...(dto.code !== undefined ? { code: dto.code } : {}),
        })
        .where(and(eq(departments.id, id), eq(departments.organizationId, organizationId)));
    } catch (error) {
      if (isDuplicate(error)) {
        throw new ApiException('CONFLICT', 409, 'Department code already exists', {
          field: 'code',
        });
      }
      throw error;
    }

    await this.audit.record({
      action: 'department.updated',
      organizationId,
      entityType: 'department',
      entityId: id,
      before: { name: before.name, code: before.code },
      after: dto,
    });
    markAudited();
    return this.get(user, id);
  }

  async remove(user: SessionUser, id: string): Promise<void> {
    const organizationId = this.tenancy.organizationId(user);
    const before = await this.get(user, id);
    await this.db
      .delete(departments)
      .where(and(eq(departments.id, id), eq(departments.organizationId, organizationId)));
    await this.audit.record({
      action: 'department.deleted',
      organizationId,
      entityType: 'department',
      entityId: id,
      before,
    });
    markAudited();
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
