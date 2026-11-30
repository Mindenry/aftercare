import { Inject, Injectable, Logger } from '@nestjs/common';
import type { SessionUser } from '@aftercare/shared';
import { and, asc, desc, eq, inArray, isNull, lte, or, sql } from 'drizzle-orm';
import {
  businessCalendars,
  businessHolidays,
  escalationRules,
  notifications,
  outboxEvents,
  roles,
  serviceCases,
  slaInstances,
  slaPolicies,
  userRoles,
  users,
  type Database,
} from '@aftercare/db';
import { ApiException } from '../common/api-error';
import { DB } from '../common/platform/tokens';
import { newId } from '../common/ids';
import { markAudited } from '../common/async-context';
import { AuditService } from '../audit/audit.service';
import { TenancyService } from '../tenancy/tenancy.service';
import { normalizePagination, pageOf, assertSort } from '../common/pagination';
import { addBusinessMinutes, businessMinutesBetween, type BusinessCalendar } from './business-time';
import type {
  CalendarDto,
  CalendarQueryDto,
  EscalationDto,
  HolidayDto,
  InstanceQueryDto,
  PolicyDto,
  PolicyQueryDto,
  RecalculateInstanceDto,
  UpdateCalendarDto,
  UpdateEscalationDto,
  UpdatePolicyDto,
} from './dto/sla.dto';

const bool = (value: string | undefined): boolean | undefined =>
  value === undefined ? undefined : value === 'true' || value === '1';

@Injectable()
export class SlaService {
  private readonly logger = new Logger(SlaService.name);

  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly tenancy: TenancyService,
    private readonly audit: AuditService,
  ) {}

  private org(user: SessionUser): string {
    return this.tenancy.organizationId(user);
  }

  // ---- calendars ----
  async listCalendars(user: SessionUser, query: CalendarQueryDto) {
    const organizationId = this.org(user);
    const p = normalizePagination(query, 'name');
    const conditions = [eq(businessCalendars.organizationId, organizationId)];
    if (query.isDefault !== undefined) conditions.push(eq(businessCalendars.isDefault, bool(query.isDefault) ?? false));
    const where = and(...conditions);
    const [rows, total] = await Promise.all([
      this.db.select().from(businessCalendars).where(where).orderBy(asc(businessCalendars.name)).limit(p.pageSize).offset(p.offset),
      this.db.select({ count: sql<number>`count(*)` }).from(businessCalendars).where(where),
    ]);
    return pageOf(rows, Number(total[0]?.count ?? 0), p);
  }

  async createCalendar(user: SessionUser, dto: CalendarDto) {
    const organizationId = this.org(user);
    if (dto.workdays.length === 0) {
      throw new ApiException('VALIDATION_FAILED', 400, 'workdays must not be empty', { field: 'workdays' });
    }
    if (dto.endTime <= dto.startTime) {
      throw new ApiException('VALIDATION_FAILED', 400, 'endTime must be after startTime', { field: 'endTime' });
    }
    const id = newId();
    await this.db.transaction(async (tx) => {
      if (bool(dto.isDefault)) {
        await tx.update(businessCalendars).set({ isDefault: false })
          .where(eq(businessCalendars.organizationId, organizationId));
      }
      await tx.insert(businessCalendars).values({
        id,
        organizationId,
        name: dto.name,
        timezone: dto.timezone,
        workdays: dto.workdays,
        startTime: dto.startTime,
        endTime: dto.endTime,
        isDefault: bool(dto.isDefault) ?? false,
      });
      await this.audit.record({
        action: 'sla_calendar.created', organizationId, entityType: 'business_calendar', entityId: id, after: dto,
      }, tx as unknown as Pick<Database, 'insert'>);
    });
    markAudited();
    return this.getCalendar(user, id);
  }

  async getCalendar(user: SessionUser, id: string, include?: string) {
    const organizationId = this.org(user);
    const [row] = await this.db.select().from(businessCalendars)
      .where(and(eq(businessCalendars.id, id), eq(businessCalendars.organizationId, organizationId))).limit(1);
    if (!row) throw new ApiException('NOT_FOUND', 404, 'SLA calendar not found');
    if (include === 'holidays') {
      const holidays = await this.db.select().from(businessHolidays)
        .where(eq(businessHolidays.calendarId, id)).orderBy(asc(businessHolidays.holidayDate));
      return { ...row, holidays };
    }
    return row;
  }

  async updateCalendar(user: SessionUser, id: string, dto: UpdateCalendarDto) {
    const before = await this.getCalendar(user, id);
    if (dto.startTime && dto.endTime && dto.endTime <= dto.startTime) {
      throw new ApiException('VALIDATION_FAILED', 400, 'endTime must be after startTime', { field: 'endTime' });
    }
    if (dto.workdays && dto.workdays.length === 0) {
      throw new ApiException('VALIDATION_FAILED', 400, 'workdays must not be empty', { field: 'workdays' });
    }
    await this.db.transaction(async (tx) => {
      if (bool(dto.isDefault)) {
        await tx.update(businessCalendars).set({ isDefault: false })
          .where(eq(businessCalendars.organizationId, before.organizationId));
      }
      await tx.update(businessCalendars).set({
        ...(dto.name !== undefined ? { name: dto.name } : {}),
        ...(dto.timezone !== undefined ? { timezone: dto.timezone } : {}),
        ...(dto.workdays !== undefined ? { workdays: dto.workdays } : {}),
        ...(dto.startTime !== undefined ? { startTime: dto.startTime } : {}),
        ...(dto.endTime !== undefined ? { endTime: dto.endTime } : {}),
        ...(dto.isDefault !== undefined ? { isDefault: bool(dto.isDefault) ?? false } : {}),
      }).where(eq(businessCalendars.id, id));
      await this.audit.record({
        action: 'sla_calendar.updated', organizationId: before.organizationId, entityType: 'business_calendar', entityId: id, before, after: dto,
      }, tx as unknown as Pick<Database, 'insert'>);
    });
    markAudited();
    return this.getCalendar(user, id);
  }

  async removeCalendar(user: SessionUser, id: string): Promise<void> {
    const before = await this.getCalendar(user, id);
    const [used] = await this.db.select({ count: sql<number>`count(*)` }).from(slaPolicies)
      .where(eq(slaPolicies.calendarId, id));
    if (Number(used?.count ?? 0) > 0) throw new ApiException('CONFLICT', 409, 'Policies reference this calendar');
    await this.db.delete(businessCalendars).where(eq(businessCalendars.id, id));
    await this.audit.record({ action: 'sla_calendar.deleted', organizationId: before.organizationId, entityType: 'business_calendar', entityId: id, before });
    markAudited();
  }

  // ---- holidays ----
  async listHolidays(user: SessionUser, calendarId: string, year?: string) {
    await this.getCalendar(user, calendarId);
    const conditions = [eq(businessHolidays.calendarId, calendarId)];
    if (year) conditions.push(sql`YEAR(${businessHolidays.holidayDate}) = ${Number(year)}`);
    const rows = await this.db.select().from(businessHolidays).where(and(...conditions))
      .orderBy(asc(businessHolidays.holidayDate));
    return pageOf(rows, rows.length, normalizePagination({ pageSize: 100 }, 'holidayDate'));
  }

  async createHoliday(user: SessionUser, calendarId: string, dto: HolidayDto) {
    const calendar = await this.getCalendar(user, calendarId);
    const id = newId();
    try {
      await this.db.insert(businessHolidays).values({
        id, organizationId: calendar.organizationId, calendarId, holidayDate: dto.holidayDate, name: dto.name,
      });
    } catch (error) {
      if (error && typeof error === 'object' && (error as { code?: string }).code === 'ER_DUP_ENTRY') {
        throw new ApiException('CONFLICT', 409, 'Holiday already exists for this date', { field: 'holidayDate' });
      }
      throw error;
    }
    await this.audit.record({
      action: 'business_holiday.created', organizationId: calendar.organizationId, entityType: 'business_holiday', entityId: id, after: dto,
    });
    markAudited();
    const [row] = await this.db.select().from(businessHolidays).where(eq(businessHolidays.id, id)).limit(1);
    return row;
  }

  async removeHoliday(user: SessionUser, calendarId: string, holidayId: string): Promise<void> {
    const calendar = await this.getCalendar(user, calendarId);
    const [row] = await this.db.select().from(businessHolidays)
      .where(and(eq(businessHolidays.id, holidayId), eq(businessHolidays.calendarId, calendarId))).limit(1);
    if (!row) throw new ApiException('NOT_FOUND', 404, 'Holiday not found');
    await this.db.delete(businessHolidays).where(eq(businessHolidays.id, holidayId));
    await this.audit.record({
      action: 'business_holiday.deleted', organizationId: calendar.organizationId, entityType: 'business_holiday', entityId: holidayId, before: row,
    });
    markAudited();
  }

  // ---- policies ----
  async listPolicies(user: SessionUser, query: PolicyQueryDto) {
    const organizationId = this.org(user);
    const p = normalizePagination(query, 'name');
    const conditions = [eq(slaPolicies.organizationId, organizationId)];
    if (query.isActive !== undefined) conditions.push(eq(slaPolicies.isActive, bool(query.isActive) ?? true));
    if (query.priority) conditions.push(eq(slaPolicies.priority, query.priority));
    const where = and(...conditions);
    const [rows, total] = await Promise.all([
      this.db.select().from(slaPolicies).where(where).orderBy(asc(slaPolicies.name)).limit(p.pageSize).offset(p.offset),
      this.db.select({ count: sql<number>`count(*)` }).from(slaPolicies).where(where),
    ]);
    return pageOf(rows, Number(total[0]?.count ?? 0), p);
  }

  async createPolicy(user: SessionUser, dto: PolicyDto) {
    const organizationId = this.org(user);
    await this.requireCalendar(organizationId, dto.calendarId);
    if (dto.resolutionMinutes < dto.responseMinutes) {
      throw new ApiException('VALIDATION_FAILED', 400, 'resolutionMinutes must be at least responseMinutes', { field: 'resolutionMinutes' });
    }
    await this.assertNoOverlap(organizationId, dto.priority, dto.appliesToCategory ?? null, undefined, bool(dto.isActive) ?? true);
    const id = newId();
    await this.db.transaction(async (tx) => {
      await tx.insert(slaPolicies).values({
        id,
        organizationId,
        name: dto.name,
        priority: dto.priority,
        responseMinutes: dto.responseMinutes,
        resolutionMinutes: dto.resolutionMinutes,
        calendarId: dto.calendarId,
        appliesToCategory: dto.appliesToCategory ?? null,
        isActive: bool(dto.isActive) ?? true,
      });
      await this.audit.record({
        action: 'sla_policy.created', organizationId, entityType: 'sla_policy', entityId: id, after: dto,
      }, tx as unknown as Pick<Database, 'insert'>);
    });
    markAudited();
    return this.getPolicy(user, id);
  }

  async getPolicy(user: SessionUser, id: string, include?: string) {
    const organizationId = this.org(user);
    const [row] = await this.db.select().from(slaPolicies)
      .where(and(eq(slaPolicies.id, id), eq(slaPolicies.organizationId, organizationId))).limit(1);
    if (!row) throw new ApiException('NOT_FOUND', 404, 'SLA policy not found');
    if (include === 'escalations') {
      const escalations = await this.db.select().from(escalationRules)
        .where(eq(escalationRules.policyId, id)).orderBy(asc(escalationRules.level));
      return { ...row, escalations };
    }
    return row;
  }

  async updatePolicy(user: SessionUser, id: string, dto: UpdatePolicyDto) {
    const before = await this.getPolicy(user, id);
    if (dto.calendarId) await this.requireCalendar(before.organizationId, dto.calendarId);
    const priority = dto.priority ?? before.priority;
    const category = dto.appliesToCategory !== undefined ? dto.appliesToCategory : before.appliesToCategory;
    const active = dto.isActive !== undefined ? bool(dto.isActive) ?? true : before.isActive;
    if (active) await this.assertNoOverlap(before.organizationId, priority, category, id, active);
    const responseMinutes = dto.responseMinutes ?? before.responseMinutes;
    const resolutionMinutes = dto.resolutionMinutes ?? before.resolutionMinutes;
    if (resolutionMinutes < responseMinutes) {
      throw new ApiException('VALIDATION_FAILED', 400, 'resolutionMinutes must be at least responseMinutes', { field: 'resolutionMinutes' });
    }
    await this.db.transaction(async (tx) => {
      await tx.update(slaPolicies).set({
        ...(dto.name !== undefined ? { name: dto.name } : {}),
        ...(dto.priority !== undefined ? { priority: dto.priority } : {}),
        ...(dto.responseMinutes !== undefined ? { responseMinutes: dto.responseMinutes } : {}),
        ...(dto.resolutionMinutes !== undefined ? { resolutionMinutes: dto.resolutionMinutes } : {}),
        ...(dto.calendarId !== undefined ? { calendarId: dto.calendarId } : {}),
        ...(dto.appliesToCategory !== undefined ? { appliesToCategory: dto.appliesToCategory } : {}),
        ...(dto.isActive !== undefined ? { isActive: bool(dto.isActive) ?? true } : {}),
      }).where(eq(slaPolicies.id, id));
      await this.audit.record({
        action: 'sla_policy.updated', organizationId: before.organizationId, entityType: 'sla_policy', entityId: id, before, after: dto,
      }, tx as unknown as Pick<Database, 'insert'>);
    });
    markAudited();
    return this.getPolicy(user, id);
  }

  async removePolicy(user: SessionUser, id: string): Promise<void> {
    const before = await this.getPolicy(user, id);
    const [used] = await this.db.select({ count: sql<number>`count(*)` }).from(slaInstances)
      .where(eq(slaInstances.policyId, id));
    if (Number(used?.count ?? 0) > 0) throw new ApiException('CONFLICT', 409, 'Open SLA instances use this policy');
    await this.db.delete(slaPolicies).where(eq(slaPolicies.id, id));
    await this.audit.record({ action: 'sla_policy.deleted', organizationId: before.organizationId, entityType: 'sla_policy', entityId: id, before });
    markAudited();
  }

  private async assertNoOverlap(
    organizationId: string,
    priority: string,
    category: string | null,
    excludeId: string | undefined,
    active: boolean,
  ) {
    if (!active) return;
    const conditions = [
      eq(slaPolicies.organizationId, organizationId),
      eq(slaPolicies.priority, priority),
      eq(slaPolicies.isActive, true),
      category === null ? isNull(slaPolicies.appliesToCategory) : eq(slaPolicies.appliesToCategory, category),
    ];
    if (excludeId) conditions.push(sql`${slaPolicies.id} <> ${excludeId}`);
    const [row] = await this.db.select({ id: slaPolicies.id }).from(slaPolicies).where(and(...conditions)).limit(1);
    if (row) throw new ApiException('CONFLICT', 409, 'An active policy already covers this priority and category');
  }

  // ---- escalation rules ----
  async listEscalations(user: SessionUser, policyId: string) {
    await this.getPolicy(user, policyId);
    const rows = await this.db.select().from(escalationRules)
      .where(eq(escalationRules.policyId, policyId)).orderBy(asc(escalationRules.level));
    return pageOf(rows, rows.length, normalizePagination({ pageSize: 100 }, 'level'));
  }

  async createEscalation(user: SessionUser, policyId: string, dto: EscalationDto) {
    const policy = await this.getPolicy(user, policyId);
    const id = newId();
    try {
      await this.db.insert(escalationRules).values({
        id, organizationId: policy.organizationId, policyId,
        level: dto.level, triggerAfterMinutes: dto.triggerAfterMinutes,
        notifyRole: dto.notifyRole, action: dto.action,
      });
    } catch (error) {
      if (error && typeof error === 'object' && (error as { code?: string }).code === 'ER_DUP_ENTRY') {
        throw new ApiException('CONFLICT', 409, 'Escalation level already exists', { field: 'level' });
      }
      throw error;
    }
    await this.audit.record({
      action: 'sla_escalation.created', organizationId: policy.organizationId, entityType: 'escalation_rule', entityId: id, after: dto,
    });
    markAudited();
    const [row] = await this.db.select().from(escalationRules).where(eq(escalationRules.id, id)).limit(1);
    return row;
  }

  async updateEscalation(user: SessionUser, ruleId: string, dto: UpdateEscalationDto) {
    const organizationId = this.org(user);
    const [before] = await this.db.select().from(escalationRules)
      .where(and(eq(escalationRules.id, ruleId), eq(escalationRules.organizationId, organizationId))).limit(1);
    if (!before) throw new ApiException('NOT_FOUND', 404, 'Escalation rule not found');
    await this.db.update(escalationRules).set({
      ...(dto.triggerAfterMinutes !== undefined ? { triggerAfterMinutes: dto.triggerAfterMinutes } : {}),
      ...(dto.notifyRole !== undefined ? { notifyRole: dto.notifyRole } : {}),
      ...(dto.action !== undefined ? { action: dto.action } : {}),
    }).where(eq(escalationRules.id, ruleId));
    await this.audit.record({
      action: 'sla_escalation.updated', organizationId, entityType: 'escalation_rule', entityId: ruleId, before, after: dto,
    });
    markAudited();
    const [row] = await this.db.select().from(escalationRules).where(eq(escalationRules.id, ruleId)).limit(1);
    return row;
  }

  async removeEscalation(user: SessionUser, ruleId: string): Promise<void> {
    const organizationId = this.org(user);
    const [before] = await this.db.select().from(escalationRules)
      .where(and(eq(escalationRules.id, ruleId), eq(escalationRules.organizationId, organizationId))).limit(1);
    if (!before) throw new ApiException('NOT_FOUND', 404, 'Escalation rule not found');
    await this.db.delete(escalationRules).where(eq(escalationRules.id, ruleId));
    await this.audit.record({
      action: 'sla_escalation.deleted', organizationId, entityType: 'escalation_rule', entityId: ruleId, before,
    });
    markAudited();
  }

  // ---- instances ----
  async listInstances(user: SessionUser, query: InstanceQueryDto) {
    const organizationId = this.org(user);
    const p = normalizePagination(query, 'resolutionDueAt');
    const sortColumns = {
      resolutionDueAt: slaInstances.resolutionDueAt,
      responseDueAt: slaInstances.responseDueAt,
      createdAt: slaInstances.createdAt,
      status: slaInstances.status,
    } as const;
    const sort = sortColumns[assertSort(p.sort, Object.keys(sortColumns)) as keyof typeof sortColumns];
    const conditions = [eq(slaInstances.organizationId, organizationId)];
    if (query.status) conditions.push(eq(slaInstances.status, query.status));
    if (query.policyId) conditions.push(eq(slaInstances.policyId, query.policyId));
    if (query.caseId) conditions.push(eq(slaInstances.caseId, query.caseId));
    if (query.dueBefore) conditions.push(lte(slaInstances.resolutionDueAt, new Date(query.dueBefore)));
    if (query.breached === 'true') conditions.push(sql`${slaInstances.status} = 'BREACHED'`);
    const where = and(...conditions);
    const [rows, total] = await Promise.all([
      this.db.select().from(slaInstances).where(where)
        .orderBy(p.order === 'asc' ? asc(sort) : desc(sort)).limit(p.pageSize).offset(p.offset),
      this.db.select({ count: sql<number>`count(*)` }).from(slaInstances).where(where),
    ]);
    return pageOf(rows, Number(total[0]?.count ?? 0), p);
  }

  async getInstance(user: SessionUser, id: string) {
    const [row] = await this.db.select().from(slaInstances)
      .where(and(eq(slaInstances.id, id), eq(slaInstances.organizationId, this.org(user)))).limit(1);
    if (!row) throw new ApiException('NOT_FOUND', 404, 'SLA instance not found');
    return row;
  }

  async pauseInstance(user: SessionUser, id: string, reason: string) {
    const before = await this.getInstance(user, id);
    if (before.pausedAt) throw new ApiException('CONFLICT', 409, 'SLA instance is already paused');
    if (['MET', 'BREACHED'].includes(before.status)) throw new ApiException('CONFLICT', 409, 'SLA instance is closed');
    await this.db.update(slaInstances).set({ pausedAt: new Date() }).where(eq(slaInstances.id, id));
    await this.audit.record({
      action: 'sla_instance.paused', organizationId: before.organizationId, entityType: 'sla_instance', entityId: id, after: { reason },
    });
    markAudited();
    return this.getInstance(user, id);
  }

  async resumeInstance(user: SessionUser, id: string) {
    const before = await this.getInstance(user, id);
    if (!before.pausedAt) throw new ApiException('CONFLICT', 409, 'SLA instance is not paused');
    const pausedMinutes = Math.max(0, Math.round((Date.now() - before.pausedAt.getTime()) / 60000));
    const shift = pausedMinutes * 60000;
    await this.db.update(slaInstances).set({
      pausedAt: null,
      pausedMinutes: before.pausedMinutes + pausedMinutes,
      responseDueAt: before.responseDueAt ? new Date(before.responseDueAt.getTime() + shift) : null,
      resolutionDueAt: before.resolutionDueAt ? new Date(before.resolutionDueAt.getTime() + shift) : null,
    }).where(eq(slaInstances.id, id));
    await this.audit.record({
      action: 'sla_instance.resumed', organizationId: before.organizationId, entityType: 'sla_instance', entityId: id, after: { pausedMinutes },
    });
    markAudited();
    return this.getInstance(user, id);
  }

  async recalculateInstance(user: SessionUser, id: string, reason: string) {
    const before = await this.getInstance(user, id);
    if (['MET', 'BREACHED'].includes(before.status)) throw new ApiException('CONFLICT', 409, 'SLA instance is closed');
    const [policy] = await this.db.select().from(slaPolicies).where(eq(slaPolicies.id, before.policyId)).limit(1);
    if (!policy) throw new ApiException('NOT_FOUND', 404, 'SLA policy not found');
    const due = await this.dueDates(before.organizationId, policy, before.createdAt);
    await this.db.update(slaInstances).set({
      responseDueAt: due.responseDueAt,
      resolutionDueAt: due.resolutionDueAt,
      status: 'ON_TRACK',
      breachedAt: null,
      pausedAt: null,
    }).where(eq(slaInstances.id, id));
    await this.audit.record({
      action: 'sla_instance.recalculated', organizationId: before.organizationId, entityType: 'sla_instance', entityId: id, after: { reason },
    });
    markAudited();
    return this.getInstance(user, id);
  }

  /** Due dates for a policy in business minutes. Used by case creation too. */
  async dueDates(
    organizationId: string,
    policy: { calendarId: string; responseMinutes: number; resolutionMinutes: number },
    start: Date,
  ): Promise<{ responseDueAt: Date; resolutionDueAt: Date }> {
    const bundle = await this.calendarBundle(organizationId, policy.calendarId);
    return {
      responseDueAt: addBusinessMinutes(start, policy.responseMinutes, bundle.calendar, bundle.holidays),
      resolutionDueAt: addBusinessMinutes(start, policy.resolutionMinutes, bundle.calendar, bundle.holidays),
    };
  }

  private async calendarBundle(organizationId: string, calendarId: string) {
    const [row] = await this.db.select().from(businessCalendars)
      .where(and(eq(businessCalendars.id, calendarId), eq(businessCalendars.organizationId, organizationId))).limit(1);
    if (!row) throw new ApiException('NOT_FOUND', 404, 'SLA calendar not found');
    const holidays = await this.db.select({ holidayDate: businessHolidays.holidayDate })
      .from(businessHolidays).where(eq(businessHolidays.calendarId, calendarId));
    const calendar: BusinessCalendar = {
      timezone: row.timezone,
      workdays: row.workdays as number[],
      startTime: row.startTime,
      endTime: row.endTime,
    };
    return { calendar, holidays: new Set(holidays.map((entry) => entry.holidayDate)) };
  }

  private async requireCalendar(organizationId: string, id: string) {
    const [row] = await this.db.select().from(businessCalendars)
      .where(and(eq(businessCalendars.id, id), eq(businessCalendars.organizationId, organizationId))).limit(1);
    if (!row) throw new ApiException('NOT_FOUND', 404, 'SLA calendar not found');
    return row;
  }

  // ---- sweeper ----
  /** Manual sweep trigger for operations; the worker runs the same method. */
  async sweepForUser(user: SessionUser) {
    return this.sweep(this.org(user));
  }

  /**
   * Marks AT_RISK at 75% of business minutes consumed and BREACHED after the
   * due instant, then notifies the escalation role once per transition.
   */
  async sweep(organizationId?: string): Promise<{ atRisk: number; breached: number; escalated: number }> {
    const conditions = [
      inArray(slaInstances.status, ['ON_TRACK', 'AT_RISK']),
      isNull(slaInstances.resolvedAt),
      isNull(slaInstances.pausedAt),
    ];
    if (organizationId) conditions.push(eq(slaInstances.organizationId, organizationId));
    const rows = await this.db.select().from(slaInstances).where(and(...conditions)).limit(500);
    let atRisk = 0;
    let breached = 0;
    let escalated = 0;
    const policyCache = new Map<string, { policy: typeof slaPolicies.$inferSelect; calendar: BusinessCalendar; holidays: Set<string> }>();

    for (const instance of rows) {
      const cached = policyCache.get(instance.policyId);
      let policy = cached?.policy;
      let calendar = cached?.calendar;
      let holidays = cached?.holidays;
      if (!policy || !calendar || !holidays) {
        const [policyRow] = await this.db.select().from(slaPolicies).where(eq(slaPolicies.id, instance.policyId)).limit(1);
        if (!policyRow) continue;
        const bundle = await this.calendarBundle(instance.organizationId, policyRow.calendarId);
        policy = policyRow;
        calendar = bundle.calendar;
        holidays = bundle.holidays;
        policyCache.set(instance.policyId, { policy, calendar, holidays });
      }

      const now = new Date();
      if (instance.resolutionDueAt && now > instance.resolutionDueAt) {
        await this.db.update(slaInstances).set({ status: 'BREACHED', breachedAt: now }).where(eq(slaInstances.id, instance.id));
        breached += 1;
        const ruleCount = await this.escalate(instance, policy, calendar, holidays, now);
        escalated += ruleCount;
        continue;
      }
      if (instance.status === 'ON_TRACK') {
        const elapsed = businessMinutesBetween(instance.createdAt, now, calendar, holidays);
        if (elapsed >= policy.resolutionMinutes * 0.75) {
          await this.db.update(slaInstances).set({ status: 'AT_RISK' }).where(eq(slaInstances.id, instance.id));
          atRisk += 1;
          const ruleCount = await this.escalate(instance, policy, calendar, holidays, now);
          escalated += ruleCount;
        }
      }
    }
    return { atRisk, breached, escalated };
  }

  private async escalate(
    instance: typeof slaInstances.$inferSelect,
    policy: typeof slaPolicies.$inferSelect,
    calendar: BusinessCalendar,
    holidays: Set<string>,
    now: Date,
  ): Promise<number> {
    const rules = await this.db.select().from(escalationRules)
      .where(eq(escalationRules.policyId, policy.id)).orderBy(asc(escalationRules.level));
    if (rules.length === 0) return 0;
    const elapsed = businessMinutesBetween(instance.createdAt, now, calendar, holidays);
    const due = rules.filter((rule) => rule.triggerAfterMinutes <= elapsed);
    if (due.length === 0) return 0;
    const highest = due[due.length - 1]!;

    const recipients = await this.db.select({ id: users.id }).from(users)
      .innerJoin(userRoles, eq(userRoles.userId, users.id))
      .innerJoin(roles, eq(userRoles.roleId, roles.id))
      .where(and(
        eq(users.organizationId, instance.organizationId),
        eq(users.status, 'ACTIVE'),
        eq(roles.key, highest.notifyRole),
      ));
    const userIds = [...new Set(recipients.map((row) => row.id))];
    const [serviceCase] = await this.db.select({ caseNumber: serviceCases.caseNumber })
      .from(serviceCases).where(eq(serviceCases.id, instance.caseId)).limit(1);

    await this.db.transaction(async (tx) => {
      if (userIds.length > 0) {
        await tx.insert(notifications).values(userIds.map((userId) => ({
          id: newId(),
          organizationId: instance.organizationId,
          userId,
          type: 'sla.escalated',
          title: `SLA ${highest.action} for ${serviceCase?.caseNumber ?? instance.caseId}`,
          body: `Level ${highest.level} escalation after ${highest.triggerAfterMinutes} business minutes.`,
          link: `/app/cases/${instance.caseId}`,
        })));
      }
      await tx.insert(outboxEvents).values({
        id: newId(),
        organizationId: instance.organizationId,
        aggregateType: 'sla_instance',
        aggregateId: instance.id,
        eventType: 'sla.escalated',
        payload: {
          slaInstanceId: instance.id,
          caseId: instance.caseId,
          level: highest.level,
          action: highest.action,
          notifyRole: highest.notifyRole,
        },
        status: 'PENDING',
      });
      await this.audit.record({
        action: 'sla_instance.escalated',
        organizationId: instance.organizationId,
        entityType: 'sla_instance',
        entityId: instance.id,
        after: { level: highest.level, action: highest.action, userIds },
      }, tx as unknown as Pick<Database, 'insert'>);
    });
    this.logger.log(`Escalated SLA ${instance.id} at level ${highest.level}`);
    return 1;
  }
}
