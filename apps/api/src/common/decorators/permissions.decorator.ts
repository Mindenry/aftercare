import { SetMetadata } from '@nestjs/common';
import type { Permission } from '@aftercare/shared';

export const PERMISSIONS_KEY = 'requiredPermissions';
/** Every listed permission must be granted (AND semantics). */
export const Permissions = (...permissions: Permission[]) =>
  SetMetadata(PERMISSIONS_KEY, permissions);
