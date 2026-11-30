import type { SessionUser } from '@aftercare/shared';
import { ApiException } from './api-error';

/**
 * True when the session is a customer-portal identity. Platform admins are
 * never treated as customers even if a CUSTOMER role row is attached.
 */
export function isCustomerSession(user: SessionUser): boolean {
  return !user.isPlatformAdmin && user.roles.includes('CUSTOMER');
}

/**
 * The mandatory owner predicate for customer reads. Staff return null and keep
 * the organisation-wide view; customers may only see rows addressed to them.
 */
export function customerOwnerId(user: SessionUser): string | null {
  return isCustomerSession(user) ? user.id : null;
}

/**
 * A customer may only address itself in a create payload. Silent coercion is
 * rejected so a probe gets a clear result instead of another customer's row.
 */
export function assertCustomerSubject(
  user: SessionUser,
  subjectUserId: string | null | undefined,
  field = 'customerUserId',
): void {
  if (!isCustomerSession(user)) return;
  if (!subjectUserId || subjectUserId !== user.id) {
    throw new ApiException('FORBIDDEN', 403, 'A customer can only act on its own records', {
      field,
    });
  }
}
