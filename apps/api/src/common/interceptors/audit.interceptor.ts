import {
  CallHandler,
  ExecutionContext,
  Injectable,
  Logger,
  type NestInterceptor,
} from '@nestjs/common';
import type { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';
import type { Request } from 'express';
import { getContext } from '../async-context';
import { AuditService } from '../../audit/audit.service';

/**
 * Safety net for phase-2 modules: authenticated mutations that did not record
 * a domain-specific audit row are logged with method, route and sanitized body.
 * Services that record their own row in-transaction call markAudited() so this
 * interceptor does not duplicate them.
 */
@Injectable()
export class AuditInterceptor implements NestInterceptor {
  private readonly logger = new Logger(AuditInterceptor.name);

  constructor(private readonly audit: AuditService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = context.switchToHttp().getRequest<Request>();
    const method = request.method.toUpperCase();
    const isMutation = !['GET', 'HEAD', 'OPTIONS'].includes(method);

    return next.handle().pipe(
      tap({
        next: () => {
          const ctx = getContext();
          if (!isMutation || !request.user || ctx?.auditHandled) return;

          const routePath = `${request.baseUrl}${request.route?.path ?? request.path}`.replace(
            /\/+/g,
            '/',
          );
          const segments = request.path.split('/').filter(Boolean);
          const entityType = segments[0] ?? null;

          void this.audit
            .record({
              action: `http.${method.toLowerCase()}.${routePath}`,
              entityType,
              entityId: (request.params?.id as string | undefined) ?? null,
              after: request.body ?? undefined,
              ip: request.ip ?? null,
              userAgent: request.header('user-agent') ?? null,
            })
            .catch((error: unknown) => {
              this.logger.error(
                `Audit write failed for ${method} ${routePath}: ${
                  error instanceof Error ? error.message : 'unknown error'
                }`,
              );
            });
        },
      }),
    );
  }
}
