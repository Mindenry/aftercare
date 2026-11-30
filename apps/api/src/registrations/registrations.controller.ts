import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { PERMISSIONS, type SessionUser } from '@aftercare/shared';
import { Permissions } from '../common/decorators/permissions.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RegistrationsService } from './registrations.service';
import {
  ApproveRegistrationDto,
  CreateRegistrationDto,
  ListRegistrationsQueryDto,
  RejectRegistrationDto,
  TransferRegistrationDto,
  UpdateRegistrationDto,
} from './dto/registration.dto';

@ApiTags('registrations')
@Controller('registrations')
export class RegistrationsController {
  constructor(private readonly registrations: RegistrationsService) {}

  @Get()
  @Permissions(PERMISSIONS.REGISTRATION_READ)
  list(@CurrentUser() user: SessionUser, @Query() query: ListRegistrationsQueryDto) {
    return this.registrations.list(user, query);
  }

  @Post()
  @Permissions(PERMISSIONS.REGISTRATION_WRITE)
  create(@CurrentUser() user: SessionUser, @Body() dto: CreateRegistrationDto) {
    return this.registrations.create(user, dto);
  }

  @Get(':id/warranty')
  @Permissions(PERMISSIONS.WARRANTY_READ)
  warranty(@CurrentUser() user: SessionUser, @Param('id') id: string) {
    return this.registrations.warranty(user, id);
  }

  @Get(':id')
  @Permissions(PERMISSIONS.REGISTRATION_READ)
  get(@CurrentUser() user: SessionUser, @Param('id') id: string, @Query('include') include?: string) {
    return this.registrations.get(user, id, include);
  }

  @Patch(':id')
  @Permissions(PERMISSIONS.REGISTRATION_WRITE)
  update(@CurrentUser() user: SessionUser, @Param('id') id: string, @Body() dto: UpdateRegistrationDto) {
    return this.registrations.update(user, id, dto);
  }

  @Post(':id/approve')
  @Permissions(PERMISSIONS.REGISTRATION_WRITE)
  approve(@CurrentUser() user: SessionUser, @Param('id') id: string, @Body() dto: ApproveRegistrationDto) {
    return this.registrations.approve(user, id, dto.note);
  }

  @Post(':id/reject')
  @Permissions(PERMISSIONS.REGISTRATION_WRITE)
  reject(@CurrentUser() user: SessionUser, @Param('id') id: string, @Body() dto: RejectRegistrationDto) {
    return this.registrations.reject(user, id, dto.reason);
  }

  @Post(':id/transfer')
  @Permissions(PERMISSIONS.REGISTRATION_WRITE)
  transfer(@CurrentUser() user: SessionUser, @Param('id') id: string, @Body() dto: TransferRegistrationDto) {
    return this.registrations.transfer(user, id, dto.toCustomerUserId, dto.note);
  }
}
