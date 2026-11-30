import { Inject, Injectable } from '@nestjs/common';
import type { SessionUser } from '@aftercare/shared';
import { randomBytes } from 'node:crypto';
import { and, desc, eq, inArray, isNull, or, sql } from 'drizzle-orm';
import {
  organizations,
  productRegistrations,
  products,
  users,
  warrantyPolicies,
  warrantyRegistrations,
  type Database,
} from '@aftercare/db';
import { ApiException } from '../common/api-error';
import { DB } from '../common/platform/tokens';
import { newId } from '../common/ids';
import { markAudited } from '../common/async-context';
import { AuditService } from '../audit/audit.service';
import { TenancyService } from '../tenancy/tenancy.service';
import { normalizePagination, pageOf } from '../common/pagination';
import { assertCustomerSubject, customerOwnerId, isCustomerSession } from '../common/subject-scope';
import { computeWarrantyWindow, evaluateEligibility, resolveStartDate } from '../warranty/eligibility';
import type {
  CreateRegistrationDto,
  ListRegistrationsQueryDto,
  UpdateRegistrationDto,
} from './dto/registration.dto';

@Injectable()
export class RegistrationsService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly tenancy: TenancyService,
    private readonly audit: AuditService,
  ) {}

  private org(user: SessionUser): string {
    return this.tenancy.organizationId(user);
  }

  async list(user: SessionUser, query: ListRegistrationsQueryDto) {
    const organizationId = this.org(user);
    const p = normalizePagination(query, 'registeredAt');
    const conditions = [eq(productRegistrations.organizationId, organizationId)];
    const ownerId = customerOwnerId(user);
    if (ownerId) conditions.push(eq(productRegistrations.customerUserId, ownerId));
    if (query.status) conditions.push(eq(productRegistrations.status, query.status));
    if (query.customerUserId && !ownerId) conditions.push(eq(productRegistrations.customerUserId, query.customerUserId));
    if (query.productId) conditions.push(eq(productRegistrations.productId, query.productId));
    if (query.search) {
      conditions.push(or(
        sql`${products.serialNumber} LIKE ${`%${query.search}%`}`,
        sql`${products.sku} LIKE ${`%${query.search}%`}`,
      )!);
    }
    const where = and(...conditions);

    const [rows, total] = await Promise.all([
      this.db.select({
        id: productRegistrations.id,
        productId: productRegistrations.productId,
        customerUserId: productRegistrations.customerUserId,
        purchaseDate: productRegistrations.purchaseDate,
        dealerName: productRegistrations.dealerName,
        invoiceNumber: productRegistrations.invoiceNumber,
        status: productRegistrations.status,
        registeredAt: productRegistrations.registeredAt,
        warrantyStartDate: productRegistrations.warrantyStartDate,
        warrantyEndDate: productRegistrations.warrantyEndDate,
        serialNumber: products.serialNumber,
        sku: products.sku,
      })
        .from(productRegistrations)
        .innerJoin(products, eq(productRegistrations.productId, products.id))
        .where(where)
        .orderBy(desc(productRegistrations.registeredAt))
        .limit(p.pageSize)
        .offset(p.offset),
      this.db.select({ count: sql<number>`count(*)` })
        .from(productRegistrations)
        .innerJoin(products, eq(productRegistrations.productId, products.id))
        .where(where),
    ]);
    return pageOf(rows, Number(total[0]?.count ?? 0), p);
  }

  async create(user: SessionUser, dto: CreateRegistrationDto) {
    const organizationId = this.org(user);
    assertCustomerSubject(user, dto.customerUserId);
    const [product] = await this.db.select().from(products)
      .where(and(eq(products.id, dto.productId), eq(products.organizationId, organizationId))).limit(1);
    if (!product) throw new ApiException('NOT_FOUND', 404, 'Product not found');
    if (!['SOLD', 'IN_STOCK'].includes(product.status)) {
      throw new ApiException('VALIDATION_FAILED', 400, 'Product status does not allow registration', { field: 'productId' });
    }
    const [customer] = await this.db.select({ id: users.id }).from(users)
      .where(and(eq(users.id, dto.customerUserId), eq(users.organizationId, organizationId))).limit(1);
    if (!customer) throw new ApiException('NOT_FOUND', 404, 'Customer not found');
    if (dto.purchaseDate > new Date().toISOString().slice(0, 10)) {
      throw new ApiException('VALIDATION_FAILED', 400, 'Purchase date cannot be in the future', { field: 'purchaseDate' });
    }
    const [active] = await this.db.select({ id: productRegistrations.id }).from(productRegistrations)
      .where(and(
        eq(productRegistrations.productId, dto.productId),
        inArray(productRegistrations.status, ['PENDING', 'ACTIVE']),
      )).limit(1);
    if (active) throw new ApiException('CONFLICT', 409, 'An active registration already exists');

    const policy = await this.resolvePolicy(organizationId, dto.policyId);
    const registrationId = newId();
    const start = policy
      ? resolveStartDate({
          startFrom: policy.startFrom as 'PURCHASE_DATE' | 'MANUFACTURE_DATE' | 'REGISTRATION_DATE',
          purchaseDate: dto.purchaseDate,
          registeredAt: new Date().toISOString(),
          manufacturedAt: product.manufacturedAt?.toISOString() ?? null,
        })
      : null;
    const window = policy && start ? computeWarrantyWindow(start, policy.durationMonths) : null;

    await this.db.transaction(async (tx) => {
      await tx.insert(productRegistrations).values({
        id: registrationId,
        organizationId,
        productId: dto.productId,
        customerUserId: dto.customerUserId,
        purchaseDate: dto.purchaseDate,
        dealerName: dto.dealerName ?? null,
        invoiceNumber: dto.invoiceNumber ?? null,
        status: policy ? 'ACTIVE' : 'PENDING',
        warrantyStartDate: window?.startDate ?? null,
        warrantyEndDate: window?.endDate ?? null,
      });
      if (product.status === 'IN_STOCK') {
        await tx.update(products).set({ status: 'SOLD' }).where(eq(products.id, product.id));
      }
      if (policy && window) {
        await tx.insert(warrantyRegistrations).values({
          id: newId(),
          organizationId,
          productRegistrationId: registrationId,
          policyId: policy.id,
          startDate: window.startDate,
          endDate: window.endDate,
          status: 'ACTIVE',
          source: 'AUTO',
        });
      }
      await this.audit.record({
        action: 'registration.created',
        organizationId,
        entityType: 'product_registration',
        entityId: registrationId,
        after: { ...dto, policyId: policy?.id ?? null },
      }, tx as unknown as Pick<Database, 'insert'>);
    });
    markAudited();
    return this.get(user, registrationId);
  }

  private async resolvePolicy(organizationId: string, explicit?: string) {
    let policyId = explicit;
    if (!policyId) {
      const [org] = await this.db.select({ settings: organizations.settings }).from(organizations).where(eq(organizations.id, organizationId)).limit(1);
      const settings = (org?.settings as Record<string, unknown> | null) ?? {};
      if (typeof settings.defaultWarrantyPolicyId === 'string') policyId = settings.defaultWarrantyPolicyId;
    }
    if (!policyId) return null;
    const [policy] = await this.db.select().from(warrantyPolicies)
      .where(and(eq(warrantyPolicies.id, policyId), eq(warrantyPolicies.organizationId, organizationId))).limit(1);
    if (!policy) throw new ApiException('NOT_FOUND', 404, 'Warranty policy not found');
    if (!policy.isActive) throw new ApiException('VALIDATION_FAILED', 400, 'Policy is inactive', { field: 'policyId' });
    return policy;
  }

  async get(user: SessionUser, id: string, include?: string) {
    const conditions = [eq(productRegistrations.id, id), eq(productRegistrations.organizationId, this.org(user))];
    const ownerId = customerOwnerId(user);
    if (ownerId) conditions.push(eq(productRegistrations.customerUserId, ownerId));
    const [row] = await this.db.select().from(productRegistrations)
      .where(and(...conditions)).limit(1);
    if (!row) throw new ApiException('NOT_FOUND', 404, 'Registration not found');
    if (include === 'warranty') {
      const warranties = await this.db.select().from(warrantyRegistrations)
        .where(eq(warrantyRegistrations.productRegistrationId, id));
      return { ...row, warranty: warranties };
    }
    return row;
  }

  async update(user: SessionUser, id: string, dto: UpdateRegistrationDto) {
    const before = await this.get(user, id);
    const [claims] = await this.db.select({ count: sql<number>`count(*)` }).from(warrantyRegistrations)
      .where(and(eq(warrantyRegistrations.productRegistrationId, id), eq(warrantyRegistrations.status, 'VOID')));
    if (Number(claims?.count ?? 0) > 0 && dto.purchaseDate) {
      throw new ApiException('CONFLICT', 409, 'Warranty is already claimed');
    }

    let window: { startDate: string; endDate: string } | null = null;
    if (dto.purchaseDate) {
      const [warranty] = await this.db.select().from(warrantyRegistrations)
        .where(eq(warrantyRegistrations.productRegistrationId, id)).limit(1);
      if (warranty) {
        const [policy] = await this.db.select().from(warrantyPolicies).where(eq(warrantyPolicies.id, warranty.policyId)).limit(1);
        if (policy) {
          const start = resolveStartDate({
            startFrom: policy.startFrom as 'PURCHASE_DATE' | 'MANUFACTURE_DATE' | 'REGISTRATION_DATE',
            purchaseDate: dto.purchaseDate,
            registeredAt: before.registeredAt.toISOString(),
            manufacturedAt: null,
          });
          window = computeWarrantyWindow(start, policy.durationMonths);
        }
      }
    }

    await this.db.update(productRegistrations).set({
      ...(dto.dealerName !== undefined ? { dealerName: dto.dealerName } : {}),
      ...(dto.invoiceNumber !== undefined ? { invoiceNumber: dto.invoiceNumber } : {}),
      ...(dto.purchaseDate !== undefined ? { purchaseDate: dto.purchaseDate } : {}),
      ...(window ? { warrantyStartDate: window.startDate, warrantyEndDate: window.endDate } : {}),
    }).where(eq(productRegistrations.id, id));

    if (window) {
      await this.db.update(warrantyRegistrations)
        .set({ startDate: window.startDate, endDate: window.endDate })
        .where(eq(warrantyRegistrations.productRegistrationId, id));
    }

    await this.audit.record({ action: 'registration.updated', organizationId: before.organizationId, entityType: 'product_registration', entityId: id, before, after: dto });
    markAudited();
    return this.get(user, id);
  }

  async approve(user: SessionUser, id: string, note?: string) {
    const before = await this.get(user, id);
    if (before.status !== 'PENDING') throw new ApiException('CONFLICT', 409, 'Registration is not pending');
    await this.db.update(productRegistrations)
      .set({ status: 'ACTIVE', registeredAt: new Date() })
      .where(eq(productRegistrations.id, id));
    await this.audit.record({ action: 'registration.approved', organizationId: before.organizationId, entityType: 'product_registration', entityId: id, before, after: { status: 'ACTIVE', note } });
    markAudited();
    return this.get(user, id);
  }

  async reject(user: SessionUser, id: string, reason: string) {
    const before = await this.get(user, id);
    if (before.status !== 'PENDING') throw new ApiException('CONFLICT', 409, 'Registration is not pending');
    await this.db.update(productRegistrations).set({ status: 'REJECTED' }).where(eq(productRegistrations.id, id));
    await this.audit.record({ action: 'registration.rejected', organizationId: before.organizationId, entityType: 'product_registration', entityId: id, before, after: { status: 'REJECTED', reason } });
    markAudited();
    return this.get(user, id);
  }

  async transfer(user: SessionUser, id: string, toCustomerUserId: string, note?: string) {
    const organizationId = this.org(user);
    if (isCustomerSession(user)) {
      throw new ApiException('FORBIDDEN', 403, 'Customers cannot transfer registrations');
    }
    const before = await this.get(user, id);
    if (before.status === 'TRANSFERRED') throw new ApiException('CONFLICT', 409, 'Registration is already transferred');
    const [customer] = await this.db.select({ id: users.id }).from(users)
      .where(and(eq(users.id, toCustomerUserId), eq(users.organizationId, organizationId))).limit(1);
    if (!customer) throw new ApiException('NOT_FOUND', 404, 'Customer not found');

    const warranties = await this.db.select().from(warrantyRegistrations)
      .where(eq(warrantyRegistrations.productRegistrationId, id));
    for (const warranty of warranties) {
      const [policy] = await this.db.select().from(warrantyPolicies).where(eq(warrantyPolicies.id, warranty.policyId)).limit(1);
      const exclusions = (policy?.exclusions as Record<string, unknown> | null) ?? null;
      if (exclusions && exclusions.transferable === false) {
        throw new ApiException('CONFLICT', 409, 'Warranty policy is not transferable');
      }
    }

    const newIdValue = newId();
    await this.db.transaction(async (tx) => {
      await tx.insert(productRegistrations).values({
        id: newIdValue,
        organizationId,
        productId: before.productId,
        customerUserId: toCustomerUserId,
        purchaseDate: before.purchaseDate,
        dealerName: before.dealerName,
        invoiceNumber: before.invoiceNumber,
        status: 'ACTIVE',
        warrantyStartDate: before.warrantyStartDate,
        warrantyEndDate: before.warrantyEndDate,
        transferredFromUserId: before.customerUserId,
      });
      for (const warranty of warranties) {
        await tx.insert(warrantyRegistrations).values({
          id: newId(),
          organizationId,
          productRegistrationId: newIdValue,
          policyId: warranty.policyId,
          startDate: warranty.startDate,
          endDate: warranty.endDate,
          status: warranty.status === 'VOID' ? 'VOID' : 'ACTIVE',
          source: warranty.source,
        });
      }
      await tx.update(productRegistrations).set({ status: 'TRANSFERRED' }).where(eq(productRegistrations.id, id));
      await this.audit.record({ action: 'registration.transferred', organizationId, entityType: 'product_registration', entityId: newIdValue, before: { from: before.customerUserId }, after: { to: toCustomerUserId, note } }, tx as unknown as Pick<Database, 'insert'>);
    });
    markAudited();
    return this.get(user, newIdValue);
  }

  async warranty(user: SessionUser, id: string) {
    await this.get(user, id);
    const rows = await this.db.select().from(warrantyRegistrations)
      .where(eq(warrantyRegistrations.productRegistrationId, id))
      .orderBy(desc(warrantyRegistrations.endDate));
    const active = rows.find((row) => row.status === 'ACTIVE') ?? null;
    return { registrations: rows, active };
  }
}
