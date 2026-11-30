import { Inject, Injectable } from '@nestjs/common';
import type { SessionUser } from '@aftercare/shared';
import { and, desc, eq, gte, inArray, lte, ne, sql } from 'drizzle-orm';
import {
  serviceAppointments,
  serviceTerritories,
  technicianAvailability,
  technicianTerritories,
  technicianTimeOff,
  technicians,
  workOrders,
  type Database,
} from '@aftercare/db';
import { ApiException } from '../common/api-error';
import { DB } from '../common/platform/tokens';
import { newId } from '../common/ids';
import { markAudited } from '../common/async-context';
import { AuditService } from '../audit/audit.service';
import { TenancyService } from '../tenancy/tenancy.service';
import { TechniciansService } from '../technicians/technicians.service';
import { normalizePagination, pageOf } from '../common/pagination';
import type {
  CreateAppointmentDto,
  ListAppointmentsQueryDto,
  RecommendationsQueryDto,
  UpdateAppointmentDto,
} from './dto/dispatch.dto';

const BLOCKING = ['SCHEDULED', 'CONFIRMED', 'IN_PROGRESS'];

@Injectable()
export class DispatchService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly tenancy: TenancyService,
    private readonly audit: AuditService,
    private readonly techniciansService: TechniciansService,
  ) {}

  private org(user: SessionUser): string {
    return this.tenancy.organizationId(user);
  }

  async list(user: SessionUser, query: ListAppointmentsQueryDto) {
    const organizationId = this.org(user);
    const p = normalizePagination(query, 'startAt');
    const conditions = [eq(serviceAppointments.organizationId, organizationId)];
    if (query.from) conditions.push(gte(serviceAppointments.endAt, new Date(query.from)));
    if (query.to) conditions.push(lte(serviceAppointments.startAt, new Date(query.to)));
    if (query.technicianId) conditions.push(eq(serviceAppointments.technicianId, query.technicianId));
    if (query.workOrderId) conditions.push(eq(serviceAppointments.workOrderId, query.workOrderId));
    if (query.status) conditions.push(eq(serviceAppointments.status, query.status));
    const where = and(...conditions);
    const [rows, total] = await Promise.all([
      this.db.select().from(serviceAppointments).where(where).orderBy(serviceAppointments.startAt).limit(p.pageSize).offset(p.offset),
      this.db.select({ count: sql<number>`count(*)` }).from(serviceAppointments).where(where),
    ]);
    return pageOf(rows, Number(total[0]?.count ?? 0), p);
  }

  async create(user: SessionUser, dto: CreateAppointmentDto) {
    const organizationId = this.org(user);
    const [workOrder] = await this.db.select().from(workOrders)
      .where(and(eq(workOrders.id, dto.workOrderId), eq(workOrders.organizationId, organizationId))).limit(1);
    if (!workOrder) throw new ApiException('NOT_FOUND', 404, 'Work order not found');
    const [technician] = await this.db.select().from(technicians)
      .where(and(eq(technicians.id, dto.technicianId), eq(technicians.organizationId, organizationId))).limit(1);
    if (!technician) throw new ApiException('NOT_FOUND', 404, 'Technician not found');
    if (technician.status !== 'ACTIVE') throw new ApiException('CONFLICT', 409, 'Technician is not active');

    const start = new Date(dto.startAt);
    const end = new Date(dto.endAt);
    if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime()) || end <= start) {
      throw new ApiException('VALIDATION_FAILED', 400, 'endAt must be after startAt');
    }
    await this.assertSlot(organizationId, dto.technicianId, start, end);

    const id = newId();
    await this.db.transaction(async (tx) => {
      await tx.insert(serviceAppointments).values({
        id, organizationId, workOrderId: dto.workOrderId, technicianId: dto.technicianId,
        startAt: start, endAt: end, status: 'SCHEDULED', timezone: dto.timezone ?? 'Asia/Bangkok',
        notes: dto.notes ?? null, createdBy: user.id,
      });
      await tx.update(workOrders).set({
        scheduledStart: start, scheduledEnd: end,
        version: workOrder.version + 1, updatedAt: new Date(),
      }).where(eq(workOrders.id, dto.workOrderId));
      await this.audit.record({
        action: 'appointment.created', organizationId, entityType: 'appointment', entityId: id,
        after: { workOrderId: dto.workOrderId, technicianId: dto.technicianId, startAt: start.toISOString(), endAt: end.toISOString() },
      }, tx as unknown as Pick<Database, 'insert'>);
    });
    markAudited();
    return this.get(user, id);
  }

  async get(user: SessionUser, id: string) {
    const organizationId = this.org(user);
    const [row] = await this.db.select().from(serviceAppointments)
      .where(and(eq(serviceAppointments.id, id), eq(serviceAppointments.organizationId, organizationId))).limit(1);
    if (!row) throw new ApiException('NOT_FOUND', 404, 'Appointment not found');
    return row;
  }

  async update(user: SessionUser, id: string, dto: UpdateAppointmentDto) {
    const organizationId = this.org(user);
    const before = await this.get(user, id);
    if (before.status === 'CANCELLED') throw new ApiException('CONFLICT', 409, 'Cancelled appointment cannot be changed');
    const technicianId = dto.technicianId ?? before.technicianId;
    const start = dto.startAt ? new Date(dto.startAt) : before.startAt;
    const end = dto.endAt ? new Date(dto.endAt) : before.endAt;
    if (end <= start) throw new ApiException('VALIDATION_FAILED', 400, 'endAt must be after startAt');
    if (technicianId) await this.assertSlot(organizationId, technicianId, start, end, id);

    await this.db.transaction(async (tx) => {
      await tx.update(serviceAppointments).set({
        ...(dto.startAt !== undefined ? { startAt: start } : {}),
        ...(dto.endAt !== undefined ? { endAt: end } : {}),
        ...(dto.technicianId !== undefined ? { technicianId: dto.technicianId } : {}),
        ...(dto.notes !== undefined ? { notes: dto.notes } : {}),
      }).where(eq(serviceAppointments.id, id));
      await tx.update(workOrders).set({ scheduledStart: start, scheduledEnd: end, updatedAt: new Date() })
        .where(eq(workOrders.id, before.workOrderId));
      await this.audit.record({ action: 'appointment.updated', organizationId, entityType: 'appointment', entityId: id, before, after: dto }, tx as unknown as Pick<Database, 'insert'>);
    });
    markAudited();
    return this.get(user, id);
  }

  async transition(user: SessionUser, id: string, status: string, reason?: string) {
    const organizationId = this.org(user);
    const before = await this.get(user, id);
    if (before.status === 'CANCELLED') throw new ApiException('CONFLICT', 409, 'Appointment is cancelled');
    assertAppointmentTransition(before.status, status);
    await this.db.update(serviceAppointments).set({ status }).where(eq(serviceAppointments.id, id));
    await this.audit.record({
      action: 'appointment.transitioned', organizationId, entityType: 'appointment', entityId: id,
      before: { status: before.status }, after: { status, reason: reason ?? null },
    });
    markAudited();
    return this.get(user, id);
  }

  async board(user: SessionUser, date?: string, territoryId?: string) {
    const organizationId = this.org(user);
    const day = date ?? new Date().toISOString().slice(0, 10);
    const start = new Date(`${day}T00:00:00.000Z`);
    const end = new Date(`${day}T23:59:59.999Z`);

    const technicianRows = await this.db.select().from(technicians)
      .where(and(eq(technicians.organizationId, organizationId), eq(technicians.status, 'ACTIVE')));
    const filtered = territoryId
      ? await this.filterByTerritory(technicianRows, territoryId)
      : technicianRows;

    const appointments = await this.db.select().from(serviceAppointments).where(and(
      eq(serviceAppointments.organizationId, organizationId),
      gte(serviceAppointments.startAt, start),
      lte(serviceAppointments.startAt, end),
    ));
    const workOrderRows = await this.db.select().from(workOrders).where(and(
      eq(workOrders.organizationId, organizationId),
      gte(workOrders.scheduledStart, start),
      lte(workOrders.scheduledStart, end),
    ));
    const unassigned = await this.db.select().from(workOrders).where(and(
      eq(workOrders.organizationId, organizationId),
      sql`${workOrders.technicianId} IS NULL`,
      inArray(workOrders.status, ['DRAFT', 'READY']),
    ));

    return {
      date: day,
      technicians: filtered.map((technician) => {
        const technicianAppointments = appointments.filter((row) => row.technicianId === technician.id);
        const bookedMinutes = technicianAppointments.reduce(
          (total, row) => total + Math.max(0, (row.endAt.getTime() - row.startAt.getTime()) / 60000),
          0,
        );
        return {
          technician,
          appointments: technicianAppointments,
          workOrders: workOrderRows.filter((row) => row.technicianId === technician.id),
          utilization: Math.round(Math.min(bookedMinutes / 480, 1) * 100),
        };
      }),
      unassigned,
    };
  }

  async calendar(user: SessionUser, from?: string, to?: string, technicianId?: string) {
    const organizationId = this.org(user);
    const start = from ? new Date(from) : new Date();
    const end = to ? new Date(to) : new Date(start.getTime() + 7 * 86400000);
    if (end <= start) throw new ApiException('VALIDATION_FAILED', 400, 'Invalid range');
    if (end.getTime() - start.getTime() > 62 * 86400000) {
      throw new ApiException('VALIDATION_FAILED', 400, 'Range cannot exceed 62 days');
    }
    const conditions = [
      eq(serviceAppointments.organizationId, organizationId),
      gte(serviceAppointments.endAt, start),
      lte(serviceAppointments.startAt, end),
    ];
    if (technicianId) conditions.push(eq(serviceAppointments.technicianId, technicianId));
    const rows = await this.db.select().from(serviceAppointments).where(and(...conditions));
    const events = rows.map((row) => ({
      id: row.id, kind: 'appointment', startAt: row.startAt, endAt: row.endAt,
      workOrderId: row.workOrderId, technicianId: row.technicianId, status: row.status,
    }));
    return { range: { from: start.toISOString(), to: end.toISOString() }, events };
  }

  async recommendations(user: SessionUser, query: RecommendationsQueryDto) {
    if (!query.workOrderId) throw new ApiException('VALIDATION_FAILED', 400, 'workOrderId is required');
    return this.techniciansService.recommendations(user, query.workOrderId, query.limit ?? 5);
  }

  private async assertSlot(organizationId: string, technicianId: string, start: Date, end: Date, excludeId?: string) {
    const appointmentConditions = [
      eq(serviceAppointments.organizationId, organizationId),
      eq(serviceAppointments.technicianId, technicianId),
      inArray(serviceAppointments.status, BLOCKING),
      lte(serviceAppointments.startAt, end),
      gte(serviceAppointments.endAt, start),
    ];
    if (excludeId) appointmentConditions.push(ne(serviceAppointments.id, excludeId));
    const [appointment] = await this.db.select({ id: serviceAppointments.id }).from(serviceAppointments)
      .where(and(...appointmentConditions)).limit(1);
    if (appointment) throw new ApiException('CONFLICT', 409, 'Technician already has an appointment in this window');

    const [timeOff] = await this.db.select({ id: technicianTimeOff.id }).from(technicianTimeOff).where(and(
      eq(technicianTimeOff.organizationId, organizationId),
      eq(technicianTimeOff.technicianId, technicianId),
      eq(technicianTimeOff.status, 'APPROVED'),
      lte(technicianTimeOff.startAt, end),
      gte(technicianTimeOff.endAt, start),
    )).limit(1);
    if (timeOff) throw new ApiException('CONFLICT', 409, 'Technician is on approved time off');

    const weekday = start.getUTCDay();
    const [availability] = await this.db.select().from(technicianAvailability).where(and(
      eq(technicianAvailability.technicianId, technicianId),
      eq(technicianAvailability.weekday, weekday),
    )).limit(1);
    if (availability && !availability.isAvailable) throw new ApiException('CONFLICT', 409, 'Technician is unavailable that day');
  }

  private async filterByTerritory(rows: Array<typeof technicians.$inferSelect>, territoryId: string) {
    const assignments = await this.db
      .select({ technicianId: technicianTerritories.technicianId })
      .from(technicianTerritories)
      .where(eq(technicianTerritories.territoryId, territoryId));
    const allowed = new Set(assignments.map((row) => row.technicianId));
    return rows.filter((row) => allowed.has(row.id));
  }
}

function assertAppointmentTransition(from: string, to: string): void {
  const allowed: Record<string, string[]> = {
    SCHEDULED: ['CONFIRMED', 'CANCELLED', 'NO_SHOW'],
    CONFIRMED: ['IN_PROGRESS', 'CANCELLED', 'NO_SHOW'],
    IN_PROGRESS: ['COMPLETED', 'CANCELLED'],
    COMPLETED: [],
    CANCELLED: [],
    NO_SHOW: [],
  };
  if (!(allowed[from] ?? []).includes(to)) {
    throw new ApiException('INVALID_TRANSITION', 409, `Cannot move appointment from ${from} to ${to}`);
  }
}
