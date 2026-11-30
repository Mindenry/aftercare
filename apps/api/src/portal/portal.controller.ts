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
import { PortalService } from './portal.service';
import {
  PortalAttachmentsDto,
  PortalCaseDto,
  PortalCommentDto,
  PortalConfirmationDto,
  PortalDateQueryDto,
  PortalFeedbackDto,
  PortalKnowledgeQueryDto,
  PortalListQueryDto,
  PortalMarkReadDto,
  PortalRegistrationDto,
  UpdatePortalProfileDto,
} from './dto/portal.dto';

@ApiTags('portal')
@Controller('portal')
export class PortalController {
  constructor(private readonly portal: PortalService) {}

  @Get('profile')
  profile(@CurrentUser() user: SessionUser) {
    return this.portal.profile(user);
  }

  @Patch('profile')
  updateProfile(@CurrentUser() user: SessionUser, @Body() dto: UpdatePortalProfileDto) {
    return this.portal.updateProfile(user, dto);
  }

  @Get('summary')
  summary(@CurrentUser() user: SessionUser) {
    return this.portal.summary(user);
  }

  @Get('products')
  products(@CurrentUser() user: SessionUser, @Query() query: PortalListQueryDto) {
    return this.portal.products(user, query);
  }

  @Get('products/:id/documents')
  productDocuments(@CurrentUser() user: SessionUser, @Param('id') id: string) {
    return this.portal.productDocuments(user, id);
  }

  @Get('products/:id')
  product(@CurrentUser() user: SessionUser, @Param('id') id: string) {
    return this.portal.product(user, id);
  }

  @Get('registrations')
  registrations(@CurrentUser() user: SessionUser, @Query() query: PortalListQueryDto) {
    return this.portal.registrations(user, query);
  }

  @Post('registrations')
  createRegistration(@CurrentUser() user: SessionUser, @Body() dto: PortalRegistrationDto) {
    return this.portal.createRegistration(user, dto);
  }

  @Get('cases')
  listCases(@CurrentUser() user: SessionUser, @Query() query: PortalListQueryDto) {
    return this.portal.listCases(user, query);
  }

  @Post('cases')
  @Permissions(PERMISSIONS.CASE_CREATE)
  createCase(@CurrentUser() user: SessionUser, @Body() dto: PortalCaseDto) {
    return this.portal.createCase(user, dto);
  }

  @Get('cases/:id/comments')
  caseComments(
    @CurrentUser() user: SessionUser,
    @Param('id') id: string,
    @Query('page') page?: number,
    @Query('pageSize') pageSize?: number,
  ) {
    return this.portal.caseComments(user, id, page, pageSize);
  }

  @Post('cases/:id/comments')
  addCaseComment(@CurrentUser() user: SessionUser, @Param('id') id: string, @Body() dto: PortalCommentDto) {
    return this.portal.addCaseComment(user, id, dto);
  }

  @Post('cases/:id/attachments')
  addCaseAttachments(@CurrentUser() user: SessionUser, @Param('id') id: string, @Body() dto: PortalAttachmentsDto) {
    return this.portal.addCaseAttachments(user, id, dto);
  }

  @Get('cases/:id')
  getCase(@CurrentUser() user: SessionUser, @Param('id') id: string, @Query('include') include?: string) {
    return this.portal.getCase(user, id, include);
  }

  @Get('appointments')
  appointments(@CurrentUser() user: SessionUser, @Query() query: PortalDateQueryDto) {
    return this.portal.appointments(user, query);
  }

  @Get('work-orders')
  workOrders(@CurrentUser() user: SessionUser, @Query() query: PortalListQueryDto) {
    return this.portal.workOrders(user, query);
  }

  @Post('work-orders/:id/confirmation')
  confirmWorkOrder(@CurrentUser() user: SessionUser, @Param('id') id: string, @Body() dto: PortalConfirmationDto) {
    return this.portal.confirmWorkOrder(user, id, dto);
  }

  @Post('work-orders/:id/feedback')
  feedback(@CurrentUser() user: SessionUser, @Param('id') id: string, @Body() dto: PortalFeedbackDto) {
    return this.portal.feedback(user, id, dto);
  }

  @Get('work-orders/:id')
  workOrder(@CurrentUser() user: SessionUser, @Param('id') id: string, @Query('include') include?: string) {
    return this.portal.workOrder(user, id, include);
  }

  @Get('reports')
  reports(@CurrentUser() user: SessionUser, @Query() query: PortalListQueryDto) {
    return this.portal.reports(user, query);
  }

  @Get('reports/:id/pdf-url')
  reportPdfUrl(@CurrentUser() user: SessionUser, @Param('id') id: string) {
    return this.portal.reportPdfUrl(user, id);
  }

  @Get('notifications')
  notifications(@CurrentUser() user: SessionUser, @Query() query: PortalListQueryDto & { unread?: string }) {
    return this.portal.notificationsList(user, query);
  }

  @Patch('notifications/:id/read')
  markNotification(
    @CurrentUser() user: SessionUser,
    @Param('id') id: string,
    @Body() dto: PortalMarkReadDto,
  ) {
    return this.portal.markNotification(user, id, dto.read);
  }

  @Get('knowledge')
  knowledge(@CurrentUser() user: SessionUser, @Query() query: PortalKnowledgeQueryDto) {
    return this.portal.knowledge(user, query);
  }

  @Get('knowledge/:slug')
  knowledgeArticle(@CurrentUser() user: SessionUser, @Param('slug') slug: string) {
    return this.portal.knowledgeArticle(user, slug);
  }
}
