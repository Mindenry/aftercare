import { Global, Module } from '@nestjs/common';
import {
  NotificationPreferencesController,
  NotificationsController,
} from './notifications.controller';
import { NotificationsService } from './notifications.service';
import { DeliveryService } from './delivery.service';
import { WebhooksService } from './webhooks.service';
import { WebhooksController } from './webhooks.controller';

@Global()
@Module({
  controllers: [NotificationsController, NotificationPreferencesController, WebhooksController],
  providers: [NotificationsService, DeliveryService, WebhooksService],
  exports: [NotificationsService, DeliveryService],
})
export class NotificationsModule {}
