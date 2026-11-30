import { ALL_ROLES, type SessionUser } from '@aftercare/shared';
import { ApiException } from './api-error';

/** Keys owned by the product; organisations may never define or redefine them. */
export const SYSTEM_ROLE_KEYS = new Set<string>(ALL_ROLES as string[]);

/**
 * Rank used for the assignment ceiling. A caller may grant a role at or below
 * its own rank; PLATFORM_ADMIN is reserved for platform administrators.
 */
const ROLE_LEVEL: Record<string, number> = {
  PLATFORM_ADMIN: 100,
  ORG_OWNER: 90,
  ORG_ADMIN: 80,
  SERVICE_MANAGER: 70,
  WARRANTY_OFFICER: 60,
  WAREHOUSE_MANAGER: 60,
  DISPATCHER: 50,
  CS_AGENT: 40,
  TECHNICIAN: 30,
  INVENTORY_STAFF: 20,
  CUSTOMER: 10,
};

export function roleLevel(key: string): number {
  return ROLE_LEVEL[key] ?? 0;
}

export function callerLevel(user: SessionUser): number {
  if (user.isPlatformAdmin) return 100;
  return user.roles.reduce((max, key) => Math.max(max, roleLevel(key)), 0);
}

/**
 * Throws when `user` cannot grant `key`. Custom (non-system) roles carry their
 * own permission set, so the caller must already hold every permission in it.
 */
export function assertCanGrantRole(
  user: SessionUser,
  key: string,
  permissions: string[] = [],
): void {
  if (user.isPlatformAdmin) return;

  if (SYSTEM_ROLE_KEYS.has(key)) {
    if (key === 'PLATFORM_ADMIN') {
      throw new ApiException('FORBIDDEN', 403, 'Only a platform admin can grant PLATFORM_ADMIN');
    }
    if (roleLevel(key) > callerLevel(user)) {
      throw new ApiException('FORBIDDEN', 403, 'Role is above the caller ceiling', { role: key });
    }
    return;
  }

  const missing = permissions.filter((permission) => !user.permissions.includes(permission as never));
  if (missing.length > 0) {
    throw new ApiException('FORBIDDEN', 403, 'Role grants permissions the caller does not hold', {
      missing,
    });
  }
}

/** A role definition may not contain permissions the author does not hold. */
export function assertPermissionCeiling(user: SessionUser, permissions: string[]): void {
  if (user.isPlatformAdmin) return;
  const missing = permissions.filter((permission) => !user.permissions.includes(permission as never));
  if (missing.length > 0) {
    throw new ApiException('FORBIDDEN', 403, 'Permission set exceeds the caller ceiling', {
      missing,
    });
  }
}
