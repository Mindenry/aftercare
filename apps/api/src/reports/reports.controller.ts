import { Body, Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { PERMISSIONS, type SessionUser } from '@aftercare/shared';
import { Permissions } from '../common/decorators/permissions.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { ReportsService } from './reports.service';
import {
  CasesReportDto,
  ExportReportDto,
  InventoryReportDto,
  ReportRangeDto,
  SlaReportDto,
  TechniciansReportDto,
  WarrantyReportDto,
  WorkOrdersReportDto,
} from './dto/reports.dto';

@ApiTags('reports')
@Controller('reports')
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Get('overview')
  @Permissions(PERMISSIONS.REPORT_READ)
  overview(@CurrentUser() user: SessionUser, @Query() query: ReportRangeDto) {
    return this.reports.overview(user, query);
  }

  @Get('cases')
  @Permissions(PERMISSIONS.REPORT_READ)
  cases(@CurrentUser() user: SessionUser, @Query() query: CasesReportDto) {
    return this.reports.cases(user, query);
  }

  @Get('work-orders')
  @Permissions(PERMISSIONS.REPORT_READ)
  workOrders(@CurrentUser() user: SessionUser, @Query() query: WorkOrdersReportDto) {
    return this.reports.workOrders(user, query);
  }

  @Get('sla')
  @Permissions(PERMISSIONS.REPORT_READ)
  sla(@CurrentUser() user: SessionUser, @Query() query: SlaReportDto) {
    return this.reports.sla(user, query);
  }

  @Get('warranty')
  @Permissions(PERMISSIONS.REPORT_READ)
  warranty(@CurrentUser() user: SessionUser, @Query() query: WarrantyReportDto) {
    return this.reports.warranty(user, query);
  }

  @Get('inventory')
  @Permissions(PERMISSIONS.REPORT_READ)
  inventory(@CurrentUser() user: SessionUser, @Query() query: InventoryReportDto) {
    return this.reports.inventory(user, query);
  }

  @Get('technicians')
  @Permissions(PERMISSIONS.REPORT_READ)
  technicians(@CurrentUser() user: SessionUser, @Query() query: TechniciansReportDto) {
    return this.reports.techniciansReport(user, query);
  }

  @Get('customers')
  @Permissions(PERMISSIONS.REPORT_READ)
  customers(@CurrentUser() user: SessionUser, @Query() query: ReportRangeDto) {
    return this.reports.customers(user, query);
  }

  @Post('export')
  @HttpCode(202)
  @Permissions(PERMISSIONS.REPORT_READ)
  createExport(@CurrentUser() user: SessionUser, @Body() dto: ExportReportDto) {
    return this.reports.createExport(user, dto);
  }

  @Get('exports/:jobId')
  @Permissions(PERMISSIONS.REPORT_READ)
  getExport(@CurrentUser() user: SessionUser, @Param('jobId') jobId: string) {
    return this.reports.getExport(user, jobId);
  }
}
