import {
  CanActivate,
  ExecutionContext,
  Inject,
  Injectable,
  Logger,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request, Response } from 'express';
import { ApiException } from '../api-error';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import { patchContext } from '../async-context';
import { SESSION_COOKIE, SessionService } from '../../auth/session.service';

@Injectable()
export class SessionGuard implements CanActivate {
  private readonly logger = new Logger(SessionGuard.name);

  constructor(
    private readonly reflector: Reflector,
    private readonly sessions: SessionService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest<Request>();
    const response = context.switchToHttp().getResponse<Response>();
    const token = request.cookies?.[SESSION_COOKIE] as string | undefined;

    if (!token) {
      throw new ApiException('UNAUTHENTICATED', 401, 'Authentication required');
    }

    try {
      const authenticated = await this.sessions.authenticate(
        token,
        request.ip,
        request.header('user-agent'),
      );
      if (!authenticated) {
        response.clearCookie(SESSION_COOKIE, { path: '/' });
        throw new ApiException('UNAUTHENTICATED', 401, 'Session expired or invalid');
      }

      request.user = authenticated.user;
      request.sessionId = authenticated.sessionId;
      patchContext({
        userId: authenticated.user.id,
        organizationId: authenticated.user.organizationId,
        isPlatformAdmin: authenticated.user.isPlatformAdmin,
      });
      return true;
    } catch (error) {
      if (error instanceof ApiException) throw error;
      this.logger.error(
        `Session lookup failed: ${error instanceof Error ? error.message : 'unknown error'}`,
      );
      throw new ApiException('SERVICE_UNAVAILABLE', 503, 'Authentication is temporarily unavailable');
    }
  }
}
