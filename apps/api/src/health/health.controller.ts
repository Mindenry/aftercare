import { Controller, Get, Inject } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { sql } from 'drizzle-orm';
import type { Database } from '@aftercare/db';
import { Public, RawResponse } from '../common/decorators/public.decorator';
import { DB, REDIS } from '../common/platform/tokens';
import type { RedisClient } from '../common/platform/platform.module';
import { StorageService } from '../common/platform/storage.service';
import { ApiException } from '../common/api-error';

interface HealthCheck {
  db: 'ok' | 'failed';
  redis: 'ok' | 'failed';
  s3: 'ok' | 'failed';
}

@Controller('health')
export class HealthController {
  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(REDIS) private readonly redis: RedisClient,
    private readonly storage: StorageService,
    private readonly config: ConfigService,
  ) {}

  @Public()
  @RawResponse()
  @Get('live')
  live() {
    return { status: 'ok', uptimeSeconds: Math.floor(process.uptime()) };
  }

  @Public()
  @RawResponse()
  @Get('ready')
  async ready() {
    const checks = await this.runChecks();
    const failed = Object.entries(checks).filter(([, value]) => value !== 'ok');

    if (failed.length > 0) {
      throw new ApiException(
        'SERVICE_UNAVAILABLE',
        503,
        `Dependency unavailable: ${failed.map(([key]) => key).join(', ')}`,
        checks,
      );
    }

    return { status: 'ok', checks };
  }

  private async runChecks(): Promise<HealthCheck> {
    const checks: HealthCheck = { db: 'failed', redis: 'failed', s3: 'failed' };

    try {
      await this.db.execute(sql`SELECT 1`);
      checks.db = 'ok';
    } catch {
      checks.db = 'failed';
    }

    try {
      if (this.redis.status === 'wait' || this.redis.status === 'end') {
        await this.redis.connect();
      }
      const pong = await this.redis.ping();
      checks.redis = pong === 'PONG' ? 'ok' : 'failed';
    } catch {
      checks.redis = 'failed';
    }

    checks.s3 = (await this.storage.check()) ? 'ok' : 'failed';
    return checks;
  }
}
