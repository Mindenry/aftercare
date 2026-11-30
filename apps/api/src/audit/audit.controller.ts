import { Body, Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { PERMISSIONS, type SessionUser } from '@aftercare/shared';
import { Permissions } from '../common/decorators/permissions.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { AuditAdminService, type AuditQuery } from './audit-admin.service';
import { AuditExportDto } from '../reports/dto/reports.dto';

@ApiTags('audit')
@Controller('audit-logs')
export class AuditController {
  constructor(private readonly audit: AuditAdminService) {}

  @Get()
  @Permissions(PERMISSIONS.AUDIT_READ)
  list(@CurrentUser() user: SessionUser, @Query() query: AuditQuery) {
    return this.audit.list(user, query);
  }

  @Post('export')
  @HttpCode(202)
  @Permissions(PERMISSIONS.AUDIT_READ)
  export(@CurrentUser() user: SessionUser, @Body() dto: AuditExportDto) {
    return this.audit.export(user, dto.from, dto.to, dto.filters);
  }

  @Get('exports/:jobId')
  @Permissions(PERMISSIONS.AUDIT_READ)
  getExport(@CurrentUser() user: SessionUser, @Param('jobId') jobId: string) {
    return this.audit.getExport(user, jobId);
  }

  @Get(':id')
  @Permissions(PERMISSIONS.AUDIT_READ)
  get(@CurrentUser() user: SessionUser, @Param('id') id: string) {
    return this.audit.get(user, id);
  }
}
