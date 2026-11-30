import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { APPOINTMENT_STATUSES } from '@aftercare/shared';

export class CreateAppointmentDto {
  @ApiProperty() @IsUUID() workOrderId!: string;
  @ApiProperty() @IsUUID() technicianId!: string;
  @ApiProperty() @IsString() startAt!: string;
  @ApiProperty() @IsString() endAt!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() timezone?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(2000) notes?: string;
}

export class UpdateAppointmentDto {
  @IsOptional() @IsString() startAt?: string;
  @IsOptional() @IsString() endAt?: string;
  @IsOptional() @IsUUID() technicianId?: string;
  @IsOptional() @IsString() @MaxLength(2000) notes?: string;
}

export class TransitionAppointmentDto {
  @ApiProperty({ enum: ['CONFIRMED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'NO_SHOW'] })
  @IsIn(['CONFIRMED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'NO_SHOW'])
  status!: string;
  @IsOptional() @IsString() @MaxLength(500) reason?: string;
}

export class ListAppointmentsQueryDto {
  @IsOptional() @IsString() from?: string;
  @IsOptional() @IsString() to?: string;
  @IsOptional() @IsString() technicianId?: string;
  @IsOptional() @IsString() workOrderId?: string;
  @IsOptional() @IsIn(APPOINTMENT_STATUSES) status?: string;
  @IsOptional() @Type(() => Number) page?: number;
  @IsOptional() @Type(() => Number) pageSize?: number;
}

export class BoardQueryDto {
  @IsOptional() @IsString() date?: string;
  @IsOptional() @IsString() territoryId?: string;
  @IsOptional() @IsString() skillId?: string;
}

export class CalendarQueryDto {
  @IsOptional() @IsString() from?: string;
  @IsOptional() @IsString() to?: string;
  @IsOptional() @IsString() technicianId?: string;
  @IsOptional() @IsString() territoryId?: string;
}

export class RecommendationsQueryDto {
  @IsOptional() @IsUUID() workOrderId?: string;
  @IsOptional() @Type(() => Number) limit?: number;
}
