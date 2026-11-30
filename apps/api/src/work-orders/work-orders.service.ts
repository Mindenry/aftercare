import { Inject, Injectable } from '@nestjs/common';
import {
  PERMISSIONS,
  ROLE_PERMISSIONS,
  WORK_ORDER_TRANSITIONS,
  type Role,
  type SessionUser,
  type WorkOrderStatus,
} from '@aftercare/shared';
import { randomUUID } from 'node:crypto';
import { and, desc, eq, gte, inArray, isNull, lte, or, sql } from 'drizzle-orm';
import {
  inventoryBalances,
  inventoryMovements,
  inventoryReservations,
  outboxEvents,
  parts,
  repairDiagnoses,
  repairResults,
  serviceAppointments,
  serviceCases,
  serviceReports,
  technicians,
  userRoles,
  roles,
  workOrderParts,
  workOrderStatusHistory,
  workOrderTasks,
  workOrders,
  type Database,
} from '@aftercare/db';
import { ApiException } from '../common/api-error';
import { DB } from '../common/platform/tokens';
import { newId } from '../common/ids';
import { markAudited } from '../common/async-context';
import { AuditService } from '../audit/audit.service';
import { TenancyService } from '../tenancy/tenancy.service';
import { IdempotencyService } from '../common/idempotency.service';
import { normalizePagination, pageOf } from '../common/pagination';
import { NotificationsService } from '../notifications/notifications.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import type {
  AddPartDto,
  ConfirmationDto,
  CreateWorkOrderDto,
  DiagnosisDto,
  ListWorkOrdersQueryDto,
  ReportDto,
  ResultDto,
  TransitionWorkOrderDto,
  UpdateReportDto,
  UpdateTaskDto,
  UpdateWorkOrderDto,
} from './dto/work-order.dto';

type Tx = Parameters<Parameters<Database['transaction']>[0]>[0];

@Injectable()
export class WorkOrdersService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly tenancy: TenancyService,
    private readonly audit: AuditService,
    private readonly idempotency: IdempotencyService,
    private readonly notifications: NotificationsService,
    private readonly realtime: RealtimeGateway,
  ) {}

  private org(user: SessionUser): string {
    return this.tenancy.organizationId(user);
  }

  async list(user: SessionUser, query: ListWorkOrdersQueryDto) {
    const organizationId = this.org(user);
    const p = normalizePagination(query, 'createdAt');
    const conditions = [eq(workOrders.organizationId, organizationId)];
    if (query.status) conditions.push(eq(workOrders.status, query.status));
    if (query.type) conditions.push(eq(workOrders.type, query.type));
    if (query.priority) conditions.push(eq(workOrders.priority, query.priority));
    if (query.technicianId) conditions.push(eq(workOrders.technicianId, query.technicianId));
    if (query.caseId) conditions.push(eq(workOrders.caseId, query.caseId));
    if (query.from) conditions.push(gte(workOrders.scheduledStart, new Date(query.from)));
    if (query.to) conditions.push(lte(workOrders.scheduledStart, new Date(query.to)));
    if (query.updatedSince) conditions.push(gte(workOrders.updatedAt, new Date(query.updatedSince)));
    if (query.search) conditions.push(or(
      sql`${workOrders.title} LIKE ${`%${query.search}%`}`,
      sql`${workOrders.woNumber} LIKE ${`%${query.search}%`}`,
    )!);
    if (query.mine === 'true') {
      const technician = await this.technicianForUser(organizationId, user.id);
      conditions.push(technician ? eq(workOrders.technicianId, technician.id) : sql`1 = 0`);
    }
    const where = and(...conditions);
    const [rows, total] = await Promise.all([
      this.db.select().from(workOrders).where(where).orderBy(desc(workOrders.createdAt)).limit(p.pageSize).offset(p.offset),
      this.db.select({ count: sql<number>`count(*)` }).from(workOrders).where(where),
    ]);
    return pageOf(rows, Number(total[0]?.count ?? 0), p);
  }

  async create(user: SessionUser, dto: CreateWorkOrderDto, key?: string) {
    const organizationId = this.org(user);
    return this.idempotency.run(key, 'POST:/work-orders', organizationId, user.id, async () => {
      if (dto.type === 'REPAIR' && !dto.caseId) {
        throw new ApiException('VALIDATION_FAILED', 400, 'A repair work order requires caseId', { field: 'caseId' });
      }
      let serviceCase: typeof serviceCases.$inferSelect | undefined;
      if (dto.caseId) {
        [serviceCase] = await this.db.select().from(serviceCases)
          .where(and(eq(serviceCases.id, dto.caseId), eq(serviceCases.organizationId, organizationId))).limit(1);
        if (!serviceCase) throw new ApiException('NOT_FOUND', 404, 'Case not found');
      }

      const id = newId();
      const woNumber = `WO-${new Date().getUTCFullYear()}-${randomUUID().slice(0, 6).toUpperCase()}`;
      await this.db.transaction(async (tx) => {
        await tx.insert(workOrders).values({
          id,
          organizationId,
          woNumber,
          caseId: dto.caseId ?? null,
          title: dto.title,
          type: dto.type,
          status: 'DRAFT',
          priority: dto.priority,
          description: dto.description ?? null,
          serviceAddress: dto.serviceAddress,
          serviceCity: dto.serviceCity ?? null,
          servicePostalCode: dto.servicePostalCode ?? null,
          serviceLat: dto.serviceLat !== undefined ? dto.serviceLat.toFixed(7) : null,
          serviceLng: dto.serviceLng !== undefined ? dto.serviceLng.toFixed(7) : null,
          scheduledStart: dto.scheduledStart ? new Date(dto.scheduledStart) : null,
          scheduledEnd: dto.scheduledEnd ? new Date(dto.scheduledEnd) : null,
          estimatedMinutes: dto.estimatedMinutes ?? null,
          createdBy: user.id,
        });
        await tx.insert(workOrderStatusHistory).values({
          id: newId(), organizationId, workOrderId: id, fromStatus: null, toStatus: 'DRAFT', changedBy: user.id,
        });
        if (dto.taskTitles?.length) {
          await tx.insert(workOrderTasks).values(dto.taskTitles.map((title, index) => ({
            id: newId(), organizationId, workOrderId: id, title, sortOrder: index,
          })));
        }
        await tx.insert(outboxEvents).values({
          id: newId(), organizationId, aggregateType: 'work_order', aggregateId: id,
          eventType: 'work_order.created', payload: { workOrderId: id, woNumber }, status: 'PENDING',
        });
        await this.audit.record({
          action: 'work_order.created', organizationId, entityType: 'work_order', entityId: id, after: { woNumber, ...dto },
        }, tx as unknown as Pick<Database, 'insert'>);
      });
      markAudited();
      this.realtime.emitToOrganization(organizationId, 'work_order.created', { id, woNumber });
      return this.get(user, id);
    });
  }

  async get(user: SessionUser, id: string, include?: string) {
    const organizationId = this.org(user);
    const [row] = await this.db.select().from(workOrders)
      .where(and(eq(workOrders.id, id), eq(workOrders.organizationId, organizationId))).limit(1);
    if (!row) throw new ApiException('NOT_FOUND', 404, 'Work order not found');
    const result: Record<string, unknown> = { ...row };
    const includes = new Set((include ?? '').split(',').filter(Boolean));
    if (includes.has('tasks')) result.tasks = await this.db.select().from(workOrderTasks).where(eq(workOrderTasks.workOrderId, id)).orderBy(workOrderTasks.sortOrder);
    if (includes.has('parts')) result.parts = await this.db.select().from(workOrderParts).where(eq(workOrderParts.workOrderId, id));
    if (includes.has('diagnoses')) result.diagnoses = await this.db.select().from(repairDiagnoses).where(eq(repairDiagnoses.workOrderId, id)).orderBy(repairDiagnoses.createdAt);
    if (includes.has('result')) result.results = await this.db.select().from(repairResults).where(eq(repairResults.workOrderId, id));
    if (includes.has('appointments')) result.appointments = await this.db.select().from(serviceAppointments).where(eq(serviceAppointments.workOrderId, id));
    if (includes.has('report')) {
      const [report] = await this.db.select().from(serviceReports).where(eq(serviceReports.workOrderId, id)).limit(1);
      result.report = report ?? null;
    }
    if (includes.has('history')) result.history = await this.db.select().from(workOrderStatusHistory).where(eq(workOrderStatusHistory.workOrderId, id)).orderBy(workOrderStatusHistory.createdAt);
    return result;
  }

  async update(user: SessionUser, id: string, dto: UpdateWorkOrderDto, ifMatch?: string) {
    const organizationId = this.org(user);
    const before = await this.require(organizationId, id);
    this.assertVersion(before.version, ifMatch);
    if (['COMPLETED', 'CANCELLED'].includes(before.status)) throw new ApiException('CONFLICT', 409, 'Work order is closed');
    await this.db.update(workOrders).set({
      ...(dto.title !== undefined ? { title: dto.title } : {}),
      ...(dto.description !== undefined ? { description: dto.description } : {}),
      ...(dto.priority !== undefined ? { priority: dto.priority } : {}),
      ...(dto.serviceAddress !== undefined ? { serviceAddress: dto.serviceAddress } : {}),
      ...(dto.serviceCity !== undefined ? { serviceCity: dto.serviceCity } : {}),
      ...(dto.servicePostalCode !== undefined ? { servicePostalCode: dto.servicePostalCode } : {}),
      ...(dto.serviceLat !== undefined ? { serviceLat: dto.serviceLat.toFixed(7) } : {}),
      ...(dto.serviceLng !== undefined ? { serviceLng: dto.serviceLng.toFixed(7) } : {}),
      ...(dto.scheduledStart !== undefined ? { scheduledStart: new Date(dto.scheduledStart) } : {}),
      ...(dto.scheduledEnd !== undefined ? { scheduledEnd: new Date(dto.scheduledEnd) } : {}),
      ...(dto.estimatedMinutes !== undefined ? { estimatedMinutes: dto.estimatedMinutes } : {}),
      version: before.version + 1,
      updatedAt: new Date(),
    }).where(eq(workOrders.id, id));
    await this.audit.record({ action: 'work_order.updated', organizationId: before.organizationId, entityType: 'work_order', entityId: id, before, after: dto });
    markAudited();
    return this.get(user, id);
  }

  async transition(user: SessionUser, id: string, dto: TransitionWorkOrderDto, ifMatch?: string) {
    const organizationId = this.org(user);
    const before = await this.require(organizationId, id);
    this.assertVersion(before.version, ifMatch);
    const allowed = WORK_ORDER_TRANSITIONS[before.status as WorkOrderStatus]?.[dto.to as WorkOrderStatus];
    if (!allowed) throw new ApiException('INVALID_TRANSITION', 409, `Cannot move from ${before.status} to ${dto.to}`);
    if (!user.isPlatformAdmin && !allowed.some((role) => user.roles.includes(role))) {
      throw new ApiException('FORBIDDEN', 403, 'Your role cannot perform this transition', { to: dto.to });
    }
    if (['COMPLETED', 'FAILED_INSPECTION'].includes(dto.to) && !user.permissions.includes(PERMISSIONS.WORK_ORDER_INSPECT)) {
      throw new ApiException('FORBIDDEN', 403, 'work_order:inspect is required');
    }
    if (['ACCEPTED', 'EN_ROUTE', 'ON_SITE', 'IN_PROGRESS', 'PENDING_INSPECTION'].includes(dto.to)
      && !user.permissions.includes(PERMISSIONS.WORK_ORDER_EXECUTE) && !user.permissions.includes(PERMISSIONS.WORK_ORDER_WRITE)) {
      throw new ApiException('FORBIDDEN', 403, 'work_order:execute is required');
    }

    const now = new Date();
    let actualMinutes = before.actualMinutes;
    if (dto.to === 'COMPLETED') {
      const [result] = await this.db.select().from(repairResults).where(eq(repairResults.workOrderId, id)).orderBy(desc(repairResults.createdAt)).limit(1);
      if (result?.laborMinutes) actualMinutes = result.laborMinutes;
    }
    const patch: Record<string, unknown> = {
      status: dto.to,
      version: before.version + 1,
      updatedAt: now,
      ...(dto.to === 'COMPLETED' ? { completedAt: now, ...(actualMinutes !== null ? { actualMinutes } : {}) } : {}),
    };

    await this.db.transaction(async (tx) => {
      await tx.update(workOrders).set(patch).where(eq(workOrders.id, id));
      await tx.insert(workOrderStatusHistory).values({
        id: newId(), organizationId, workOrderId: id, fromStatus: before.status, toStatus: dto.to,
        changedBy: user.id, reason: dto.reason ?? dto.note ?? null,
      });
      await tx.insert(outboxEvents).values({
        id: newId(), organizationId, aggregateType: 'work_order', aggregateId: id,
        eventType: 'work_order.transitioned', payload: { workOrderId: id, from: before.status, to: dto.to }, status: 'PENDING',
      });
      if (dto.to === 'COMPLETED') {
        const [report] = await tx.select({ id: serviceReports.id }).from(serviceReports).where(eq(serviceReports.workOrderId, id)).limit(1);
        if (!report) {
          await tx.insert(serviceReports).values({
            id: newId(), organizationId, workOrderId: id,
            reportNumber: `SR-${new Date().getUTCFullYear()}-${randomUUID().slice(0, 6).toUpperCase()}`,
            summary: before.description ?? before.title,
          });
        }
      }
      await this.audit.record({
        action: 'work_order.transitioned', organizationId, entityType: 'work_order', entityId: id,
        before: { status: before.status }, after: { status: dto.to, reason: dto.reason ?? null },
      }, tx as unknown as Pick<Database, 'insert'>);
    });
    markAudited();

    if (before.caseId) {
      const [serviceCase] = await this.db.select().from(serviceCases).where(eq(serviceCases.id, before.caseId)).limit(1);
      if (serviceCase) {
        await this.notifications.notify(this.db, {
          organizationId, userIds: [serviceCase.customerUserId], type: dto.to === 'COMPLETED' ? 'work_order.completed' : 'work_order.transitioned',
          title: `Work order ${before.woNumber} is now ${dto.to}`, link: `/portal/cases/${before.caseId}`,
        });
      }
    }
    this.realtime.emitToOrganization(organizationId, 'work_order.transitioned', { id, from: before.status, to: dto.to });
    return this.get(user, id);
  }

  async inspect(user: SessionUser, id: string, result: 'PASS' | 'FAIL', notes?: string, version?: number) {
    const organizationId = this.org(user);
    const before = await this.require(organizationId, id);
    if (before.status !== 'PENDING_INSPECTION') throw new ApiException('CONFLICT', 409, 'Work order is not pending inspection');
    if (version !== undefined) this.assertVersion(before.version, String(version));
    const [repair] = await this.db.select({ id: repairResults.id }).from(repairResults).where(eq(repairResults.workOrderId, id)).limit(1);
    if (result === 'PASS' && !repair) throw new ApiException('CONFLICT', 409, 'A repair result is required before passing inspection');
    return this.transition(user, id, {
      to: result === 'PASS' ? 'COMPLETED' : 'FAILED_INSPECTION',
      reason: notes,
      note: notes,
    }, String(before.version));
  }

  // ---- tasks ----
  async listTasks(user: SessionUser, id: string) {
    await this.require(this.org(user), id);
    const rows = await this.db.select().from(workOrderTasks).where(eq(workOrderTasks.workOrderId, id)).orderBy(workOrderTasks.sortOrder);
    return pageOf(rows, rows.length, normalizePagination({ pageSize: 100 }, 'sortOrder'));
  }

  async addTask(user: SessionUser, id: string, dto: UpdateTaskDto & { title: string }) {
    const organizationId = this.org(user);
    const before = await this.require(organizationId, id);
    this.assertMutable(before.status);
    const taskId = newId();
    await this.db.insert(workOrderTasks).values({
      id: taskId, organizationId, workOrderId: id, title: dto.title,
      description: dto.description ?? null, sortOrder: dto.sortOrder ?? 0,
    });
    await this.audit.record({ action: 'work_order_task.created', organizationId, entityType: 'work_order', entityId: id, after: dto });
    markAudited();
    const [row] = await this.db.select().from(workOrderTasks).where(eq(workOrderTasks.id, taskId)).limit(1);
    return row;
  }

  async updateTask(user: SessionUser, id: string, taskId: string, dto: UpdateTaskDto) {
    const organizationId = this.org(user);
    const before = await this.require(organizationId, id);
    this.assertMutable(before.status);
    await this.findTask(id, taskId);
    await this.db.update(workOrderTasks).set({
      ...(dto.title !== undefined ? { title: dto.title } : {}),
      ...(dto.description !== undefined ? { description: dto.description } : {}),
      ...(dto.sortOrder !== undefined ? { sortOrder: dto.sortOrder } : {}),
    }).where(eq(workOrderTasks.id, taskId));
    await this.audit.record({ action: 'work_order_task.updated', organizationId, entityType: 'work_order', entityId: id, after: dto });
    markAudited();
    const [row] = await this.db.select().from(workOrderTasks).where(eq(workOrderTasks.id, taskId)).limit(1);
    return row;
  }

  async removeTask(user: SessionUser, id: string, taskId: string) {
    const organizationId = this.org(user);
    const before = await this.require(organizationId, id);
    this.assertMutable(before.status);
    await this.findTask(id, taskId);
    await this.db.delete(workOrderTasks).where(eq(workOrderTasks.id, taskId));
    await this.audit.record({ action: 'work_order_task.deleted', organizationId, entityType: 'work_order', entityId: id });
    markAudited();
  }

  async completeTask(user: SessionUser, id: string, taskId: string, isDone: boolean) {
    const organizationId = this.org(user);
    await this.require(organizationId, id);
    const task = await this.findTask(id, taskId);
    await this.db.update(workOrderTasks).set({
      isDone,
      doneAt: isDone ? new Date() : null,
      doneBy: isDone ? user.id : null,
    }).where(eq(workOrderTasks.id, taskId));
    await this.audit.record({ action: 'work_order_task.completed', organizationId, entityType: 'work_order', entityId: id, after: { taskId, isDone } });
    markAudited();
    void task;
    const [row] = await this.db.select().from(workOrderTasks).where(eq(workOrderTasks.id, taskId)).limit(1);
    return row;
  }

  // ---- diagnoses / results ----
  async listDiagnoses(user: SessionUser, id: string) {
    await this.require(this.org(user), id);
    const rows = await this.db.select().from(repairDiagnoses).where(eq(repairDiagnoses.workOrderId, id)).orderBy(desc(repairDiagnoses.createdAt));
    return pageOf(rows, rows.length, normalizePagination({ pageSize: 100 }, 'createdAt'));
  }

  async addDiagnosis(user: SessionUser, id: string, dto: DiagnosisDto) {
    const organizationId = this.org(user);
    const before = await this.require(organizationId, id);
    this.assertMutable(before.status);
    const diagnosisId = newId();
    await this.db.insert(repairDiagnoses).values({
      id: diagnosisId, organizationId, workOrderId: id,
      symptoms: dto.symptoms, findings: dto.findings, diagnosis: dto.diagnosis,
      recommendedAction: dto.recommendedAction, createdBy: user.id,
    });
    await this.audit.record({ action: 'work_order_diagnosis.created', organizationId, entityType: 'work_order', entityId: id });
    markAudited();
    const [row] = await this.db.select().from(repairDiagnoses).where(eq(repairDiagnoses.id, diagnosisId)).limit(1);
    return row;
  }

  async listResults(user: SessionUser, id: string) {
    await this.require(this.org(user), id);
    const rows = await this.db.select().from(repairResults).where(eq(repairResults.workOrderId, id)).orderBy(desc(repairResults.createdAt));
    return pageOf(rows, rows.length, normalizePagination({ pageSize: 100 }, 'createdAt'));
  }

  async addResult(user: SessionUser, id: string, dto: ResultDto) {
    const organizationId = this.org(user);
    const before = await this.require(organizationId, id);
    this.assertMutable(before.status);
    const [existing] = await this.db.select({ id: repairResults.id }).from(repairResults).where(eq(repairResults.workOrderId, id)).limit(1);
    if (existing) throw new ApiException('CONFLICT', 409, 'A repair result already exists');
    const resultId = newId();
    await this.db.insert(repairResults).values({
      id: resultId, organizationId, workOrderId: id,
      workPerformed: dto.workPerformed, rootCause: dto.rootCause, resolution: dto.resolution,
      laborMinutes: dto.laborMinutes ?? null,
      partsCost: (dto.partsCost ?? 0).toFixed(2), createdBy: user.id,
    });
    await this.audit.record({ action: 'work_order_result.created', organizationId, entityType: 'work_order', entityId: id });
    markAudited();
    const [row] = await this.db.select().from(repairResults).where(eq(repairResults.id, resultId)).limit(1);
    return row;
  }

  async updateResult(user: SessionUser, id: string, resultId: string, dto: Partial<ResultDto>) {
    const organizationId = this.org(user);
    const before = await this.require(organizationId, id);
    if (['COMPLETED', 'CANCELLED'].includes(before.status)) throw new ApiException('CONFLICT', 409, 'Work order is closed');
    const [row] = await this.db.select().from(repairResults).where(and(eq(repairResults.id, resultId), eq(repairResults.workOrderId, id))).limit(1);
    if (!row) throw new ApiException('NOT_FOUND', 404, 'Repair result not found');
    await this.db.update(repairResults).set({
      ...(dto.workPerformed !== undefined ? { workPerformed: dto.workPerformed } : {}),
      ...(dto.rootCause !== undefined ? { rootCause: dto.rootCause } : {}),
      ...(dto.resolution !== undefined ? { resolution: dto.resolution } : {}),
      ...(dto.laborMinutes !== undefined ? { laborMinutes: dto.laborMinutes } : {}),
      ...(dto.partsCost !== undefined ? { partsCost: dto.partsCost.toFixed(2) } : {}),
    }).where(eq(repairResults.id, resultId));
    await this.audit.record({ action: 'work_order_result.updated', organizationId, entityType: 'work_order', entityId: id });
    markAudited();
    const [updated] = await this.db.select().from(repairResults).where(eq(repairResults.id, resultId)).limit(1);
    return updated;
  }

  // ---- parts ----
  async listParts(user: SessionUser, id: string) {
    await this.require(this.org(user), id);
    const rows = await this.db.select().from(workOrderParts).where(eq(workOrderParts.workOrderId, id));
    return pageOf(rows, rows.length, normalizePagination({ pageSize: 100 }, 'createdAt'));
  }

  async addPart(user: SessionUser, id: string, dto: AddPartDto) {
    const organizationId = this.org(user);
    const before = await this.require(organizationId, id);
    this.assertMutable(before.status);
    const lineId = newId();
    const reservationId = newId();

    await this.db.transaction(async (tx) => {
      const [balance] = await tx.select().from(inventoryBalances)
        .where(and(
          eq(inventoryBalances.organizationId, organizationId),
          eq(inventoryBalances.warehouseId, dto.warehouseId),
          eq(inventoryBalances.partId, dto.partId),
        )).for('update').limit(1);
      if (!balance) throw new ApiException('NOT_FOUND', 404, 'Inventory balance not found');
      if (balance.quantityOnHand - balance.quantityReserved < dto.quantity) {
        throw new ApiException('INSUFFICIENT_STOCK', 409, 'Not enough available stock');
      }
      const [part] = await tx.select().from(parts).where(and(eq(parts.id, dto.partId), eq(parts.organizationId, organizationId))).limit(1);
      if (!part) throw new ApiException('NOT_FOUND', 404, 'Part not found');

      await tx.update(inventoryBalances).set({ quantityReserved: balance.quantityReserved + dto.quantity }).where(eq(inventoryBalances.id, balance.id));
      await tx.insert(inventoryReservations).values({
        id: reservationId, organizationId, warehouseId: dto.warehouseId, partId: dto.partId,
        workOrderId: id, quantity: dto.quantity, status: 'ACTIVE', expiresAt: new Date(Date.now() + 24 * 3600 * 1000), createdBy: user.id,
      });
      await tx.insert(inventoryMovements).values({
        id: newId(), organizationId, warehouseId: dto.warehouseId, partId: dto.partId, type: 'RESERVE',
        quantity: 0, balanceAfter: balance.quantityOnHand, referenceType: 'work_order', referenceId: id, createdBy: user.id,
      });
      await tx.insert(workOrderParts).values({
        id: lineId, organizationId, workOrderId: id, partId: dto.partId, quantity: dto.quantity,
        reservationId, unitCost: part.unitCost, status: 'RESERVED',
      });
      await this.audit.record({ action: 'work_order_part.added', organizationId, entityType: 'work_order', entityId: id, after: dto }, tx as unknown as Pick<Database, 'insert'>);
    });
    markAudited();
    const [row] = await this.db.select().from(workOrderParts).where(eq(workOrderParts.id, lineId)).limit(1);
    return row;
  }

  async removePart(user: SessionUser, id: string, lineId: string) {
    const organizationId = this.org(user);
    await this.require(organizationId, id);
    const [line] = await this.db.select().from(workOrderParts).where(and(eq(workOrderParts.id, lineId), eq(workOrderParts.workOrderId, id))).limit(1);
    if (!line) throw new ApiException('NOT_FOUND', 404, 'Part line not found');
    if (line.status === 'CONSUMED') throw new ApiException('CONFLICT', 409, 'Part is already consumed');
    await this.releaseReservation(organizationId, line, user.id);
    await this.db.delete(workOrderParts).where(eq(workOrderParts.id, lineId));
    await this.audit.record({ action: 'work_order_part.removed', organizationId, entityType: 'work_order', entityId: id, before: line });
    markAudited();
  }

  async consumePart(user: SessionUser, id: string, lineId: string, quantity?: number) {
    const organizationId = this.org(user);
    await this.require(organizationId, id);
    const [line] = await this.db.select().from(workOrderParts).where(and(eq(workOrderParts.id, lineId), eq(workOrderParts.workOrderId, id))).limit(1);
    if (!line) throw new ApiException('NOT_FOUND', 404, 'Part line not found');
    if (line.status !== 'RESERVED' || !line.reservationId) throw new ApiException('CONFLICT', 409, 'Part is not reserved');
    const [reservation] = await this.db.select().from(inventoryReservations).where(eq(inventoryReservations.id, line.reservationId)).limit(1);
    if (!reservation || reservation.status !== 'ACTIVE') throw new ApiException('CONFLICT', 409, 'Reservation is not active');
    const consumeQty = Math.min(quantity ?? line.quantity, line.quantity);

    await this.db.transaction(async (tx) => {
      const [balance] = await tx.select().from(inventoryBalances)
        .where(and(eq(inventoryBalances.warehouseId, reservation.warehouseId), eq(inventoryBalances.partId, reservation.partId)))
        .for('update').limit(1);
      if (!balance || balance.quantityOnHand < consumeQty) throw new ApiException('INSUFFICIENT_STOCK', 409, 'Not enough stock to consume');
      await tx.update(inventoryBalances).set({
        quantityOnHand: balance.quantityOnHand - consumeQty,
        quantityReserved: Math.max(0, balance.quantityReserved - consumeQty),
      }).where(eq(inventoryBalances.id, balance.id));
      await tx.insert(inventoryMovements).values({
        id: newId(), organizationId, warehouseId: reservation.warehouseId, partId: reservation.partId,
        type: 'CONSUME', quantity: -consumeQty, balanceAfter: balance.quantityOnHand - consumeQty,
        referenceType: 'work_order', referenceId: id, createdBy: user.id,
      });
      await tx.update(workOrderParts).set({ status: 'CONSUMED' }).where(eq(workOrderParts.id, lineId));
      await tx.update(inventoryReservations).set({ status: 'CONSUMED', releasedAt: new Date() }).where(eq(inventoryReservations.id, reservation.id));
    });
    await this.audit.record({ action: 'work_order_part.consumed', organizationId, entityType: 'work_order', entityId: id, after: { lineId, quantity: consumeQty } });
    markAudited();
    const [row] = await this.db.select().from(workOrderParts).where(eq(workOrderParts.id, lineId)).limit(1);
    return row;
  }

  async returnPart(user: SessionUser, id: string, lineId: string, quantity: number) {
    const organizationId = this.org(user);
    await this.require(organizationId, id);
    const [line] = await this.db.select().from(workOrderParts).where(and(eq(workOrderParts.id, lineId), eq(workOrderParts.workOrderId, id))).limit(1);
    if (!line) throw new ApiException('NOT_FOUND', 404, 'Part line not found');
    if (line.status === 'RETURNED') throw new ApiException('CONFLICT', 409, 'Part is already returned');
    const [reservation] = await this.db.select().from(inventoryReservations)
      .where(line.reservationId ? eq(inventoryReservations.id, line.reservationId) : sql`1 = 0`).limit(1);
    if (!reservation) throw new ApiException('CONFLICT', 409, 'Part has no reservation');

    await this.db.transaction(async (tx) => {
      const [balance] = await tx.select().from(inventoryBalances)
        .where(and(eq(inventoryBalances.warehouseId, reservation.warehouseId), eq(inventoryBalances.partId, reservation.partId)))
        .for('update').limit(1);
      if (!balance) throw new ApiException('NOT_FOUND', 404, 'Inventory balance not found');
      await tx.update(inventoryBalances).set({ quantityOnHand: balance.quantityOnHand + quantity }).where(eq(inventoryBalances.id, balance.id));
      await tx.insert(inventoryMovements).values({
        id: newId(), organizationId, warehouseId: reservation.warehouseId, partId: reservation.partId,
        type: 'RETURN', quantity, balanceAfter: balance.quantityOnHand + quantity,
        referenceType: 'work_order', referenceId: id, createdBy: user.id,
      });
      await tx.update(workOrderParts).set({ status: 'RETURNED' }).where(eq(workOrderParts.id, lineId));
    });
    await this.audit.record({ action: 'work_order_part.returned', organizationId, entityType: 'work_order', entityId: id, after: { lineId, quantity } });
    markAudited();
    const [row] = await this.db.select().from(workOrderParts).where(eq(workOrderParts.id, lineId)).limit(1);
    return row;
  }

  private async releaseReservation(organizationId: string, line: typeof workOrderParts.$inferSelect, userId: string) {
    if (!line.reservationId) return;
    const [reservation] = await this.db.select().from(inventoryReservations).where(eq(inventoryReservations.id, line.reservationId)).limit(1);
    if (!reservation || reservation.status !== 'ACTIVE') return;
    await this.db.transaction(async (tx) => {
      const [balance] = await tx.select().from(inventoryBalances)
        .where(and(eq(inventoryBalances.warehouseId, reservation.warehouseId), eq(inventoryBalances.partId, reservation.partId)))
        .for('update').limit(1);
      if (balance) {
        await tx.update(inventoryBalances).set({
          quantityReserved: Math.max(0, balance.quantityReserved - reservation.quantity),
        }).where(eq(inventoryBalances.id, balance.id));
        await tx.insert(inventoryMovements).values({
          id: newId(), organizationId, warehouseId: reservation.warehouseId, partId: reservation.partId,
          type: 'RELEASE', quantity: 0, balanceAfter: balance.quantityOnHand,
          referenceType: 'work_order', referenceId: line.workOrderId, createdBy: userId,
        });
      }
      await tx.update(inventoryReservations).set({ status: 'RELEASED', releasedAt: new Date() }).where(eq(inventoryReservations.id, reservation.id));
    });
  }

  // ---- report ----
  async getReport(user: SessionUser, id: string) {
    await this.require(this.org(user), id);
    const [row] = await this.db.select().from(serviceReports).where(eq(serviceReports.workOrderId, id)).limit(1);
    if (!row) throw new ApiException('NOT_FOUND', 404, 'Report not created');
    return row;
  }

  async createReport(user: SessionUser, id: string, dto: ReportDto) {
    const organizationId = this.org(user);
    await this.require(organizationId, id);
    const [existing] = await this.db.select({ id: serviceReports.id }).from(serviceReports).where(eq(serviceReports.workOrderId, id)).limit(1);
    if (existing) throw new ApiException('CONFLICT', 409, 'Report already exists');
    const reportId = newId();
    await this.db.insert(serviceReports).values({
      id: reportId, organizationId, workOrderId: id,
      reportNumber: `SR-${new Date().getUTCFullYear()}-${randomUUID().slice(0, 6).toUpperCase()}`,
      summary: dto.summary, workSummary: dto.workSummary, recommendations: dto.recommendations ?? null,
    });
    await this.audit.record({ action: 'service_report.created', organizationId, entityType: 'work_order', entityId: id });
    markAudited();
    return this.getReport(user, id);
  }

  async updateReport(user: SessionUser, id: string, dto: UpdateReportDto) {
    const organizationId = this.org(user);
    await this.require(organizationId, id);
    const report = await this.getReport(user, id);
    if (report.publishedAt) throw new ApiException('CONFLICT', 409, 'Report is published');
    await this.db.update(serviceReports).set({
      ...(dto.summary !== undefined ? { summary: dto.summary } : {}),
      ...(dto.workSummary !== undefined ? { workSummary: dto.workSummary } : {}),
      ...(dto.recommendations !== undefined ? { recommendations: dto.recommendations } : {}),
    }).where(eq(serviceReports.id, report.id));
    await this.audit.record({ action: 'service_report.updated', organizationId, entityType: 'work_order', entityId: id });
    markAudited();
    return this.getReport(user, id);
  }

  async publishReport(user: SessionUser, id: string, signatureFileId?: string, key?: string) {
    const organizationId = this.org(user);
    return this.idempotency.run(key, 'POST:/work-orders/report/publish', organizationId, user.id, async () => {
      const workOrder = await this.require(organizationId, id);
      if (workOrder.status !== 'COMPLETED') throw new ApiException('CONFLICT', 409, 'Work order is not complete');
      const report = await this.getReport(user, id);
      const [result] = await this.db.select({ id: repairResults.id }).from(repairResults).where(eq(repairResults.workOrderId, id)).limit(1);
      if (!result) throw new ApiException('CONFLICT', 409, 'A repair result is required');
      const jobId = newId();
      await this.db.insert(outboxEvents).values({
        id: jobId, organizationId, aggregateType: 'service_report', aggregateId: report.id,
        eventType: 'report.render', payload: { workOrderId: id, reportId: report.id, signatureFileId: signatureFileId ?? null },
        status: 'PENDING',
      });
      await this.db.update(serviceReports).set({ publishedAt: new Date(), ...(signatureFileId ? { customerSignatureFileId: signatureFileId } : {}) }).where(eq(serviceReports.id, report.id));
      await this.audit.record({ action: 'service_report.published', organizationId, entityType: 'service_report', entityId: report.id });
      markAudited();
      return { jobId };
    });
  }

  async reportPdfUrl(user: SessionUser, id: string) {
    const report = await this.getReport(user, id);
    if (!report.pdfFileId) throw new ApiException('NOT_FOUND', 404, 'PDF is not ready');
    return { url: `/api/v1/files/${report.pdfFileId}/download-url`, expiresAt: null };
  }

  async confirmation(user: SessionUser, id: string, dto: ConfirmationDto) {
    const organizationId = this.org(user);
    const workOrder = await this.require(organizationId, id);
    if (!['PENDING_INSPECTION', 'COMPLETED'].includes(workOrder.status)) {
      throw new ApiException('CONFLICT', 409, 'Work order is not awaiting confirmation');
    }
    const isStaff = user.permissions.includes(PERMISSIONS.WORK_ORDER_WRITE);
    if (!isStaff) {
      const [serviceCase] = workOrder.caseId
        ? await this.db.select({ customerUserId: serviceCases.customerUserId }).from(serviceCases).where(eq(serviceCases.id, workOrder.caseId)).limit(1)
        : [];
      if (!serviceCase || serviceCase.customerUserId !== user.id) {
        throw new ApiException('FORBIDDEN', 403, 'Only the customer can confirm this work order');
      }
    }
    await this.db.update(workOrders).set({ customerConfirmedAt: new Date(), updatedAt: new Date() }).where(eq(workOrders.id, id));
    await this.audit.record({
      action: 'work_order.confirmed', organizationId, entityType: 'work_order', entityId: id,
      after: { accepted: dto.accepted, note: dto.note ?? null },
    });
    markAudited();
    return this.get(user, id);
  }

  async history(user: SessionUser, id: string, page?: number, pageSize?: number) {
    await this.require(this.org(user), id);
    const p = normalizePagination({ page, pageSize }, 'createdAt');
    const [rows, total] = await Promise.all([
      this.db.select().from(workOrderStatusHistory).where(eq(workOrderStatusHistory.workOrderId, id)).orderBy(desc(workOrderStatusHistory.createdAt)).limit(p.pageSize).offset(p.offset),
      this.db.select({ count: sql<number>`count(*)` }).from(workOrderStatusHistory).where(eq(workOrderStatusHistory.workOrderId, id)),
    ]);
    return pageOf(rows, Number(total[0]?.count ?? 0), p);
  }

  async require(organizationId: string, id: string) {
    const [row] = await this.db.select().from(workOrders)
      .where(and(eq(workOrders.id, id), eq(workOrders.organizationId, organizationId))).limit(1);
    if (!row) throw new ApiException('NOT_FOUND', 404, 'Work order not found');
    return row;
  }

  private async findTask(workOrderId: string, taskId: string) {
    const [row] = await this.db.select().from(workOrderTasks)
      .where(and(eq(workOrderTasks.id, taskId), eq(workOrderTasks.workOrderId, workOrderId))).limit(1);
    if (!row) throw new ApiException('NOT_FOUND', 404, 'Task not found');
    return row;
  }

  private async technicianForUser(organizationId: string, userId: string) {
    const [row] = await this.db.select().from(technicians)
      .where(and(eq(technicians.organizationId, organizationId), eq(technicians.userId, userId))).limit(1);
    return row ?? null;
  }

  private assertMutable(status: string) {
    if (['COMPLETED', 'CANCELLED'].includes(status)) throw new ApiException('CONFLICT', 409, 'Work order is closed');
  }

  private assertVersion(current: number, header?: string) {
    if (!header) throw new ApiException('VALIDATION_FAILED', 400, 'If-Match header is required', { field: 'If-Match' });
    const provided = Number(header.replace(/"/g, ''));
    if (!Number.isInteger(provided)) throw new ApiException('VALIDATION_FAILED', 400, 'If-Match must be a version number', { field: 'If-Match' });
    if (provided !== current) throw new ApiException('PRECONDITION_FAILED', 412, 'Version does not match', { currentVersion: current });
  }
}
