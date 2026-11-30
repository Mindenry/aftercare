import { Inject, Injectable } from '@nestjs/common';
import type { RedisClient } from './platform/platform.module';
import { REDIS } from './platform/tokens';
import { ApiException } from './api-error';

const TTL_SECONDS = 24 * 60 * 60;

/**
 * Redis-backed idempotency for the contract's POST endpoints. The key is scoped
 * to organization, user and route; a replay returns the stored response.
 * Stock correctness never depends on this cache.
 */
@Injectable()
export class IdempotencyService {
  constructor(@Inject(REDIS) private readonly redis: RedisClient) {}

  private async client(): Promise<RedisClient> {
    if (this.redis.status === 'wait' || this.redis.status === 'end') {
      await this.redis.connect();
    }
    return this.redis;
  }

  async run<T>(
    key: string | undefined,
    scope: string,
    organizationId: string,
    userId: string,
    fn: () => Promise<T>,
  ): Promise<T> {
    if (!key || key.length < 8 || key.length > 128) {
      throw new ApiException('VALIDATION_FAILED', 400, 'Idempotency-Key header is required', {
        field: 'Idempotency-Key',
      });
    }

    const cacheKey = `idem:${organizationId}:${userId}:${scope}:${key}`;
    const redis = await this.client();
    const cached = await redis.get(cacheKey);
    if (cached) return JSON.parse(cached) as T;

    const result = await fn();
    await redis.set(cacheKey, JSON.stringify(result), 'EX', TTL_SECONDS);
    return result;
  }
}
