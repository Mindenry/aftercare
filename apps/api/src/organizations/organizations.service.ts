import { Inject, Injectable } from '@nestjs/common';
import type { SessionUser } from '@aftercare/shared';
import { and, eq } from 'drizzle-orm';
import { organizations, type Database } from '@aftercare/db';
import { ApiException } from '../common/api-error';
import { DB } from '../common/platform/tokens';
import { markAudited } from '../common/async-context';
import { AuditService } from '../audit/audit.service';
import { TenancyService } from '../tenancy/tenancy.service';
import type { UpdateOrganizationDto } from './dto/organization.dto';

const ALLOWED_SETTINGS = new Set([
  'defaultWarrantyPolicyId',
  'defaultSlaPolicyId',
  'defaultWarehouseId',
  'reservationTtlHours',
  'businessCalendarId',
  'counters',
]);

@Injectable()
export class OrganizationsService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly tenancy: TenancyService,
    private readonly audit: AuditService,
  ) {}

  async current(user: SessionUser, includeSettings = false) {
    const organizationId = this.tenancy.organizationId(user);
    const [row] = await this.db
      .select()
      .from(organizations)
      .where(eq(organizations.id, organizationId))
      .limit(1);
    if (!row) throw new ApiException('NOT_FOUND', 404, 'Organization not found');

    const settings = (row.settings as Record<string, unknown> | null) ?? null;
    return {
      id: row.id,
      name: row.name,
      slug: row.slug,
      timezone: row.timezone,
      currency: row.currency,
      logoFileId: row.logoFileId,
      status: row.status,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      ...(includeSettings && user.permissions.includes('org:update') ? { settings } : {}),
    };
  }

  async update(user: SessionUser, dto: UpdateOrganizationDto) {
    const organizationId = this.tenancy.organizationId(user);
    if (dto.settings) {
      const unknown = Object.keys(dto.settings).filter((key) => !ALLOWED_SETTINGS.has(key));
      if (unknown.length > 0) {
        throw new ApiException('VALIDATION_FAILED', 400, 'Unknown organization setting', {
          field: 'settings',
          unknown,
        });
      }
    }

    const [before] = await this.db
      .select()
      .from(organizations)
      .where(eq(organizations.id, organizationId))
      .limit(1);
    if (!before) throw new ApiException('NOT_FOUND', 404, 'Organization not found');

    await this.db
      .update(organizations)
      .set({
        ...(dto.name !== undefined ? { name: dto.name } : {}),
        ...(dto.timezone !== undefined ? { timezone: dto.timezone } : {}),
        ...(dto.currency !== undefined ? { currency: dto.currency } : {}),
        ...(dto.logoFileId !== undefined ? { logoFileId: dto.logoFileId } : {}),
        ...(dto.settings !== undefined
          ? { settings: { ...((before.settings as object | null) ?? {}), ...dto.settings } }
          : {}),
        updatedAt: new Date(),
      })
      .where(and(eq(organizations.id, organizationId)));

    await this.audit.record({
      action: 'organization.updated',
      organizationId,
      entityType: 'organization',
      entityId: organizationId,
      before: { name: before.name, timezone: before.timezone, currency: before.currency },
      after: dto,
    });
    markAudited();
    return this.current(user, true);
  }
}
