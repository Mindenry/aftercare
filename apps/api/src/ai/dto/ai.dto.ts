import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsBooleanString,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class AiListQueryDto {
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) pageSize?: number;
}

export class ProviderDto {
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(120) name!: string;
  @ApiProperty({ enum: ['OPENAI_COMPATIBLE', 'ANTHROPIC', 'OTHER'] })
  @IsIn(['OPENAI_COMPATIBLE', 'ANTHROPIC', 'OTHER'])
  kind!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(512) baseUrl?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(120) credentialRef?: string;
  @ApiPropertyOptional() @IsOptional() @IsBooleanString() isActive?: string;
}

export class UpdateProviderDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(120) name?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(512) baseUrl?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(120) credentialRef?: string;
  @ApiPropertyOptional() @IsOptional() @IsBooleanString() isActive?: string;
}

export class ProviderQueryDto extends AiListQueryDto {
  @ApiPropertyOptional() @IsOptional() @IsBooleanString() isActive?: string;
}

export class ModelDto {
  @ApiProperty() @IsUUID() providerId!: string;
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(120) name!: string;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(1) maxTokens?: number;
  @ApiPropertyOptional() @IsOptional() @IsString() inputCostPer1k?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() outputCostPer1k?: string;
  @ApiPropertyOptional() @IsOptional() @IsBooleanString() isDefault?: string;
}

export class UpdateModelDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(120) name?: string;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(1) maxTokens?: number;
  @ApiPropertyOptional() @IsOptional() @IsString() inputCostPer1k?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() outputCostPer1k?: string;
  @ApiPropertyOptional() @IsOptional() @IsBooleanString() isDefault?: string;
}

export class ModelQueryDto extends AiListQueryDto {
  @ApiPropertyOptional() @IsOptional() @IsUUID() providerId?: string;
  @ApiPropertyOptional() @IsOptional() @IsBooleanString() isDefault?: string;
}

export class ChatContextDto {
  @ApiPropertyOptional() @IsOptional() @IsUUID() caseId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() workOrderId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() knowledgeArticleId?: string;
}

export class ChatDto {
  @ApiPropertyOptional() @IsOptional() @IsUUID() sessionId?: string;
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(8000) message!: string;
  @ApiPropertyOptional() @IsOptional() context?: ChatContextDto;
}

export class FeedbackDto {
  @ApiProperty() @Type(() => Number) @IsInt() @Min(1) @Max(5) rating!: number;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(2000) notes?: string;
}

export class UsageQueryDto {
  @ApiPropertyOptional() @IsOptional() @IsString() from?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() to?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() userId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() feature?: string;
}
