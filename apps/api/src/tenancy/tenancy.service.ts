import { Injectable } from '@nestjs/common';
import type { SessionUser } from '@aftercare/shared';
import { ApiException } from '../common/api-error';

/**
 * The only sanctioned way to derive a tenant scope. `organizationId` is never
 * read from a body, query or path for a normal user. Platform admins may name a
 * different organization explicitly on /admin routes only.
 */
@Injectable()
export class TenancyService {
  organizationId(user: SessionUser, requested?: string): string {
    if (requested && requested !== user.organizationId) {
      if (!user.isPlatformAdmin) {
        // Cross-tenant ids are indistinguishable from missing ids.
        throw new ApiException('NOT_FOUND', 404, 'Resource not found');
      }
      return requested;
    }
    return user.organizationId;
  }

  /** Adds the tenant predicate to every query; call it instead of trusting input. */
  scope(user: SessionUser, requested?: string): { organizationId: string } {
    return { organizationId: this.organizationId(user, requested) };
  }

  /** Rows belonging to another organization are reported as not found. */
  assert(user: SessionUser, rowOrganizationId: string | null | undefined): void {
    if (!rowOrganizationId) throw new ApiException('NOT_FOUND', 404, 'Resource not found');
    if (rowOrganizationId !== user.organizationId && !user.isPlatformAdmin) {
      throw new ApiException('NOT_FOUND', 404, 'Resource not found');
    }
  }
}
