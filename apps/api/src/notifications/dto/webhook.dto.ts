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
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class WebhookDto {
  @ApiProperty() @IsString() @MaxLength(512) url!: string;
  @ApiProperty({ type: [String] }) @IsArray() @ArrayNotEmpty() @IsString({ each: true }) events!: string[];
  @ApiPropertyOptional() @IsOptional() @IsBooleanString() isActive?: string;
}

export class UpdateWebhookDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(512) url?: string;
  @ApiPropertyOptional() @IsOptional() @IsArray() @IsString({ each: true }) events?: string[];
  @ApiPropertyOptional() @IsOptional() @IsBooleanString() isActive?: string;
}

export class DeliveryQueryDto {
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) pageSize?: number;
  @ApiPropertyOptional() @IsOptional() @IsIn(['PENDING', 'SENT', 'FAILED']) status?: string;
  @ApiPropertyOptional() @IsOptional() @IsIn(['IN_APP', 'EMAIL', 'WEBHOOK']) channel?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() from?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() to?: string;
}
