import { Body, Controller, Get, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { IsArray, IsBoolean, IsOptional, IsString, MaxLength, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { PERMISSIONS, type SessionUser } from '@aftercare/shared';
import { Permissions } from '../common/decorators/permissions.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { NotificationsService } from './notifications.service';

class MarkReadDto {
  @IsBoolean()
  read!: boolean;
}

class PreferenceDto {
  @IsString()
  channel!: string;

  @IsString()
  type!: string;

  @IsBoolean()
  enabled!: boolean;
}

class UpdatePreferencesDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PreferenceDto)
  preferences!: PreferenceDto[];
}

class ReadAllDto {
  @IsOptional()
  @IsString()
  @MaxLength(40)
  before?: string;
}

class ListNotificationsQuery {
  @IsOptional() @IsString() unread?: string;
  @IsOptional() @IsString() type?: string;
  @IsOptional() @IsString() from?: string;
  @IsOptional() @IsString() to?: string;
  @IsOptional() @Type(() => Number) page?: number;
  @IsOptional() @Type(() => Number) pageSize?: number;
}

@ApiTags('notifications')
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get()
  @Permissions(PERMISSIONS.NOTIFICATION_READ)
  list(@CurrentUser() user: SessionUser, @Query() query: ListNotificationsQuery) {
    return this.notifications.list(user, query);
  }

  @Post('read-all')
  @Permissions(PERMISSIONS.NOTIFICATION_READ)
  readAll(@CurrentUser() user: SessionUser, @Body() dto: ReadAllDto) {
    return this.notifications.readAll(user, dto.before);
  }

  @Patch(':id/read')
  @Permissions(PERMISSIONS.NOTIFICATION_READ)
  markRead(@CurrentUser() user: SessionUser, @Param('id') id: string, @Body() dto: MarkReadDto) {
    return this.notifications.markRead(user, id, dto.read);
  }
}

@ApiTags('notifications')
@Controller('notification-preferences')
export class NotificationPreferencesController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get()
  @Permissions(PERMISSIONS.NOTIFICATION_READ)
  get(@CurrentUser() user: SessionUser) {
    return this.notifications.preferences(user);
  }

  @Put()
  @Permissions(PERMISSIONS.NOTIFICATION_READ)
  update(@CurrentUser() user: SessionUser, @Body() dto: UpdatePreferencesDto) {
    return this.notifications.updatePreferences(user, dto.preferences);
  }
}
