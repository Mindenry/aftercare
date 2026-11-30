import { SetMetadata } from '@nestjs/common';
import type { Permission } from '@aftercare/shared';

export const PERMISSIONS_KEY = 'requiredPermissions';
/** Every listed permission must be granted (AND semantics). */
export const Permissions = (...permissions: Permission[]) =>
  SetMetadata(PERMISSIONS_KEY, permissions);

export const PERMISSIONS_ANY_KEY = 'requiredAnyPermissions';
/** At least one listed permission must be granted (OR semantics). */
export const PermissionsAny = (...permissions: Permission[]) =>
  SetMetadata(PERMISSIONS_ANY_KEY, permissions);
