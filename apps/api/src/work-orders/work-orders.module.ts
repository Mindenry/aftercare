import { Module } from '@nestjs/common';
import { WorkOrdersController } from './work-orders.controller';
import { WorkOrdersService } from './work-orders.service';
import { IdempotencyService } from '../common/idempotency.service';

@Module({
  controllers: [WorkOrdersController],
  providers: [WorkOrdersService, IdempotencyService],
  exports: [WorkOrdersService],
})
export class WorkOrdersModule {}
