import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayNotEmpty,
  IsArray,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { CASE_CATEGORIES, CASE_STATUSES, PRIORITIES, SEVERITIES } from '@aftercare/shared';

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export class CreateCaseDto {
  @ApiProperty() @IsUUID() customerUserId!: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() productId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() registrationId?: string;
  @ApiProperty() @IsString() @MinLength(3) @MaxLength(200) subject!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(10000) description?: string;
  @ApiProperty({ enum: CASE_CATEGORIES }) @IsIn(CASE_CATEGORIES) category!: string;
  @ApiProperty({ enum: PRIORITIES }) @IsIn(PRIORITIES) priority!: string;
  @ApiPropertyOptional({ enum: SEVERITIES }) @IsOptional() @IsIn(SEVERITIES) severity?: string;
  @ApiPropertyOptional({ enum: ['PORTAL', 'PHONE', 'EMAIL', 'WALK_IN'] })
  @IsOptional() @IsIn(['PORTAL', 'PHONE', 'EMAIL', 'WALK_IN']) source?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() assigneeUserId?: string;
  @ApiPropertyOptional({ type: [String] })
  @IsOptional() @IsArray() @IsUUID(undefined, { each: true }) attachmentFileIds?: string[];
}

export class UpdateCaseDto {
  @IsOptional() @IsString() @MinLength(3) @MaxLength(200) subject?: string;
  @IsOptional() @IsString() @MaxLength(10000) description?: string;
  @IsOptional() @IsIn(PRIORITIES) priority?: string;
  @IsOptional() @IsIn(SEVERITIES) severity?: string;
  @IsOptional() @IsIn(CASE_CATEGORIES) category?: string;
  @IsOptional() @IsUUID() assignedTo?: string;
}

export class TransitionCaseDto {
  @ApiProperty({ enum: CASE_STATUSES }) @IsIn(CASE_STATUSES) to!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(255) reason?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(2000) note?: string;
}

export class AssignCaseDto {
  @ApiProperty() @IsUUID() assigneeUserId!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) note?: string;
}

export class CommentDto {
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(10000) body!: string;
  @ApiProperty({ enum: ['INTERNAL', 'CUSTOMER'] }) @IsIn(['INTERNAL', 'CUSTOMER']) visibility!: string;
}

export class AttachFilesDto {
  @ApiProperty({ type: [String] })
  @IsArray() @ArrayNotEmpty() @IsUUID(undefined, { each: true }) fileIds!: string[];
}

export class ListCasesQueryDto {
  @IsOptional() @IsString() status?: string;
  @IsOptional() @IsString() priority?: string;
  @IsOptional() @IsString() severity?: string;
  @IsOptional() @IsString() category?: string;
  @IsOptional() @IsString() assignedTo?: string;
  @IsOptional() @IsString() customerUserId?: string;
  @IsOptional() @IsString() productId?: string;
  @IsOptional() @IsString() slaStatus?: string;
  @IsOptional() @IsString() @Matches(DATE) from?: string;
  @IsOptional() @IsString() @Matches(DATE) to?: string;
  @IsOptional() @IsString() search?: string;
  @IsOptional() @Type(() => Number) page?: number;
  @IsOptional() @Type(() => Number) pageSize?: number;
  @IsOptional() @IsString() sort?: string;
  @IsOptional() @IsIn(['asc', 'desc']) order?: 'asc' | 'desc';
}
