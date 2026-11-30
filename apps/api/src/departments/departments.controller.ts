import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { PERMISSIONS, type SessionUser } from '@aftercare/shared';
import { Permissions } from '../common/decorators/permissions.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { DepartmentsService } from './departments.service';
import {
  CreateDepartmentDto,
  ListDepartmentsQueryDto,
  UpdateDepartmentDto,
} from './dto/department.dto';

@ApiTags('departments')
@Controller('departments')
export class DepartmentsController {
  constructor(private readonly departments: DepartmentsService) {}

  @Get()
  @Permissions(PERMISSIONS.ORG_READ)
  list(@CurrentUser() user: SessionUser, @Query() query: ListDepartmentsQueryDto) {
    return this.departments.list(user, query);
  }

  @Post()
  @Permissions(PERMISSIONS.ORG_UPDATE)
  create(@CurrentUser() user: SessionUser, @Body() dto: CreateDepartmentDto) {
    return this.departments.create(user, dto);
  }

  @Get(':id')
  @Permissions(PERMISSIONS.ORG_READ)
  get(@CurrentUser() user: SessionUser, @Param('id') id: string) {
    return this.departments.get(user, id);
  }

  @Patch(':id')
  @Permissions(PERMISSIONS.ORG_UPDATE)
  update(
    @CurrentUser() user: SessionUser,
    @Param('id') id: string,
    @Body() dto: UpdateDepartmentDto,
  ) {
    return this.departments.update(user, id, dto);
  }

  @Delete(':id')
  @HttpCode(204)
  @Permissions(PERMISSIONS.ORG_UPDATE)
  async remove(@CurrentUser() user: SessionUser, @Param('id') id: string): Promise<void> {
    await this.departments.remove(user, id);
  }
}
