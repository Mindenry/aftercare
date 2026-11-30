import { Inject, Injectable } from '@nestjs/common';
import type { SessionUser } from '@aftercare/shared';
import { and, asc, desc, eq, gte, inArray, lte, or, sql } from 'drizzle-orm';
import {
  files,
  knowledgeArticles,
  notifications,
  parts,
  productDocuments,
  productRegistrations,
  products,
  serviceAppointments,
  serviceCases,
  serviceFeedback,
  serviceReports,
  technicians,
  users,
  warrantyRegistrations,
  workOrderParts,
  workOrderTasks,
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
import { normalizePagination, pageOf } from '../common/pagination';
import { CasesService } from '../cases/cases.service';
import { NotificationsService } from '../notifications/notifications.service';
import { ReportsService } from '../reports/reports.service';
import type {
  PortalAttachmentsDto,
  PortalCaseDto,
  PortalCommentDto,
  PortalConfirmationDto,
  PortalDateQueryDto,
  PortalFeedbackDto,
  PortalKnowledgeQueryDto,
  PortalListQueryDto,
  PortalRegistrationDto,
  UpdatePortalProfileDto,
} from './dto/portal.dto';

@Injectable()
export class PortalService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly tenancy: TenancyService,
    private readonly audit: AuditService,
    private readonly cases: CasesService,
    private readonly notifications: NotificationsService,
    private readonly reportsService: ReportsService,
    private readonly storage: StorageService,
  ) {}

  private org(user: SessionUser): string {
    return this.tenancy.organizationId(user);
  }

  async profile(user: SessionUser) {
    const [row] = await this.db.select({
      id: users.id,
      email: users.email,
      firstName: users.firstName,
      lastName: users.lastName,
      phone: users.phone,
      timezone: users.timezone,
      organizationId: users.organizationId,
    }).from(users).where(eq(users.id, user.id)).limit(1);
    if (!row) throw new ApiException('NOT_FOUND', 404, 'Profile not found');
    return row;
  }

  async updateProfile(user: SessionUser, dto: UpdatePortalProfileDto) {
    const before = await this.profile(user);
    await this.db.update(users).set({
      ...(dto.firstName !== undefined ? { firstName: dto.firstName } : {}),
      ...(dto.lastName !== undefined ? { lastName: dto.lastName } : {}),
      ...(dto.phone !== undefined ? { phone: dto.phone } : {}),
      ...(dto.timezone !== undefined ? { timezone: dto.timezone } : {}),
      updatedAt: new Date(),
    }).where(eq(users.id, user.id));
    await this.audit.record({
      action: 'portal.profile_updated', organizationId: before.organizationId, entityType: 'user', entityId: user.id, before, after: dto,
    });
    markAudited();
    return this.profile(user);
  }

  async products(user: SessionUser, query: PortalListQueryDto) {
    const organizationId = this.org(user);
    const p = normalizePagination(query, 'name');
    const conditions = [
      eq(productRegistrations.organizationId, organizationId),
      eq(productRegistrations.customerUserId, user.id),
    ];
    if (query.search) {
      conditions.push(or(
        sql`${products.serialNumber} LIKE ${`%${query.search}%`}`,
        sql`${products.sku} LIKE ${`%${query.search}%`}`,
      )!);
    }
    const where = and(...conditions);
    const [rows, total] = await Promise.all([
      this.db.select({
        product: products,
        registrationId: productRegistrations.id,
        registrationStatus: productRegistrations.status,
        warrantyEndDate: productRegistrations.warrantyEndDate,
      })
        .from(productRegistrations)
        .innerJoin(products, eq(productRegistrations.productId, products.id))
        .where(where).orderBy(desc(productRegistrations.registeredAt)).limit(p.pageSize).offset(p.offset),
      this.db.select({ count: sql<number>`count(*)` }).from(productRegistrations)
        .innerJoin(products, eq(productRegistrations.productId, products.id)).where(where),
    ]);
    return pageOf(rows.map((row) => ({ ...row.product, registrationId: row.registrationId, registrationStatus: row.registrationStatus, warrantyEndDate: row.warrantyEndDate })), Number(total[0]?.count ?? 0), p);
  }

  async product(user: SessionUser, id: string) {
    const organizationId = this.org(user);
    const [row] = await this.db.select({ product: products, registration: productRegistrations })
      .from(productRegistrations)
      .innerJoin(products, eq(productRegistrations.productId, products.id))
      .where(and(
        eq(productRegistrations.organizationId, organizationId),
        eq(productRegistrations.customerUserId, user.id),
        eq(products.id, id),
      )).limit(1);
    if (!row) throw new ApiException('NOT_FOUND', 404, 'Product not found');
    const warranties = await this.db.select().from(warrantyRegistrations)
      .where(eq(warrantyRegistrations.productRegistrationId, row.registration.id));
    return { ...row.product, registration: row.registration, warranties };
  }

  async productDocuments(user: SessionUser, id: string) {
    const product = await this.product(user, id);
    if (!product.productModelId) return pageOf([], 0, normalizePagination({ pageSize: 100 }, 'createdAt'));
    const rows = await this.db.select().from(productDocuments)
      .where(and(eq(productDocuments.productModelId, product.productModelId), eq(productDocuments.visibility, 'PUBLIC')))
      .orderBy(desc(productDocuments.createdAt));
    return pageOf(rows, rows.length, normalizePagination({ pageSize: 100 }, 'createdAt'));
  }

  async registrations(user: SessionUser, query: PortalListQueryDto) {
    const organizationId = this.org(user);
    const p = normalizePagination(query, 'registeredAt');
    const conditions = [
      eq(productRegistrations.organizationId, organizationId),
      eq(productRegistrations.customerUserId, user.id),
    ];
    if (query.status) conditions.push(eq(productRegistrations.status, query.status));
    const where = and(...conditions);
    const [rows, total] = await Promise.all([
      this.db.select({
        id: productRegistrations.id,
        productId: productRegistrations.productId,
        purchaseDate: productRegistrations.purchaseDate,
        dealerName: productRegistrations.dealerName,
        invoiceNumber: productRegistrations.invoiceNumber,
        status: productRegistrations.status,
        registeredAt: productRegistrations.registeredAt,
        warrantyStartDate: productRegistrations.warrantyStartDate,
        warrantyEndDate: productRegistrations.warrantyEndDate,
        serialNumber: products.serialNumber,
        sku: products.sku,
      }).from(productRegistrations)
        .innerJoin(products, eq(productRegistrations.productId, products.id))
        .where(where).orderBy(desc(productRegistrations.registeredAt)).limit(p.pageSize).offset(p.offset),
      this.db.select({ count: sql<number>`count(*)` }).from(productRegistrations)
        .innerJoin(products, eq(productRegistrations.productId, products.id)).where(where),
    ]);
    return pageOf(rows, Number(total[0]?.count ?? 0), p);
  }

  async createRegistration(user: SessionUser, dto: PortalRegistrationDto) {
    const organizationId = this.org(user);
    const [product] = await this.db.select().from(products)
      .where(and(eq(products.id, dto.productId), eq(products.organizationId, organizationId))).limit(1);
    if (!product) throw new ApiException('NOT_FOUND', 404, 'Product not found');
    if (!['SOLD', 'IN_STOCK'].includes(product.status)) {
      throw new ApiException('VALIDATION_FAILED', 400, 'Product status does not allow registration', { field: 'productId' });
    }
    if (dto.purchaseDate > new Date().toISOString().slice(0, 10)) {
      throw new ApiException('VALIDATION_FAILED', 400, 'Purchase date cannot be in the future', { field: 'purchaseDate' });
    }
    const [active] = await this.db.select({ id: productRegistrations.id }).from(productRegistrations)
      .where(and(eq(productRegistrations.productId, dto.productId), inArray(productRegistrations.status, ['PENDING', 'ACTIVE']))).limit(1);
    if (active) throw new ApiException('CONFLICT', 409, 'This product is already registered');
    const id = newId();
    await this.db.insert(productRegistrations).values({
      id,
      organizationId,
      productId: dto.productId,
      customerUserId: user.id,
      purchaseDate: dto.purchaseDate,
      dealerName: dto.dealerName ?? null,
      invoiceNumber: dto.invoiceNumber ?? null,
      status: 'PENDING',
    });
    await this.audit.record({
      action: 'portal.registration_created', organizationId, entityType: 'product_registration', entityId: id, after: dto,
    });
    markAudited();
    const [row] = await this.db.select().from(productRegistrations).where(eq(productRegistrations.id, id)).limit(1);
    return row;
  }

  // ---- cases ----
  async listCases(user: SessionUser, query: PortalListQueryDto) {
    return this.cases.list(user, query as never);
  }

  async createCase(user: SessionUser, dto: PortalCaseDto) {
    return this.cases.create(user, {
      customerUserId: user.id,
      productId: dto.productId,
      registrationId: dto.registrationId,
      subject: dto.subject,
      description: dto.description,
      category: dto.category,
      priority: dto.priority ?? 'MEDIUM',
      source: 'PORTAL',
      attachmentFileIds: dto.attachmentFileIds,
    } as never);
  }

  async getCase(user: SessionUser, id: string, include?: string) {
    return this.cases.get(user, id, include ?? 'comments,attachments,workOrders');
  }

  async caseComments(user: SessionUser, id: string, page?: number, pageSize?: number) {
    return this.cases.comments(user, id, 'CUSTOMER', page, pageSize);
  }

  async addCaseComment(user: SessionUser, id: string, dto: PortalCommentDto) {
    return this.cases.addComment(user, id, { body: dto.body, visibility: 'CUSTOMER' } as never);
  }

  async addCaseAttachments(user: SessionUser, id: string, dto: PortalAttachmentsDto) {
    return this.cases.addAttachments(user, id, dto.fileIds);
  }

  // ---- appointments ----
  async appointments(user: SessionUser, query: PortalDateQueryDto) {
    const organizationId = this.org(user);
    const p = normalizePagination(query, 'startAt');
    const conditions = [
      eq(serviceAppointments.organizationId, organizationId),
      eq(serviceCases.customerUserId, user.id),
    ];
    if (query.status) conditions.push(eq(serviceAppointments.status, query.status));
    if (query.from) conditions.push(gte(serviceAppointments.startAt, new Date(query.from)));
    if (query.to) conditions.push(lte(serviceAppointments.startAt, new Date(query.to)));
    const where = and(...conditions);
    const [rows, total] = await Promise.all([
      this.db.select({ appointment: serviceAppointments, woNumber: workOrders.woNumber })
        .from(serviceAppointments)
        .innerJoin(workOrders, eq(serviceAppointments.workOrderId, workOrders.id))
        .innerJoin(serviceCases, eq(workOrders.caseId, serviceCases.id))
        .where(where).orderBy(asc(serviceAppointments.startAt)).limit(p.pageSize).offset(p.offset),
      this.db.select({ count: sql<number>`count(*)` }).from(serviceAppointments)
        .innerJoin(workOrders, eq(serviceAppointments.workOrderId, workOrders.id))
        .innerJoin(serviceCases, eq(workOrders.caseId, serviceCases.id)).where(where),
    ]);
    return pageOf(rows.map((row) => ({ ...row.appointment, woNumber: row.woNumber })), Number(total[0]?.count ?? 0), p);
  }

  // ---- work orders ----
  async workOrders(user: SessionUser, query: PortalListQueryDto) {
    const organizationId = this.org(user);
    const p = normalizePagination(query, 'createdAt');
    const conditions = [eq(workOrders.organizationId, organizationId), eq(serviceCases.customerUserId, user.id)];
    if (query.status) conditions.push(eq(workOrders.status, query.status));
    const where = and(...conditions);
    const [rows, total] = await Promise.all([
      this.db.select({
        id: workOrders.id,
        woNumber: workOrders.woNumber,
        title: workOrders.title,
        type: workOrders.type,
        status: workOrders.status,
        scheduledStart: workOrders.scheduledStart,
        scheduledEnd: workOrders.scheduledEnd,
        customerConfirmedAt: workOrders.customerConfirmedAt,
        technicianFirstName: users.firstName,
      }).from(workOrders)
        .innerJoin(serviceCases, eq(workOrders.caseId, serviceCases.id))
        .leftJoin(technicians, eq(workOrders.technicianId, technicians.id))
        .leftJoin(users, eq(technicians.userId, users.id))
        .where(where).orderBy(desc(workOrders.createdAt)).limit(p.pageSize).offset(p.offset),
      this.db.select({ count: sql<number>`count(*)` }).from(workOrders)
        .innerJoin(serviceCases, eq(workOrders.caseId, serviceCases.id)).where(where),
    ]);
    return pageOf(rows, Number(total[0]?.count ?? 0), p);
  }

  async workOrder(user: SessionUser, id: string, include?: string) {
    const organizationId = this.org(user);
    const [row] = await this.db.select({
      id: workOrders.id,
      woNumber: workOrders.woNumber,
      title: workOrders.title,
      type: workOrders.type,
      status: workOrders.status,
      description: workOrders.description,
      scheduledStart: workOrders.scheduledStart,
      scheduledEnd: workOrders.scheduledEnd,
      customerConfirmedAt: workOrders.customerConfirmedAt,
      completedAt: workOrders.completedAt,
      technicianFirstName: users.firstName,
    }).from(workOrders)
      .innerJoin(serviceCases, eq(workOrders.caseId, serviceCases.id))
      .leftJoin(technicians, eq(workOrders.technicianId, technicians.id))
      .leftJoin(users, eq(technicians.userId, users.id))
      .where(and(eq(workOrders.id, id), eq(workOrders.organizationId, organizationId), eq(serviceCases.customerUserId, user.id)))
      .limit(1);
    if (!row) throw new ApiException('NOT_FOUND', 404, 'Work order not found');
    const result: Record<string, unknown> = { ...row };
    const includes = new Set((include ?? '').split(',').filter(Boolean));
    if (includes.has('parts')) {
      result.parts = await this.db.select({
        name: parts.name,
        sku: parts.sku,
        quantity: workOrderParts.quantity,
        status: workOrderParts.status,
      }).from(workOrderParts).innerJoin(parts, eq(workOrderParts.partId, parts.id))
        .where(eq(workOrderParts.workOrderId, id));
    }
    if (includes.has('tasks')) {
      result.tasks = await this.db.select({
        title: workOrderTasks.title,
        description: workOrderTasks.description,
        isDone: workOrderTasks.isDone,
      }).from(workOrderTasks).where(eq(workOrderTasks.workOrderId, id)).orderBy(asc(workOrderTasks.sortOrder));
    }
    if (includes.has('report')) {
      const [report] = await this.db.select({
        reportNumber: serviceReports.reportNumber,
        summary: serviceReports.summary,
        workSummary: serviceReports.workSummary,
        publishedAt: serviceReports.publishedAt,
        pdfFileId: serviceReports.pdfFileId,
      }).from(serviceReports)
        .where(and(eq(serviceReports.workOrderId, id), sql`${serviceReports.publishedAt} IS NOT NULL`)).limit(1);
      result.report = report ?? null;
    }
    return result;
  }

  async confirmWorkOrder(user: SessionUser, id: string, dto: PortalConfirmationDto) {
    const organizationId = this.org(user);
    const [row] = await this.db.select({ workOrder: workOrders })
      .from(workOrders)
      .innerJoin(serviceCases, eq(workOrders.caseId, serviceCases.id))
      .where(and(eq(workOrders.id, id), eq(workOrders.organizationId, organizationId), eq(serviceCases.customerUserId, user.id)))
      .limit(1);
    if (!row) throw new ApiException('NOT_FOUND', 404, 'Work order not found');
    if (row.workOrder.status !== 'COMPLETED') throw new ApiException('CONFLICT', 409, 'Work order is not completed');
    if (row.workOrder.customerConfirmedAt) throw new ApiException('CONFLICT', 409, 'Work order is already confirmed');
    if (!dto.accepted) throw new ApiException('CONFLICT', 409, 'Declined confirmation is recorded through support');
    await this.db.update(workOrders).set({ customerConfirmedAt: new Date(), updatedAt: new Date() }).where(eq(workOrders.id, id));
    await this.audit.record({
      action: 'portal.work_order_confirmed', organizationId, entityType: 'work_order', entityId: id, after: { signatureFileId: dto.signatureFileId ?? null, note: dto.note ?? null },
    });
    markAudited();
    return this.workOrder(user, id);
  }

  async feedback(user: SessionUser, id: string, dto: PortalFeedbackDto) {
    const organizationId = this.org(user);
    const [row] = await this.db.select({ workOrder: workOrders })
      .from(workOrders)
      .innerJoin(serviceCases, eq(workOrders.caseId, serviceCases.id))
      .where(and(eq(workOrders.id, id), eq(workOrders.organizationId, organizationId), eq(serviceCases.customerUserId, user.id)))
      .limit(1);
    if (!row) throw new ApiException('NOT_FOUND', 404, 'Work order not found');
    if (row.workOrder.status !== 'COMPLETED') throw new ApiException('CONFLICT', 409, 'Work order is not completed');
    const [existing] = await this.db.select({ id: serviceFeedback.id }).from(serviceFeedback)
      .where(and(eq(serviceFeedback.workOrderId, id), eq(serviceFeedback.customerUserId, user.id))).limit(1);
    if (existing) throw new ApiException('CONFLICT', 409, 'Feedback is already submitted');
    const feedbackId = newId();
    await this.db.insert(serviceFeedback).values({
      id: feedbackId,
      organizationId,
      caseId: row.workOrder.caseId,
      workOrderId: id,
      customerUserId: user.id,
      rating: dto.rating,
      comment: dto.comment ?? null,
    });
    await this.audit.record({
      action: 'portal.feedback_created', organizationId, entityType: 'service_feedback', entityId: feedbackId, after: { rating: dto.rating },
    });
    markAudited();
    const [feedback] = await this.db.select().from(serviceFeedback).where(eq(serviceFeedback.id, feedbackId)).limit(1);
    return feedback;
  }

  async reports(user: SessionUser, query: PortalListQueryDto) {
    const organizationId = this.org(user);
    const p = normalizePagination(query, 'publishedAt');
    const conditions = [
      eq(serviceReports.organizationId, organizationId),
      eq(serviceCases.customerUserId, user.id),
      sql`${serviceReports.publishedAt} IS NOT NULL`,
    ];
    const where = and(...conditions);
    const [rows, total] = await Promise.all([
      this.db.select({
        id: serviceReports.id,
        reportNumber: serviceReports.reportNumber,
        summary: serviceReports.summary,
        publishedAt: serviceReports.publishedAt,
        pdfFileId: serviceReports.pdfFileId,
        woNumber: workOrders.woNumber,
      }).from(serviceReports)
        .innerJoin(workOrders, eq(serviceReports.workOrderId, workOrders.id))
        .innerJoin(serviceCases, eq(workOrders.caseId, serviceCases.id))
        .where(where).orderBy(desc(serviceReports.publishedAt)).limit(p.pageSize).offset(p.offset),
      this.db.select({ count: sql<number>`count(*)` }).from(serviceReports)
        .innerJoin(workOrders, eq(serviceReports.workOrderId, workOrders.id))
        .innerJoin(serviceCases, eq(workOrders.caseId, serviceCases.id)).where(where),
    ]);
    return pageOf(rows, Number(total[0]?.count ?? 0), p);
  }

  async reportPdfUrl(user: SessionUser, id: string) {
    const organizationId = this.org(user);
    const [row] = await this.db.select({ pdfFileId: serviceReports.pdfFileId })
      .from(serviceReports)
      .innerJoin(workOrders, eq(serviceReports.workOrderId, workOrders.id))
      .innerJoin(serviceCases, eq(workOrders.caseId, serviceCases.id))
      .where(and(
        eq(serviceReports.id, id),
        eq(serviceReports.organizationId, organizationId),
        eq(serviceCases.customerUserId, user.id),
        sql`${serviceReports.publishedAt} IS NOT NULL`,
      )).limit(1);
    if (!row?.pdfFileId) throw new ApiException('NOT_FOUND', 404, 'Report PDF is not available');
    const [file] = await this.db.select({ storageKey: files.storageKey }).from(files)
      .where(and(eq(files.id, row.pdfFileId), eq(files.organizationId, organizationId))).limit(1);
    if (!file) throw new ApiException('NOT_FOUND', 404, 'Report PDF is not available');
    const signed = await this.storage.presignDownload(file.storageKey, 600, { contentType: 'application/pdf', fileName: 'service-report.pdf' });
    return { url: signed.url, expiresAt: signed.expiresAt };
  }

  async knowledge(user: SessionUser, query: PortalKnowledgeQueryDto) {
    const organizationId = this.org(user);
    const p = normalizePagination(query, 'publishedAt');
    const conditions = [
      eq(knowledgeArticles.organizationId, organizationId),
      eq(knowledgeArticles.status, 'PUBLISHED'),
      eq(knowledgeArticles.visibility, 'PUBLIC'),
    ];
    if (query.categoryId) conditions.push(eq(knowledgeArticles.categoryId, query.categoryId));
    if (query.productModelId) conditions.push(eq(knowledgeArticles.productModelId, query.productModelId));
    if (query.q) {
      conditions.push(or(
        sql`${knowledgeArticles.title} LIKE ${`%${query.q}%`}`,
        sql`${knowledgeArticles.summary} LIKE ${`%${query.q}%`}`,
        sql`${knowledgeArticles.bodyMarkdown} LIKE ${`%${query.q}%`}`,
      )!);
    }
    const where = and(...conditions);
    const [rows, total] = await Promise.all([
      this.db.select({
        id: knowledgeArticles.id,
        title: knowledgeArticles.title,
        slug: knowledgeArticles.slug,
        summary: knowledgeArticles.summary,
        categoryId: knowledgeArticles.categoryId,
        productModelId: knowledgeArticles.productModelId,
        publishedAt: knowledgeArticles.publishedAt,
      }).from(knowledgeArticles).where(where).orderBy(desc(knowledgeArticles.publishedAt)).limit(p.pageSize).offset(p.offset),
      this.db.select({ count: sql<number>`count(*)` }).from(knowledgeArticles).where(where),
    ]);
    return pageOf(rows, Number(total[0]?.count ?? 0), p);
  }

  async knowledgeArticle(user: SessionUser, slug: string) {
    const [row] = await this.db.select().from(knowledgeArticles)
      .where(and(
        eq(knowledgeArticles.organizationId, this.org(user)),
        eq(knowledgeArticles.slug, slug),
        eq(knowledgeArticles.status, 'PUBLISHED'),
        eq(knowledgeArticles.visibility, 'PUBLIC'),
      )).limit(1);
    if (!row) throw new ApiException('NOT_FOUND', 404, 'Article not found');
    return row;
  }

  async notificationsList(user: SessionUser, query: { unread?: string; page?: number; pageSize?: number }) {
    return this.notifications.list(user, query);
  }

  async markNotification(user: SessionUser, id: string, read: boolean) {
    return this.notifications.markRead(user, id, read);
  }

  async summary(user: SessionUser) {
    return this.reportsService.portalSummary(user);
  }

  async unreadCount(user: SessionUser) {
    const [row] = await this.db.select({ count: sql<number>`count(*)` }).from(notifications)
      .where(and(eq(notifications.userId, user.id), sql`${notifications.readAt} IS NULL`));
    return { unread: Number(row?.count ?? 0) };
  }
}
