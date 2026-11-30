import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { validateEnv } from '../config/env';
import { PlatformModule } from '../common/platform/platform.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { TenancyModule } from '../tenancy/tenancy.module';
import { AuditModule } from '../audit/audit.module';
import { OutboxProcessor } from './outbox.processor';
import { SlaModule } from '../sla/sla.module';
import { SlaService } from '../sla/sla.service';
import { OutboxWorkerService } from './outbox-worker.service';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      envFilePath: ['.env', '../../.env'],
      validate: validateEnv,
    }),
    PlatformModule,
    NotificationsModule,
    TenancyModule,
    AuditModule,
    SlaModule,
  ],
  providers: [OutboxProcessor, OutboxWorkerService],
})
export class WorkerModule {}
