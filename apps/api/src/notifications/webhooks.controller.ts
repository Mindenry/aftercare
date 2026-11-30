import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { PERMISSIONS, type SessionUser } from '@aftercare/shared';
import { Permissions } from '../common/decorators/permissions.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { WebhooksService } from './webhooks.service';
import { DeliveryQueryDto, UpdateWebhookDto, WebhookDto } from './dto/webhook.dto';

@ApiTags('webhooks')
@Controller()
export class WebhooksController {
  constructor(private readonly webhooks: WebhooksService) {}

  @Get('webhooks')
  @Permissions(PERMISSIONS.ORG_UPDATE)
  list(@CurrentUser() user: SessionUser) {
    return this.webhooks.list(user);
  }

  @Post('webhooks')
  @Permissions(PERMISSIONS.ORG_UPDATE)
  create(@CurrentUser() user: SessionUser, @Body() dto: WebhookDto) {
    return this.webhooks.create(user, dto);
  }

  @Patch('webhooks/:id')
  @Permissions(PERMISSIONS.ORG_UPDATE)
  update(@CurrentUser() user: SessionUser, @Param('id') id: string, @Body() dto: UpdateWebhookDto) {
    return this.webhooks.update(user, id, dto);
  }

  @Delete('webhooks/:id')
  @HttpCode(204)
  @Permissions(PERMISSIONS.ORG_UPDATE)
  async remove(@CurrentUser() user: SessionUser, @Param('id') id: string) {
    await this.webhooks.remove(user, id);
  }

  @Post('webhooks/:id/rotate-secret')
  @Permissions(PERMISSIONS.ORG_UPDATE)
  rotate(@CurrentUser() user: SessionUser, @Param('id') id: string) {
    return this.webhooks.rotate(user, id);
  }

  @Post('webhooks/:id/test')
  @Permissions(PERMISSIONS.ORG_UPDATE)
  test(@CurrentUser() user: SessionUser, @Param('id') id: string) {
    return this.webhooks.test(user, id);
  }

  @Get('notification-deliveries')
  @Permissions(PERMISSIONS.ORG_UPDATE)
  deliveries(@CurrentUser() user: SessionUser, @Query() query: DeliveryQueryDto) {
    return this.webhooks.deliveries(user, query);
  }
}
