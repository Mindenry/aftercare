import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export class CreateRegistrationDto {
  @ApiProperty() @IsUUID() productId!: string;
  @ApiProperty() @IsUUID() customerUserId!: string;
  @ApiProperty() @IsString() @Matches(DATE) purchaseDate!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(160) dealerName?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) invoiceNumber?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() policyId?: string;
}

export class UpdateRegistrationDto {
  @IsOptional() @IsString() @MaxLength(160) dealerName?: string;
  @IsOptional() @IsString() @MaxLength(80) invoiceNumber?: string;
  @IsOptional() @IsString() @Matches(DATE) purchaseDate?: string;
}

export class ApproveRegistrationDto {
  @IsOptional() @IsString() @MaxLength(500) note?: string;
}

export class RejectRegistrationDto {
  @ApiProperty() @IsString() @MinLength(3) @MaxLength(500) reason!: string;
}

export class TransferRegistrationDto {
  @ApiProperty() @IsUUID() toCustomerUserId!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) note?: string;
}

export class ListRegistrationsQueryDto {
  @IsOptional() @IsString() status?: string;
  @IsOptional() @IsString() customerUserId?: string;
  @IsOptional() @IsString() productId?: string;
  @IsOptional() @IsString() warrantyStatus?: string;
  @IsOptional() @IsString() search?: string;
  @IsOptional() @Type(() => Number) page?: number;
  @IsOptional() @Type(() => Number) pageSize?: number;
  @IsOptional() @IsString() sort?: string;
  @IsOptional() @IsIn(['asc', 'desc']) order?: 'asc' | 'desc';
}
