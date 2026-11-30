import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { SessionUser } from '@aftercare/shared';
import type { Request } from 'express';

/** The authenticated SessionUser attached by the session guard. */
export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): SessionUser => {
    const request = ctx.switchToHttp().getRequest<Request>();
    if (!request.user) throw new Error('CurrentUser used on an unauthenticated route');
    return request.user;
  },
);
