import { Body, Controller, Get, Patch } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { PERMISSIONS, type SessionUser } from '@aftercare/shared';
import { Permissions } from '../common/decorators/permissions.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { OrganizationsService } from './organizations.service';
import { UpdateOrganizationDto } from './dto/organization.dto';

@ApiTags('organizations')
@Controller('organizations')
export class OrganizationsController {
  constructor(private readonly organizations: OrganizationsService) {}

  @Get('current')
  @Permissions(PERMISSIONS.ORG_READ)
  current(@CurrentUser() user: SessionUser) {
    return this.organizations.current(user, true);
  }

  @Patch('current')
  @Permissions(PERMISSIONS.ORG_UPDATE)
  update(@CurrentUser() user: SessionUser, @Body() dto: UpdateOrganizationDto) {
    return this.organizations.update(user, dto);
  }
}
