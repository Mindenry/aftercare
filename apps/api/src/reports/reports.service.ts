import { Inject, Injectable } from '@nestjs/common';
import type { SessionUser } from '@aftercare/shared';
import { and, desc, eq, gte, inArray, lte, sql } from 'drizzle-orm';
import {
  auditLogs,
  files,
  inventoryBalances,
  inventoryMovements,
  parts,
  productRegistrations,
  roles,
  serviceCases,
  serviceFeedback,
  slaInstances,
  technicians,
  userRoles,
  users,
  warrantyClaims,
  warrantyDecisions,
  warrantyRegistrations,
  workOrders,
  type Database,
} from '@aftercare/db';
import { ApiException } from '../common/api-error';
import { DB } from '../common/platform/tokens';
import { StorageService } from '../common/platform/storage.service';
import { newId } from '../common/ids';
import { markAudited } from '../common/async-context';
import { AuditService } from '../audit/audit.service';
import { TenancyService } from '../tenancy/tenancy.service';
import type {
  CasesReportDto,
  ExportReportDto,
  InventoryReportDto,
  ReportRangeDto,
  SlaReportDto,
  TechniciansReportDto,
  WarrantyReportDto,
  WorkOrdersReportDto,
} from './dto/reports.dto';

const OPEN_CASE_STATUSES = ['NEW', 'TRIAGED', 'APPROVED', 'IN_PROGRESS', 'WAITING_FOR_CUSTOMER', 'WAITING_FOR_PARTS', 'ESCALATED', 'REOPENED'];

@Injectable()
export class ReportsService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly tenancy: TenancyService,
    private readonly audit: AuditService,
    private readonly storage: StorageService,
  ) {}

  private org(user: SessionUser): string {
    return this.tenancy.organizationId(user);
  }

  private range(query: ReportRangeDto): { from: Date; to: Date } {
    const to = query.to ? new Date(query.to) : new Date();
    const from = query.from ? new Date(query.from) : new Date(to.getTime() - 30 * 24 * 3600 * 1000);
    if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || from >= to) {
      throw new ApiException('VALIDATION_FAILED', 400, 'Invalid report range', { field: 'from' });
    }
    if (to.getTime() - from.getTime() > 366 * 24 * 3600 * 1000) {
      throw new ApiException('VALIDATION_FAILED', 400, 'Report range cannot exceed 366 days', { field: 'from' });
    }
    return { from, to };
  }

  async overview(user: SessionUser, query: ReportRangeDto) {
    const organizationId = this.org(user);
    const { from, to } = this.range(query);
    const caseWhere = and(eq(serviceCases.organizationId, organizationId), gte(serviceCases.createdAt, from), lte(serviceCases.createdAt, to));
    const woWhere = and(eq(workOrders.organizationId, organizationId), gte(workOrders.createdAt, from), lte(workOrders.createdAt, to));
    const claimWhere = and(eq(warrantyClaims.organizationId, organizationId), gte(warrantyClaims.claimedAt, from), lte(warrantyClaims.claimedAt, to));
    const regWhere = and(eq(warrantyRegistrations.organizationId, organizationId), gte(warrantyRegistrations.createdAt, from), lte(warrantyRegistrations.createdAt, to));

    const [caseTotals, woTotals, claimTotals, regTotal, slaTotals, inventory] = await Promise.all([
      this.db.select({ total: sql<number>`count(*)`, open: sql<number>`SUM(CASE WHEN status IN (${sql.raw(OPEN_CASE_STATUSES.map((s) => `'${s}'`).join(','))}) THEN 1 ELSE 0 END)`, resolved: sql<number>`SUM(CASE WHEN status IN ('RESOLVED','CLOSED') THEN 1 ELSE 0 END)` }).from(serviceCases).where(caseWhere),
      this.db.select({ total: sql<number>`count(*)`, completed: sql<number>`SUM(CASE WHEN status = 'COMPLETED' THEN 1 ELSE 0 END)`, averageMinutes: sql<number>`AVG(actual_minutes)` }).from(workOrders).where(woWhere),
      this.db.select({ total: sql<number>`count(*)`, approved: sql<number>`SUM(CASE WHEN status IN ('APPROVED','PARTIAL') THEN 1 ELSE 0 END)` }).from(warrantyClaims).where(claimWhere),
      this.db.select({ total: sql<number>`count(*)` }).from(warrantyRegistrations).where(regWhere),
      this.db.select({ total: sql<number>`count(*)`, met: sql<number>`SUM(CASE WHEN status='MET' THEN 1 ELSE 0 END)`, breached: sql<number>`SUM(CASE WHEN status='BREACHED' THEN 1 ELSE 0 END)`, atRisk: sql<number>`SUM(CASE WHEN status='AT_RISK' THEN 1 ELSE 0 END)` }).from(slaInstances).where(and(eq(slaInstances.organizationId, organizationId), gte(slaInstances.createdAt, from), lte(slaInstances.createdAt, to))),
      this.inventoryValue(organizationId),
    ]);

    const cases = Number(caseTotals[0]?.total ?? 0);
    const claims = Number(claimTotals[0]?.total ?? 0);
    const registrations = Number(regTotal[0]?.total ?? 0);
    const slaTotal = Number(slaTotals[0]?.total ?? 0);
    return {
      range: { from: from.toISOString(), to: to.toISOString() },
      cases: { total: cases, open: Number(caseTotals[0]?.open ?? 0), resolved: Number(caseTotals[0]?.resolved ?? 0) },
      workOrders: {
        total: Number(woTotals[0]?.total ?? 0),
        completed: Number(woTotals[0]?.completed ?? 0),
        averageMinutes: Math.round(Number(woTotals[0]?.averageMinutes ?? 0)),
      },
      sla: {
        instances: slaTotal,
        met: Number(slaTotals[0]?.met ?? 0),
        breached: Number(slaTotals[0]?.breached ?? 0),
        atRisk: Number(slaTotals[0]?.atRisk ?? 0),
        breachRate: slaTotal === 0 ? 0 : Number(((Number(slaTotals[0]?.breached ?? 0) / slaTotal) * 100).toFixed(2)),
      },
      warranty: {
        claims,
        approved: Number(claimTotals[0]?.approved ?? 0),
        claimRate: registrations === 0 ? 0 : Number(((claims / registrations) * 100).toFixed(2)),
      },
      inventory,
      mttrMinutes: await this.mttr(organizationId, from, to),
    };
  }

  async cases(user: SessionUser, query: CasesReportDto) {
    const organizationId = this.org(user);
    const { from, to } = this.range(query);
    const groupBy = query.groupBy ?? 'status';
    const column = {
      status: serviceCases.status,
      category: serviceCases.category,
      priority: serviceCases.priority,
      source: serviceCases.source,
    }[groupBy] ?? serviceCases.status;
    const where = and(eq(serviceCases.organizationId, organizationId), gte(serviceCases.createdAt, from), lte(serviceCases.createdAt, to));
    const series = await this.db.select({ key: column, count: sql<number>`count(*)` }).from(serviceCases)
      .where(where).groupBy(column).orderBy(desc(sql`count(*)`));
    const [totals] = await this.db.select({ total: sql<number>`count(*)` }).from(serviceCases).where(where);
    return {
      groupBy,
      totals: { total: Number(totals?.total ?? 0) },
      series: series.map((row) => ({ key: row.key, count: Number(row.count) })),
      mttrMinutes: await this.mttr(organizationId, from, to),
    };
  }

  async workOrders(user: SessionUser, query: WorkOrdersReportDto) {
    const organizationId = this.org(user);
    const { from, to } = this.range(query);
    const groupBy = query.groupBy ?? 'status';
    const where = and(eq(workOrders.organizationId, organizationId), gte(workOrders.createdAt, from), lte(workOrders.createdAt, to));
    let series: Array<{ key: string; count: number }>;
    if (groupBy === 'technician') {
      const rows = await this.db.select({
        key: sql<string>`COALESCE(${technicians.employeeCode}, 'UNASSIGNED')`,
        count: sql<number>`count(*)`,
      }).from(workOrders).leftJoin(technicians, eq(workOrders.technicianId, technicians.id))
        .where(where).groupBy(sql`COALESCE(${technicians.employeeCode}, 'UNASSIGNED')`);
      series = rows.map((row) => ({ key: row.key, count: Number(row.count) }));
    } else {
      const column = groupBy === 'type' ? workOrders.type : workOrders.status;
      const rows = await this.db.select({ key: column, count: sql<number>`count(*)` }).from(workOrders)
        .where(where).groupBy(column);
      series = rows.map((row) => ({ key: row.key, count: Number(row.count) }));
    }
    const [totals] = await this.db.select({
      total: sql<number>`count(*)`,
      completed: sql<number>`SUM(CASE WHEN status = 'COMPLETED' THEN 1 ELSE 0 END)`,
      averageMinutes: sql<number>`AVG(${workOrders.actualMinutes})`,
    }).from(workOrders).where(where);
    return {
      groupBy,
      totals: {
        total: Number(totals?.total ?? 0),
        completed: Number(totals?.completed ?? 0),
        averageMinutes: Math.round(Number(totals?.averageMinutes ?? 0)),
      },
      series,
      firstTimeFixRate: await this.firstTimeFixRate(organizationId, from, to),
      averageMinutes: Math.round(Number(totals?.averageMinutes ?? 0)),
    };
  }

  async sla(user: SessionUser, query: SlaReportDto) {
    const organizationId = this.org(user);
    const { from, to } = this.range(query);
    const conditions = [eq(slaInstances.organizationId, organizationId), gte(slaInstances.createdAt, from), lte(slaInstances.createdAt, to)];
    if (query.policyId) conditions.push(eq(slaInstances.policyId, query.policyId));
    const [row] = await this.db.select({
      instances: sql<number>`count(*)`,
      met: sql<number>`SUM(CASE WHEN status='MET' THEN 1 ELSE 0 END)`,
      breached: sql<number>`SUM(CASE WHEN status='BREACHED' THEN 1 ELSE 0 END)`,
      atRisk: sql<number>`SUM(CASE WHEN status='AT_RISK' THEN 1 ELSE 0 END)`,
      averageResponseMinutes: sql<number>`AVG(TIMESTAMPDIFF(MINUTE, ${slaInstances.createdAt}, ${slaInstances.firstResponseAt}))`,
    }).from(slaInstances).where(and(...conditions));
    const instances = Number(row?.instances ?? 0);
    const breached = Number(row?.breached ?? 0);
    return {
      instances,
      met: Number(row?.met ?? 0),
      breached,
      atRisk: Number(row?.atRisk ?? 0),
      averageResponseMinutes: Math.round(Number(row?.averageResponseMinutes ?? 0)),
      breachRate: instances === 0 ? 0 : Number(((breached / instances) * 100).toFixed(2)),
    };
  }

  async warranty(user: SessionUser, query: WarrantyReportDto) {
    const organizationId = this.org(user);
    const { from, to } = this.range(query);
    const conditions = [eq(warrantyClaims.organizationId, organizationId), gte(warrantyClaims.claimedAt, from), lte(warrantyClaims.claimedAt, to)];
    if (query.policyId) {
      conditions.push(sql`EXISTS (
        SELECT 1 FROM service_cases c
        INNER JOIN warranty_registrations wr ON wr.product_registration_id = c.registration_id
        WHERE c.id = ${warrantyClaims.caseId} AND wr.policy_id = ${query.policyId}
      )`);
    }
    const [totals] = await this.db.select({
      claims: sql<number>`count(*)`,
      approved: sql<number>`SUM(CASE WHEN status='APPROVED' THEN 1 ELSE 0 END)`,
      rejected: sql<number>`SUM(CASE WHEN status='REJECTED' THEN 1 ELSE 0 END)`,
      partial: sql<number>`SUM(CASE WHEN status='PARTIAL' THEN 1 ELSE 0 END)`,
      approvedAmount: sql<string>`COALESCE(SUM(${warrantyClaims.amountApproved}), 0)`,
    }).from(warrantyClaims).where(and(...conditions));

    const decisions = await this.db.select({ reasons: warrantyDecisions.reasons })
      .from(warrantyDecisions)
      .innerJoin(warrantyClaims, eq(warrantyDecisions.claimId, warrantyClaims.id))
      .where(and(eq(warrantyDecisions.organizationId, organizationId), gte(warrantyClaims.claimedAt, from), lte(warrantyClaims.claimedAt, to)));
    const counts = new Map<string, number>();
    for (const decision of decisions) {
      const codes = (decision.reasons as { reasonCodes?: string[] } | null)?.reasonCodes ?? [];
      for (const code of codes) counts.set(code, (counts.get(code) ?? 0) + 1);
    }
    const topReasons = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([code, count]) => ({ code, count }));
    return {
      claims: Number(totals?.claims ?? 0),
      approved: Number(totals?.approved ?? 0),
      rejected: Number(totals?.rejected ?? 0),
      partial: Number(totals?.partial ?? 0),
      approvedAmount: Number(totals?.approvedAmount ?? 0).toFixed(2),
      topReasons,
    };
  }

  async inventory(user: SessionUser, query: InventoryReportDto) {
    const organizationId = this.org(user);
    const { from, to } = this.range({ from: query.from, to: query.to });
    const value = await this.inventoryValue(organizationId, query.warehouseId);
    const movementConditions = [eq(inventoryMovements.organizationId, organizationId), gte(inventoryMovements.createdAt, from), lte(inventoryMovements.createdAt, to)];
    if (query.warehouseId) movementConditions.push(eq(inventoryMovements.warehouseId, query.warehouseId));
    const byType = await this.db.select({
      key: inventoryMovements.type,
      count: sql<number>`count(*)`,
      quantity: sql<number>`SUM(${inventoryMovements.quantity})`,
    }).from(inventoryMovements).where(and(...movementConditions)).groupBy(inventoryMovements.type);
    const [shrink] = await this.db.select({
      value: sql<string>`COALESCE(SUM(CASE WHEN ${inventoryMovements.quantity} < 0 THEN ABS(${inventoryMovements.quantity}) * ${inventoryMovements.unitCost} ELSE 0 END), 0)`,
    }).from(inventoryMovements).where(and(...movementConditions, eq(inventoryMovements.type, 'ADJUSTMENT')));
    const lowStock = await this.db.select({ count: sql<number>`count(*)` }).from(inventoryBalances)
      .innerJoin(parts, eq(inventoryBalances.partId, parts.id))
      .where(and(
        eq(inventoryBalances.organizationId, organizationId),
        query.warehouseId ? eq(inventoryBalances.warehouseId, query.warehouseId) : sql`1 = 1`,
        sql`(${inventoryBalances.quantityOnHand} - ${inventoryBalances.quantityReserved}) <= ${parts.reorderPoint}`,
      ));
    return {
      onHandValue: value.onHandValue.toFixed(2),
      lowStock: Number(lowStock[0]?.count ?? 0),
      movementsByType: byType.map((row) => ({ type: row.key, count: Number(row.count), quantity: Number(row.quantity) })),
      shrinkage: Number(shrink?.value ?? 0).toFixed(2),
    };
  }

  async techniciansReport(user: SessionUser, query: TechniciansReportDto) {
    const organizationId = this.org(user);
    const { from, to } = this.range(query);
    const conditions = [eq(workOrders.organizationId, organizationId), gte(workOrders.createdAt, from), lte(workOrders.createdAt, to)];
    if (query.technicianId) conditions.push(eq(workOrders.technicianId, query.technicianId));
    const rows = await this.db.select({
      technicianId: technicians.id,
      employeeCode: technicians.employeeCode,
      jobs: sql<number>`count(${workOrders.id})`,
      completed: sql<number>`SUM(CASE WHEN ${workOrders.status} = 'COMPLETED' THEN 1 ELSE 0 END)`,
      actualMinutes: sql<number>`COALESCE(SUM(${workOrders.actualMinutes}), 0)`,
      averageMinutes: sql<number>`AVG(${workOrders.actualMinutes})`,
    })
      .from(technicians)
      .leftJoin(workOrders, and(eq(workOrders.technicianId, technicians.id), and(...conditions)))
      .where(eq(technicians.organizationId, organizationId))
      .groupBy(technicians.id, technicians.employeeCode);

    const ratings = await this.db.select({
      technicianId: workOrders.technicianId,
      rating: sql<number>`AVG(${serviceFeedback.rating})`,
    }).from(serviceFeedback)
      .innerJoin(workOrders, eq(serviceFeedback.workOrderId, workOrders.id))
      .where(and(eq(serviceFeedback.organizationId, organizationId), gte(serviceFeedback.createdAt, from), lte(serviceFeedback.createdAt, to)))
      .groupBy(workOrders.technicianId);
    const ratingMap = new Map(ratings.map((row) => [row.technicianId, Number(row.rating)]));
    const availableMinutes = this.workingDays(from, to) * 8 * 60;
    return {
      range: { from: from.toISOString(), to: to.toISOString() },
      series: rows.map((row) => {
        const actual = Number(row.actualMinutes ?? 0);
        return {
          technicianId: row.technicianId,
          employeeCode: row.employeeCode,
          jobs: Number(row.jobs ?? 0),
          completed: Number(row.completed ?? 0),
          averageMinutes: Math.round(Number(row.averageMinutes ?? 0)),
          rating: ratingMap.get(row.technicianId) ?? null,
          utilization: availableMinutes === 0 ? 0 : Number(((actual / availableMinutes) * 100).toFixed(2)),
        };
      }),
    };
  }

  async customers(user: SessionUser, query: ReportRangeDto) {
    const organizationId = this.org(user);
    const { from, to } = this.range(query);
    const newCustomers = await this.db.select({ count: sql<number>`count(*)` })
      .from(users)
      .innerJoin(userRoles, eq(userRoles.userId, users.id))
      .innerJoin(roles, eq(userRoles.roleId, roles.id))
      .where(and(eq(users.organizationId, organizationId), eq(roles.key, 'CUSTOMER'), gte(users.createdAt, from), lte(users.createdAt, to)));
    const repeat = await this.db.select({ customerUserId: serviceCases.customerUserId, count: sql<number>`count(*)` })
      .from(serviceCases)
      .where(and(eq(serviceCases.organizationId, organizationId), gte(serviceCases.createdAt, from), lte(serviceCases.createdAt, to)))
      .groupBy(serviceCases.customerUserId)
      .having(sql`count(*) > 1`);
    const [satisfaction] = await this.db.select({ rating: sql<number>`AVG(${serviceFeedback.rating})` })
      .from(serviceFeedback)
      .where(and(eq(serviceFeedback.organizationId, organizationId), gte(serviceFeedback.createdAt, from), lte(serviceFeedback.createdAt, to)));
    return {
      newCustomers: Number(newCustomers[0]?.count ?? 0),
      repeatCases: repeat.length,
      satisfaction: Number(satisfaction?.rating ?? 0),
    };
  }

  // ---- exports ----
  async createExport(user: SessionUser, dto: ExportReportDto) {
    const organizationId = this.org(user);
    if (dto.format !== 'csv') {
      throw new ApiException('VALIDATION_FAILED', 400, 'Only csv export is available in this build', { field: 'format' });
    }
    const rows = await this.exportRows(user, dto.type, dto.filters ?? {});
    const csv = this.toCsv(rows);
    const fileId = newId();
    const key = `${organizationId}/exports/${fileId}.csv`;
    await this.storage.uploadObject(key, Buffer.from(csv, 'utf8'), 'text/csv');
    await this.db.insert(files).values({
      id: fileId,
      organizationId,
      storageKey: key,
      bucket: this.storage.bucket,
      originalName: `${dto.type}-export.csv`,
      mimeType: 'text/csv',
      sizeBytes: Buffer.byteLength(csv),
      uploadedBy: user.id,
    });
    await this.audit.record({
      action: 'report.export.created', organizationId, entityType: 'file', entityId: fileId,
      after: { type: dto.type, format: dto.format, rows: rows.length },
    });
    markAudited();
    return { jobId: fileId, fileId, status: 'READY' };
  }

  async getExport(user: SessionUser, jobId: string) {
    const organizationId = this.org(user);
    const [row] = await this.db.select().from(files)
      .where(and(eq(files.id, jobId), eq(files.organizationId, organizationId))).limit(1);
    if (!row) throw new ApiException('NOT_FOUND', 404, 'Export not found');
    const signed = await this.storage.presignDownload(row.storageKey, 600, {
      contentType: row.mimeType,
      fileName: row.originalName,
    });
    return { jobId, status: 'READY', fileId: row.id, url: signed.url, expiresAt: signed.expiresAt };
  }

  async exportAudit(user: SessionUser, from: string, to: string, filters: Record<string, string> = {}) {
    const rows = await this.auditRows(user, { from, to, ...filters });
    const csv = this.toCsv(rows);
    const organizationId = this.org(user);
    const fileId = newId();
    const key = `${organizationId}/exports/${fileId}.csv`;
    await this.storage.uploadObject(key, Buffer.from(csv, 'utf8'), 'text/csv');
    await this.db.insert(files).values({
      id: fileId, organizationId, storageKey: key, bucket: this.storage.bucket,
      originalName: 'audit-export.csv', mimeType: 'text/csv', sizeBytes: Buffer.byteLength(csv), uploadedBy: user.id,
    });
    await this.audit.record({
      action: 'audit.export.created', organizationId, entityType: 'file', entityId: fileId,
      after: { from, to, rows: rows.length },
    });
    markAudited();
    return { jobId: fileId, status: 'READY' };
  }

  private async exportRows(user: SessionUser, type: string, filters: Record<string, string>): Promise<Array<Record<string, unknown>>> {
    switch (type) {
      case 'cases': {
        const result = await this.cases(user, { ...filters, groupBy: filters.groupBy ?? 'status' });
        return result.series.map((row) => ({ group: row.key, count: row.count }));
      }
      case 'work-orders': {
        const result = await this.workOrders(user, { ...filters, groupBy: filters.groupBy ?? 'status' });
        return result.series.map((row) => ({ group: row.key, count: row.count }));
      }
      case 'sla': return [await this.sla(user, filters)];
      case 'warranty': return [await this.warranty(user, filters)];
      case 'inventory': return [await this.inventory(user, filters)];
      case 'technicians': {
        const result = await this.techniciansReport(user, filters);
        return result.series as unknown as Array<Record<string, unknown>>;
      }
      case 'customers': return [await this.customers(user, filters)];
      case 'audit': return this.auditRows(user, filters);
      default: throw new ApiException('VALIDATION_FAILED', 400, 'Unknown export type', { field: 'type' });
    }
  }

  private async auditRows(user: SessionUser, filters: Record<string, string>): Promise<Array<Record<string, unknown>>> {
    const organizationId = this.org(user);
    const conditions = [eq(auditLogs.organizationId, organizationId)];
    if (filters.from) conditions.push(gte(auditLogs.createdAt, new Date(filters.from)));
    if (filters.to) conditions.push(lte(auditLogs.createdAt, new Date(filters.to)));
    if (filters.action) conditions.push(eq(auditLogs.action, filters.action));
    if (filters.entityType) conditions.push(eq(auditLogs.entityType, filters.entityType));
    if (filters.entityId) conditions.push(eq(auditLogs.entityId, filters.entityId));
    if (filters.actorUserId) conditions.push(eq(auditLogs.actorUserId, filters.actorUserId));
    const rows = await this.db.select().from(auditLogs).where(and(...conditions))
      .orderBy(desc(auditLogs.createdAt)).limit(10_000);
    return rows.map((row) => ({
      id: row.id,
      createdAt: row.createdAt.toISOString(),
      actorUserId: row.actorUserId,
      action: row.action,
      entityType: row.entityType,
      entityId: row.entityId,
      requestId: row.requestId,
      ip: row.ip,
    }));
  }

  private toCsv(rows: Array<Record<string, unknown>>): string {
    if (rows.length === 0) return '';
    const headers = [...new Set(rows.flatMap((row) => Object.keys(row)))];
    const escape = (value: unknown): string => {
      if (value === null || value === undefined) return '';
      const text = typeof value === 'object' ? JSON.stringify(value) : String(value);
      return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
    };
    return [headers.join(','), ...rows.map((row) => headers.map((header) => escape(row[header])).join(','))].join('\n');
  }

  private async mttr(organizationId: string, from: Date, to: Date): Promise<number> {
    const [row] = await this.db.select({
      minutes: sql<number>`AVG(TIMESTAMPDIFF(MINUTE, ${serviceCases.createdAt}, ${serviceCases.resolvedAt}))`,
    }).from(serviceCases).where(and(
      eq(serviceCases.organizationId, organizationId),
      gte(serviceCases.createdAt, from),
      lte(serviceCases.createdAt, to),
      sql`${serviceCases.resolvedAt} IS NOT NULL`,
    ));
    return Math.round(Number(row?.minutes ?? 0));
  }

  private async firstTimeFixRate(organizationId: string, from: Date, to: Date): Promise<number> {
    const completed = await this.db.select({
      caseId: workOrders.caseId,
      count: sql<number>`count(*)`,
    }).from(workOrders).where(and(
      eq(workOrders.organizationId, organizationId),
      gte(workOrders.createdAt, from),
      lte(workOrders.createdAt, to),
      eq(workOrders.status, 'COMPLETED'),
      sql`${workOrders.caseId} IS NOT NULL`,
    )).groupBy(workOrders.caseId);
    if (completed.length === 0) return 0;
    const single = completed.filter((row) => Number(row.count) === 1).length;
    return Number(((single / completed.length) * 100).toFixed(2));
  }

  private async inventoryValue(organizationId: string, warehouseId?: string): Promise<{ onHandValue: number; lowStock: number }> {
    const conditions = [eq(inventoryBalances.organizationId, organizationId)];
    if (warehouseId) conditions.push(eq(inventoryBalances.warehouseId, warehouseId));
    const [value] = await this.db.select({
      total: sql<string>`COALESCE(SUM(${inventoryBalances.quantityOnHand} * ${parts.unitCost}), 0)`,
    }).from(inventoryBalances).innerJoin(parts, eq(inventoryBalances.partId, parts.id)).where(and(...conditions));
    const [low] = await this.db.select({ count: sql<number>`count(*)` })
      .from(inventoryBalances).innerJoin(parts, eq(inventoryBalances.partId, parts.id))
      .where(and(...conditions, sql`(${inventoryBalances.quantityOnHand} - ${inventoryBalances.quantityReserved}) <= ${parts.reorderPoint}`));
    return { onHandValue: Number(value?.total ?? 0), lowStock: Number(low?.count ?? 0) };
  }

  private workingDays(from: Date, to: Date): number {
    let count = 0;
    const cursor = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate()));
    const end = Date.UTC(to.getUTCFullYear(), to.getUTCMonth(), to.getUTCDate());
    while (cursor.getTime() <= end) {
      const day = cursor.getUTCDay();
      if (day !== 0 && day !== 6) count += 1;
      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }
    return count;
  }

  /** Portal dashboard summary for the signed-in customer. */
  async portalSummary(user: SessionUser) {
    const organizationId = this.org(user);
    const [cases] = await this.db.select({
      total: sql<number>`count(*)`,
      open: sql<number>`SUM(CASE WHEN status IN (${sql.raw(OPEN_CASE_STATUSES.map((s) => `'${s}'`).join(','))}) THEN 1 ELSE 0 END)`,
    }).from(serviceCases).where(and(eq(serviceCases.organizationId, organizationId), eq(serviceCases.customerUserId, user.id)));
    const [warranty] = await this.db.select({ active: sql<number>`count(*)` }).from(warrantyRegistrations)
      .innerJoin(productRegistrations, eq(warrantyRegistrations.productRegistrationId, productRegistrations.id))
      .where(and(
        eq(warrantyRegistrations.organizationId, organizationId),
        eq(productRegistrations.customerUserId, user.id),
        eq(warrantyRegistrations.status, 'ACTIVE'),
      ));
    const [workOrdersOpen] = await this.db.select({ open: sql<number>`count(*)` }).from(workOrders)
      .where(and(
        eq(workOrders.organizationId, organizationId),
        inArray(workOrders.status, ['ASSIGNED', 'ACCEPTED', 'IN_PROGRESS', 'ON_HOLD']),
        sql`EXISTS (SELECT 1 FROM service_cases c WHERE c.id = ${workOrders.caseId} AND c.customer_user_id = ${user.id})`,
      ));
    return {
      cases: { total: Number(cases?.total ?? 0), open: Number(cases?.open ?? 0) },
      activeWarranties: Number(warranty?.active ?? 0),
      openWorkOrders: Number(workOrdersOpen?.open ?? 0),
    };
  }
}
