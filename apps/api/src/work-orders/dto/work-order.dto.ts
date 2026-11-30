import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { PRIORITIES, WORK_ORDER_STATUSES } from '@aftercare/shared';

const TYPES = ['REPAIR', 'INSTALL', 'MAINTENANCE', 'INSPECTION'] as const;

export class CreateWorkOrderDto {
  @ApiPropertyOptional() @IsOptional() @IsUUID() caseId?: string;
  @ApiProperty() @IsString() @MinLength(3) @MaxLength(200) title!: string;
  @ApiProperty({ enum: TYPES }) @IsIn(TYPES) type!: string;
  @ApiProperty({ enum: PRIORITIES }) @IsIn(PRIORITIES) priority!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(5000) description?: string;
  @ApiProperty() @IsString() @MinLength(3) @MaxLength(255) serviceAddress!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(120) serviceCity?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(20) servicePostalCode?: string;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsNumber() serviceLat?: number;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsNumber() serviceLng?: number;
  @ApiPropertyOptional() @IsOptional() @IsString() scheduledStart?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() scheduledEnd?: string;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(1) estimatedMinutes?: number;
  @ApiPropertyOptional({ type: [String] })
  @IsOptional() @IsString({ each: true }) taskTitles?: string[];
}

export class UpdateWorkOrderDto {
  @IsOptional() @IsString() @MinLength(3) @MaxLength(200) title?: string;
  @IsOptional() @IsString() @MaxLength(5000) description?: string;
  @IsOptional() @IsIn(PRIORITIES) priority?: string;
  @IsOptional() @IsString() @MaxLength(255) serviceAddress?: string;
  @IsOptional() @IsString() @MaxLength(120) serviceCity?: string;
  @IsOptional() @IsString() @MaxLength(20) servicePostalCode?: string;
  @IsOptional() @Type(() => Number) @IsNumber() serviceLat?: number;
  @IsOptional() @Type(() => Number) @IsNumber() serviceLng?: number;
  @IsOptional() @IsString() scheduledStart?: string;
  @IsOptional() @IsString() scheduledEnd?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) estimatedMinutes?: number;
}

export class TransitionWorkOrderDto {
  @ApiProperty({ enum: WORK_ORDER_STATUSES }) @IsIn(WORK_ORDER_STATUSES) to!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(255) reason?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(2000) note?: string;
}

export class InspectionDto {
  @ApiProperty({ enum: ['PASS', 'FAIL'] }) @IsIn(['PASS', 'FAIL']) result!: 'PASS' | 'FAIL';
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(2000) notes?: string;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() version?: number;
}

export class TaskDto {
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(200) title!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(2000) description?: string;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(0) sortOrder?: number;
}

export class UpdateTaskDto {
  @IsOptional() @IsString() @MinLength(1) @MaxLength(200) title?: string;
  @IsOptional() @IsString() @MaxLength(2000) description?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) sortOrder?: number;
}

export class CompleteTaskDto {
  @ApiProperty() @IsBoolean() isDone!: boolean;
}

export class DiagnosisDto {
  @ApiProperty() @IsString() @MaxLength(5000) symptoms!: string;
  @ApiProperty() @IsString() @MaxLength(5000) findings!: string;
  @ApiProperty() @IsString() @MaxLength(5000) diagnosis!: string;
  @ApiProperty() @IsString() @MaxLength(5000) recommendedAction!: string;
}

export class ResultDto {
  @ApiProperty() @IsString() @MaxLength(5000) workPerformed!: string;
  @ApiProperty() @IsString() @MaxLength(5000) rootCause!: string;
  @ApiProperty() @IsString() @MaxLength(5000) resolution!: string;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(0) laborMinutes?: number;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsNumber() @Min(0) partsCost?: number;
}

export class AddPartDto {
  @ApiProperty() @IsUUID() partId!: string;
  @ApiProperty() @Type(() => Number) @IsInt() @Min(1) quantity!: number;
  @ApiProperty() @IsUUID() warehouseId!: string;
}

export class ConsumePartDto {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) quantity?: number;
  @IsOptional() @IsString() @MaxLength(255) note?: string;
}

export class ReturnPartDto {
  @ApiProperty() @Type(() => Number) @IsInt() @Min(1) quantity!: number;
  @IsOptional() @IsString() @MaxLength(255) note?: string;
}

export class ReportDto {
  @ApiProperty() @IsString() @MaxLength(5000) summary!: string;
  @ApiProperty() @IsString() @MaxLength(10000) workSummary!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(5000) recommendations?: string;
}

export class UpdateReportDto {
  @IsOptional() @IsString() @MaxLength(5000) summary?: string;
  @IsOptional() @IsString() @MaxLength(10000) workSummary?: string;
  @IsOptional() @IsString() @MaxLength(5000) recommendations?: string;
}

export class PublishReportDto {
  @IsOptional() @IsUUID() signatureFileId?: string;
}

export class ConfirmationDto {
  @ApiProperty() @IsBoolean() accepted!: boolean;
  @IsOptional() @IsUUID() signatureFileId?: string;
  @IsOptional() @IsString() @MaxLength(1000) note?: string;
}

export class ListWorkOrdersQueryDto {
  @IsOptional() @IsString() status?: string;
  @IsOptional() @IsString() type?: string;
  @IsOptional() @IsString() priority?: string;
  @IsOptional() @IsString() technicianId?: string;
  @IsOptional() @IsString() caseId?: string;
  @IsOptional() @IsString() mine?: string;
  @IsOptional() @IsString() from?: string;
  @IsOptional() @IsString() to?: string;
  @IsOptional() @IsString() updatedSince?: string;
  @IsOptional() @IsString() search?: string;
  @IsOptional() @Type(() => Number) page?: number;
  @IsOptional() @Type(() => Number) pageSize?: number;
  @IsOptional() @IsString() sort?: string;
  @IsOptional() @IsIn(['asc', 'desc']) order?: 'asc' | 'desc';
}
