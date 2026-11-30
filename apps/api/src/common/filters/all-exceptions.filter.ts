import {
  ArgumentsHost,
  Catch,
  HttpException,
  HttpStatus,
  Logger,
  type ExceptionFilter,
} from '@nestjs/common';
import type { Response } from 'express';
import type { ErrorCode } from '@aftercare/shared';
import { ApiException } from '../api-error';
import type { Request } from 'express';

const STATUS_TO_CODE: Record<number, ErrorCode> = {
  400: 'VALIDATION_FAILED',
  401: 'UNAUTHENTICATED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  409: 'CONFLICT',
  412: 'PRECONDITION_FAILED',
  429: 'RATE_LIMITED',
  503: 'SERVICE_UNAVAILABLE',
};

interface NormalizedError {
  status: number;
  code: ErrorCode;
  message: string;
  details?: unknown;
}

/**
 * Maps every thrown error to the shared envelope. Internal messages and stacks
 * never reach the client; the request id is the bridge to the server log.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();
    const requestId = request.requestId ?? 'unknown';
    const normalized = this.normalize(exception);

    if (normalized.status >= 500) {
      const stack = exception instanceof Error ? exception.stack : String(exception);
      this.logger.error(`[${requestId}] ${request.method} ${request.url} failed`, stack);
    }

    response.status(normalized.status).json({
      error: {
        code: normalized.code,
        message: normalized.message,
        ...(normalized.details !== undefined ? { details: normalized.details } : {}),
        requestId,
      },
    });
  }

  private normalize(exception: unknown): NormalizedError {
    if (exception instanceof ApiException) {
      return {
        status: exception.status,
        code: exception.code,
        message: exception.message,
        details: exception.details,
      };
    }

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const payload = exception.getResponse();
      const code = STATUS_TO_CODE[status] ?? 'INTERNAL_ERROR';
      let message = exception.message;
      let details: unknown;

      if (typeof payload === 'string') {
        message = payload;
      } else if (payload && typeof payload === 'object') {
        const body = payload as { message?: string | string[]; error?: string };
        if (Array.isArray(body.message)) {
          details = body.message.map((entry) => {
            const match = /^(\S+)\s/.exec(entry);
            return { path: match?.[1] ?? 'request', message: entry };
          });
          message = 'Request body is invalid';
        } else if (typeof body.message === 'string') {
          message = body.message;
        }
      }

      return { status, code, message, details };
    }

    const errorMessage = exception instanceof Error ? exception.message : '';
    if (errorMessage.startsWith('Unknown sort field') || errorMessage === 'page_window_exceeded') {
      return {
        status: HttpStatus.BAD_REQUEST,
        code: 'VALIDATION_FAILED',
        message:
          errorMessage === 'page_window_exceeded'
            ? 'Page window exceeded; narrow the filter'
            : errorMessage,
        details: { reason: errorMessage },
      };
    }

    return {
      status: HttpStatus.INTERNAL_SERVER_ERROR,
      code: 'INTERNAL_ERROR',
      message: 'An unexpected error occurred',
    };
  }
}
