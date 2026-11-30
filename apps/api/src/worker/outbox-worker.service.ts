import { Injectable, Logger, type OnApplicationBootstrap, type OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Queue, Worker } from 'bullmq';
import Redis from 'ioredis';
import { OutboxProcessor } from './outbox.processor';
import { SlaService } from '../sla/sla.service';

@Injectable()
export class OutboxWorkerService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(OutboxWorkerService.name);
  private connection?: Redis;
  private queue?: Queue;
  private worker?: Worker;

  constructor(
    private readonly config: ConfigService,
    private readonly processor: OutboxProcessor,
    private readonly sla: SlaService,
  ) {}

  onApplicationBootstrap(): void {
    const url = this.config.getOrThrow<string>('REDIS_URL');
    const prefix = `${this.config.get<string>('QUEUE_PREFIX') ?? 'aftercare'}-outbox`;
    this.connection = new Redis(url, { maxRetriesPerRequest: null });
    this.queue = new Queue(prefix, { connection: this.connection });
    this.worker = new Worker(
      prefix,
      async (job) => {
        if (job.name === 'outbox-poll') {
          const outbox = await this.processor.processBatch();
          const sla = await this.sla.sweep();
          return { ...outbox, sla };
        }
        return { ignored: job.name };
      },
      { connection: this.connection, concurrency: 1 },
    );

    void this.queue.upsertJobScheduler(
      'outbox-poll',
      { every: 5000 },
      { name: 'outbox-poll', data: {}, opts: { removeOnComplete: 25, removeOnFail: 25 } },
    );
    this.logger.log(`Outbox worker started on queue ${prefix}`);
  }

  async onApplicationShutdown(): Promise<void> {
    await this.worker?.close();
    await this.queue?.close();
    await this.connection?.quit();
  }
}
