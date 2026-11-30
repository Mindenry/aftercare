import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayNotEmpty,
  IsArray,
  IsBooleanString,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

const TIME = /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export class SlaListQueryDto {
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) pageSize?: number;
  @ApiPropertyOptional() @IsOptional() @IsString() sort?: string;
  @ApiPropertyOptional() @IsOptional() @IsIn(['asc', 'desc']) order?: 'asc' | 'desc';
  @ApiPropertyOptional() @IsOptional() @IsString() search?: string;
}

export class CalendarDto {
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(120) name!: string;
  @ApiProperty() @IsString() @MaxLength(64) timezone!: string;
  @ApiProperty({ type: [Number] }) @IsArray() @ArrayNotEmpty() @IsInt({ each: true }) @Min(0, { each: true }) @Max(6, { each: true }) workdays!: number[];
  @ApiProperty() @IsString() @Matches(TIME) startTime!: string;
  @ApiProperty() @IsString() @Matches(TIME) endTime!: string;
  @ApiPropertyOptional() @IsOptional() @IsBooleanString() isDefault?: string;
}

export class UpdateCalendarDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(120) name?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(64) timezone?: string;
  @ApiPropertyOptional() @IsOptional() @IsArray() @IsInt({ each: true }) workdays?: number[];
  @ApiPropertyOptional() @IsOptional() @IsString() @Matches(TIME) startTime?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Matches(TIME) endTime?: string;
  @ApiPropertyOptional() @IsOptional() @IsBooleanString() isDefault?: string;
}

export class CalendarQueryDto extends SlaListQueryDto {
  @ApiPropertyOptional() @IsOptional() @IsBooleanString() isDefault?: string;
}

export class HolidayDto {
  @ApiProperty() @IsString() @Matches(DATE) holidayDate!: string;
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(120) name!: string;
}

export class PolicyDto {
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(160) name!: string;
  @ApiProperty({ enum: ['LOW', 'MEDIUM', 'HIGH', 'URGENT'] }) @IsIn(['LOW', 'MEDIUM', 'HIGH', 'URGENT']) priority!: string;
  @ApiProperty() @Type(() => Number) @IsInt() @Min(1) responseMinutes!: number;
  @ApiProperty() @Type(() => Number) @IsInt() @Min(1) resolutionMinutes!: number;
  @ApiProperty() @IsUUID() calendarId!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(40) appliesToCategory?: string;
  @ApiPropertyOptional() @IsOptional() @IsBooleanString() isActive?: string;
}

export class UpdatePolicyDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(160) name?: string;
  @ApiPropertyOptional() @IsOptional() @IsIn(['LOW', 'MEDIUM', 'HIGH', 'URGENT']) priority?: string;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(1) responseMinutes?: number;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(1) resolutionMinutes?: number;
  @ApiPropertyOptional() @IsOptional() @IsUUID() calendarId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(40) appliesToCategory?: string;
  @ApiPropertyOptional() @IsOptional() @IsBooleanString() isActive?: string;
}

export class PolicyQueryDto extends SlaListQueryDto {
  @ApiPropertyOptional() @IsOptional() @IsBooleanString() isActive?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() priority?: string;
}

export class EscalationDto {
  @ApiProperty() @Type(() => Number) @IsInt() @Min(1) level!: number;
  @ApiProperty() @Type(() => Number) @IsInt() @Min(1) triggerAfterMinutes!: number;
  @ApiProperty() @IsString() @MaxLength(40) notifyRole!: string;
  @ApiProperty() @IsString() @MaxLength(40) action!: string;
}

export class UpdateEscalationDto {
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(1) triggerAfterMinutes?: number;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(40) notifyRole?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(40) action?: string;
}

export class InstanceQueryDto extends SlaListQueryDto {
  @ApiPropertyOptional() @IsOptional() @IsString() status?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() policyId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() caseId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() dueBefore?: string;
  @ApiPropertyOptional() @IsOptional() @IsBooleanString() breached?: string;
}

export class PauseInstanceDto {
  @ApiProperty() @IsString() @MinLength(3) @MaxLength(255) reason!: string;
}

export class RecalculateInstanceDto {
  @ApiProperty() @IsString() @MinLength(3) @MaxLength(255) reason!: string;
}
