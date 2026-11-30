import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { ApiException } from '../api-error';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import { corsOrigins } from '../../config/env';
import { CSRF_COOKIE, CSRF_HEADER, SessionService } from '../../auth/session.service';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Double-submit CSRF: a readable cookie plus an `x-csrf-token` header must match.
 * Public auth routes are exempt because no prior session exists. A present
 * Origin must be in the configured allowlist.
 */
@Injectable()
export class CsrfGuard implements CanActivate {
  private readonly allowedOrigins: string[];

  constructor(
    private readonly reflector: Reflector,
    config: ConfigService,
  ) {
    this.allowedOrigins = corsOrigins(config.get<string>('CORS_ORIGINS') ?? '');
  }

  canActivate(context: ExecutionContext): boolean {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest<Request>();
    if (SAFE_METHODS.has(request.method.toUpperCase())) return true;

    const origin = request.header('origin');
    if (origin && !this.allowedOrigins.includes(origin)) {
      throw new ApiException('FORBIDDEN', 403, 'Origin is not allowed');
    }

    const cookieToken = request.cookies?.[CSRF_COOKIE] as string | undefined;
    const headerToken = request.header(CSRF_HEADER);
    if (!cookieToken || !headerToken || !SessionService.safeEqual(cookieToken, headerToken)) {
      throw new ApiException('FORBIDDEN', 403, 'CSRF token is missing or invalid', {
        reason: 'csrf_failed',
      });
    }

    return true;
  }
}
