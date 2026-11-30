import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Permission } from '@aftercare/shared';
import type { Request } from 'express';
import { ApiException } from '../api-error';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import { PERMISSIONS_ANY_KEY, PERMISSIONS_KEY } from '../decorators/permissions.decorator';

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest<Request>();
    const user = request.user;
    if (!user) throw new ApiException('UNAUTHENTICATED', 401, 'Authentication required');

    const required = this.reflector.getAllAndOverride<Permission[]>(PERMISSIONS_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    const anyOf = this.reflector.getAllAndOverride<Permission[]>(PERMISSIONS_ANY_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if ((!required || required.length === 0) && (!anyOf || anyOf.length === 0)) return true;
    if (user.isPlatformAdmin) return true;

    const granted = new Set(user.permissions);
    const missing = (required ?? []).filter((permission) => !granted.has(permission));
    if (missing.length > 0) {
      throw new ApiException('FORBIDDEN', 403, 'Permission denied', {
        missing,
      });
    }

    if (anyOf && anyOf.length > 0 && !anyOf.some((permission) => granted.has(permission))) {
      throw new ApiException('FORBIDDEN', 403, 'Permission denied', {
        missing: anyOf,
        match: 'any',
      });
    }
    return true;
  }
}
