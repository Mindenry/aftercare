import { Module } from '@nestjs/common';
import { InventoryController } from './inventory.controller';
import { InventoryService } from './inventory.service';
import { IdempotencyService } from '../common/idempotency.service';

@Module({
  controllers: [InventoryController],
  providers: [InventoryService, IdempotencyService],
  exports: [InventoryService],
})
export class InventoryModule {}
