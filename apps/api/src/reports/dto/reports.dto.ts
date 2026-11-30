import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, Matches } from 'class-validator';

export const REPORT_TYPES = [
  'cases',
  'work-orders',
  'sla',
  'warranty',
  'inventory',
  'technicians',
  'customers',
  'audit',
] as const;

export class ReportRangeDto {
  @ApiPropertyOptional() @IsOptional() @IsString() from?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() to?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() timezone?: string;
}

export class CasesReportDto extends ReportRangeDto {
  @ApiPropertyOptional({ enum: ['status', 'category', 'priority', 'source'] })
  @IsOptional()
  @IsIn(['status', 'category', 'priority', 'source'])
  groupBy?: string;
}

export class WorkOrdersReportDto extends ReportRangeDto {
  @ApiPropertyOptional({ enum: ['status', 'type', 'technician'] })
  @IsOptional()
  @IsIn(['status', 'type', 'technician'])
  groupBy?: string;
}

export class SlaReportDto extends ReportRangeDto {
  @ApiPropertyOptional() @IsOptional() @IsString() policyId?: string;
}

export class WarrantyReportDto extends ReportRangeDto {
  @ApiPropertyOptional() @IsOptional() @IsString() policyId?: string;
}

export class InventoryReportDto {
  @ApiPropertyOptional() @IsOptional() @IsString() warehouseId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() from?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() to?: string;
}

export class TechniciansReportDto extends ReportRangeDto {
  @ApiPropertyOptional() @IsOptional() @IsString() technicianId?: string;
}

export class ExportReportDto {
  @ApiProperty({ enum: REPORT_TYPES }) @IsIn(REPORT_TYPES) type!: string;
  @ApiProperty({ enum: ['csv', 'xlsx'] }) @IsIn(['csv', 'xlsx']) format!: string;
  @ApiPropertyOptional() @IsOptional() filters?: Record<string, string>;
}

export class AuditExportDto {
  @ApiProperty() @IsString() @Matches(/^\d{4}-\d{2}-\d{2}/) from!: string;
  @ApiProperty() @IsString() @Matches(/^\d{4}-\d{2}-\d{2}/) to!: string;
  @ApiPropertyOptional() @IsOptional() filters?: Record<string, string>;
}
