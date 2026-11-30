import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { PERMISSIONS, type SessionUser } from '@aftercare/shared';
import { Permissions } from '../common/decorators/permissions.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { InventoryService } from './inventory.service';
import {
  BalanceQueryDto,
  ConsumeReservationDto,
  CreateMovementDto,
  CreateReservationDto,
  CreateTransferDto,
  ListQueryDto,
  LocationDto,
  LowStockQueryDto,
  MovementQueryDto,
  PartDto,
  PartQueryDto,
  ReceiveTransferDto,
  ReservationActionDto,
  ReservationQueryDto,
  TransferQueryDto,
  UpdateLocationDto,
  UpdatePartDto,
  UpdateWarehouseDto,
  WarehouseDto,
} from './dto/inventory.dto';

@ApiTags('inventory')
@Controller('inventory')
export class InventoryController {
  constructor(private readonly inventory: InventoryService) {}

  // ---- warehouses ----
  @Get('warehouses')
  @Permissions(PERMISSIONS.INVENTORY_READ)
  listWarehouses(@CurrentUser() user: SessionUser, @Query() query: ListQueryDto) {
    return this.inventory.listWarehouses(user, query);
  }

  @Post('warehouses')
  @Permissions(PERMISSIONS.INVENTORY_WRITE)
  createWarehouse(@CurrentUser() user: SessionUser, @Body() dto: WarehouseDto) {
    return this.inventory.createWarehouse(user, dto);
  }

  @Get('warehouses/:id')
  @Permissions(PERMISSIONS.INVENTORY_READ)
  getWarehouse(@CurrentUser() user: SessionUser, @Param('id') id: string, @Query('include') include?: string) {
    return this.inventory.getWarehouse(user, id, include);
  }

  @Patch('warehouses/:id')
  @Permissions(PERMISSIONS.INVENTORY_WRITE)
  updateWarehouse(@CurrentUser() user: SessionUser, @Param('id') id: string, @Body() dto: UpdateWarehouseDto) {
    return this.inventory.updateWarehouse(user, id, dto);
  }

  @Delete('warehouses/:id')
  @HttpCode(204)
  @Permissions(PERMISSIONS.INVENTORY_WRITE)
  async removeWarehouse(@CurrentUser() user: SessionUser, @Param('id') id: string) {
    await this.inventory.removeWarehouse(user, id);
  }

  @Get('warehouses/:id/locations')
  @Permissions(PERMISSIONS.INVENTORY_READ)
  listLocations(@CurrentUser() user: SessionUser, @Param('id') id: string) {
    return this.inventory.listLocations(user, id);
  }

  @Post('warehouses/:id/locations')
  @Permissions(PERMISSIONS.INVENTORY_WRITE)
  createLocation(@CurrentUser() user: SessionUser, @Param('id') id: string, @Body() dto: LocationDto) {
    return this.inventory.createLocation(user, id, dto);
  }

  @Patch('locations/:id')
  @Permissions(PERMISSIONS.INVENTORY_WRITE)
  updateLocation(@CurrentUser() user: SessionUser, @Param('id') id: string, @Body() dto: UpdateLocationDto) {
    return this.inventory.updateLocation(user, id, dto);
  }

  @Delete('locations/:id')
  @HttpCode(204)
  @Permissions(PERMISSIONS.INVENTORY_WRITE)
  async removeLocation(@CurrentUser() user: SessionUser, @Param('id') id: string) {
    await this.inventory.removeLocation(user, id);
  }

  // ---- parts ----
  @Get('parts/low-stock')
  @Permissions(PERMISSIONS.INVENTORY_READ)
  lowStock(@CurrentUser() user: SessionUser, @Query() query: LowStockQueryDto) {
    return this.inventory.lowStock(user, query);
  }

  @Get('parts')
  @Permissions(PERMISSIONS.INVENTORY_READ)
  listParts(@CurrentUser() user: SessionUser, @Query() query: PartQueryDto) {
    return this.inventory.listParts(user, query);
  }

  @Post('parts')
  @Permissions(PERMISSIONS.INVENTORY_WRITE)
  createPart(@CurrentUser() user: SessionUser, @Body() dto: PartDto) {
    return this.inventory.createPart(user, dto);
  }

  @Get('parts/:id')
  @Permissions(PERMISSIONS.INVENTORY_READ)
  getPart(@CurrentUser() user: SessionUser, @Param('id') id: string, @Query('include') include?: string) {
    return this.inventory.getPart(user, id, include);
  }

  @Patch('parts/:id')
  @Permissions(PERMISSIONS.INVENTORY_WRITE)
  updatePart(@CurrentUser() user: SessionUser, @Param('id') id: string, @Body() dto: UpdatePartDto) {
    return this.inventory.updatePart(user, id, dto);
  }

  @Delete('parts/:id')
  @HttpCode(204)
  @Permissions(PERMISSIONS.INVENTORY_WRITE)
  async removePart(@CurrentUser() user: SessionUser, @Param('id') id: string) {
    await this.inventory.removePart(user, id);
  }

  // ---- balances / movements ----
  @Get('balances')
  @Permissions(PERMISSIONS.INVENTORY_READ)
  listBalances(@CurrentUser() user: SessionUser, @Query() query: BalanceQueryDto) {
    return this.inventory.listBalances(user, query);
  }

  @Get('movements')
  @Permissions(PERMISSIONS.INVENTORY_READ)
  listMovements(@CurrentUser() user: SessionUser, @Query() query: MovementQueryDto) {
    return this.inventory.listMovements(user, query);
  }

  @Post('movements')
  @Permissions(PERMISSIONS.INVENTORY_WRITE)
  createMovement(
    @CurrentUser() user: SessionUser,
    @Body() dto: CreateMovementDto,
    @Headers('idempotency-key') key?: string,
  ) {
    return this.inventory.createMovement(user, dto, key);
  }

  // ---- reservations ----
  @Get('reservations')
  @Permissions(PERMISSIONS.INVENTORY_READ)
  listReservations(@CurrentUser() user: SessionUser, @Query() query: ReservationQueryDto) {
    return this.inventory.listReservations(user, query);
  }

  @Post('reservations')
  @Permissions(PERMISSIONS.INVENTORY_RESERVE)
  createReservation(
    @CurrentUser() user: SessionUser,
    @Body() dto: CreateReservationDto,
    @Headers('idempotency-key') key?: string,
  ) {
    return this.inventory.createReservation(user, dto, key);
  }

  @Post('reservations/:id/release')
  @Permissions(PERMISSIONS.INVENTORY_RESERVE)
  releaseReservation(@CurrentUser() user: SessionUser, @Param('id') id: string, @Body() dto: ReservationActionDto) {
    return this.inventory.releaseReservation(user, id, dto);
  }

  @Post('reservations/:id/consume')
  @Permissions(PERMISSIONS.INVENTORY_CONSUME)
  consumeReservation(
    @CurrentUser() user: SessionUser,
    @Param('id') id: string,
    @Body() dto: ConsumeReservationDto,
    @Headers('idempotency-key') key?: string,
  ) {
    return this.inventory.consumeReservation(user, id, dto, key);
  }

  // ---- transfers ----
  @Get('transfers')
  @Permissions(PERMISSIONS.INVENTORY_READ)
  listTransfers(@CurrentUser() user: SessionUser, @Query() query: TransferQueryDto) {
    return this.inventory.listTransfers(user, query);
  }

  @Post('transfers')
  @Permissions(PERMISSIONS.INVENTORY_WRITE)
  createTransfer(
    @CurrentUser() user: SessionUser,
    @Body() dto: CreateTransferDto,
    @Headers('idempotency-key') key?: string,
  ) {
    return this.inventory.createTransfer(user, dto, key);
  }

  @Get('transfers/:id')
  @Permissions(PERMISSIONS.INVENTORY_READ)
  getTransfer(@CurrentUser() user: SessionUser, @Param('id') id: string) {
    return this.inventory.getTransfer(user, id);
  }

  @Post('transfers/:id/receive')
  @Permissions(PERMISSIONS.INVENTORY_WRITE)
  receiveTransfer(
    @CurrentUser() user: SessionUser,
    @Param('id') id: string,
    @Body() dto: ReceiveTransferDto,
    @Headers('idempotency-key') key?: string,
  ) {
    return this.inventory.receiveTransfer(user, id, dto.note, key);
  }

  @Get('reorder-suggestions')
  @Permissions(PERMISSIONS.INVENTORY_READ)
  reorderSuggestions(@CurrentUser() user: SessionUser, @Query() query: LowStockQueryDto) {
    return this.inventory.reorderSuggestions(user, query);
  }
}
