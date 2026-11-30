import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { PERMISSIONS, type SessionUser } from '@aftercare/shared';
import { Permissions } from '../common/decorators/permissions.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RolesService } from './roles.service';
import {
  CreateRoleDto,
  ListRolesQueryDto,
  SetRolePermissionsDto,
  UpdateRoleDto,
} from './dto/role.dto';

@ApiTags('roles')
@Controller('roles')
export class RolesController {
  constructor(private readonly roles: RolesService) {}

  @Get()
  @Permissions(PERMISSIONS.ROLE_READ)
  list(@CurrentUser() user: SessionUser, @Query() query: ListRolesQueryDto) {
    return this.roles.list(user, query);
  }

  @Post()
  @Permissions(PERMISSIONS.ROLE_ASSIGN)
  create(@CurrentUser() user: SessionUser, @Body() dto: CreateRoleDto) {
    return this.roles.create(user, dto);
  }

  @Get(':id')
  @Permissions(PERMISSIONS.ROLE_READ)
  get(@CurrentUser() user: SessionUser, @Param('id') id: string) {
    return this.roles.get(user, id);
  }

  @Patch(':id')
  @Permissions(PERMISSIONS.ROLE_ASSIGN)
  update(
    @CurrentUser() user: SessionUser,
    @Param('id') id: string,
    @Body() dto: UpdateRoleDto,
  ) {
    return this.roles.update(user, id, dto);
  }

  @Delete(':id')
  @HttpCode(204)
  @Permissions(PERMISSIONS.ROLE_ASSIGN)
  async remove(@CurrentUser() user: SessionUser, @Param('id') id: string): Promise<void> {
    await this.roles.remove(user, id);
  }

  @Put(':id/permissions')
  @Permissions(PERMISSIONS.ROLE_ASSIGN)
  setPermissions(
    @CurrentUser() user: SessionUser,
    @Param('id') id: string,
    @Body() dto: SetRolePermissionsDto,
  ) {
    return this.roles.setPermissions(user, id, dto);
  }
}

@ApiTags('roles')
@Controller('permissions')
export class PermissionsController {
  constructor(private readonly roles: RolesService) {}

  @Get()
  @Permissions(PERMISSIONS.ROLE_READ)
  list(@CurrentUser() user: SessionUser) {
    return this.roles.listPermissions(user);
  }
}
