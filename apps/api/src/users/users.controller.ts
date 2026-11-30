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
import { UsersService } from './users.service';
import {
  AssignRolesDto,
  ListUsersQueryDto,
  SuspendUserDto,
  UpdateProfileDto,
  UpdateUserDto,
} from './dto/user.dto';

@ApiTags('users')
@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  @Permissions(PERMISSIONS.USER_READ)
  list(@CurrentUser() user: SessionUser, @Query() query: ListUsersQueryDto) {
    return this.users.list(user, query);
  }

  // Literal routes must be registered before :id.
  @Get('me')
  me(@CurrentUser() user: SessionUser) {
    return this.users.get(user, user.id);
  }

  @Patch('me')
  updateMe(@CurrentUser() user: SessionUser, @Body() dto: UpdateProfileDto) {
    return this.users.updateMe(user, dto);
  }

  @Get(':id')
  @Permissions(PERMISSIONS.USER_READ)
  get(@CurrentUser() user: SessionUser, @Param('id') id: string) {
    return this.users.get(user, id);
  }

  @Patch(':id')
  @Permissions(PERMISSIONS.USER_UPDATE)
  update(
    @CurrentUser() user: SessionUser,
    @Param('id') id: string,
    @Body() dto: UpdateUserDto,
  ) {
    return this.users.update(user, id, dto);
  }

  @Post(':id/suspend')
  @Permissions(PERMISSIONS.USER_UPDATE)
  suspend(
    @CurrentUser() user: SessionUser,
    @Param('id') id: string,
    @Body() dto: SuspendUserDto,
  ) {
    return this.users.suspend(user, id, dto);
  }

  @Post(':id/activate')
  @Permissions(PERMISSIONS.USER_UPDATE)
  activate(@CurrentUser() user: SessionUser, @Param('id') id: string) {
    return this.users.activate(user, id);
  }

  @Put(':id/roles')
  @Permissions(PERMISSIONS.ROLE_ASSIGN)
  replaceRoles(
    @CurrentUser() user: SessionUser,
    @Param('id') id: string,
    @Body() dto: AssignRolesDto,
  ) {
    return this.users.replaceRoles(user, id, dto);
  }

  @Delete(':id/roles/:roleId')
  @HttpCode(200)
  @Permissions(PERMISSIONS.ROLE_ASSIGN)
  removeRole(
    @CurrentUser() user: SessionUser,
    @Param('id') id: string,
    @Param('roleId') roleId: string,
  ) {
    return this.users.removeRole(user, id, roleId);
  }
}
