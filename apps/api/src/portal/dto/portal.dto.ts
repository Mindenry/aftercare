import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayNotEmpty,
  IsArray,
  IsBoolean,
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
import { CASE_CATEGORIES, PRIORITIES } from '@aftercare/shared';

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export class PortalListQueryDto {
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) pageSize?: number;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(120) search?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() status?: string;
}

export class UpdatePortalProfileDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) firstName?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) lastName?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(40) phone?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(64) timezone?: string;
}

export class PortalRegistrationDto {
  @ApiProperty() @IsUUID() productId!: string;
  @ApiProperty() @IsString() @Matches(DATE) purchaseDate!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(160) dealerName?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) invoiceNumber?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() invoiceFileId?: string;
}

export class PortalCaseDto {
  @ApiPropertyOptional() @IsOptional() @IsUUID() productId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() registrationId?: string;
  @ApiProperty() @IsString() @MinLength(3) @MaxLength(200) subject!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(10000) description?: string;
  @ApiProperty({ enum: CASE_CATEGORIES }) @IsIn(CASE_CATEGORIES) category!: string;
  @ApiPropertyOptional({ enum: PRIORITIES }) @IsOptional() @IsIn(PRIORITIES) priority?: string;
  @ApiPropertyOptional({ type: [String] }) @IsOptional() @IsArray() @IsUUID('all', { each: true }) attachmentFileIds?: string[];
}

export class PortalCommentDto {
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(10000) body!: string;
}

export class PortalAttachmentsDto {
  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayNotEmpty()
  @IsUUID('all', { each: true })
  fileIds!: string[];
}

export class PortalConfirmationDto {
  @ApiProperty() @IsBoolean() accepted!: boolean;
  @ApiPropertyOptional() @IsOptional() @IsUUID() signatureFileId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(1000) note?: string;
}

export class PortalFeedbackDto {
  @ApiProperty() @Type(() => Number) @IsInt() @Min(1) @Max(5) rating!: number;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(2000) comment?: string;
}

export class PortalDateQueryDto extends PortalListQueryDto {
  @ApiPropertyOptional() @IsOptional() @IsString() from?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() to?: string;
}

export class PortalKnowledgeQueryDto extends PortalListQueryDto {
  @ApiPropertyOptional() @IsOptional() @IsString() categoryId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() productModelId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() q?: string;
}

export class PortalMarkReadDto {
  @ApiProperty() @IsBoolean() read!: boolean;
}
