import { Inject, Injectable } from '@nestjs/common';
import type { SessionUser } from '@aftercare/shared';
import { and, asc, desc, eq, gte, inArray, lte, sql } from 'drizzle-orm';
import {
  certifications,
  notifications,
  outboxEvents,
  serviceAppointments,
  serviceCases,
  serviceTerritories,
  skills,
  technicianAssignments,
  technicianAvailability,
  technicianSkills,
  technicianTerritories,
  technicianTimeOff,
  technicians,
  userRoles,
  roles,
  users,
  workOrderStatusHistory,
  workOrders,
  type Database,
} from '@aftercare/db';
import { ApiException } from '../common/api-error';
import { DB } from '../common/platform/tokens';
import { newId } from '../common/ids';
import { markAudited } from '../common/async-context';
import { AuditService } from '../audit/audit.service';
import { TenancyService } from '../tenancy/tenancy.service';
import { normalizePagination, pageOf } from '../common/pagination';
import { NotificationsService } from '../notifications/notifications.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import type {
  AvailabilityDayDto,
  CertificationDto,
  CreateTechnicianDto,
  ListTechniciansQueryDto,
  SetSkillsDto,
  SkillDto,
  TerritoryDto,
  TimeOffDto,
  UpdateSkillDto,
  UpdateTechnicianDto,
} from './dto/technician.dto';

export interface ScoreResult {
  technicianId: string;
  score: number;
  reasons: string[];
  distanceKm: number | null;
  skillMatch: number;
  available: boolean;
  load: number;
}

@Injectable()
export class TechniciansService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly tenancy: TenancyService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    private readonly realtime: RealtimeGateway,
  ) {}

  private org(user: SessionUser): string {
    return this.tenancy.organizationId(user);
  }

  async list(user: SessionUser, query: ListTechniciansQueryDto) {
    const organizationId = this.org(user);
    const p = normalizePagination(query, 'employeeCode');
    const conditions = [eq(technicians.organizationId, organizationId)];
    if (query.status) conditions.push(eq(technicians.status, query.status));
    if (query.search) conditions.push(sql`${technicians.employeeCode} LIKE ${`%${query.search}%`}`);
    if (query.skillId) conditions.push(sql`EXISTS (SELECT 1 FROM technician_skills ts WHERE ts.technician_id = ${technicians.id} AND ts.skill_id = ${query.skillId})`);
    if (query.territoryId) conditions.push(sql`EXISTS (SELECT 1 FROM technician_territories tt WHERE tt.technician_id = ${technicians.id} AND tt.territory_id = ${query.territoryId})`);
    const where = and(...conditions);
    const [rows, total] = await Promise.all([
      this.db.select().from(technicians).where(where).orderBy(asc(technicians.employeeCode)).limit(p.pageSize).offset(p.offset),
      this.db.select({ count: sql<number>`count(*)` }).from(technicians).where(where),
    ]);
    return pageOf(rows, Number(total[0]?.count ?? 0), p);
  }

  async create(user: SessionUser, dto: CreateTechnicianDto) {
    const organizationId = this.org(user);
    const [target] = await this.db.select({ id: users.id }).from(users)
      .where(and(eq(users.id, dto.userId), eq(users.organizationId, organizationId))).limit(1);
    if (!target) throw new ApiException('NOT_FOUND', 404, 'User not found');
    const roleRows = await this.db.select({ key: roles.key }).from(userRoles)
      .innerJoin(roles, eq(userRoles.roleId, roles.id)).where(eq(userRoles.userId, dto.userId));
    if (!roleRows.some((row) => row.key === 'TECHNICIAN')) {
      throw new ApiException('VALIDATION_FAILED', 400, 'User must have the TECHNICIAN role', { field: 'userId' });
    }
    const [existing] = await this.db.select({ id: technicians.id }).from(technicians).where(eq(technicians.userId, dto.userId)).limit(1);
    if (existing) throw new ApiException('CONFLICT', 409, 'User is already a technician');

    const id = newId();
    try {
      await this.db.insert(technicians).values({
        id, organizationId, userId: dto.userId, employeeCode: dto.employeeCode,
        status: 'ACTIVE', phone: dto.phone ?? null, level: dto.level,
        hourlyCost: (dto.hourlyCost ?? 0).toFixed(2),
      });
    } catch (error) {
      this.duplicate(error, 'Employee code already exists');
    }
    if (dto.skillIds?.length) {
      await this.db.insert(technicianSkills).values(dto.skillIds.map((skillId) => ({ technicianId: id, skillId, level: 3 })));
    }
    await this.audit.record({ action: 'technician.created', organizationId, entityType: 'technician', entityId: id, after: dto });
    markAudited();
    return this.get(user, id);
  }

  async get(user: SessionUser, id: string, include?: string): Promise<any> {
    const [row] = await this.db.select().from(technicians)
      .where(and(eq(technicians.id, id), eq(technicians.organizationId, this.org(user)))).limit(1);
    if (!row) throw new ApiException('NOT_FOUND', 404, 'Technician not found');
    if (!include) return row;
    const result: Record<string, unknown> = { ...row };
    const includes = new Set(include.split(',').filter(Boolean));
    if (includes.has('skills')) {
      result.skills = await this.db.select({ skillId: technicianSkills.skillId, level: technicianSkills.level, certifiedAt: technicianSkills.certifiedAt, name: skills.name, code: skills.code })
        .from(technicianSkills).innerJoin(skills, eq(technicianSkills.skillId, skills.id)).where(eq(technicianSkills.technicianId, id));
    }
    if (includes.has('territories')) {
      result.territories = await this.db.select().from(technicianTerritories).innerJoin(serviceTerritories, eq(technicianTerritories.territoryId, serviceTerritories.id)).where(eq(technicianTerritories.technicianId, id));
    }
    if (includes.has('availability')) result.availability = await this.db.select().from(technicianAvailability).where(eq(technicianAvailability.technicianId, id)).orderBy(technicianAvailability.weekday);
    return result;
  }

  async update(user: SessionUser, id: string, dto: UpdateTechnicianDto) {
    const before = await this.get(user, id);
    await this.db.update(technicians).set({
      ...(dto.status !== undefined ? { status: dto.status } : {}),
      ...(dto.phone !== undefined ? { phone: dto.phone } : {}),
      ...(dto.level !== undefined ? { level: dto.level } : {}),
      ...(dto.hourlyCost !== undefined ? { hourlyCost: dto.hourlyCost.toFixed(2) } : {}),
      ...(dto.currentLat !== undefined ? { currentLat: dto.currentLat.toFixed(7) } : {}),
      ...(dto.currentLng !== undefined ? { currentLng: dto.currentLng.toFixed(7) } : {}),
    }).where(eq(technicians.id, id));
    await this.audit.record({ action: 'technician.updated', organizationId: before.organizationId, entityType: 'technician', entityId: id, before, after: dto });
    markAudited();
    return this.get(user, id);
  }

  async me(user: SessionUser) {
    const organizationId = this.org(user);
    const [row] = await this.db.select().from(technicians)
      .where(and(eq(technicians.organizationId, organizationId), eq(technicians.userId, user.id))).limit(1);
    if (!row) throw new ApiException('NOT_FOUND', 404, 'Caller is not a technician');
    return row;
  }

  async updateMe(user: SessionUser, dto: { phone?: string; currentLat?: number; currentLng?: number }) {
    const technician = await this.me(user);
    return this.update(user, technician.id, dto);
  }

  async today(user: SessionUser, date?: string) {
    const organizationId = this.org(user);
    const technician = await this.me(user);
    const day = date ?? new Date().toISOString().slice(0, 10);
    const start = new Date(`${day}T00:00:00.000Z`);
    const end = new Date(`${day}T23:59:59.999Z`);
    const [appointments, workOrderRows, unread] = await Promise.all([
      this.db.select().from(serviceAppointments).where(and(
        eq(serviceAppointments.organizationId, organizationId),
        eq(serviceAppointments.technicianId, technician.id),
        gte(serviceAppointments.startAt, start),
        lte(serviceAppointments.startAt, end),
      )),
      this.db.select().from(workOrders).where(and(
        eq(workOrders.organizationId, organizationId),
        eq(workOrders.technicianId, technician.id),
        gte(workOrders.scheduledStart, start),
        lte(workOrders.scheduledStart, end),
      )),
      this.db.select({ count: sql<number>`count(*)` }).from(notifications).where(and(
        eq(notifications.organizationId, organizationId),
        eq(notifications.userId, user.id),
        sql`${notifications.readAt} IS NULL`,
      )),
    ]);
    return { technician, appointments, workOrders: workOrderRows, unreadNotifications: Number(unread[0]?.count ?? 0) };
  }

  // ---- skills ----
  async listSkills(user: SessionUser, query: { category?: string; search?: string; page?: number; pageSize?: number }) {
    const organizationId = this.org(user);
    const p = normalizePagination(query, 'name');
    const conditions = [eq(skills.organizationId, organizationId)];
    if (query.category) conditions.push(eq(skills.category, query.category));
    if (query.search) conditions.push(sql`${skills.name} LIKE ${`%${query.search}%`}`);
    const where = and(...conditions);
    const [rows, total] = await Promise.all([
      this.db.select().from(skills).where(where).orderBy(asc(skills.name)).limit(p.pageSize).offset(p.offset),
      this.db.select({ count: sql<number>`count(*)` }).from(skills).where(where),
    ]);
    return pageOf(rows, Number(total[0]?.count ?? 0), p);
  }

  async createSkill(user: SessionUser, dto: SkillDto) {
    const organizationId = this.org(user);
    const id = newId();
    try {
      await this.db.insert(skills).values({ id, organizationId, name: dto.name, code: dto.code, category: dto.category ?? null });
    } catch (error) {
      this.duplicate(error, 'Skill code already exists');
    }
    await this.audit.record({ action: 'skill.created', organizationId, entityType: 'skill', entityId: id, after: dto });
    markAudited();
    const [row] = await this.db.select().from(skills).where(eq(skills.id, id)).limit(1);
    return row;
  }

  async updateSkill(user: SessionUser, id: string, dto: UpdateSkillDto) {
    const [row] = await this.db.select().from(skills).where(and(eq(skills.id, id), eq(skills.organizationId, this.org(user)))).limit(1);
    if (!row) throw new ApiException('NOT_FOUND', 404, 'Skill not found');
    await this.db.update(skills).set({
      ...(dto.name !== undefined ? { name: dto.name } : {}),
      ...(dto.code !== undefined ? { code: dto.code } : {}),
      ...(dto.category !== undefined ? { category: dto.category } : {}),
    }).where(eq(skills.id, id));
    await this.audit.record({ action: 'skill.updated', organizationId: row.organizationId, entityType: 'skill', entityId: id, before: row, after: dto });
    markAudited();
    return this.db.select().from(skills).where(eq(skills.id, id)).limit(1).then((r) => r[0]);
  }

  async removeSkill(user: SessionUser, id: string) {
    const [row] = await this.db.select().from(skills).where(and(eq(skills.id, id), eq(skills.organizationId, this.org(user)))).limit(1);
    if (!row) throw new ApiException('NOT_FOUND', 404, 'Skill not found');
    const [used] = await this.db.select({ count: sql<number>`count(*)` }).from(technicianSkills).where(eq(technicianSkills.skillId, id));
    if (Number(used?.count ?? 0) > 0) throw new ApiException('CONFLICT', 409, 'Skill is assigned to technicians');
    await this.db.delete(skills).where(eq(skills.id, id));
    await this.audit.record({ action: 'skill.deleted', organizationId: row.organizationId, entityType: 'skill', entityId: id, before: row });
    markAudited();
  }

  async setSkills(user: SessionUser, id: string, dto: SetSkillsDto) {
    const technician = await this.get(user, id);
    const skillIds = dto.skills.map((entry) => entry.skillId);
    const owned = await this.db.select({ id: skills.id }).from(skills)
      .where(and(eq(skills.organizationId, technician.organizationId), inArray(skills.id, skillIds)));
    if (owned.length !== new Set(skillIds).size) throw new ApiException('VALIDATION_FAILED', 400, 'Unknown skill', { field: 'skills' });
    await this.db.transaction(async (tx) => {
      await tx.delete(technicianSkills).where(eq(technicianSkills.technicianId, id));
      if (dto.skills.length > 0) {
        await tx.insert(technicianSkills).values(dto.skills.map((entry) => ({
          technicianId: id, skillId: entry.skillId, level: entry.level, certifiedAt: entry.certifiedAt ?? null,
        })));
      }
    });
    await this.audit.record({ action: 'technician.skills_replaced', organizationId: technician.organizationId, entityType: 'technician', entityId: id, after: dto });
    markAudited();
    return this.get(user, id, 'skills');
  }

  async removeTechnicianSkill(user: SessionUser, id: string, skillId: string) {
    const technician = await this.get(user, id);
    await this.db.delete(technicianSkills).where(and(eq(technicianSkills.technicianId, id), eq(technicianSkills.skillId, skillId)));
    await this.audit.record({ action: 'technician.skill_removed', organizationId: technician.organizationId, entityType: 'technician', entityId: id, after: { skillId } });
    markAudited();
  }

  // ---- certifications ----
  async listCertifications(user: SessionUser, id: string) {
    await this.get(user, id);
    const rows = await this.db.select().from(certifications).where(eq(certifications.technicianId, id)).orderBy(desc(certifications.issuedAt));
    return pageOf(rows, rows.length, normalizePagination({ pageSize: 100 }, 'issuedAt'));
  }

  async addCertification(user: SessionUser, id: string, dto: CertificationDto) {
    const technician = await this.get(user, id);
    if (dto.expiresAt && dto.expiresAt < dto.issuedAt) throw new ApiException('VALIDATION_FAILED', 400, 'Expiry is before issue date');
    const certId = newId();
    await this.db.insert(certifications).values({
      id: certId, organizationId: technician.organizationId, technicianId: id,
      name: dto.name, issuer: dto.issuer ?? null, issuedAt: dto.issuedAt,
      expiresAt: dto.expiresAt ?? null, fileId: dto.fileId ?? null,
    });
    await this.audit.record({ action: 'certification.created', organizationId: technician.organizationId, entityType: 'technician', entityId: id, after: dto });
    markAudited();
    return this.db.select().from(certifications).where(eq(certifications.id, certId)).limit(1).then((r) => r[0]);
  }

  async removeCertification(user: SessionUser, id: string, certId: string) {
    const technician = await this.get(user, id);
    const [row] = await this.db.select().from(certifications).where(and(eq(certifications.id, certId), eq(certifications.technicianId, id))).limit(1);
    if (!row) throw new ApiException('NOT_FOUND', 404, 'Certification not found');
    await this.db.delete(certifications).where(eq(certifications.id, certId));
    await this.audit.record({ action: 'certification.deleted', organizationId: technician.organizationId, entityType: 'technician', entityId: id, before: row });
    markAudited();
  }

  // ---- availability ----
  async availability(user: SessionUser, id: string) {
    await this.get(user, id);
    return this.db.select().from(technicianAvailability).where(eq(technicianAvailability.technicianId, id)).orderBy(technicianAvailability.weekday);
  }

  async setAvailability(user: SessionUser, id: string, days: AvailabilityDayDto[]) {
    const technician = await this.get(user, id);
    for (const day of days) {
      if (day.endTime <= day.startTime) throw new ApiException('VALIDATION_FAILED', 400, 'End time must be after start time', { field: 'days' });
    }
    await this.db.transaction(async (tx) => {
      await tx.delete(technicianAvailability).where(eq(technicianAvailability.technicianId, id));
      await tx.insert(technicianAvailability).values(days.map((day) => ({
        id: newId(), organizationId: technician.organizationId, technicianId: id,
        weekday: day.weekday, startTime: day.startTime, endTime: day.endTime, isAvailable: day.isAvailable,
      })));
    });
    await this.audit.record({ action: 'technician.availability_set', organizationId: technician.organizationId, entityType: 'technician', entityId: id, after: days });
    markAudited();
    return this.availability(user, id);
  }

  // ---- time off ----
  async listTimeOff(user: SessionUser, id: string, query: { from?: string; to?: string; status?: string }) {
    await this.get(user, id);
    const conditions = [eq(technicianTimeOff.technicianId, id)];
    if (query.from) conditions.push(gte(technicianTimeOff.startAt, new Date(query.from)));
    if (query.to) conditions.push(lte(technicianTimeOff.endAt, new Date(query.to)));
    if (query.status) conditions.push(eq(technicianTimeOff.status, query.status));
    const rows = await this.db.select().from(technicianTimeOff).where(and(...conditions)).orderBy(asc(technicianTimeOff.startAt));
    return pageOf(rows, rows.length, normalizePagination({ pageSize: 100 }, 'startAt'));
  }

  async addTimeOff(user: SessionUser, id: string, dto: TimeOffDto) {
    const technician = await this.get(user, id);
    const start = new Date(dto.startAt);
    const end = new Date(dto.endAt);
    if (end <= start) throw new ApiException('VALIDATION_FAILED', 400, 'End must be after start');
    const [appointment] = await this.db.select({ id: serviceAppointments.id }).from(serviceAppointments)
      .where(and(
        eq(serviceAppointments.technicianId, id),
        inArray(serviceAppointments.status, ['SCHEDULED', 'CONFIRMED', 'IN_PROGRESS']),
        lte(serviceAppointments.startAt, end),
        gte(serviceAppointments.endAt, start),
      )).limit(1);
    if (appointment) throw new ApiException('CONFLICT', 409, 'Time off overlaps an appointment');
    const timeOffId = newId();
    await this.db.insert(technicianTimeOff).values({
      id: timeOffId, organizationId: technician.organizationId, technicianId: id,
      startAt: start, endAt: end, reason: dto.reason ?? null, status: dto.status ?? 'APPROVED',
    });
    await this.audit.record({ action: 'technician.time_off_created', organizationId: technician.organizationId, entityType: 'technician', entityId: id, after: dto });
    markAudited();
    return this.db.select().from(technicianTimeOff).where(eq(technicianTimeOff.id, timeOffId)).limit(1).then((r) => r[0]);
  }

  async updateTimeOff(user: SessionUser, id: string, timeOffId: string, status: 'PENDING' | 'APPROVED' | 'REJECTED') {
    const technician = await this.get(user, id);
    const [row] = await this.db.select().from(technicianTimeOff).where(and(eq(technicianTimeOff.id, timeOffId), eq(technicianTimeOff.technicianId, id))).limit(1);
    if (!row) throw new ApiException('NOT_FOUND', 404, 'Time off not found');
    if (status === 'REJECTED' && row.endAt < new Date()) throw new ApiException('CONFLICT', 409, 'Past time off cannot be cancelled');
    await this.db.update(technicianTimeOff).set({ status }).where(eq(technicianTimeOff.id, timeOffId));
    await this.audit.record({ action: 'technician.time_off_updated', organizationId: technician.organizationId, entityType: 'technician', entityId: id, after: { status } });
    markAudited();
    return this.db.select().from(technicianTimeOff).where(eq(technicianTimeOff.id, timeOffId)).limit(1).then((r) => r[0]);
  }

  async removeTimeOff(user: SessionUser, id: string, timeOffId: string) {
    const technician = await this.get(user, id);
    const [row] = await this.db.select().from(technicianTimeOff).where(and(eq(technicianTimeOff.id, timeOffId), eq(technicianTimeOff.technicianId, id))).limit(1);
    if (!row) throw new ApiException('NOT_FOUND', 404, 'Time off not found');
    if (row.status === 'APPROVED' && row.endAt < new Date()) throw new ApiException('CONFLICT', 409, 'Past approved time off cannot be deleted');
    await this.db.delete(technicianTimeOff).where(eq(technicianTimeOff.id, timeOffId));
    await this.audit.record({ action: 'technician.time_off_deleted', organizationId: technician.organizationId, entityType: 'technician', entityId: id, before: row });
    markAudited();
  }

  // ---- territories ----
  async listTerritories(user: SessionUser, query: { search?: string; page?: number; pageSize?: number }) {
    const organizationId = this.org(user);
    const p = normalizePagination(query, 'name');
    const where = and(
      eq(serviceTerritories.organizationId, organizationId),
      query.search ? sql`${serviceTerritories.name} LIKE ${`%${query.search}%`}` : sql`1 = 1`,
    );
    const [rows, total] = await Promise.all([
      this.db.select().from(serviceTerritories).where(where).orderBy(asc(serviceTerritories.name)).limit(p.pageSize).offset(p.offset),
      this.db.select({ count: sql<number>`count(*)` }).from(serviceTerritories).where(where),
    ]);
    return pageOf(rows, Number(total[0]?.count ?? 0), p);
  }

  async createTerritory(user: SessionUser, dto: TerritoryDto) {
    const organizationId = this.org(user);
    const id = newId();
    await this.db.insert(serviceTerritories).values({
      id, organizationId, name: dto.name, region: dto.region ?? null,
      centerLat: dto.centerLat.toFixed(7), centerLng: dto.centerLng.toFixed(7), radiusKm: dto.radiusKm.toFixed(2),
    });
    await this.audit.record({ action: 'territory.created', organizationId, entityType: 'service_territory', entityId: id, after: dto });
    markAudited();
    return this.db.select().from(serviceTerritories).where(eq(serviceTerritories.id, id)).limit(1).then((r) => r[0]);
  }

  async updateTerritory(user: SessionUser, id: string, dto: Partial<TerritoryDto>) {
    const organizationId = this.org(user);
    const [row] = await this.db.select().from(serviceTerritories).where(and(eq(serviceTerritories.id, id), eq(serviceTerritories.organizationId, organizationId))).limit(1);
    if (!row) throw new ApiException('NOT_FOUND', 404, 'Territory not found');
    await this.db.update(serviceTerritories).set({
      ...(dto.name !== undefined ? { name: dto.name } : {}),
      ...(dto.region !== undefined ? { region: dto.region } : {}),
      ...(dto.centerLat !== undefined ? { centerLat: dto.centerLat.toFixed(7) } : {}),
      ...(dto.centerLng !== undefined ? { centerLng: dto.centerLng.toFixed(7) } : {}),
      ...(dto.radiusKm !== undefined ? { radiusKm: dto.radiusKm.toFixed(2) } : {}),
    }).where(eq(serviceTerritories.id, id));
    await this.audit.record({ action: 'territory.updated', organizationId, entityType: 'service_territory', entityId: id, before: row, after: dto });
    markAudited();
    return this.db.select().from(serviceTerritories).where(eq(serviceTerritories.id, id)).limit(1).then((r) => r[0]);
  }

  async removeTerritory(user: SessionUser, id: string) {
    const organizationId = this.org(user);
    const [row] = await this.db.select().from(serviceTerritories).where(and(eq(serviceTerritories.id, id), eq(serviceTerritories.organizationId, organizationId))).limit(1);
    if (!row) throw new ApiException('NOT_FOUND', 404, 'Territory not found');
    const [used] = await this.db.select({ count: sql<number>`count(*)` }).from(technicianTerritories).where(eq(technicianTerritories.territoryId, id));
    if (Number(used?.count ?? 0) > 0) throw new ApiException('CONFLICT', 409, 'Territory is assigned to technicians');
    await this.db.delete(serviceTerritories).where(eq(serviceTerritories.id, id));
    await this.audit.record({ action: 'territory.deleted', organizationId, entityType: 'service_territory', entityId: id, before: row });
    markAudited();
  }

  async setTerritories(user: SessionUser, id: string, territoryIds: string[]) {
    const technician = await this.get(user, id);
    const owned = territoryIds.length
      ? await this.db.select({ id: serviceTerritories.id }).from(serviceTerritories)
          .where(and(eq(serviceTerritories.organizationId, technician.organizationId), inArray(serviceTerritories.id, territoryIds)))
      : [];
    if (owned.length !== new Set(territoryIds).size) throw new ApiException('VALIDATION_FAILED', 400, 'Unknown territory', { field: 'territoryIds' });
    await this.db.transaction(async (tx) => {
      await tx.delete(technicianTerritories).where(eq(technicianTerritories.technicianId, id));
      if (territoryIds.length > 0) {
        await tx.insert(technicianTerritories).values(territoryIds.map((territoryId) => ({ technicianId: id, territoryId })));
      }
    });
    await this.audit.record({ action: 'technician.territories_replaced', organizationId: technician.organizationId, entityType: 'technician', entityId: id, after: { territoryIds } });
    markAudited();
    return this.get(user, id, 'territories');
  }

  // ---- recommendations ----
  async recommendations(user: SessionUser, workOrderId: string, limit = 5): Promise<ScoreResult[]> {
    const organizationId = this.org(user);
    const [workOrder] = await this.db.select().from(workOrders)
      .where(and(eq(workOrders.id, workOrderId), eq(workOrders.organizationId, organizationId))).limit(1);
    if (!workOrder) throw new ApiException('NOT_FOUND', 404, 'Work order not found');
    if (['COMPLETED', 'CANCELLED'].includes(workOrder.status)) throw new ApiException('CONFLICT', 409, 'Work order is closed');

    let category = 'REPAIR';
    if (workOrder.caseId) {
      const [serviceCase] = await this.db.select({ category: serviceCases.category }).from(serviceCases).where(eq(serviceCases.id, workOrder.caseId)).limit(1);
      if (serviceCase) category = serviceCase.category;
    }

    const techs = await this.db.select().from(technicians)
      .where(and(eq(technicians.organizationId, organizationId), eq(technicians.status, 'ACTIVE')));
    const results: ScoreResult[] = [];
    for (const tech of techs) {
      const score = await this.scoreTechnician(tech, workOrder, category, organizationId);
      results.push(score);
    }
    return results.sort((a, b) => b.score - a.score).slice(0, Math.max(1, Math.min(limit, 20)));
  }

  private async scoreTechnician(tech: typeof technicians.$inferSelect, workOrder: typeof workOrders.$inferSelect, category: string, organizationId: string): Promise<ScoreResult> {
    const reasons: string[] = [];
    let score = 0;

    const skillRows = await this.db.select({ name: skills.name, code: skills.code, category: skills.category, level: technicianSkills.level })
      .from(technicianSkills).innerJoin(skills, eq(technicianSkills.skillId, skills.id))
      .where(eq(technicianSkills.technicianId, tech.id));
    const matchedSkill = skillRows.find((row) =>
      (row.category ?? '').toUpperCase() === category || row.name.toUpperCase().includes(category));
    if (matchedSkill) {
      const skillScore = 30 + matchedSkill.level * 6;
      score += skillScore;
      reasons.push(`Skill match: ${matchedSkill.name} (level ${matchedSkill.level})`);
    } else {
      reasons.push('No matching skill on file');
    }

    const territories = await this.db
      .select({
        id: serviceTerritories.id,
        name: serviceTerritories.name,
        centerLat: serviceTerritories.centerLat,
        centerLng: serviceTerritories.centerLng,
        radiusKm: serviceTerritories.radiusKm,
      })
      .from(serviceTerritories)
      .innerJoin(technicianTerritories, eq(serviceTerritories.id, technicianTerritories.territoryId))
      .where(eq(technicianTerritories.technicianId, tech.id));
    let distanceKm: number | null = null;
    if (workOrder.serviceLat && workOrder.serviceLng) {
      const lat = Number(workOrder.serviceLat);
      const lng = Number(workOrder.serviceLng);
      for (const row of territories) {
        const centerLat = Number(row.centerLat ?? 0);
        const centerLng = Number(row.centerLng ?? 0);
        const distance = haversine(lat, lng, centerLat, centerLng);
        if (distanceKm === null || distance < distanceKm) distanceKm = distance;
        if (Number(row.radiusKm ?? 0) >= distance) {
          score += 20;
          reasons.push(`Inside territory ${row.name} (${distance.toFixed(1)} km)`);
          break;
        }
      }
      if (distanceKm !== null && !reasons.some((reason) => reason.startsWith('Inside territory'))) {
        reasons.push(`Nearest territory is ${distanceKm.toFixed(1)} km away`);
      }
    } else {
      reasons.push('No service coordinates; territory not scored');
    }

    const start = workOrder.scheduledStart ?? new Date();
    const end = workOrder.scheduledEnd ?? new Date(start.getTime() + 2 * 3600 * 1000);
    const available = await this.isAvailable(tech.id, start, end);
    if (available) {
      score += 20;
      reasons.push('Available for the requested window');
    } else {
      reasons.push('Unavailable: time off, appointment or outside availability');
    }

    const [loadRow] = await this.db.select({ count: sql<number>`count(*)` }).from(workOrders).where(and(
      eq(workOrders.organizationId, organizationId),
      eq(workOrders.technicianId, tech.id),
      inArray(workOrders.status, ['ASSIGNED', 'ACCEPTED', 'EN_ROUTE', 'ON_SITE', 'IN_PROGRESS', 'PAUSED', 'PENDING_INSPECTION']),
    ));
    const load = Number(loadRow?.count ?? 0);
    score -= Math.min(load * 5, 25);
    reasons.push(`Active workload: ${load} job${load === 1 ? '' : 's'}`);

    return {
      technicianId: tech.id,
      score: Math.round(score * 100) / 100,
      reasons,
      distanceKm: distanceKm === null ? null : Math.round(distanceKm * 10) / 10,
      skillMatch: matchedSkill ? matchedSkill.level : 0,
      available,
      load,
    };
  }

  async isAvailable(technicianId: string, start: Date, end: Date): Promise<boolean> {
    const [timeOff] = await this.db.select({ id: technicianTimeOff.id }).from(technicianTimeOff).where(and(
      eq(technicianTimeOff.technicianId, technicianId),
      eq(technicianTimeOff.status, 'APPROVED'),
      lte(technicianTimeOff.startAt, end),
      gte(technicianTimeOff.endAt, start),
    )).limit(1);
    if (timeOff) return false;
    const [appointment] = await this.db.select({ id: serviceAppointments.id }).from(serviceAppointments).where(and(
      eq(serviceAppointments.technicianId, technicianId),
      inArray(serviceAppointments.status, ['SCHEDULED', 'CONFIRMED', 'IN_PROGRESS']),
      lte(serviceAppointments.startAt, end),
      gte(serviceAppointments.endAt, start),
    )).limit(1);
    if (appointment) return false;
    const weekday = start.getUTCDay();
    const [availability] = await this.db.select().from(technicianAvailability).where(and(
      eq(technicianAvailability.technicianId, technicianId),
      eq(technicianAvailability.weekday, weekday),
    )).limit(1);
    if (availability && !availability.isAvailable) return false;
    const [other] = await this.db.select({ id: workOrders.id }).from(workOrders).where(and(
      eq(workOrders.technicianId, technicianId),
      inArray(workOrders.status, ['ASSIGNED', 'ACCEPTED', 'EN_ROUTE', 'ON_SITE', 'IN_PROGRESS', 'PAUSED']),
      lte(workOrders.scheduledStart, end),
      gte(workOrders.scheduledEnd, start),
    )).limit(1);
    return !other;
  }

  // ---- assignments ----
  async assign(user: SessionUser, workOrderId: string, technicianId: string, method: string, note?: string, ifMatch?: string) {
    const organizationId = this.org(user);
    const [workOrder] = await this.db.select().from(workOrders)
      .where(and(eq(workOrders.id, workOrderId), eq(workOrders.organizationId, organizationId))).limit(1);
    if (!workOrder) throw new ApiException('NOT_FOUND', 404, 'Work order not found');
    if (!['READY', 'REOPENED', 'DRAFT'].includes(workOrder.status)) {
      throw new ApiException('CONFLICT', 409, 'Work order does not accept a new assignment');
    }
    if (ifMatch) {
      const provided = Number(ifMatch.replace(/"/g, ''));
      if (provided !== workOrder.version) throw new ApiException('PRECONDITION_FAILED', 412, 'Version does not match', { currentVersion: workOrder.version });
    }
    const [technician] = await this.db.select().from(technicians)
      .where(and(eq(technicians.id, technicianId), eq(technicians.organizationId, organizationId))).limit(1);
    if (!technician) throw new ApiException('NOT_FOUND', 404, 'Technician not found');
    if (technician.status !== 'ACTIVE') throw new ApiException('CONFLICT', 409, 'Technician is not active');

    const start = workOrder.scheduledStart ?? new Date();
    const end = workOrder.scheduledEnd ?? new Date(start.getTime() + 2 * 3600 * 1000);
    if (!(await this.isAvailable(technicianId, start, end))) {
      throw new ApiException('CONFLICT', 409, 'Technician is unavailable for this window');
    }

    let score: number | null = null;
    let reasons: string[] = [];
    if (method === 'AUTO') {
      let category = 'REPAIR';
      if (workOrder.caseId) {
        const [serviceCase] = await this.db.select({ category: serviceCases.category }).from(serviceCases).where(eq(serviceCases.id, workOrder.caseId)).limit(1);
        if (serviceCase) category = serviceCase.category;
      }
      const scored = await this.scoreTechnician(technician, workOrder, category, organizationId);
      score = scored.score;
      reasons = scored.reasons;
    }

    const assignmentId = newId();
    await this.db.transaction(async (tx) => {
      await tx.update(technicianAssignments).set({ status: 'REPLACED' }).where(and(
        eq(technicianAssignments.workOrderId, workOrderId),
        eq(technicianAssignments.status, 'ACTIVE'),
      ));
      await tx.insert(technicianAssignments).values({
        id: assignmentId, organizationId, workOrderId, technicianId, assignedBy: user.id,
        method, score: score === null ? null : score.toFixed(2), reasons, status: 'ACTIVE',
      });
      await tx.update(workOrders).set({
        technicianId, status: 'ASSIGNED', version: workOrder.version + 1, updatedAt: new Date(),
      }).where(eq(workOrders.id, workOrderId));
      await tx.insert(workOrderStatusHistory).values({
        id: newId(), organizationId, workOrderId, fromStatus: workOrder.status, toStatus: 'ASSIGNED',
        changedBy: user.id, reason: note ?? `Assigned to ${technician.employeeCode}`,
      });
      await tx.insert(outboxEvents).values({
        id: newId(), organizationId, aggregateType: 'work_order', aggregateId: workOrderId,
        eventType: 'work_order.assigned', payload: { workOrderId, technicianId }, status: 'PENDING',
      });
      await this.audit.record({
        action: 'work_order.assigned', organizationId, entityType: 'work_order', entityId: workOrderId,
        after: { technicianId, method, score },
      }, tx as unknown as Pick<Database, 'insert'>);
    });
    markAudited();
    await this.notifications.notify(this.db, {
      organizationId, userIds: [technician.userId], type: 'work_order.assigned',
      title: `Work order ${workOrder.woNumber} assigned to you`, link: `/tech/jobs/${workOrderId}`,
    });
    this.realtime.emitToOrganization(organizationId, 'work_order.assigned', { workOrderId, technicianId });
    return this.db.select().from(technicianAssignments).where(eq(technicianAssignments.id, assignmentId)).limit(1).then((r) => r[0]);
  }

  async listAssignments(user: SessionUser, workOrderId: string, status?: string) {
    const organizationId = this.org(user);
    const [workOrder] = await this.db.select({ id: workOrders.id }).from(workOrders)
      .where(and(eq(workOrders.id, workOrderId), eq(workOrders.organizationId, organizationId))).limit(1);
    if (!workOrder) throw new ApiException('NOT_FOUND', 404, 'Work order not found');
    const where = status
      ? and(eq(technicianAssignments.workOrderId, workOrderId), eq(technicianAssignments.status, status))
      : eq(technicianAssignments.workOrderId, workOrderId);
    const rows = await this.db.select().from(technicianAssignments).where(where).orderBy(desc(technicianAssignments.assignedAt));
    return pageOf(rows, rows.length, normalizePagination({ pageSize: 100 }, 'assignedAt'));
  }

  async cancelAssignment(user: SessionUser, workOrderId: string, assignmentId: string, reason: string) {
    const organizationId = this.org(user);
    const [workOrder] = await this.db.select().from(workOrders)
      .where(and(eq(workOrders.id, workOrderId), eq(workOrders.organizationId, organizationId))).limit(1);
    if (!workOrder) throw new ApiException('NOT_FOUND', 404, 'Work order not found');
    if (!['ASSIGNED', 'READY', 'DRAFT'].includes(workOrder.status)) {
      throw new ApiException('CONFLICT', 409, 'Job has already started');
    }
    const [assignment] = await this.db.select().from(technicianAssignments)
      .where(and(eq(technicianAssignments.id, assignmentId), eq(technicianAssignments.workOrderId, workOrderId))).limit(1);
    if (!assignment || assignment.status !== 'ACTIVE') throw new ApiException('NOT_FOUND', 404, 'Active assignment not found');

    await this.db.transaction(async (tx) => {
      await tx.update(technicianAssignments).set({ status: 'CANCELLED' }).where(eq(technicianAssignments.id, assignmentId));
      await tx.update(workOrders).set({ technicianId: null, status: 'READY', version: workOrder.version + 1, updatedAt: new Date() }).where(eq(workOrders.id, workOrderId));
      await tx.insert(workOrderStatusHistory).values({
        id: newId(), organizationId, workOrderId, fromStatus: workOrder.status, toStatus: 'READY',
        changedBy: user.id, reason,
      });
      await this.audit.record({ action: 'work_order.assignment_cancelled', organizationId, entityType: 'work_order', entityId: workOrderId, before: assignment, after: { reason } }, tx as unknown as Pick<Database, 'insert'>);
    });
    markAudited();
    return this.db.select().from(technicianAssignments).where(eq(technicianAssignments.id, assignmentId)).limit(1).then((r) => r[0]);
  }

  private duplicate(error: unknown, message: string): never {
    if (error && typeof error === 'object' && (error as { code?: string }).code === 'ER_DUP_ENTRY') {
      throw new ApiException('CONFLICT', 409, message);
    }
    throw error;
  }
}

function haversine(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (value: number) => (value * Math.PI) / 180;
  const radius = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * radius * Math.asin(Math.sqrt(a));
}
