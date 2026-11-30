import type { Request, Response, NextFunction } from 'express';
import { randomUUID } from 'node:crypto';
import { runWithContext } from './async-context';

const HEADER = 'x-request-id';
const MAX_LENGTH = 64;

/**
 * Reads a caller-supplied request id or generates one, echoes it on the
 * response, and opens the async context every service reads from. The id is
 * deliberately the only request metadata visible to clients.
 */
export function requestIdMiddleware(req: Request, res: Response, next: NextFunction): void {
  const supplied = req.header(HEADER);
  const requestId =
    supplied && supplied.length > 0 && supplied.length <= MAX_LENGTH ? supplied : randomUUID();

  (req as Request & { requestId: string }).requestId = requestId;
  res.setHeader(HEADER, requestId);

  runWithContext({ requestId }, next);
}
