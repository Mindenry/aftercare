import { Inject, Injectable } from '@nestjs/common';
import type { SessionUser } from '@aftercare/shared';
import { and, desc, eq, gte, inArray, lte, sql } from 'drizzle-orm';
import {
  productRegistrations,
  products,
  serviceCases,
  warrantyClaims,
  warrantyDecisions,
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
import { customerOwnerId } from '../common/subject-scope';
import {
  computeWarrantyWindow,
  evaluateEligibility,
  resolveStartDate,
  type EligibilityResult,
} from './eligibility';
import type {
  CreateClaimDto,
  CreatePolicyDto,
  CreateWarrantyRegistrationDto,
  DecideClaimDto,
  EligibilityDto,
  ListWarrantyQueryDto,
  UpdatePolicyDto,
  UpdateWarrantyRegistrationDto,
} from './dto/warranty.dto';

@Injectable()
export class WarrantyService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly tenancy: TenancyService,
    private readonly audit: AuditService,
  ) {}

  private org(user: SessionUser): string {
    return this.tenancy.organizationId(user);
  }

  // ---- policies ----
  async listPolicies(user: SessionUser, query: ListWarrantyQueryDto) {
    const organizationId = this.org(user);
    const p = normalizePagination(query, 'name');
    const conditions = [eq(warrantyPolicies.organizationId, organizationId)];
    if (query.search) conditions.push(sql`${warrantyPolicies.name} LIKE ${`%${query.search}%`}`);
    const where = and(...conditions);
    const [rows, total] = await Promise.all([
      this.db.select().from(warrantyPolicies).where(where).orderBy(warrantyPolicies.name).limit(p.pageSize).offset(p.offset),
      this.db.select({ count: sql<number>`count(*)` }).from(warrantyPolicies).where(where),
    ]);
    return pageOf(rows, Number(total[0]?.count ?? 0), p);
  }

  async createPolicy(user: SessionUser, dto: CreatePolicyDto) {
    const organizationId = this.org(user);
    const id = newId();
    try {
      await this.db.insert(warrantyPolicies).values({
        id,
        organizationId,
        name: dto.name,
        code: dto.code,
        durationMonths: dto.durationMonths,
        startFrom: dto.startFrom ?? 'PURCHASE_DATE',
        terms: dto.terms ?? null,
        exclusions: dto.exclusions ?? null,
        coversParts: dto.coversParts ?? true,
        coversLabor: dto.coversLabor ?? true,
        maxClaims: dto.maxClaims ?? null,
        isActive: dto.isActive ?? true,
      });
    } catch (error) {
      this.duplicate(error, 'Policy code already exists', 'code');
    }
    await this.audit.record({ action: 'warranty_policy.created', organizationId, entityType: 'warranty_policy', entityId: id, after: dto });
    markAudited();
    return this.getPolicy(user, id);
  }

  async getPolicy(user: SessionUser, id: string) {
    const [row] = await this.db
      .select()
      .from(warrantyPolicies)
      .where(and(eq(warrantyPolicies.id, id), eq(warrantyPolicies.organizationId, this.org(user))))
      .limit(1);
    if (!row) throw new ApiException('NOT_FOUND', 404, 'Warranty policy not found');
    return row;
  }

  async updatePolicy(user: SessionUser, id: string, dto: UpdatePolicyDto) {
    const before = await this.getPolicy(user, id);
    await this.db.update(warrantyPolicies).set({
      ...(dto.name !== undefined ? { name: dto.name } : {}),
      ...(dto.durationMonths !== undefined ? { durationMonths: dto.durationMonths } : {}),
      ...(dto.startFrom !== undefined ? { startFrom: dto.startFrom } : {}),
      ...(dto.terms !== undefined ? { terms: dto.terms } : {}),
      ...(dto.exclusions !== undefined ? { exclusions: dto.exclusions } : {}),
      ...(dto.coversParts !== undefined ? { coversParts: dto.coversParts } : {}),
      ...(dto.coversLabor !== undefined ? { coversLabor: dto.coversLabor } : {}),
      ...(dto.maxClaims !== undefined ? { maxClaims: dto.maxClaims } : {}),
      ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      updatedAt: new Date(),
    }).where(eq(warrantyPolicies.id, id));
    await this.audit.record({ action: 'warranty_policy.updated', organizationId: before.organizationId, entityType: 'warranty_policy', entityId: id, before, after: dto });
    markAudited();
    return this.getPolicy(user, id);
  }

  async removePolicy(user: SessionUser, id: string) {
    const before = await this.getPolicy(user, id);
    const [used] = await this.db.select({ count: sql<number>`count(*)` }).from(warrantyRegistrations).where(eq(warrantyRegistrations.policyId, id));
    if (Number(used?.count ?? 0) > 0) throw new ApiException('CONFLICT', 409, 'Policy has registrations');
    await this.db.delete(warrantyPolicies).where(eq(warrantyPolicies.id, id));
    await this.audit.record({ action: 'warranty_policy.deleted', organizationId: before.organizationId, entityType: 'warranty_policy', entityId: id, before });
    markAudited();
  }

  // ---- warranty registrations ----
  async listRegistrations(user: SessionUser, query: ListWarrantyQueryDto) {
    const organizationId = this.org(user);
    const p = normalizePagination(query, 'endDate');
    const conditions = [eq(warrantyRegistrations.organizationId, organizationId)];
    const ownerId = customerOwnerId(user);
    if (ownerId) conditions.push(eq(productRegistrations.customerUserId, ownerId));
    if (query.status) conditions.push(eq(warrantyRegistrations.status, query.status));
    if (query.policyId) conditions.push(eq(warrantyRegistrations.policyId, query.policyId));
    if (query.productRegistrationId) conditions.push(eq(warrantyRegistrations.productRegistrationId, query.productRegistrationId));
    if (query.expiringBefore) conditions.push(lte(warrantyRegistrations.endDate, query.expiringBefore));
    const where = and(...conditions);
    const [rows, total] = await Promise.all([
      this.db.select({ warranty: warrantyRegistrations })
        .from(warrantyRegistrations)
        .innerJoin(productRegistrations, eq(warrantyRegistrations.productRegistrationId, productRegistrations.id))
        .where(where).orderBy(warrantyRegistrations.endDate).limit(p.pageSize).offset(p.offset),
      this.db.select({ count: sql<number>`count(*)` })
        .from(warrantyRegistrations)
        .innerJoin(productRegistrations, eq(warrantyRegistrations.productRegistrationId, productRegistrations.id))
        .where(where),
    ]);
    return pageOf(rows.map((row) => row.warranty), Number(total[0]?.count ?? 0), p);
  }

  async createRegistration(user: SessionUser, dto: CreateWarrantyRegistrationDto) {
    const organizationId = this.org(user);
    const registration = await this.registration(organizationId, dto.productRegistrationId);
    const policy = await this.policy(organizationId, dto.policyId);
    if (!policy.isActive) throw new ApiException('VALIDATION_FAILED', 400, 'Policy is inactive', { field: 'policyId' });

    const [overlap] = await this.db.select({ id: warrantyRegistrations.id }).from(warrantyRegistrations)
      .where(and(
        eq(warrantyRegistrations.productRegistrationId, dto.productRegistrationId),
        inArray(warrantyRegistrations.status, ['ACTIVE']),
      )).limit(1);
    if (overlap && dto.source !== 'EXTENDED') {
      throw new ApiException('CONFLICT', 409, 'An active warranty already exists');
    }

    const start = dto.startDate ?? resolveStartDate({
      startFrom: policy.startFrom as 'PURCHASE_DATE' | 'MANUFACTURE_DATE' | 'REGISTRATION_DATE',
      purchaseDate: registration.purchaseDate,
      registeredAt: registration.registeredAt.toISOString(),
      manufacturedAt: registration.manufacturedAt?.toISOString() ?? null,
    });
    const window = dto.endDate
      ? { startDate: start, endDate: dto.endDate }
      : computeWarrantyWindow(start, policy.durationMonths);
    const id = newId();
    await this.db.insert(warrantyRegistrations).values({
      id,
      organizationId,
      productRegistrationId: dto.productRegistrationId,
      policyId: policy.id,
      startDate: window.startDate,
      endDate: window.endDate,
      status: 'ACTIVE',
      source: dto.source,
    });
    await this.audit.record({ action: 'warranty_registration.created', organizationId, entityType: 'warranty_registration', entityId: id, after: dto });
    markAudited();
    return this.getRegistration(user, id);
  }

  async getRegistration(user: SessionUser, id: string) {
    const conditions = [eq(warrantyRegistrations.id, id), eq(warrantyRegistrations.organizationId, this.org(user))];
    const ownerId = customerOwnerId(user);
    if (ownerId) conditions.push(eq(productRegistrations.customerUserId, ownerId));
    const [row] = await this.db.select({ warranty: warrantyRegistrations })
      .from(warrantyRegistrations)
      .innerJoin(productRegistrations, eq(warrantyRegistrations.productRegistrationId, productRegistrations.id))
      .where(and(...conditions)).limit(1);
    if (!row) throw new ApiException('NOT_FOUND', 404, 'Warranty registration not found');
    return row.warranty;
  }

  async updateRegistration(user: SessionUser, id: string, dto: UpdateWarrantyRegistrationDto) {
    const before = await this.getRegistration(user, id);
    if (before.source !== 'EXTENDED') throw new ApiException('CONFLICT', 409, 'Only extended warranties can change dates');
    await this.db.update(warrantyRegistrations).set({ endDate: dto.endDate }).where(eq(warrantyRegistrations.id, id));
    await this.audit.record({ action: 'warranty_registration.updated', organizationId: before.organizationId, entityType: 'warranty_registration', entityId: id, before, after: dto });
    markAudited();
    return this.getRegistration(user, id);
  }

  async voidRegistration(user: SessionUser, id: string, reason: string) {
    const before = await this.getRegistration(user, id);
    if (before.status === 'VOID') throw new ApiException('CONFLICT', 409, 'Warranty is already void');
    await this.db.update(warrantyRegistrations).set({ status: 'VOID' }).where(eq(warrantyRegistrations.id, id));
    await this.audit.record({ action: 'warranty_registration.voided', organizationId: before.organizationId, entityType: 'warranty_registration', entityId: id, before, after: { status: 'VOID', reason } });
    markAudited();
    return this.getRegistration(user, id);
  }

  // ---- eligibility ----
  async eligibility(user: SessionUser, dto: EligibilityDto): Promise<EligibilityResult> {
    await this.registration(this.org(user), dto.productRegistrationId, customerOwnerId(user));
    return this.evaluate(this.org(user), dto.productRegistrationId, dto.claimDate, dto.category, dto.partIds, dto.laborRequested);
  }

  async eligibilityForRegistration(
    user: SessionUser,
    id: string,
    claimDate: string | undefined,
    category: string,
  ): Promise<EligibilityResult> {
    // F-15: the route carries a product registration id, not a warranty id.
    await this.registration(this.org(user), id, customerOwnerId(user));
    return this.evaluate(this.org(user), id, claimDate, category);
  }

  private async evaluate(
    organizationId: string,
    productRegistrationId: string,
    claimDate: string | undefined,
    category: string,
    partIds?: string[],
    laborRequested?: boolean,
  ): Promise<EligibilityResult> {
    const registration = await this.registration(organizationId, productRegistrationId);
    const [warranty] = await this.db.select().from(warrantyRegistrations)
      .where(and(
        eq(warrantyRegistrations.productRegistrationId, productRegistrationId),
        inArray(warrantyRegistrations.status, ['ACTIVE', 'EXPIRED', 'VOID']),
      ))
      .orderBy(desc(warrantyRegistrations.endDate)).limit(1);
    const policy = warranty ? await this.policy(organizationId, warranty.policyId) : null;
    if (!policy) {
      return {
        eligible: false,
        policyId: null,
        policyCode: null,
        startDate: null,
        endDate: null,
        reasons: [{ code: 'NO_WARRANTY', message: 'No warranty is attached to this registration' }],
        ruleTrace: [],
      };
    }

    const [claims] = await this.db.select({ count: sql<number>`count(*)` }).from(warrantyClaims)
      .where(and(
        eq(warrantyClaims.organizationId, organizationId),
        eq(warrantyClaims.productId, registration.productId),
        inArray(warrantyClaims.status, ['APPROVED', 'PARTIAL']),
      ));

    return evaluateEligibility({
      policy: {
        id: policy.id,
        code: policy.code,
        durationMonths: policy.durationMonths,
        startFrom: policy.startFrom as 'PURCHASE_DATE' | 'MANUFACTURE_DATE' | 'REGISTRATION_DATE',
        maxClaims: policy.maxClaims,
        isActive: policy.isActive,
        exclusions: policy.exclusions,
      },
      warranty: warranty
        ? {
            id: warranty.id,
            policyId: warranty.policyId,
            startDate: warranty.startDate,
            endDate: warranty.endDate,
            status: warranty.status,
            source: warranty.source,
          }
        : null,
      purchaseDate: registration.purchaseDate,
      registeredAt: registration.registeredAt.toISOString(),
      manufacturedAt: registration.manufacturedAt?.toISOString() ?? null,
      claimDate: claimDate ?? new Date().toISOString().slice(0, 10),
      category,
      partIds,
      laborRequested,
      approvedClaimCount: Number(claims?.count ?? 0),
    });
  }

  // ---- claims ----
  async listClaims(user: SessionUser, query: import('./dto/warranty.dto').ClaimQueryDto) {
    const organizationId = this.org(user);
    const p = normalizePagination(query as never, 'claimedAt');
    const conditions = [eq(warrantyClaims.organizationId, organizationId)];
    const ownerId = customerOwnerId(user);
    if (ownerId) conditions.push(eq(warrantyClaims.customerUserId, ownerId));
    if (query.status) conditions.push(eq(warrantyClaims.status, query.status));
    if (query.caseId) conditions.push(eq(warrantyClaims.caseId, query.caseId));
    if (query.productId) conditions.push(eq(warrantyClaims.productId, query.productId));
    if (query.customerUserId && !ownerId) conditions.push(eq(warrantyClaims.customerUserId, query.customerUserId));
    if (query.from) conditions.push(gte(warrantyClaims.claimedAt, new Date(query.from)));
    if (query.to) conditions.push(lte(warrantyClaims.claimedAt, new Date(query.to)));
    const where = and(...conditions);
    const [rows, total] = await Promise.all([
      this.db.select().from(warrantyClaims).where(where).orderBy(desc(warrantyClaims.claimedAt)).limit(p.pageSize).offset(p.offset),
      this.db.select({ count: sql<number>`count(*)` }).from(warrantyClaims).where(where),
    ]);
    return pageOf(rows, Number(total[0]?.count ?? 0), p);
  }

  async createClaim(user: SessionUser, dto: CreateClaimDto) {
    const organizationId = this.org(user);
    const registration = await this.registration(organizationId, dto.productRegistrationId);
    const [serviceCase] = await this.db.select({ id: serviceCases.id }).from(serviceCases)
      .where(and(eq(serviceCases.id, dto.caseId), eq(serviceCases.organizationId, organizationId))).limit(1);
    if (!serviceCase) throw new ApiException('NOT_FOUND', 404, 'Case not found');

    const [open] = await this.db.select({ id: warrantyClaims.id }).from(warrantyClaims)
      .where(and(eq(warrantyClaims.caseId, dto.caseId), eq(warrantyClaims.status, 'PENDING'))).limit(1);
    if (open) throw new ApiException('CONFLICT', 409, 'Case already has an open warranty claim');

    const eligibility = await this.evaluate(organizationId, dto.productRegistrationId, undefined, dto.category, dto.partIds, dto.laborRequested);
    const id = newId();
    await this.db.insert(warrantyClaims).values({
      id,
      organizationId,
      caseId: dto.caseId,
      productId: registration.productId,
      customerUserId: registration.customerUserId,
      status: 'PENDING',
      currency: 'THB',
    });
    await this.audit.record({ action: 'warranty_claim.created', organizationId, entityType: 'warranty_claim', entityId: id, after: dto });
    markAudited();
    const claim = await this.getClaim(user, id);
    return { ...claim, eligibility };
  }

  async getClaim(user: SessionUser, id: string) {
    const conditions = [eq(warrantyClaims.id, id), eq(warrantyClaims.organizationId, this.org(user))];
    const ownerId = customerOwnerId(user);
    if (ownerId) conditions.push(eq(warrantyClaims.customerUserId, ownerId));
    const [row] = await this.db.select().from(warrantyClaims)
      .where(and(...conditions)).limit(1);
    if (!row) throw new ApiException('NOT_FOUND', 404, 'Warranty claim not found');
    return row;
  }

  async decide(user: SessionUser, id: string, dto: DecideClaimDto) {
    const claim = await this.getClaim(user, id);
    const [existing] = await this.db.select({ id: warrantyDecisions.id }).from(warrantyDecisions).where(eq(warrantyDecisions.claimId, id)).limit(1);
    if (existing) throw new ApiException('CONFLICT', 409, 'Claim is already decided');

    if (dto.outcome === 'APPROVED' && (dto.amountApproved ?? 0) < 0) {
      throw new ApiException('VALIDATION_FAILED', 400, 'Approved amount cannot be negative');
    }
    if (dto.outcome === 'REJECTED' && (dto.amountApproved ?? 0) > 0) {
      throw new ApiException('VALIDATION_FAILED', 400, 'Rejected claim cannot approve an amount');
    }
    if (dto.outcome === 'PARTIAL' && (dto.amountApproved ?? 0) <= 0) {
      throw new ApiException('VALIDATION_FAILED', 400, 'Partial approval requires a positive amount');
    }

    const [serviceCase] = await this.db.select({ registrationId: serviceCases.registrationId }).from(serviceCases).where(eq(serviceCases.id, claim.caseId)).limit(1);
    let eligibility: EligibilityResult | null = null;
    if (serviceCase?.registrationId) {
      eligibility = await this.evaluate(claim.organizationId, serviceCase.registrationId, undefined, 'WARRANTY_CLAIM').catch(() => null);
    }

    const decisionId = newId();
    await this.db.transaction(async (tx) => {
      await tx.insert(warrantyDecisions).values({
        id: decisionId,
        organizationId: claim.organizationId,
        claimId: id,
        eligible: eligibility?.eligible ?? dto.outcome !== 'REJECTED',
        ruleTrace: eligibility?.ruleTrace ?? [],
        reasons: { reasonCodes: dto.reasonCodes, notes: dto.notes ?? null, engine: eligibility?.reasons ?? [] },
        decidedBy: user.id,
      });
      await tx.update(warrantyClaims).set({
        status: dto.outcome,
        amountApproved: (dto.amountApproved ?? 0).toFixed(2),
        updatedAt: new Date(),
      }).where(eq(warrantyClaims.id, id));
      await this.audit.record({
        action: 'warranty_claim.decided',
        organizationId: claim.organizationId,
        entityType: 'warranty_claim',
        entityId: id,
        before: { status: claim.status },
        after: { outcome: dto.outcome, amountApproved: dto.amountApproved ?? 0 },
      }, tx as unknown as Pick<Database, 'insert'>);
    });
    markAudited();

    return { ...(await this.getClaim(user, id)), decision: await this.getDecision(user, decisionId) };
  }

  async decisions(user: SessionUser, claimId: string) {
    await this.getClaim(user, claimId);
    const rows = await this.db.select().from(warrantyDecisions).where(eq(warrantyDecisions.claimId, claimId)).orderBy(desc(warrantyDecisions.decidedAt));
    return pageOf(rows, rows.length, normalizePagination({ pageSize: 100 }, 'decidedAt'));
  }

  async getDecision(user: SessionUser, id: string) {
    const conditions = [eq(warrantyDecisions.id, id), eq(warrantyDecisions.organizationId, this.org(user))];
    const ownerId = customerOwnerId(user);
    if (ownerId) {
      const [row] = await this.db.select({ decision: warrantyDecisions })
        .from(warrantyDecisions)
        .innerJoin(warrantyClaims, eq(warrantyDecisions.claimId, warrantyClaims.id))
        .where(and(...conditions, eq(warrantyClaims.customerUserId, ownerId))).limit(1);
      if (!row) throw new ApiException('NOT_FOUND', 404, 'Warranty decision not found');
      return row.decision;
    }
    const [row] = await this.db.select().from(warrantyDecisions)
      .where(and(...conditions)).limit(1);
    if (!row) throw new ApiException('NOT_FOUND', 404, 'Warranty decision not found');
    return row;
  }

  private async registration(organizationId: string, id: string, ownerUserId: string | null = null) {
    const conditions = [eq(productRegistrations.id, id), eq(productRegistrations.organizationId, organizationId)];
    if (ownerUserId) conditions.push(eq(productRegistrations.customerUserId, ownerUserId));
    const [row] = await this.db.select({
      id: productRegistrations.id,
      productId: productRegistrations.productId,
      customerUserId: productRegistrations.customerUserId,
      purchaseDate: productRegistrations.purchaseDate,
      registeredAt: productRegistrations.registeredAt,
      status: productRegistrations.status,
      manufacturedAt: products.manufacturedAt,
    }).from(productRegistrations)
      .innerJoin(products, eq(productRegistrations.productId, products.id))
      .where(and(...conditions)).limit(1);
    if (!row) throw new ApiException('NOT_FOUND', 404, 'Registration not found');
    return row;
  }

  private async policy(organizationId: string, id: string) {
    const [row] = await this.db.select().from(warrantyPolicies)
      .where(and(eq(warrantyPolicies.id, id), eq(warrantyPolicies.organizationId, organizationId))).limit(1);
    if (!row) throw new ApiException('NOT_FOUND', 404, 'Warranty policy not found');
    return row;
  }

  private duplicate(error: unknown, message: string, field: string): never {
    if (error && typeof error === 'object' && (error as { code?: string }).code === 'ER_DUP_ENTRY') {
      throw new ApiException('CONFLICT', 409, message, { field });
    }
    throw error;
  }
}
