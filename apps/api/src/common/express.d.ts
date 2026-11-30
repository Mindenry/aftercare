import type { Request } from 'express';
import type { SessionUser } from '@aftercare/shared';

declare global {
  namespace Express {
    interface Request {
      requestId: string;
      user?: SessionUser;
      sessionId?: string;
      csrfToken?: string;
    }
  }
}

export type AuthenticatedRequest = Request & {
  requestId: string;
  user: SessionUser;
  sessionId: string;
};
