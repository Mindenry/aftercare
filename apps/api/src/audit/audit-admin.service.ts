import { Inject, Injectable } from '@nestjs/common';
import type { SessionUser } from '@aftercare/shared';
import { and, desc, eq, gte, lte, sql } from 'drizzle-orm';
import { auditLogs, files, type Database } from '@aftercare/db';
import { ApiException } from '../common/api-error';
import { DB } from '../common/platform/tokens';
import { StorageService } from '../common/platform/storage.service';
import { newId } from '../common/ids';
import { TenancyService } from '../tenancy/tenancy.service';
import { normalizePagination, pageOf, assertSort } from '../common/pagination';
import { AuditService } from './audit.service';

export interface AuditQuery {
  actorUserId?: string;
  action?: string;
  entityType?: string;
  entityId?: string;
  requestId?: string;
  from?: string;
  to?: string;
  page?: number;
  pageSize?: number;
  sort?: string;
  order?: 'asc' | 'desc';
}

@Injectable()
export class AuditAdminService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly tenancy: TenancyService,
    private readonly storage: StorageService,
    private readonly audit: AuditService,
  ) {}

  async list(user: SessionUser, query: AuditQuery) {
    const organizationId = this.tenancy.organizationId(user);
    const p = normalizePagination(query, 'createdAt');
    const sortColumns = { createdAt: auditLogs.createdAt, action: auditLogs.action } as const;
    const sort = sortColumns[assertSort(p.sort, Object.keys(sortColumns)) as keyof typeof sortColumns];
    const conditions = this.conditions(organizationId, query);
    const where = and(...conditions);
    const [rows, total] = await Promise.all([
      this.db.select().from(auditLogs).where(where)
        .orderBy(p.order === 'asc' ? sql`${sort} ASC` : desc(sort))
        .limit(p.pageSize).offset(p.offset),
      this.db.select({ count: sql<number>`count(*)` }).from(auditLogs).where(where),
    ]);
    return pageOf(rows, Number(total[0]?.count ?? 0), p);
  }

  async get(user: SessionUser, id: string) {
    const [row] = await this.db.select().from(auditLogs)
      .where(and(eq(auditLogs.id, id), eq(auditLogs.organizationId, this.tenancy.organizationId(user)))).limit(1);
    if (!row) throw new ApiException('NOT_FOUND', 404, 'Audit log not found');
    return row;
  }

  async export(user: SessionUser, from: string, to: string, filters: Record<string, string> = {}) {
    const organizationId = this.tenancy.organizationId(user);
    const start = new Date(from);
    const end = new Date(to);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || start >= end) {
      throw new ApiException('VALIDATION_FAILED', 400, 'Invalid audit range', { field: 'from' });
    }
    if (end.getTime() - start.getTime() > 366 * 24 * 3600 * 1000) {
      throw new ApiException('VALIDATION_FAILED', 400, 'Audit range cannot exceed 366 days', { field: 'from' });
    }
    const conditions = this.conditions(organizationId, { ...filters, from, to });
    const rows = await this.db.select().from(auditLogs).where(and(...conditions))
      .orderBy(desc(auditLogs.createdAt)).limit(10_000);
    const csv = this.csv(rows);
    const fileId = newId();
    const key = `${organizationId}/exports/${fileId}.csv`;
    await this.storage.uploadObject(key, Buffer.from(csv, 'utf8'), 'text/csv');
    await this.db.insert(files).values({
      id: fileId,
      organizationId,
      storageKey: key,
      bucket: this.storage.bucket,
      originalName: 'audit-export.csv',
      mimeType: 'text/csv',
      sizeBytes: Buffer.byteLength(csv),
      uploadedBy: user.id,
    });
    await this.audit.record({
      action: 'audit.export.created', organizationId, entityType: 'file', entityId: fileId,
      after: { from, to, rows: rows.length },
    });
    return { jobId: fileId, status: 'READY' };
  }

  async getExport(user: SessionUser, jobId: string) {
    const organizationId = this.tenancy.organizationId(user);
    const [row] = await this.db.select().from(files)
      .where(and(eq(files.id, jobId), eq(files.organizationId, organizationId))).limit(1);
    if (!row) throw new ApiException('NOT_FOUND', 404, 'Export not found');
    const signed = await this.storage.presignDownload(row.storageKey, 600, {
      contentType: row.mimeType,
      fileName: row.originalName,
    });
    return { jobId, status: 'READY', fileId: row.id, url: signed.url, expiresAt: signed.expiresAt };
  }

  private conditions(organizationId: string, query: AuditQuery) {
    const conditions = [eq(auditLogs.organizationId, organizationId)];
    if (query.actorUserId) conditions.push(eq(auditLogs.actorUserId, query.actorUserId));
    if (query.action) conditions.push(eq(auditLogs.action, query.action));
    if (query.entityType) conditions.push(eq(auditLogs.entityType, query.entityType));
    if (query.entityId) conditions.push(eq(auditLogs.entityId, query.entityId));
    if (query.requestId) conditions.push(eq(auditLogs.requestId, query.requestId));
    if (query.from) conditions.push(gte(auditLogs.createdAt, new Date(query.from)));
    if (query.to) conditions.push(lte(auditLogs.createdAt, new Date(query.to)));
    return conditions;
  }

  private csv(rows: Array<typeof auditLogs.$inferSelect>): string {
    const headers = ['id', 'createdAt', 'actorUserId', 'action', 'entityType', 'entityId', 'requestId', 'ip'];
    const escape = (value: unknown): string => {
      if (value === null || value === undefined) return '';
      const text = String(value);
      return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
    };
    return [headers.join(','), ...rows.map((row) => [
      row.id, row.createdAt.toISOString(), row.actorUserId, row.action, row.entityType, row.entityId, row.requestId, row.ip,
    ].map(escape).join(','))].join('\n');
  }
}
