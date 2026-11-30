import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { PRODUCT_STATUSES } from '@aftercare/shared';

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export class ListQueryDto {
  @IsOptional() @IsString() @MaxLength(120) search?: string;
  @IsOptional() @Type(() => Number) page?: number;
  @IsOptional() @Type(() => Number) pageSize?: number;
  @IsOptional() @IsString() sort?: string;
  @IsOptional() @IsIn(['asc', 'desc']) order?: 'asc' | 'desc';
}

export class BrandDto {
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(120) name!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Matches(SLUG) @MaxLength(80) slug?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() logoFileId?: string;
}

export class UpdateBrandDto {
  @IsOptional() @IsString() @MinLength(1) @MaxLength(120) name?: string;
  @IsOptional() @IsString() @Matches(SLUG) @MaxLength(80) slug?: string;
  @IsOptional() @IsUUID() logoFileId?: string;
}

export class CategoryDto {
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(120) name!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Matches(SLUG) @MaxLength(80) slug?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() parentId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(2000) description?: string;
}

export class UpdateCategoryDto {
  @IsOptional() @IsString() @MinLength(1) @MaxLength(120) name?: string;
  @IsOptional() @IsString() @Matches(SLUG) @MaxLength(80) slug?: string;
  @IsOptional() @IsUUID() parentId?: string;
  @IsOptional() @IsString() @MaxLength(2000) description?: string;
}

export class ProductModelDto {
  @ApiProperty() @IsUUID() brandId!: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() categoryId?: string;
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(160) name!: string;
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(60) modelCode!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(2000) description?: string;
  @ApiPropertyOptional() @IsOptional() @IsObject() specs?: Record<string, unknown>;
  @ApiPropertyOptional() @IsOptional() @IsUUID() imageFileId?: string;
}

export class UpdateProductModelDto {
  @IsOptional() @IsString() @MinLength(1) @MaxLength(160) name?: string;
  @IsOptional() @IsUUID() categoryId?: string;
  @IsOptional() @IsString() @MaxLength(2000) description?: string;
  @IsOptional() @IsObject() specs?: Record<string, unknown>;
  @IsOptional() @IsUUID() imageFileId?: string;
}

export class ProductDocumentDto {
  @ApiProperty() @IsUUID() fileId!: string;
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(200) title!: string;
  @ApiProperty() @IsIn(['MANUAL', 'SPEC', 'DATASHEET']) kind!: string;
  @ApiPropertyOptional({ enum: ['INTERNAL', 'PUBLIC'] })
  @IsOptional() @IsIn(['INTERNAL', 'PUBLIC']) visibility?: string;
}

export class ProductDto {
  @ApiProperty() @IsUUID() productModelId!: string;
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(64) sku!: string;
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(120) serialNumber!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() manufacturedAt?: string;
  @ApiPropertyOptional() @IsOptional() @IsObject() attributes?: Record<string, unknown>;
}

export class UpdateProductDto {
  @IsOptional() @IsString() @MinLength(1) @MaxLength(64) sku?: string;
  @IsOptional() @IsIn(PRODUCT_STATUSES) status?: string;
  @IsOptional() @IsString() manufacturedAt?: string;
  @IsOptional() @IsObject() attributes?: Record<string, unknown>;
}

export class ListProductsQueryDto extends ListQueryDto {
  @IsOptional() @IsUUID() modelId?: string;
  @IsOptional() @IsIn(PRODUCT_STATUSES) status?: string;
  @IsOptional() @IsString() serial?: string;
}

export class ListModelsQueryDto extends ListQueryDto {
  @IsOptional() @IsUUID() brandId?: string;
  @IsOptional() @IsUUID() categoryId?: string;
}

export class ListCategoriesQueryDto extends ListQueryDto {
  @IsOptional() @IsUUID() parentId?: string;
  @IsOptional() @IsString() include?: string;
}

export class LookupProductQueryDto {
  @IsOptional() @IsString() serial?: string;
  @IsOptional() @IsString() qrToken?: string;
}

export class UpdateCategoryParentOptional extends UpdateCategoryDto {}

export class CountQueryDto {
  @IsOptional() @IsBoolean() activeOnly?: boolean;
}
