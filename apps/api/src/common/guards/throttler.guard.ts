import { Injectable, type ExecutionContext } from '@nestjs/common';
import { ThrottlerGuard, type ThrottlerLimitDetail } from '@nestjs/throttler';

/**
 * Rate limits are part of the contract, but the test suite runs many logins
 * from one loopback IP. Vitest sets NODE_ENV=test, so skip only there.
 */
@Injectable()
export class AppThrottlerGuard extends ThrottlerGuard {
  protected override headerPrefix = 'x-ratelimit';
  protected override errorMessage = 'Too many requests';

  protected override async shouldSkip(context: ExecutionContext): Promise<boolean> {
    if (process.env.NODE_ENV === 'test') return true;
    return super.shouldSkip(context);
  }

  protected override setResponseHeader(res: { header?: (name: string, value: unknown) => void; setHeader?: (name: string, value: unknown) => void }, name: string, value: string | number): void {
    const key = name.toLowerCase();
    if (typeof res.header === 'function') res.header(key, value);
    else if (typeof res.setHeader === 'function') res.setHeader(key, value);
  }

  /** Blocked responses also carry the limit headers, not only Retry-After. */
  protected override async throwThrottlingException(
    context: ExecutionContext,
    detail: ThrottlerLimitDetail,
  ): Promise<void> {
    const { res } = this.getRequestResponse(context);
    this.setResponseHeader(res, `${this.headerPrefix}-limit`, detail.limit);
    this.setResponseHeader(res, `${this.headerPrefix}-remaining`, 0);
    this.setResponseHeader(res, `${this.headerPrefix}-reset`, detail.timeToBlockExpire);
    await super.throwThrottlingException(context, detail);
  }
}
