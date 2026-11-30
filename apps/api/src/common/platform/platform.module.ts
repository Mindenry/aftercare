import { Global, Module, type OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { db, type Database } from '@aftercare/db';
import Redis from 'ioredis';
import { S3Client } from '@aws-sdk/client-s3';
import { StorageService } from './storage.service';
import { DB, REDIS, S3 } from './tokens';

export type RedisClient = Redis;

@Global()
@Module({
  providers: [
    {
      provide: DB,
      useFactory: (): Database => db,
      inject: [],
    },
    {
      provide: REDIS,
      useFactory: (config: ConfigService): RedisClient => {
        const client = new Redis(config.getOrThrow<string>('REDIS_URL'), {
          lazyConnect: true,
          maxRetriesPerRequest: 2,
          enableOfflineQueue: false,
        });
        return client;
      },
      inject: [ConfigService],
    },
    {
      provide: S3,
      useFactory: (config: ConfigService): S3Client =>
        new S3Client({
          endpoint: config.getOrThrow<string>('S3_ENDPOINT'),
          region: config.getOrThrow<string>('S3_REGION'),
          forcePathStyle: config.get<boolean>('S3_FORCE_PATH_STYLE') ?? true,
          // F-07: only add a checksum when an operation requires one. The SDK
          // default added x-amz-checksum-crc32 to presigned PUTs, which S3
          // rejected with BadDigest for browser uploads.
          requestChecksumCalculation: 'WHEN_REQUIRED',
          responseChecksumValidation: 'WHEN_REQUIRED',
          credentials: {
            accessKeyId: config.getOrThrow<string>('S3_ACCESS_KEY'),
            secretAccessKey: config.getOrThrow<string>('S3_SECRET_KEY'),
          },
        }),
      inject: [ConfigService],
    },
    StorageService,
  ],
  exports: [DB, REDIS, S3, StorageService],
})
export class PlatformModule implements OnApplicationShutdown {
  constructor() {}

  async onApplicationShutdown(): Promise<void> {
    // Pool lifecycle is owned by @aftercare/db; close it once per process.
    const { closeDatabase } = await import('@aftercare/db');
    await closeDatabase().catch(() => undefined);
  }
}
