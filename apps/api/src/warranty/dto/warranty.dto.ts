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
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { CASE_CATEGORIES, WARRANTY_STARTS } from '@aftercare/shared';

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export class ListWarrantyQueryDto {
  @IsOptional() @IsString() search?: string;
  @IsOptional() @IsString() status?: string;
  @IsOptional() @IsString() policyId?: string;
  @IsOptional() @IsString() productRegistrationId?: string;
  @IsOptional() @IsString() customerUserId?: string;
  @IsOptional() @IsString() expiringBefore?: string;
  @IsOptional() @Type(() => Number) page?: number;
  @IsOptional() @Type(() => Number) pageSize?: number;
  @IsOptional() @IsString() sort?: string;
  @IsOptional() @IsIn(['asc', 'desc']) order?: 'asc' | 'desc';
}

export class CreatePolicyDto {
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(160) name!: string;
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(40) code!: string;
  @ApiProperty() @Type(() => Number) @IsInt() @Min(1) durationMonths!: number;
  @ApiPropertyOptional({ enum: WARRANTY_STARTS })
  @IsOptional() @IsIn(WARRANTY_STARTS) startFrom?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() terms?: string;
  @ApiPropertyOptional() @IsOptional() @IsArray() exclusions?: unknown[];
  @ApiPropertyOptional() @IsOptional() @IsBoolean() coversParts?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() coversLabor?: boolean;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(0) maxClaims?: number;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
}

export class UpdatePolicyDto {
  @IsOptional() @IsString() @MinLength(2) @MaxLength(160) name?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) durationMonths?: number;
  @IsOptional() @IsIn(WARRANTY_STARTS) startFrom?: string;
  @IsOptional() @IsString() terms?: string;
  @IsOptional() @IsArray() exclusions?: unknown[];
  @IsOptional() @IsBoolean() coversParts?: boolean;
  @IsOptional() @IsBoolean() coversLabor?: boolean;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) maxClaims?: number;
  @IsOptional() @IsBoolean() isActive?: boolean;
}

export class CreateWarrantyRegistrationDto {
  @ApiProperty() @IsUUID() productRegistrationId!: string;
  @ApiProperty() @IsUUID() policyId!: string;
  @ApiProperty({ enum: ['MANUAL', 'EXTENDED'] })
  @IsIn(['MANUAL', 'EXTENDED']) source!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Matches(DATE) startDate?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Matches(DATE) endDate?: string;
}

export class UpdateWarrantyRegistrationDto {
  @ApiProperty() @IsString() @Matches(DATE) endDate!: string;
}

export class VoidWarrantyDto {
  @ApiProperty() @IsString() @MinLength(3) @MaxLength(255) reason!: string;
}

export class CreateContractDto {
  @IsUUID() customerUserId!: string;
  @IsUUID() productId!: string;
  @IsOptional() @IsUUID() policyId?: string;
  @IsOptional() @IsString() @MaxLength(60) contractNumber?: string;
  @IsString() @Matches(DATE) startDate!: string;
  @IsString() @Matches(DATE) endDate!: string;
  @IsNumber() @Min(0) price!: number;
  @IsOptional() @IsString() @MaxLength(3) currency?: string;
  @IsOptional() @IsString() terms?: string;
}

export class EligibilityDto {
  @ApiProperty() @IsUUID() productRegistrationId!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Matches(DATE) claimDate?: string;
  @ApiProperty({ enum: CASE_CATEGORIES })
  @IsIn(CASE_CATEGORIES) category!: string;
  @ApiPropertyOptional() @IsOptional() @IsArray() @IsUUID(undefined, { each: true }) partIds?: string[];
  @ApiPropertyOptional() @IsOptional() @IsBoolean() laborRequested?: boolean;
}

export class CreateClaimDto {
  @ApiProperty() @IsUUID() caseId!: string;
  @ApiProperty() @IsUUID() productRegistrationId!: string;
  @ApiProperty({ enum: CASE_CATEGORIES }) @IsIn(CASE_CATEGORIES) category!: string;
  @ApiPropertyOptional() @IsOptional() @IsArray() @IsUUID(undefined, { each: true }) partIds?: string[];
  @ApiPropertyOptional() @IsOptional() @IsBoolean() laborRequested?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(2000) notes?: string;
}

export class DecideClaimDto {
  @ApiProperty({ enum: ['APPROVED', 'REJECTED', 'PARTIAL'] })
  @IsIn(['APPROVED', 'REJECTED', 'PARTIAL'])
  outcome!: 'APPROVED' | 'REJECTED' | 'PARTIAL';

  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsNumber() @Min(0) amountApproved?: number;
  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayNotEmpty()
  @IsString({ each: true })
  reasonCodes!: string[];

  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(2000) notes?: string;
}

export class ClaimQueryDto {
  @IsOptional() @IsString() status?: string;
  @IsOptional() @IsString() caseId?: string;
  @IsOptional() @IsString() productId?: string;
  @IsOptional() @IsString() customerUserId?: string;
  @IsOptional() @IsString() from?: string;
  @IsOptional() @IsString() to?: string;
  @IsOptional() @Type(() => Number) page?: number;
  @IsOptional() @Type(() => Number) pageSize?: number;
}

export class ClaimIdParamDto {
  @IsUUID() id!: string;
}

export class RangeQueryDto {
  @IsOptional() @IsString() from?: string;
  @IsOptional() @IsString() to?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(366) days?: number;
}
