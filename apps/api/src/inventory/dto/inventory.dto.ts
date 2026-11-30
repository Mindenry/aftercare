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
  ValidateNested,
} from 'class-validator';

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const MONEY = /^\d{1,12}(\.\d{1,2})?$/;

export class ListQueryDto {
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) pageSize?: number;
  @ApiPropertyOptional() @IsOptional() @IsString() sort?: string;
  @ApiPropertyOptional() @IsOptional() @IsIn(['asc', 'desc']) order?: 'asc' | 'desc';
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(120) search?: string;
}

export class WarehouseDto {
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(40) code!: string;
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(160) name!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(255) address?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(120) city?: string;
  @ApiPropertyOptional() @IsOptional() @IsBooleanString() isActive?: string;
}

export class UpdateWarehouseDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(160) name?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(255) address?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(120) city?: string;
  @ApiPropertyOptional() @IsOptional() @IsBooleanString() isActive?: string;
}

export class LocationDto {
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(40) code!: string;
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(120) name!: string;
}

export class UpdateLocationDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(40) code?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(120) name?: string;
}

export class PartDto {
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(64) sku!: string;
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(200) name!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(2000) description?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) category?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(20) unit?: string;
  @ApiProperty() @IsString() @Matches(MONEY) unitCost!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Matches(MONEY) salePrice?: string;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(0) reorderPoint?: number;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(0) reorderQty?: number;
  @ApiPropertyOptional() @IsOptional() @IsUUID() imageFileId?: string;
  @ApiPropertyOptional() @IsOptional() @IsBooleanString() isActive?: string;
}

export class UpdatePartDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(200) name?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(2000) description?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) category?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(20) unit?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Matches(MONEY) unitCost?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Matches(MONEY) salePrice?: string;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(0) reorderPoint?: number;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(0) reorderQty?: number;
  @ApiPropertyOptional() @IsOptional() @IsUUID() imageFileId?: string;
  @ApiPropertyOptional() @IsOptional() @IsBooleanString() isActive?: string;
}

export class PartQueryDto extends ListQueryDto {
  @ApiPropertyOptional() @IsOptional() @IsString() category?: string;
  @ApiPropertyOptional() @IsOptional() @IsBooleanString() isActive?: string;
  @ApiPropertyOptional() @IsOptional() @IsBooleanString() belowReorder?: string;
}

export class BalanceQueryDto extends ListQueryDto {
  @ApiPropertyOptional() @IsOptional() @IsUUID() warehouseId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() partId?: string;
  @ApiPropertyOptional() @IsOptional() @IsBooleanString() belowReorder?: string;
}

export class MovementQueryDto extends ListQueryDto {
  @ApiPropertyOptional() @IsOptional() @IsUUID() warehouseId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() partId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() type?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(36) referenceId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() from?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() to?: string;
}

const MOVEMENT_TYPES = ['RECEIPT', 'ISSUE', 'ADJUSTMENT', 'RETURN'] as const;

export class CreateMovementDto {
  @ApiProperty() @IsUUID() warehouseId!: string;
  @ApiProperty() @IsUUID() partId!: string;
  @ApiProperty({ enum: MOVEMENT_TYPES }) @IsIn(MOVEMENT_TYPES) type!: string;
  @ApiProperty() @Type(() => Number) @IsInt() @Min(-1_000_000) @Max(1_000_000) quantity!: number;
  @ApiPropertyOptional() @IsOptional() @IsString() @Matches(MONEY) unitCost?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(40) referenceType?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(36) referenceId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(255) note?: string;
}

export class ReservationQueryDto extends ListQueryDto {
  @ApiPropertyOptional() @IsOptional() @IsUUID() warehouseId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() partId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() workOrderId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() status?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() expiringBefore?: string;
}

export class CreateReservationDto {
  @ApiProperty() @IsUUID() warehouseId!: string;
  @ApiProperty() @IsUUID() partId!: string;
  @ApiProperty() @IsUUID() workOrderId!: string;
  @ApiProperty() @Type(() => Number) @IsInt() @Min(1) quantity!: number;
  @ApiPropertyOptional() @IsOptional() @IsString() expiresAt?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(255) note?: string;
}

export class ReservationActionDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(255) note?: string;
}

export class ConsumeReservationDto extends ReservationActionDto {
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(1) quantity?: number;
}

export class TransferLineDto {
  @ApiProperty() @IsUUID() partId!: string;
  @ApiProperty() @Type(() => Number) @IsInt() @Min(1) quantity!: number;
}

export class CreateTransferDto {
  @ApiProperty() @IsUUID() fromWarehouseId!: string;
  @ApiProperty() @IsUUID() toWarehouseId!: string;
  @ApiProperty({ type: [TransferLineDto] })
  @IsArray()
  @ArrayNotEmpty()
  @ValidateNested({ each: true })
  @Type(() => TransferLineDto)
  items!: TransferLineDto[];
}

export class TransferQueryDto extends ListQueryDto {
  @ApiPropertyOptional() @IsOptional() @IsString() status?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() fromWarehouseId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() toWarehouseId?: string;
}

export class ReceiveTransferDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(255) note?: string;
}

export class LowStockQueryDto {
  @ApiPropertyOptional() @IsOptional() @IsUUID() warehouseId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Matches(DATE) asOf?: string;
}
