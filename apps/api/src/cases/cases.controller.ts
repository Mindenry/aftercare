import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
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
import { CasesService } from './cases.service';
import {
  AssignCaseDto,
  AttachFilesDto,
  CommentDto,
  CreateCaseDto,
  ListCasesQueryDto,
  TransitionCaseDto,
  UpdateCaseDto,
} from './dto/case.dto';

@ApiTags('cases')
@Controller('cases')
export class CasesController {
  constructor(private readonly cases: CasesService) {}

  @Get()
  @Permissions(PERMISSIONS.CASE_READ)
  list(@CurrentUser() user: SessionUser, @Query() query: ListCasesQueryDto) {
    return this.cases.list(user, query);
  }

  @Post()
  @Permissions(PERMISSIONS.CASE_CREATE)
  create(@CurrentUser() user: SessionUser, @Body() dto: CreateCaseDto) {
    return this.cases.create(user, dto);
  }

  @Get(':id/timeline')
  @Permissions(PERMISSIONS.CASE_READ)
  timeline(@CurrentUser() user: SessionUser, @Param('id') id: string) {
    return this.cases.timeline(user, id);
  }

  @Get(':id/history')
  @Permissions(PERMISSIONS.CASE_READ)
  history(
    @CurrentUser() user: SessionUser,
    @Param('id') id: string,
    @Query('page') page?: number,
    @Query('pageSize') pageSize?: number,
  ) {
    return this.cases.history(user, id, page, pageSize);
  }

  @Get(':id/comments')
  @Permissions(PERMISSIONS.CASE_READ)
  comments(
    @CurrentUser() user: SessionUser,
    @Param('id') id: string,
    @Query('visibility') visibility?: string,
    @Query('page') page?: number,
    @Query('pageSize') pageSize?: number,
  ) {
    return this.cases.comments(user, id, visibility, page, pageSize);
  }

  @Post(':id/comments')
  @Permissions(PERMISSIONS.CASE_WRITE)
  addComment(@CurrentUser() user: SessionUser, @Param('id') id: string, @Body() dto: CommentDto) {
    return this.cases.addComment(user, id, dto);
  }

  @Get(':id/attachments')
  @Permissions(PERMISSIONS.CASE_READ)
  attachments(@CurrentUser() user: SessionUser, @Param('id') id: string) {
    return this.cases.attachments(user, id);
  }

  @Post(':id/attachments')
  @Permissions(PERMISSIONS.CASE_WRITE)
  addAttachments(@CurrentUser() user: SessionUser, @Param('id') id: string, @Body() dto: AttachFilesDto) {
    return this.cases.addAttachments(user, id, dto.fileIds);
  }

  @Delete(':id/attachments/:attachmentId')
  @HttpCode(204)
  @Permissions(PERMISSIONS.CASE_WRITE)
  async removeAttachment(
    @CurrentUser() user: SessionUser,
    @Param('id') id: string,
    @Param('attachmentId') attachmentId: string,
  ) {
    await this.cases.removeAttachment(user, id, attachmentId);
  }

  @Get(':id/sla')
  @Permissions(PERMISSIONS.SLA_READ)
  sla(@CurrentUser() user: SessionUser, @Param('id') id: string) {
    return this.cases.sla(user, id);
  }

  @Post(':id/transition')
  @Permissions(PERMISSIONS.CASE_WRITE)
  transition(
    @CurrentUser() user: SessionUser,
    @Param('id') id: string,
    @Body() dto: TransitionCaseDto,
    @Headers('if-match') ifMatch?: string,
  ) {
    return this.cases.transition(user, id, dto, ifMatch);
  }

  @Post(':id/assign')
  @Permissions(PERMISSIONS.CASE_ASSIGN)
  assign(
    @CurrentUser() user: SessionUser,
    @Param('id') id: string,
    @Body() dto: AssignCaseDto,
    @Headers('if-match') ifMatch?: string,
  ) {
    return this.cases.assign(user, id, dto, ifMatch);
  }

  @Patch(':id')
  @Permissions(PERMISSIONS.CASE_WRITE)
  update(
    @CurrentUser() user: SessionUser,
    @Param('id') id: string,
    @Body() dto: UpdateCaseDto,
    @Headers('if-match') ifMatch?: string,
  ) {
    return this.cases.update(user, id, dto, ifMatch);
  }

  @Get(':id')
  @Permissions(PERMISSIONS.CASE_READ)
  get(@CurrentUser() user: SessionUser, @Param('id') id: string, @Query('include') include?: string) {
    return this.cases.get(user, id, include);
  }
}
