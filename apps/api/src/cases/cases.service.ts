import { Inject, Injectable } from '@nestjs/common';
import {
  CASE_TRANSITIONS,
  PERMISSIONS,
  ROLE_PERMISSIONS,
  type CaseStatus,
  type Role,
  type SessionUser,
} from '@aftercare/shared';
import { randomUUID } from 'node:crypto';
import { and, asc, desc, eq, gte, inArray, lte, or, sql } from 'drizzle-orm';
import {
  caseAttachments,
  caseComments,
  caseStatusHistory,
  outboxEvents,
  productRegistrations,
  serviceCases,
  slaInstances,
  slaPolicies,
  userRoles,
  roles,
  users,
  files,
  workOrders,
  type Database,
} from '@aftercare/db';
import { ApiException } from '../common/api-error';
import { DB } from '../common/platform/tokens';
import { newId } from '../common/ids';
import { markAudited } from '../common/async-context';
import { AuditService } from '../audit/audit.service';
import { TenancyService } from '../tenancy/tenancy.service';
import { normalizePagination, pageOf, assertSort } from '../common/pagination';
import { assertCustomerSubject, customerOwnerId } from '../common/subject-scope';
import { NotificationsService } from '../notifications/notifications.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import { SlaService } from '../sla/sla.service';
import type {
  AssignCaseDto,
  CommentDto,
  CreateCaseDto,
  ListCasesQueryDto,
  TransitionCaseDto,
  UpdateCaseDto,
} from './dto/case.dto';

@Injectable()
export class CasesService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly tenancy: TenancyService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    private readonly realtime: RealtimeGateway,
    private readonly slaService: SlaService,
  ) {}

  private org(user: SessionUser): string {
    return this.tenancy.organizationId(user);
  }

  async list(user: SessionUser, query: ListCasesQueryDto) {
    const organizationId = this.org(user);
    const p = normalizePagination(query, 'createdAt');
    const sortColumns = {
      createdAt: serviceCases.createdAt,
      updatedAt: serviceCases.updatedAt,
      priority: serviceCases.priority,
      status: serviceCases.status,
      caseNumber: serviceCases.caseNumber,
    } as const;
    const sortColumn = sortColumns[assertSort(p.sort, Object.keys(sortColumns)) as keyof typeof sortColumns];
    const direction = p.order === 'asc' ? asc : desc;
    const conditions = [eq(serviceCases.organizationId, organizationId)];
    // F-01/B-02: a customer session is always pinned to its own subject.
    const ownerId = customerOwnerId(user);
    if (ownerId) conditions.push(eq(serviceCases.customerUserId, ownerId));
    if (query.status) conditions.push(eq(serviceCases.status, query.status));
    if (query.priority) conditions.push(eq(serviceCases.priority, query.priority));
    if (query.severity) conditions.push(eq(serviceCases.severity, query.severity));
    if (query.category) conditions.push(eq(serviceCases.category, query.category));
    if (query.assignedTo) conditions.push(eq(serviceCases.assignedTo, query.assignedTo));
    if (query.customerUserId && !ownerId) conditions.push(eq(serviceCases.customerUserId, query.customerUserId));
    if (query.productId) conditions.push(eq(serviceCases.productId, query.productId));
    if (query.from) conditions.push(gte(serviceCases.createdAt, new Date(query.from)));
    if (query.to) conditions.push(lte(serviceCases.createdAt, new Date(`${query.to}T23:59:59.999Z`)));
    if (query.search) {
      conditions.push(or(
        sql`${serviceCases.subject} LIKE ${`%${query.search}%`}`,
        sql`${serviceCases.caseNumber} LIKE ${`%${query.search}%`}`,
      )!);
    }
    const where = and(...conditions);
    const [rows, total] = await Promise.all([
      this.db.select().from(serviceCases).where(where).orderBy(direction(sortColumn)).limit(p.pageSize).offset(p.offset),
      this.db.select({ count: sql<number>`count(*)` }).from(serviceCases).where(where),
    ]);
    const ids = rows.map((row) => row.id);
    const slas = ids.length
      ? await this.db.select().from(slaInstances).where(inArray(slaInstances.caseId, ids))
      : [];
    return pageOf(rows.map((row) => ({ ...row, sla: slas.find((s) => s.caseId === row.id) ?? null })), Number(total[0]?.count ?? 0), p);
  }

  async create(user: SessionUser, dto: CreateCaseDto) {
    const organizationId = this.org(user);
    assertCustomerSubject(user, dto.customerUserId);
    const [customer] = await this.db.select({ id: users.id }).from(users)
      .where(and(eq(users.id, dto.customerUserId), eq(users.organizationId, organizationId))).limit(1);
    if (!customer) throw new ApiException('NOT_FOUND', 404, 'Customer not found');
    if (dto.registrationId) {
      const [registration] = await this.db.select({ id: productRegistrations.id }).from(productRegistrations)
        .where(and(eq(productRegistrations.id, dto.registrationId), eq(productRegistrations.organizationId, organizationId))).limit(1);
      if (!registration) throw new ApiException('NOT_FOUND', 404, 'Registration not found');
    }
    if (dto.assigneeUserId) await this.assertAssignee(organizationId, dto.assigneeUserId);

    if (dto.productId) {
      const [duplicate] = await this.db.select({ id: serviceCases.id }).from(serviceCases)
        .where(and(
          eq(serviceCases.organizationId, organizationId),
          eq(serviceCases.productId, dto.productId),
          eq(serviceCases.category, dto.category),
          inArray(serviceCases.status, ['NEW', 'TRIAGED', 'APPROVED', 'IN_PROGRESS', 'WAITING_FOR_CUSTOMER', 'WAITING_FOR_PARTS', 'ESCALATED', 'REOPENED']),
          gte(serviceCases.createdAt, new Date(Date.now() - 24 * 3600 * 1000)),
        )).limit(1);
      if (duplicate) throw new ApiException('CONFLICT', 409, 'Duplicate open case for this product and category within 24 hours');
    }

    const id = newId();
    const caseNumber = `CASE-${new Date().getUTCFullYear()}-${randomUUID().slice(0, 6).toUpperCase()}`;
    const policy = await this.matchSlaPolicy(organizationId, dto.priority, dto.category);
    const now = new Date();
    const slaId = policy ? newId() : null;
    const due = policy ? await this.slaService.dueDates(organizationId, policy, now) : null;

    await this.db.transaction(async (tx) => {
      // B-03/D-01: the case row must exist before the SLA row because
      // sla_instances.case_id is an immediate FK. Write the case with a null
      // SLA link, insert the instance, then point the case at it.
      await tx.insert(serviceCases).values({
        id,
        organizationId,
        caseNumber,
        customerUserId: dto.customerUserId,
        productId: dto.productId ?? null,
        registrationId: dto.registrationId ?? null,
        subject: dto.subject,
        description: dto.description ?? null,
        category: dto.category,
        priority: dto.priority,
        severity: dto.severity ?? null,
        status: 'NEW',
        source: dto.source ?? (user.roles.includes('CUSTOMER') ? 'PORTAL' : 'PHONE'),
        assignedTo: dto.assigneeUserId ?? null,
        slaInstanceId: null,
        createdBy: user.id,
      });
      await tx.insert(caseStatusHistory).values({
        id: newId(),
        organizationId,
        caseId: id,
        fromStatus: null,
        toStatus: 'NEW',
        changedBy: user.id,
      });
      if (policy && slaId) {
        await tx.insert(slaInstances).values({
          id: slaId,
          organizationId,
          caseId: id,
          policyId: policy.id,
          responseDueAt: due?.responseDueAt ?? null,
          resolutionDueAt: due?.resolutionDueAt ?? null,
          status: 'ON_TRACK',
        });
        await tx.update(serviceCases).set({ slaInstanceId: slaId }).where(eq(serviceCases.id, id));
      }
      if (dto.attachmentFileIds?.length) {
        const owned = await tx.select({ id: files.id }).from(files)
          .where(and(eq(files.organizationId, organizationId), inArray(files.id, dto.attachmentFileIds)));
        if (owned.length !== dto.attachmentFileIds.length) throw new ApiException('VALIDATION_FAILED', 400, 'One or more files are not available', { field: 'attachmentFileIds' });
        await tx.insert(caseAttachments).values(owned.map((file) => ({ id: newId(), organizationId, caseId: id, fileId: file.id })));
      }
      await tx.insert(outboxEvents).values({
        id: newId(),
        organizationId,
        aggregateType: 'service_case',
        aggregateId: id,
        eventType: 'case.created',
        payload: { caseId: id, caseNumber, customerUserId: dto.customerUserId },
        status: 'PENDING',
      });
      await this.audit.record({
        action: 'case.created',
        organizationId,
        entityType: 'service_case',
        entityId: id,
        after: { caseNumber, ...dto },
      }, tx as unknown as Pick<Database, 'insert'>);
    });
    markAudited();
    this.realtime.emitToOrganization(organizationId, 'case.created', { id, caseNumber });
    await this.notifications.notify(this.db, {
      organizationId,
      userIds: [dto.customerUserId],
      type: 'case.created',
      title: `Case ${caseNumber} created`,
      body: dto.subject,
      link: `/portal/cases/${id}`,
    });
    return this.get(user, id);
  }

  async get(user: SessionUser, id: string, include?: string) {
    const organizationId = this.org(user);
    const conditions = [eq(serviceCases.id, id), eq(serviceCases.organizationId, organizationId)];
    const ownerId = customerOwnerId(user);
    if (ownerId) conditions.push(eq(serviceCases.customerUserId, ownerId));
    const [row] = await this.db.select().from(serviceCases)
      .where(and(...conditions)).limit(1);
    if (!row) throw new ApiException('NOT_FOUND', 404, 'Case not found');
    const result: Record<string, unknown> = { ...row };
    const includes = new Set((include ?? '').split(',').filter(Boolean));
    if (includes.has('comments')) {
      const comments = await this.db.select().from(caseComments).where(eq(caseComments.caseId, id)).orderBy(asc(caseComments.createdAt));
      result.comments = user.roles.includes('CUSTOMER') ? comments.filter((c) => c.visibility === 'CUSTOMER') : comments;
    }
    if (includes.has('attachments')) result.attachments = await this.db.select().from(caseAttachments).where(eq(caseAttachments.caseId, id));
    if (includes.has('history')) result.history = await this.db.select().from(caseStatusHistory).where(eq(caseStatusHistory.caseId, id)).orderBy(asc(caseStatusHistory.createdAt));
    if (includes.has('sla')) {
      const [sla] = await this.db.select().from(slaInstances).where(eq(slaInstances.caseId, id)).limit(1);
      result.sla = sla ?? null;
    }
    if (includes.has('workOrders')) {
      result.workOrders = await this.db
        .select()
        .from(workOrders)
        .where(and(eq(workOrders.caseId, id), eq(workOrders.organizationId, organizationId)));
    }
    return result;
  }

  async update(user: SessionUser, id: string, dto: UpdateCaseDto, ifMatch?: string) {
    const organizationId = this.org(user);
    const before = await this.requireCase(user, id);
    this.assertVersion(before.version, ifMatch);
    if (['CLOSED', 'CANCELLED'].includes(before.status)) throw new ApiException('CONFLICT', 409, 'Closed case cannot be edited');
    if (dto.assignedTo) await this.assertAssignee(organizationId, dto.assignedTo);

    await this.db.update(serviceCases).set({
      ...(dto.subject !== undefined ? { subject: dto.subject } : {}),
      ...(dto.description !== undefined ? { description: dto.description } : {}),
      ...(dto.priority !== undefined ? { priority: dto.priority } : {}),
      ...(dto.severity !== undefined ? { severity: dto.severity } : {}),
      ...(dto.category !== undefined ? { category: dto.category } : {}),
      ...(dto.assignedTo !== undefined ? { assignedTo: dto.assignedTo } : {}),
      version: before.version + 1,
      updatedAt: new Date(),
    }).where(eq(serviceCases.id, id));
    await this.audit.record({ action: 'case.updated', organizationId, entityType: 'service_case', entityId: id, before, after: dto });
    markAudited();
    this.realtime.emitToOrganization(organizationId, 'case.updated', { id });
    return this.get(user, id);
  }

  async transition(user: SessionUser, id: string, dto: TransitionCaseDto, ifMatch?: string) {
    const organizationId = this.org(user);
    const before = await this.requireCase(user, id);
    this.assertVersion(before.version, ifMatch);

    const allowed = CASE_TRANSITIONS[before.status as CaseStatus]?.[dto.to as CaseStatus];
    if (!allowed) throw new ApiException('INVALID_TRANSITION', 409, `Cannot move from ${before.status} to ${dto.to}`);
    if (!user.isPlatformAdmin && !allowed.some((role) => user.roles.includes(role))) {
      throw new ApiException('FORBIDDEN', 403, 'Your role cannot perform this transition', { to: dto.to });
    }
    if (dto.to === 'CLOSED' && !user.permissions.includes(PERMISSIONS.CASE_CLOSE)) {
      throw new ApiException('FORBIDDEN', 403, 'case:close is required');
    }
    if (dto.to === 'ESCALATED' && !user.permissions.includes(PERMISSIONS.CASE_ESCALATE)) {
      throw new ApiException('FORBIDDEN', 403, 'case:escalate is required');
    }

    const now = new Date();
    const patch: Record<string, unknown> = {
      status: dto.to,
      version: before.version + 1,
      updatedAt: now,
    };
    if (dto.to === 'TRIAGED' && !before.firstResponseAt) patch.firstResponseAt = now;
    if (dto.to === 'RESOLVED') patch.resolvedAt = now;
    if (dto.to === 'CLOSED') patch.closedAt = now;
    if (dto.to === 'REOPENED') patch.resolvedAt = null;

    await this.db.transaction(async (tx) => {
      await tx.update(serviceCases).set(patch).where(eq(serviceCases.id, id));
      await tx.insert(caseStatusHistory).values({
        id: newId(),
        organizationId,
        caseId: id,
        fromStatus: before.status,
        toStatus: dto.to,
        changedBy: user.id,
        reason: dto.reason ?? dto.note ?? null,
      });
      await tx.insert(outboxEvents).values({
        id: newId(),
        organizationId,
        aggregateType: 'service_case',
        aggregateId: id,
        eventType: 'case.transitioned',
        payload: { caseId: id, from: before.status, to: dto.to },
        status: 'PENDING',
      });
      await this.audit.record({
        action: 'case.transitioned',
        organizationId,
        entityType: 'service_case',
        entityId: id,
        before: { status: before.status },
        after: { status: dto.to, reason: dto.reason ?? null },
      }, tx as unknown as Pick<Database, 'insert'>);
    });
    markAudited();

    await this.syncSla(organizationId, id, before.status, dto.to, now);
    this.realtime.emitToOrganization(organizationId, 'case.transitioned', { id, from: before.status, to: dto.to });
    await this.notifications.notify(this.db, {
      organizationId,
      userIds: [before.customerUserId, before.assignedTo].filter((value): value is string => Boolean(value)),
      type: 'case.transitioned',
      title: `Case ${before.caseNumber} is now ${dto.to}`,
      body: before.subject,
      link: `/app/cases/${id}`,
    });
    return this.get(user, id);
  }

  async assign(user: SessionUser, id: string, dto: AssignCaseDto, ifMatch?: string) {
    const organizationId = this.org(user);
    const before = await this.requireCase(user, id);
    this.assertVersion(before.version, ifMatch);
    await this.assertAssignee(organizationId, dto.assigneeUserId);
    await this.db.update(serviceCases).set({ assignedTo: dto.assigneeUserId, version: before.version + 1, updatedAt: new Date() }).where(eq(serviceCases.id, id));
    await this.db.insert(caseStatusHistory).values({
      id: newId(), organizationId, caseId: id, fromStatus: before.status, toStatus: before.status,
      changedBy: user.id, reason: dto.note ?? 'Assigned',
    });
    await this.audit.record({ action: 'case.assigned', organizationId, entityType: 'service_case', entityId: id, before: { assignedTo: before.assignedTo }, after: { assignedTo: dto.assigneeUserId, note: dto.note } });
    markAudited();
    await this.notifications.notify(this.db, {
      organizationId, userIds: [dto.assigneeUserId], type: 'case.assigned',
      title: `Case ${before.caseNumber} assigned to you`, link: `/app/cases/${id}`,
    });
    this.realtime.emitToOrganization(organizationId, 'case.assigned', { id, assigneeUserId: dto.assigneeUserId });
    return this.get(user, id);
  }

  async comments(user: SessionUser, id: string, visibility?: string, page?: number, pageSize?: number) {
    await this.requireCase(user, id);
    const p = normalizePagination({ page, pageSize }, 'createdAt');
    const isCustomer = user.roles.includes('CUSTOMER');
    const conditions = [eq(caseComments.caseId, id)];
    if (isCustomer) conditions.push(eq(caseComments.visibility, 'CUSTOMER'));
    else if (visibility) conditions.push(eq(caseComments.visibility, visibility));
    const where = and(...conditions);
    const [rows, total] = await Promise.all([
      this.db.select().from(caseComments).where(where).orderBy(asc(caseComments.createdAt)).limit(p.pageSize).offset(p.offset),
      this.db.select({ count: sql<number>`count(*)` }).from(caseComments).where(where),
    ]);
    return pageOf(rows, Number(total[0]?.count ?? 0), p);
  }

  async addComment(user: SessionUser, id: string, dto: CommentDto) {
    const organizationId = this.org(user);
    const before = await this.requireCase(user, id);
    if (['CLOSED', 'CANCELLED'].includes(before.status)) throw new ApiException('CONFLICT', 409, 'Closed case cannot receive comments');
    const isCustomer = user.roles.includes('CUSTOMER');
    const visibility = isCustomer ? 'CUSTOMER' : dto.visibility;
    const commentId = newId();
    const now = new Date();
    await this.db.insert(caseComments).values({
      id: commentId, organizationId, caseId: id, authorUserId: user.id, visibility, body: dto.body,
    });
    if (visibility === 'CUSTOMER' && !before.firstResponseAt) {
      await this.db.update(serviceCases).set({ firstResponseAt: now }).where(eq(serviceCases.id, id));
    }
    await this.audit.record({ action: 'case.commented', organizationId, entityType: 'service_case', entityId: id, after: { visibility } });
    markAudited();
    if (!isCustomer) {
      await this.notifications.notify(this.db, {
        organizationId, userIds: [before.customerUserId], type: 'case.commented',
        title: `New update on case ${before.caseNumber}`, body: dto.body.slice(0, 200), link: `/portal/cases/${id}`,
      });
    }
    this.realtime.emitToOrganization(organizationId, 'case.commented', { id, commentId });
    const [row] = await this.db.select().from(caseComments).where(eq(caseComments.id, commentId)).limit(1);
    return row;
  }

  async attachments(user: SessionUser, id: string) {
    await this.requireCase(user, id);
    const rows = await this.db.select().from(caseAttachments).where(eq(caseAttachments.caseId, id));
    return pageOf(rows, rows.length, normalizePagination({ pageSize: 100 }, 'createdAt'));
  }

  async addAttachments(user: SessionUser, id: string, fileIds: string[]) {
    const organizationId = this.org(user);
    const before = await this.requireCase(user, id);
    if (['CLOSED', 'CANCELLED'].includes(before.status)) throw new ApiException('CONFLICT', 409, 'Closed case cannot be changed');
    const owned = await this.db.select({ id: files.id }).from(files)
      .where(and(eq(files.organizationId, organizationId), inArray(files.id, fileIds)));
    if (owned.length !== fileIds.length) throw new ApiException('VALIDATION_FAILED', 400, 'One or more files are not completed', { field: 'fileIds' });
    const created: string[] = [];
    for (const file of owned) {
      const [existing] = await this.db.select({ id: caseAttachments.id }).from(caseAttachments)
        .where(and(eq(caseAttachments.caseId, id), eq(caseAttachments.fileId, file.id))).limit(1);
      if (existing) continue;
      const attachmentId = newId();
      await this.db.insert(caseAttachments).values({ id: attachmentId, organizationId, caseId: id, fileId: file.id });
      created.push(attachmentId);
    }
    await this.audit.record({ action: 'case.attachment_added', organizationId, entityType: 'service_case', entityId: id, after: { fileIds } });
    markAudited();
    return this.db.select().from(caseAttachments).where(inArray(caseAttachments.id, created.length ? created : ['none']));
  }

  async removeAttachment(user: SessionUser, id: string, attachmentId: string) {
    const organizationId = this.org(user);
    const before = await this.requireCase(user, id);
    if (['CLOSED', 'CANCELLED'].includes(before.status)) throw new ApiException('CONFLICT', 409, 'Closed case cannot be changed');
    const [row] = await this.db.select().from(caseAttachments)
      .where(and(eq(caseAttachments.id, attachmentId), eq(caseAttachments.caseId, id))).limit(1);
    if (!row) throw new ApiException('NOT_FOUND', 404, 'Attachment not found');
    await this.db.delete(caseAttachments).where(eq(caseAttachments.id, attachmentId));
    await this.audit.record({ action: 'case.attachment_removed', organizationId, entityType: 'service_case', entityId: id, before: row });
    markAudited();
  }

  async history(user: SessionUser, id: string, page?: number, pageSize?: number) {
    await this.requireCase(user, id);
    const p = normalizePagination({ page, pageSize }, 'createdAt');
    const [rows, total] = await Promise.all([
      this.db.select().from(caseStatusHistory).where(eq(caseStatusHistory.caseId, id)).orderBy(asc(caseStatusHistory.createdAt)).limit(p.pageSize).offset(p.offset),
      this.db.select({ count: sql<number>`count(*)` }).from(caseStatusHistory).where(eq(caseStatusHistory.caseId, id)),
    ]);
    return pageOf(rows, Number(total[0]?.count ?? 0), p);
  }

  async timeline(user: SessionUser, id: string) {
    await this.requireCase(user, id);
    const [history, comments] = await Promise.all([
      this.db.select().from(caseStatusHistory).where(eq(caseStatusHistory.caseId, id)),
      this.db.select().from(caseComments).where(eq(caseComments.caseId, id)),
    ]);
    const isCustomer = user.roles.includes('CUSTOMER');
    const events = [
      ...history.map((row) => ({ kind: 'status', at: row.createdAt, id: row.id, from: row.fromStatus, to: row.toStatus, reason: row.reason })),
      ...comments
        .filter((row) => !isCustomer || row.visibility === 'CUSTOMER')
        .map((row) => ({ kind: 'comment', at: row.createdAt, id: row.id, visibility: row.visibility, body: row.body })),
    ].sort((a, b) => a.at.getTime() - b.at.getTime());
    return { data: events };
  }

  async sla(user: SessionUser, id: string) {
    await this.requireCase(user, id);
    const [row] = await this.db.select().from(slaInstances).where(eq(slaInstances.caseId, id)).limit(1);
    if (!row) throw new ApiException('NOT_FOUND', 404, 'No SLA policy applied');
    return row;
  }

  private async requireCase(user: SessionUser, id: string) {
    const conditions = [eq(serviceCases.id, id), eq(serviceCases.organizationId, this.org(user))];
    const ownerId = customerOwnerId(user);
    if (ownerId) conditions.push(eq(serviceCases.customerUserId, ownerId));
    const [row] = await this.db.select().from(serviceCases)
      .where(and(...conditions)).limit(1);
    if (!row) throw new ApiException('NOT_FOUND', 404, 'Case not found');
    return row;
  }

  private assertVersion(current: number, header?: string): void {
    if (!header) {
      throw new ApiException('VALIDATION_FAILED', 400, 'If-Match header is required', { field: 'If-Match' });
    }
    const provided = Number(header.replace(/"/g, ''));
    if (!Number.isInteger(provided)) {
      throw new ApiException('VALIDATION_FAILED', 400, 'If-Match must be a version number', { field: 'If-Match' });
    }
    if (provided !== current) {
      throw new ApiException('PRECONDITION_FAILED', 412, 'Version does not match', { currentVersion: current });
    }
  }

  private async assertAssignee(organizationId: string, userId: string) {
    const [target] = await this.db.select({ id: users.id, status: users.status }).from(users)
      .where(and(eq(users.id, userId), eq(users.organizationId, organizationId))).limit(1);
    if (!target || target.status !== 'ACTIVE') throw new ApiException('CONFLICT', 409, 'Assignee is not an active user');
    const roleRows = await this.db.select({ key: roles.key }).from(userRoles)
      .innerJoin(roles, eq(userRoles.roleId, roles.id)).where(eq(userRoles.userId, userId));
    const permissions = new Set<string>();
    for (const role of roleRows) {
      for (const permission of ROLE_PERMISSIONS[role.key as Role] ?? []) permissions.add(permission);
    }
    if (!permissions.has(PERMISSIONS.CASE_READ)) {
      throw new ApiException('CONFLICT', 409, 'Assignee lacks case:read');
    }
  }

  private async matchSlaPolicy(organizationId: string, priority: string, category: string) {
    const rows = await this.db.select().from(slaPolicies)
      .where(and(
        eq(slaPolicies.organizationId, organizationId),
        eq(slaPolicies.isActive, true),
        eq(slaPolicies.priority, priority),
        or(eq(slaPolicies.appliesToCategory, category), sql`${slaPolicies.appliesToCategory} IS NULL`)!,
      ))
      .orderBy(sql`FIELD(${slaPolicies.priority}, 'URGENT','HIGH','MEDIUM','LOW')`)
      .limit(1);
    return rows[0] ?? null;
  }

  private async syncSla(organizationId: string, caseId: string, from: string, to: string, now: Date) {
    const [instance] = await this.db.select().from(slaInstances).where(eq(slaInstances.caseId, caseId)).limit(1);
    if (!instance) return;
    const pausing = ['WAITING_FOR_CUSTOMER', 'WAITING_FOR_PARTS'];
    if (pausing.includes(to) && !instance.pausedAt) {
      await this.db.update(slaInstances).set({ pausedAt: now }).where(eq(slaInstances.id, instance.id));
    } else if (instance.pausedAt && !pausing.includes(to)) {
      const pausedMinutes = Math.max(0, Math.round((now.getTime() - instance.pausedAt.getTime()) / 60000));
      await this.db.update(slaInstances).set({
        pausedAt: null,
        pausedMinutes: instance.pausedMinutes + pausedMinutes,
        responseDueAt: instance.responseDueAt ? new Date(instance.responseDueAt.getTime() + pausedMinutes * 60000) : null,
        resolutionDueAt: instance.resolutionDueAt ? new Date(instance.resolutionDueAt.getTime() + pausedMinutes * 60000) : null,
      }).where(eq(slaInstances.id, instance.id));
    }
    if (to === 'RESOLVED' || to === 'CLOSED') {
      const met = instance.resolutionDueAt ? now <= instance.resolutionDueAt : true;
      await this.db.update(slaInstances).set({ resolvedAt: now, status: met ? 'MET' : 'BREACHED', breachedAt: met ? null : now }).where(eq(slaInstances.id, instance.id));
    }
    if (from === 'RESOLVED' && to === 'REOPENED') {
      const policy = await this.db.select().from(slaPolicies).where(eq(slaPolicies.id, instance.policyId)).limit(1);
      if (policy[0]) {
        await this.db.update(slaInstances).set({
          status: 'ON_TRACK',
          resolvedAt: null,
          breachedAt: null,
          responseDueAt: new Date(now.getTime() + policy[0].responseMinutes * 60000),
          resolutionDueAt: new Date(now.getTime() + policy[0].resolutionMinutes * 60000),
        }).where(eq(slaInstances.id, instance.id));
      }
    }
    void organizationId;
  }
}
