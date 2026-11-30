import {
  CallHandler,
  ExecutionContext,
  Injectable,
  type NestInterceptor,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { PageResult } from '../pagination';
import { RAW_RESPONSE_KEY } from '../decorators/public.decorator';

/** Wraps handler results in `{ data }` or `{ data, meta }` unless marked raw. */
@Injectable()
export class ResponseEnvelopeInterceptor implements NestInterceptor {
  constructor(private readonly reflector: Reflector) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const raw = this.reflector.getAllAndOverride<boolean>(RAW_RESPONSE_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (raw) return next.handle();

    return next.handle().pipe(
      map((value: unknown) => {
        if (value === undefined || value === null) return value;
        if (value instanceof PageResult) {
          return { data: value.data, meta: value.meta };
        }
        if (typeof value === 'object' && '__envelope' in value) {
          const envelope = value as unknown as { data: unknown; meta?: unknown };
          return envelope.meta === undefined
            ? { data: envelope.data }
            : { data: envelope.data, meta: envelope.meta };
        }
        return { data: value };
      }),
    );
  }
}

/** Helper for controllers that need a computed summary alongside data. */
export function withMeta<T>(data: T, meta: Record<string, unknown>): { __envelope: true; data: T; meta: Record<string, unknown> } {
  return { __envelope: true, data, meta };
}
