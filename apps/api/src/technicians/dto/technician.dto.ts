import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayNotEmpty,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { TECHNICIAN_STATUSES } from '@aftercare/shared';

export class ListTechniciansQueryDto {
  @IsOptional() @IsString() status?: string;
  @IsOptional() @IsString() skillId?: string;
  @IsOptional() @IsString() territoryId?: string;
  @IsOptional() @IsString() availableAt?: string;
  @IsOptional() @IsString() search?: string;
  @IsOptional() @Type(() => Number) page?: number;
  @IsOptional() @Type(() => Number) pageSize?: number;
  @IsOptional() @IsString() sort?: string;
  @IsOptional() @IsIn(['asc', 'desc']) order?: 'asc' | 'desc';
}

export class CreateTechnicianDto {
  @ApiProperty() @IsUUID() userId!: string;
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(40) employeeCode!: string;
  @ApiProperty({ enum: ['JUNIOR', 'TECHNICIAN', 'SENIOR', 'LEAD'] })
  @IsIn(['JUNIOR', 'TECHNICIAN', 'SENIOR', 'LEAD']) level!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(40) phone?: string;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsNumber() @Min(0) hourlyCost?: number;
  @ApiPropertyOptional({ type: [String] }) @IsOptional() @IsArray() @IsUUID(undefined, { each: true }) skillIds?: string[];
}

export class UpdateTechnicianDto {
  @IsOptional() @IsIn(TECHNICIAN_STATUSES) status?: string;
  @IsOptional() @IsString() @MaxLength(40) phone?: string;
  @IsOptional() @IsIn(['JUNIOR', 'TECHNICIAN', 'SENIOR', 'LEAD']) level?: string;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) hourlyCost?: number;
  @IsOptional() @Type(() => Number) @IsNumber() currentLat?: number;
  @IsOptional() @Type(() => Number) @IsNumber() currentLng?: number;
}

export class UpdateMeDto {
  @IsOptional() @IsString() @MaxLength(40) phone?: string;
  @IsOptional() @Type(() => Number) @IsNumber() currentLat?: number;
  @IsOptional() @Type(() => Number) @IsNumber() currentLng?: number;
}

export class SkillDto {
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(120) name!: string;
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(40) code!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(60) category?: string;
}

export class UpdateSkillDto {
  @IsOptional() @IsString() @MinLength(1) @MaxLength(120) name?: string;
  @IsOptional() @IsString() @MinLength(1) @MaxLength(40) code?: string;
  @IsOptional() @IsString() @MaxLength(60) category?: string;
}

class SkillAssignmentDto {
  @IsUUID() skillId!: string;
  @Type(() => Number) @IsInt() @Min(1) @Max(5) level!: number;
  @IsOptional() @IsString() certifiedAt?: string;
}

export class SetSkillsDto {
  @ApiProperty({ type: [Object] })
  @IsArray() @ArrayNotEmpty() @Type(() => SkillAssignmentDto) skills!: SkillAssignmentDto[];
}

export class AvailabilityDayDto {
  @Type(() => Number) @IsInt() @Min(0) @Max(6) weekday!: number;
  @IsString() startTime!: string;
  @IsString() endTime!: string;
  @IsBoolean() isAvailable!: boolean;
}

export class SetAvailabilityDto {
  @IsArray() @ArrayNotEmpty() @Type(() => AvailabilityDayDto) days!: AvailabilityDayDto[];
}

export class TimeOffDto {
  @ApiProperty() @IsString() startAt!: string;
  @ApiProperty() @IsString() endAt!: string;
  @IsOptional() @IsString() @MaxLength(255) reason?: string;
  @IsOptional() @IsIn(['PENDING', 'APPROVED', 'REJECTED']) status?: string;
}

export class UpdateTimeOffDto {
  @IsIn(['PENDING', 'APPROVED', 'REJECTED']) status!: string;
}

export class CertificationDto {
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(160) name!: string;
  @IsOptional() @IsString() @MaxLength(160) issuer?: string;
  @ApiProperty() @IsString() issuedAt!: string;
  @IsOptional() @IsString() expiresAt?: string;
  @IsOptional() @IsUUID() fileId?: string;
}

export class TerritoryDto {
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(120) name!: string;
  @IsOptional() @IsString() @MaxLength(120) region?: string;
  @Type(() => Number) @IsNumber() centerLat!: number;
  @Type(() => Number) @IsNumber() centerLng!: number;
  @Type(() => Number) @IsNumber() @Min(1) @Max(500) radiusKm!: number;
}

export class UpdateTerritoryDto {
  @IsOptional() @IsString() @MinLength(1) @MaxLength(120) name?: string;
  @IsOptional() @IsString() @MaxLength(120) region?: string;
  @IsOptional() @Type(() => Number) @IsNumber() centerLat?: number;
  @IsOptional() @Type(() => Number) @IsNumber() centerLng?: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(1) @Max(500) radiusKm?: number;
}

export class SetTerritoriesDto {
  @IsArray() @IsUUID(undefined, { each: true }) territoryIds!: string[];
}

export class AssignmentDto {
  @ApiProperty() @IsUUID() technicianId!: string;
  @ApiProperty({ enum: ['MANUAL', 'AUTO'] }) @IsIn(['MANUAL', 'AUTO']) method!: string;
  @IsOptional() @IsString() @MaxLength(500) note?: string;
}
