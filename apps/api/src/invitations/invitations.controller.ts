import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { PERMISSIONS, type SessionUser } from '@aftercare/shared';
import { Permissions } from '../common/decorators/permissions.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { InvitationsService } from './invitations.service';
import { CreateInvitationDto, ListInvitationsQueryDto } from './dto/invitation.dto';

@ApiTags('invitations')
@Controller('invitations')
export class InvitationsController {
  constructor(private readonly invitations: InvitationsService) {}

  @Get()
  @Permissions(PERMISSIONS.USER_READ)
  list(@CurrentUser() user: SessionUser, @Query() query: ListInvitationsQueryDto) {
    return this.invitations.list(user, query);
  }

  @Post()
  @Permissions(PERMISSIONS.USER_INVITE, PERMISSIONS.ROLE_ASSIGN)
  create(@CurrentUser() user: SessionUser, @Body() dto: CreateInvitationDto) {
    return this.invitations.create(user, dto);
  }

  @Post(':id/resend')
  @Permissions(PERMISSIONS.USER_INVITE)
  resend(@CurrentUser() user: SessionUser, @Param('id') id: string) {
    return this.invitations.resend(user, id);
  }

  @Delete(':id')
  @HttpCode(204)
  @Permissions(PERMISSIONS.USER_INVITE)
  async remove(@CurrentUser() user: SessionUser, @Param('id') id: string): Promise<void> {
    await this.invitations.remove(user, id);
  }
}
