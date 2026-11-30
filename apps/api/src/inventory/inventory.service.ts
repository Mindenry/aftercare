import { Inject, Injectable } from '@nestjs/common';
import type { SessionUser } from '@aftercare/shared';
import { and, asc, desc, eq, gte, inArray, lte, sql } from 'drizzle-orm';
import {
  inventoryBalances,
  inventoryMovements,
  inventoryReservations,
  inventoryTransfers,
  parts,
  warehouseLocations,
  warehouses,
  workOrders,
  type Database,
} from '@aftercare/db';
import { ApiException } from '../common/api-error';
import { DB } from '../common/platform/tokens';
import { newId } from '../common/ids';
import { markAudited } from '../common/async-context';
import { AuditService } from '../audit/audit.service';
import { TenancyService } from '../tenancy/tenancy.service';
import { IdempotencyService } from '../common/idempotency.service';
import { normalizePagination, pageOf, assertSort } from '../common/pagination';
import type {
  BalanceQueryDto,
  ConsumeReservationDto,
  CreateMovementDto,
  CreateReservationDto,
  CreateTransferDto,
  ListQueryDto,
  LowStockQueryDto,
  MovementQueryDto,
  PartDto,
  PartQueryDto,
  ReservationActionDto,
  ReservationQueryDto,
  TransferQueryDto,
  UpdateLocationDto,
  UpdatePartDto,
  UpdateWarehouseDto,
  WarehouseDto,
  LocationDto,
} from './dto/inventory.dto';

const bool = (value: string | undefined): boolean | undefined =>
  value === undefined ? undefined : value === 'true' || value === '1';

@Injectable()
export class InventoryService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly tenancy: TenancyService,
    private readonly audit: AuditService,
    private readonly idempotency: IdempotencyService,
  ) {}

  private org(user: SessionUser): string {
    return this.tenancy.organizationId(user);
  }

  private duplicate(error: unknown, message: string, field: string): never {
    if (error && typeof error === 'object' && (error as { code?: string }).code === 'ER_DUP_ENTRY') {
      throw new ApiException('CONFLICT', 409, message, { field });
    }
    throw error;
  }

  // ---- warehouses ----
  async listWarehouses(user: SessionUser, query: ListQueryDto) {
    const organizationId = this.org(user);
    const p = normalizePagination(query, 'name');
    const sortColumns = {
      name: warehouses.name,
      code: warehouses.code,
      createdAt: warehouses.createdAt,
    } as const;
    const sort = sortColumns[assertSort(p.sort, Object.keys(sortColumns)) as keyof typeof sortColumns];
    const conditions = [eq(warehouses.organizationId, organizationId)];
    if (query.search) conditions.push(sql`${warehouses.name} LIKE ${`%${query.search}%`}`);
    const where = and(...conditions);
    const [rows, total] = await Promise.all([
      this.db.select().from(warehouses).where(where).orderBy(p.order === 'asc' ? asc(sort) : desc(sort)).limit(p.pageSize).offset(p.offset),
      this.db.select({ count: sql<number>`count(*)` }).from(warehouses).where(where),
    ]);
    return pageOf(rows, Number(total[0]?.count ?? 0), p);
  }

  async createWarehouse(user: SessionUser, dto: WarehouseDto) {
    const organizationId = this.org(user);
    const id = newId();
    try {
      await this.db.insert(warehouses).values({
        id,
        organizationId,
        code: dto.code,
        name: dto.name,
        address: dto.address ?? null,
        city: dto.city ?? null,
        isActive: bool(dto.isActive) ?? true,
      });
    } catch (error) {
      this.duplicate(error, 'Warehouse code already exists', 'code');
    }
    await this.audit.record({ action: 'warehouse.created', organizationId, entityType: 'warehouse', entityId: id, after: dto });
    markAudited();
    return this.getWarehouse(user, id);
  }

  async getWarehouse(user: SessionUser, id: string, include?: string) {
    const organizationId = this.org(user);
    const [row] = await this.db.select().from(warehouses)
      .where(and(eq(warehouses.id, id), eq(warehouses.organizationId, organizationId))).limit(1);
    if (!row) throw new ApiException('NOT_FOUND', 404, 'Warehouse not found');
    if (include === 'locations') {
      const locations = await this.db.select().from(warehouseLocations)
        .where(eq(warehouseLocations.warehouseId, id)).orderBy(asc(warehouseLocations.code));
      return { ...row, locations };
    }
    return row;
  }

  async updateWarehouse(user: SessionUser, id: string, dto: UpdateWarehouseDto) {
    const before = await this.getWarehouse(user, id);
    await this.db.update(warehouses).set({
      ...(dto.name !== undefined ? { name: dto.name } : {}),
      ...(dto.address !== undefined ? { address: dto.address } : {}),
      ...(dto.city !== undefined ? { city: dto.city } : {}),
      ...(dto.isActive !== undefined ? { isActive: bool(dto.isActive) ?? true } : {}),
      updatedAt: new Date(),
    }).where(eq(warehouses.id, id));
    await this.audit.record({ action: 'warehouse.updated', organizationId: before.organizationId, entityType: 'warehouse', entityId: id, before, after: dto });
    markAudited();
    return this.getWarehouse(user, id);
  }

  async removeWarehouse(user: SessionUser, id: string): Promise<void> {
    const before = await this.getWarehouse(user, id);
    const [stock] = await this.db.select({ count: sql<number>`count(*)` }).from(inventoryBalances)
      .where(and(eq(inventoryBalances.warehouseId, id), sql`${inventoryBalances.quantityOnHand} > 0`));
    if (Number(stock?.count ?? 0) > 0) throw new ApiException('CONFLICT', 409, 'Warehouse still holds stock');
    const [moves] = await this.db.select({ count: sql<number>`count(*)` }).from(inventoryMovements)
      .where(eq(inventoryMovements.warehouseId, id));
    if (Number(moves?.count ?? 0) > 0) throw new ApiException('CONFLICT', 409, 'Warehouse has movements');
    await this.db.delete(warehouses).where(eq(warehouses.id, id));
    await this.audit.record({ action: 'warehouse.deleted', organizationId: before.organizationId, entityType: 'warehouse', entityId: id, before });
    markAudited();
  }

  // ---- locations ----
  async listLocations(user: SessionUser, warehouseId: string) {
    await this.getWarehouse(user, warehouseId);
    const rows = await this.db.select().from(warehouseLocations)
      .where(eq(warehouseLocations.warehouseId, warehouseId)).orderBy(asc(warehouseLocations.code));
    return pageOf(rows, rows.length, normalizePagination({ pageSize: 100 }, 'code'));
  }

  async createLocation(user: SessionUser, warehouseId: string, dto: LocationDto) {
    const warehouse = await this.getWarehouse(user, warehouseId);
    const id = newId();
    try {
      await this.db.insert(warehouseLocations).values({
        id, organizationId: warehouse.organizationId, warehouseId, code: dto.code, name: dto.name,
      });
    } catch (error) {
      this.duplicate(error, 'Location code already exists in this warehouse', 'code');
    }
    await this.audit.record({ action: 'warehouse_location.created', organizationId: warehouse.organizationId, entityType: 'warehouse_location', entityId: id, after: dto });
    markAudited();
    return this.getLocation(user, id);
  }

  async getLocation(user: SessionUser, id: string) {
    const [row] = await this.db.select().from(warehouseLocations)
      .where(and(eq(warehouseLocations.id, id), eq(warehouseLocations.organizationId, this.org(user)))).limit(1);
    if (!row) throw new ApiException('NOT_FOUND', 404, 'Location not found');
    return row;
  }

  async updateLocation(user: SessionUser, id: string, dto: UpdateLocationDto) {
    const before = await this.getLocation(user, id);
    try {
      await this.db.update(warehouseLocations).set({
        ...(dto.code !== undefined ? { code: dto.code } : {}),
        ...(dto.name !== undefined ? { name: dto.name } : {}),
      }).where(eq(warehouseLocations.id, id));
    } catch (error) {
      this.duplicate(error, 'Location code already exists in this warehouse', 'code');
    }
    await this.audit.record({ action: 'warehouse_location.updated', organizationId: before.organizationId, entityType: 'warehouse_location', entityId: id, before, after: dto });
    markAudited();
    return this.getLocation(user, id);
  }

  async removeLocation(user: SessionUser, id: string): Promise<void> {
    const before = await this.getLocation(user, id);
    await this.db.delete(warehouseLocations).where(eq(warehouseLocations.id, id));
    await this.audit.record({ action: 'warehouse_location.deleted', organizationId: before.organizationId, entityType: 'warehouse_location', entityId: id, before });
    markAudited();
  }

  // ---- parts ----
  async listParts(user: SessionUser, query: PartQueryDto) {
    const organizationId = this.org(user);
    const p = normalizePagination(query, 'name');
    const sortColumns = {
      name: parts.name,
      sku: parts.sku,
      unitCost: parts.unitCost,
      createdAt: parts.createdAt,
    } as const;
    const sort = sortColumns[assertSort(p.sort, Object.keys(sortColumns)) as keyof typeof sortColumns];
    const conditions = [eq(parts.organizationId, organizationId)];
    if (query.category) conditions.push(eq(parts.category, query.category));
    if (query.isActive !== undefined) conditions.push(eq(parts.isActive, bool(query.isActive) ?? true));
    if (query.belowReorder === 'true') {
      conditions.push(sql`EXISTS (
        SELECT 1 FROM inventory_balances b
        WHERE b.part_id = ${parts.id} AND b.organization_id = ${organizationId}
          AND (b.quantity_on_hand - b.quantity_reserved) <= ${parts.reorderPoint}
      )`);
    }
    if (query.search) {
      conditions.push(sql`(${parts.name} LIKE ${`%${query.search}%`} OR ${parts.sku} LIKE ${`%${query.search}%`})`);
    }
    const where = and(...conditions);
    const [rows, total] = await Promise.all([
      this.db.select().from(parts).where(where).orderBy(p.order === 'asc' ? asc(sort) : desc(sort)).limit(p.pageSize).offset(p.offset),
      this.db.select({ count: sql<number>`count(*)` }).from(parts).where(where),
    ]);
    return pageOf(rows, Number(total[0]?.count ?? 0), p);
  }

  async createPart(user: SessionUser, dto: PartDto) {
    const organizationId = this.org(user);
    const id = newId();
    try {
      await this.db.insert(parts).values({
        id,
        organizationId,
        sku: dto.sku,
        name: dto.name,
        description: dto.description ?? null,
        category: dto.category ?? null,
        unit: dto.unit ?? 'pcs',
        unitCost: dto.unitCost,
        salePrice: dto.salePrice ?? '0.00',
        reorderPoint: dto.reorderPoint ?? 0,
        reorderQty: dto.reorderQty ?? 0,
        imageFileId: dto.imageFileId ?? null,
        isActive: bool(dto.isActive) ?? true,
      });
    } catch (error) {
      this.duplicate(error, 'Part SKU already exists', 'sku');
    }
    await this.audit.record({ action: 'part.created', organizationId, entityType: 'part', entityId: id, after: dto });
    markAudited();
    return this.getPart(user, id);
  }

  async getPart(user: SessionUser, id: string, include?: string) {
    const organizationId = this.org(user);
    const [row] = await this.db.select().from(parts)
      .where(and(eq(parts.id, id), eq(parts.organizationId, organizationId))).limit(1);
    if (!row) throw new ApiException('NOT_FOUND', 404, 'Part not found');
    if (include === 'balances') {
      const balances = await this.db.select().from(inventoryBalances)
        .where(and(eq(inventoryBalances.partId, id), eq(inventoryBalances.organizationId, organizationId)));
      return { ...row, balances };
    }
    return row;
  }

  async updatePart(user: SessionUser, id: string, dto: UpdatePartDto) {
    const before = await this.getPart(user, id);
    try {
      await this.db.update(parts).set({
        ...(dto.name !== undefined ? { name: dto.name } : {}),
        ...(dto.description !== undefined ? { description: dto.description } : {}),
        ...(dto.category !== undefined ? { category: dto.category } : {}),
        ...(dto.unit !== undefined ? { unit: dto.unit } : {}),
        ...(dto.unitCost !== undefined ? { unitCost: dto.unitCost } : {}),
        ...(dto.salePrice !== undefined ? { salePrice: dto.salePrice } : {}),
        ...(dto.reorderPoint !== undefined ? { reorderPoint: dto.reorderPoint } : {}),
        ...(dto.reorderQty !== undefined ? { reorderQty: dto.reorderQty } : {}),
        ...(dto.imageFileId !== undefined ? { imageFileId: dto.imageFileId } : {}),
        ...(dto.isActive !== undefined ? { isActive: bool(dto.isActive) ?? true } : {}),
        updatedAt: new Date(),
      }).where(eq(parts.id, id));
    } catch (error) {
      this.duplicate(error, 'Part SKU already exists', 'sku');
    }
    await this.audit.record({ action: 'part.updated', organizationId: before.organizationId, entityType: 'part', entityId: id, before, after: dto });
    markAudited();
    return this.getPart(user, id);
  }

  async removePart(user: SessionUser, id: string): Promise<void> {
    const before = await this.getPart(user, id);
    const [stock] = await this.db.select({ count: sql<number>`count(*)` }).from(inventoryBalances)
      .where(and(eq(inventoryBalances.partId, id), sql`${inventoryBalances.quantityOnHand} > 0`));
    if (Number(stock?.count ?? 0) > 0) throw new ApiException('CONFLICT', 409, 'Part still has stock');
    const [moves] = await this.db.select({ count: sql<number>`count(*)` }).from(inventoryMovements)
      .where(eq(inventoryMovements.partId, id));
    if (Number(moves?.count ?? 0) > 0) throw new ApiException('CONFLICT', 409, 'Part has movements');
    await this.db.delete(parts).where(eq(parts.id, id));
    await this.audit.record({ action: 'part.deleted', organizationId: before.organizationId, entityType: 'part', entityId: id, before });
    markAudited();
  }

  // ---- balances / low stock ----
  async listBalances(user: SessionUser, query: BalanceQueryDto) {
    const organizationId = this.org(user);
    const p = normalizePagination(query, 'updatedAt');
    const conditions = [eq(inventoryBalances.organizationId, organizationId)];
    if (query.warehouseId) conditions.push(eq(inventoryBalances.warehouseId, query.warehouseId));
    if (query.partId) conditions.push(eq(inventoryBalances.partId, query.partId));
    if (query.belowReorder === 'true') {
      conditions.push(sql`(${inventoryBalances.quantityOnHand} - ${inventoryBalances.quantityReserved}) <= (
        SELECT p.reorder_point FROM parts p WHERE p.id = ${inventoryBalances.partId}
      )`);
    }
    const where = and(...conditions);
    const [rows, total] = await Promise.all([
      this.db.select().from(inventoryBalances).where(where).orderBy(desc(inventoryBalances.updatedAt)).limit(p.pageSize).offset(p.offset),
      this.db.select({ count: sql<number>`count(*)` }).from(inventoryBalances).where(where),
    ]);
    return pageOf(rows, Number(total[0]?.count ?? 0), p);
  }

  async lowStock(user: SessionUser, query: LowStockQueryDto) {
    const organizationId = this.org(user);
    const conditions = [
      eq(inventoryBalances.organizationId, organizationId),
      sql`(${inventoryBalances.quantityOnHand} - ${inventoryBalances.quantityReserved}) <= ${parts.reorderPoint}`,
    ];
    if (query.warehouseId) conditions.push(eq(inventoryBalances.warehouseId, query.warehouseId));
    const rows = await this.db.select({
      part: parts,
      warehouse: warehouses,
      balance: inventoryBalances,
      shortfall: sql<number>`GREATEST(${parts.reorderPoint} - (${inventoryBalances.quantityOnHand} - ${inventoryBalances.quantityReserved}), 0)`,
    })
      .from(inventoryBalances)
      .innerJoin(parts, eq(inventoryBalances.partId, parts.id))
      .innerJoin(warehouses, eq(inventoryBalances.warehouseId, warehouses.id))
      .where(and(...conditions));
    return pageOf(rows, rows.length, normalizePagination({ pageSize: 100 }, 'part.name'));
  }

  async reorderSuggestions(user: SessionUser, query: LowStockQueryDto) {
    const organizationId = this.org(user);
    const conditions = [
      eq(inventoryBalances.organizationId, organizationId),
      sql`(${inventoryBalances.quantityOnHand} - ${inventoryBalances.quantityReserved}) <= ${parts.reorderPoint}`,
    ];
    if (query.warehouseId) conditions.push(eq(inventoryBalances.warehouseId, query.warehouseId));
    const rows = await this.db.select({
      part: parts,
      warehouse: warehouses,
      onHand: inventoryBalances.quantityOnHand,
      reorderPoint: parts.reorderPoint,
      suggestedQuantity: sql<number>`GREATEST(${parts.reorderQty}, ${parts.reorderPoint} - (${inventoryBalances.quantityOnHand} - ${inventoryBalances.quantityReserved}))`,
    })
      .from(inventoryBalances)
      .innerJoin(parts, eq(inventoryBalances.partId, parts.id))
      .innerJoin(warehouses, eq(inventoryBalances.warehouseId, warehouses.id))
      .where(and(...conditions));
    return pageOf(rows, rows.length, normalizePagination({ pageSize: 100 }, 'part.name'));
  }

  // ---- movements ----
  async listMovements(user: SessionUser, query: MovementQueryDto) {
    const organizationId = this.org(user);
    const p = normalizePagination(query, 'createdAt');
    const sortColumns = { createdAt: inventoryMovements.createdAt, quantity: inventoryMovements.quantity } as const;
    const sort = sortColumns[assertSort(p.sort, Object.keys(sortColumns)) as keyof typeof sortColumns];
    const conditions = [eq(inventoryMovements.organizationId, organizationId)];
    if (query.warehouseId) conditions.push(eq(inventoryMovements.warehouseId, query.warehouseId));
    if (query.partId) conditions.push(eq(inventoryMovements.partId, query.partId));
    if (query.type) conditions.push(eq(inventoryMovements.type, query.type));
    if (query.referenceId) conditions.push(eq(inventoryMovements.referenceId, query.referenceId));
    if (query.from) conditions.push(gte(inventoryMovements.createdAt, new Date(query.from)));
    if (query.to) conditions.push(lte(inventoryMovements.createdAt, new Date(query.to)));
    const where = and(...conditions);
    const [rows, total] = await Promise.all([
      this.db.select().from(inventoryMovements).where(where).orderBy(p.order === 'asc' ? asc(sort) : desc(sort)).limit(p.pageSize).offset(p.offset),
      this.db.select({ count: sql<number>`count(*)` }).from(inventoryMovements).where(where),
    ]);
    return pageOf(rows, Number(total[0]?.count ?? 0), p);
  }

  async createMovement(user: SessionUser, dto: CreateMovementDto, key?: string) {
    const organizationId = this.org(user);
    return this.idempotency.run(key, 'inventory.movement', organizationId, user.id, async () => {
      await this.requireWarehouse(organizationId, dto.warehouseId);
      const [part] = await this.db.select().from(parts)
        .where(and(eq(parts.id, dto.partId), eq(parts.organizationId, organizationId))).limit(1);
      if (!part) throw new ApiException('NOT_FOUND', 404, 'Part not found');

      const signed = dto.type === 'ISSUE' ? -Math.abs(dto.quantity) : dto.type === 'ADJUSTMENT' ? dto.quantity : Math.abs(dto.quantity);
      if (dto.type !== 'ADJUSTMENT' && dto.quantity <= 0) {
        throw new ApiException('VALIDATION_FAILED', 400, 'Quantity must be positive for this movement type', { field: 'quantity' });
      }
      if (dto.type === 'ADJUSTMENT' && (dto.quantity === 0 || !dto.note)) {
        throw new ApiException('VALIDATION_FAILED', 400, 'Adjustment needs a signed quantity and a note', { field: 'quantity' });
      }

      const movementId = newId();
      const result = await this.db.transaction(async (tx) => {
        let [balance] = await tx.select().from(inventoryBalances).where(and(
          eq(inventoryBalances.organizationId, organizationId),
          eq(inventoryBalances.warehouseId, dto.warehouseId),
          eq(inventoryBalances.partId, dto.partId),
        )).for('update').limit(1);
        if (!balance) {
          if (signed < 0) throw new ApiException('NOT_FOUND', 404, 'Inventory balance not found');
          const id = newId();
          await tx.insert(inventoryBalances).values({
            id, organizationId, warehouseId: dto.warehouseId, partId: dto.partId,
            quantityOnHand: 0, quantityReserved: 0,
          });
          [balance] = await tx.select().from(inventoryBalances).where(eq(inventoryBalances.id, id)).for('update').limit(1);
        }
        const after = balance.quantityOnHand + signed;
        if (after < 0) throw new ApiException('INSUFFICIENT_STOCK', 409, 'Not enough available stock');
        await tx.update(inventoryBalances).set({ quantityOnHand: after, updatedAt: new Date() })
          .where(eq(inventoryBalances.id, balance.id));
        await tx.insert(inventoryMovements).values({
          id: movementId,
          organizationId,
          warehouseId: dto.warehouseId,
          partId: dto.partId,
          type: dto.type,
          quantity: signed,
          unitCost: dto.unitCost ?? part.unitCost,
          referenceType: dto.referenceType ?? null,
          referenceId: dto.referenceId ?? null,
          balanceAfter: after,
          note: dto.note ?? null,
          createdBy: user.id,
        });
        await this.audit.record({
          action: 'inventory.movement.created', organizationId, entityType: 'inventory_movement', entityId: movementId,
          after: { ...dto, balanceAfter: after },
        }, tx as unknown as Pick<Database, 'insert'>);
        return { movementId, after };
      });
      markAudited();
      const [movement] = await this.db.select().from(inventoryMovements).where(eq(inventoryMovements.id, result.movementId)).limit(1);
      const [balance] = await this.db.select().from(inventoryBalances).where(and(
        eq(inventoryBalances.warehouseId, dto.warehouseId), eq(inventoryBalances.partId, dto.partId),
      )).limit(1);
      return { ...movement, balance };
    });
  }

  // ---- reservations ----
  async listReservations(user: SessionUser, query: ReservationQueryDto) {
    const organizationId = this.org(user);
    const p = normalizePagination(query, 'createdAt');
    const conditions = [eq(inventoryReservations.organizationId, organizationId)];
    if (query.warehouseId) conditions.push(eq(inventoryReservations.warehouseId, query.warehouseId));
    if (query.partId) conditions.push(eq(inventoryReservations.partId, query.partId));
    if (query.workOrderId) conditions.push(eq(inventoryReservations.workOrderId, query.workOrderId));
    if (query.status) conditions.push(eq(inventoryReservations.status, query.status));
    if (query.expiringBefore) conditions.push(lte(inventoryReservations.expiresAt, new Date(query.expiringBefore)));
    const where = and(...conditions);
    const [rows, total] = await Promise.all([
      this.db.select().from(inventoryReservations).where(where).orderBy(desc(inventoryReservations.createdAt)).limit(p.pageSize).offset(p.offset),
      this.db.select({ count: sql<number>`count(*)` }).from(inventoryReservations).where(where),
    ]);
    return pageOf(rows, Number(total[0]?.count ?? 0), p);
  }

  async createReservation(user: SessionUser, dto: CreateReservationDto, key?: string) {
    const organizationId = this.org(user);
    return this.idempotency.run(key, 'inventory.reservation', organizationId, user.id, async () => {
      await this.requireWarehouse(organizationId, dto.warehouseId);
      await this.requireWorkOrder(organizationId, dto.workOrderId);
      const [part] = await this.db.select().from(parts)
        .where(and(eq(parts.id, dto.partId), eq(parts.organizationId, organizationId))).limit(1);
      if (!part) throw new ApiException('NOT_FOUND', 404, 'Part not found');
      const id = newId();
      await this.db.transaction(async (tx) => {
        const [balance] = await tx.select().from(inventoryBalances).where(and(
          eq(inventoryBalances.organizationId, organizationId),
          eq(inventoryBalances.warehouseId, dto.warehouseId),
          eq(inventoryBalances.partId, dto.partId),
        )).for('update').limit(1);
        if (!balance) throw new ApiException('NOT_FOUND', 404, 'Inventory balance not found');
        if (balance.quantityOnHand - balance.quantityReserved < dto.quantity) {
          throw new ApiException('INSUFFICIENT_STOCK', 409, 'Not enough available stock');
        }
        await tx.update(inventoryBalances).set({ quantityReserved: balance.quantityReserved + dto.quantity, updatedAt: new Date() })
          .where(eq(inventoryBalances.id, balance.id));
        await tx.insert(inventoryReservations).values({
          id, organizationId, warehouseId: dto.warehouseId, partId: dto.partId, workOrderId: dto.workOrderId,
          quantity: dto.quantity, status: 'ACTIVE',
          expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : new Date(Date.now() + 24 * 3600 * 1000),
          createdBy: user.id,
        });
        await tx.insert(inventoryMovements).values({
          id: newId(), organizationId, warehouseId: dto.warehouseId, partId: dto.partId, type: 'RESERVE',
          quantity: 0, balanceAfter: balance.quantityOnHand, referenceType: 'inventory_reservation', referenceId: id,
          note: dto.note ?? null, createdBy: user.id,
        });
        await this.audit.record({
          action: 'inventory.reservation.created', organizationId, entityType: 'inventory_reservation', entityId: id,
          after: { ...dto },
        }, tx as unknown as Pick<Database, 'insert'>);
      });
      markAudited();
      return this.getReservation(user, id);
    });
  }

  async getReservation(user: SessionUser, id: string) {
    const [row] = await this.db.select().from(inventoryReservations)
      .where(and(eq(inventoryReservations.id, id), eq(inventoryReservations.organizationId, this.org(user)))).limit(1);
    if (!row) throw new ApiException('NOT_FOUND', 404, 'Reservation not found');
    return row;
  }

  async releaseReservation(user: SessionUser, id: string, dto: ReservationActionDto) {
    const organizationId = this.org(user);
    const reservation = await this.getReservation(user, id);
    if (reservation.status !== 'ACTIVE') throw new ApiException('CONFLICT', 409, 'Reservation is not active');
    await this.db.transaction(async (tx) => {
      const [balance] = await tx.select().from(inventoryBalances).where(and(
        eq(inventoryBalances.warehouseId, reservation.warehouseId),
        eq(inventoryBalances.partId, reservation.partId),
      )).for('update').limit(1);
      if (balance) {
        await tx.update(inventoryBalances).set({
          quantityReserved: Math.max(0, balance.quantityReserved - reservation.quantity),
          updatedAt: new Date(),
        }).where(eq(inventoryBalances.id, balance.id));
        await tx.insert(inventoryMovements).values({
          id: newId(), organizationId, warehouseId: reservation.warehouseId, partId: reservation.partId, type: 'RELEASE',
          quantity: 0, balanceAfter: balance.quantityOnHand, referenceType: 'inventory_reservation', referenceId: id,
          note: dto.note ?? null, createdBy: user.id,
        });
      }
      await tx.update(inventoryReservations).set({ status: 'RELEASED', releasedAt: new Date() }).where(eq(inventoryReservations.id, id));
      await this.audit.record({
        action: 'inventory.reservation.released', organizationId, entityType: 'inventory_reservation', entityId: id,
        after: { note: dto.note ?? null },
      }, tx as unknown as Pick<Database, 'insert'>);
    });
    markAudited();
    return this.getReservation(user, id);
  }

  async consumeReservation(user: SessionUser, id: string, dto: ConsumeReservationDto, key?: string) {
    const organizationId = this.org(user);
    return this.idempotency.run(key, 'inventory.reservation.consume', organizationId, user.id, async () => {
      const reservation = await this.getReservation(user, id);
      if (reservation.status !== 'ACTIVE') throw new ApiException('CONFLICT', 409, 'Reservation is not active');
      const quantity = dto.quantity ?? reservation.quantity;
      if (quantity > reservation.quantity) throw new ApiException('CONFLICT', 409, 'Consume exceeds the reservation');
      const movementId = newId();
      await this.db.transaction(async (tx) => {
        const [balance] = await tx.select().from(inventoryBalances).where(and(
          eq(inventoryBalances.warehouseId, reservation.warehouseId),
          eq(inventoryBalances.partId, reservation.partId),
        )).for('update').limit(1);
        if (!balance || balance.quantityOnHand < quantity) {
          throw new ApiException('INSUFFICIENT_STOCK', 409, 'Not enough stock to consume');
        }
        await tx.update(inventoryBalances).set({
          quantityOnHand: balance.quantityOnHand - quantity,
          quantityReserved: Math.max(0, balance.quantityReserved - quantity),
          updatedAt: new Date(),
        }).where(eq(inventoryBalances.id, balance.id));
        await tx.insert(inventoryMovements).values({
          id: movementId, organizationId, warehouseId: reservation.warehouseId, partId: reservation.partId,
          type: 'CONSUME', quantity: -quantity, balanceAfter: balance.quantityOnHand - quantity,
          referenceType: 'inventory_reservation', referenceId: id, note: dto.note ?? null, createdBy: user.id,
        });
        const remaining = reservation.quantity - quantity;
        await tx.update(inventoryReservations).set({
          quantity: remaining,
          status: remaining === 0 ? 'CONSUMED' : 'ACTIVE',
          releasedAt: remaining === 0 ? new Date() : null,
        }).where(eq(inventoryReservations.id, id));
        await this.audit.record({
          action: 'inventory.reservation.consumed', organizationId, entityType: 'inventory_reservation', entityId: id,
          after: { quantity, remaining },
        }, tx as unknown as Pick<Database, 'insert'>);
      });
      markAudited();
      const [movement] = await this.db.select().from(inventoryMovements).where(eq(inventoryMovements.id, movementId)).limit(1);
      return { reservation: await this.getReservation(user, id), movement };
    });
  }

  // ---- transfers ----
  async listTransfers(user: SessionUser, query: TransferQueryDto) {
    const organizationId = this.org(user);
    const p = normalizePagination(query, 'createdAt');
    const conditions = [eq(inventoryTransfers.organizationId, organizationId)];
    if (query.status) conditions.push(eq(inventoryTransfers.status, query.status));
    if (query.fromWarehouseId) conditions.push(eq(inventoryTransfers.fromWarehouseId, query.fromWarehouseId));
    if (query.toWarehouseId) conditions.push(eq(inventoryTransfers.toWarehouseId, query.toWarehouseId));
    const where = and(...conditions);
    const [rows, total] = await Promise.all([
      this.db.select().from(inventoryTransfers).where(where).orderBy(desc(inventoryTransfers.createdAt)).limit(p.pageSize).offset(p.offset),
      this.db.select({ count: sql<number>`count(*)` }).from(inventoryTransfers).where(where),
    ]);
    return pageOf(rows, Number(total[0]?.count ?? 0), p);
  }

  async createTransfer(user: SessionUser, dto: CreateTransferDto, key?: string) {
    const organizationId = this.org(user);
    return this.idempotency.run(key, 'inventory.transfer', organizationId, user.id, async () => {
      if (dto.fromWarehouseId === dto.toWarehouseId) {
        throw new ApiException('VALIDATION_FAILED', 400, 'Source and destination warehouses must differ', { field: 'toWarehouseId' });
      }
      await this.requireWarehouse(organizationId, dto.fromWarehouseId);
      await this.requireWarehouse(organizationId, dto.toWarehouseId);
      const id = newId();
      await this.db.transaction(async (tx) => {
        await tx.insert(inventoryTransfers).values({
          id, organizationId, fromWarehouseId: dto.fromWarehouseId, toWarehouseId: dto.toWarehouseId,
          status: 'IN_TRANSIT', createdBy: user.id,
        });
        for (const line of dto.items) {
          const [part] = await tx.select().from(parts)
            .where(and(eq(parts.id, line.partId), eq(parts.organizationId, organizationId))).limit(1);
          if (!part) throw new ApiException('NOT_FOUND', 404, 'Part not found');
          const [balance] = await tx.select().from(inventoryBalances).where(and(
            eq(inventoryBalances.organizationId, organizationId),
            eq(inventoryBalances.warehouseId, dto.fromWarehouseId),
            eq(inventoryBalances.partId, line.partId),
          )).for('update').limit(1);
          if (!balance || balance.quantityOnHand - balance.quantityReserved < line.quantity) {
            throw new ApiException('INSUFFICIENT_STOCK', 409, 'Not enough available stock to transfer');
          }
          const after = balance.quantityOnHand - line.quantity;
          await tx.update(inventoryBalances).set({ quantityOnHand: after, updatedAt: new Date() })
            .where(eq(inventoryBalances.id, balance.id));
          await tx.insert(inventoryMovements).values({
            id: newId(), organizationId, warehouseId: dto.fromWarehouseId, partId: line.partId, type: 'TRANSFER_OUT',
            quantity: -line.quantity, balanceAfter: after, referenceType: 'inventory_transfer', referenceId: id,
            createdBy: user.id,
          });
        }
        await this.audit.record({
          action: 'inventory.transfer.created', organizationId, entityType: 'inventory_transfer', entityId: id,
          after: dto,
        }, tx as unknown as Pick<Database, 'insert'>);
      });
      markAudited();
      return this.getTransfer(user, id);
    });
  }

  async getTransfer(user: SessionUser, id: string) {
    const [row] = await this.db.select().from(inventoryTransfers)
      .where(and(eq(inventoryTransfers.id, id), eq(inventoryTransfers.organizationId, this.org(user)))).limit(1);
    if (!row) throw new ApiException('NOT_FOUND', 404, 'Transfer not found');
    const lines = await this.db.select().from(inventoryMovements).where(and(
      eq(inventoryMovements.referenceType, 'inventory_transfer'),
      eq(inventoryMovements.referenceId, id),
    ));
    return { ...row, lines };
  }

  async receiveTransfer(user: SessionUser, id: string, note: string | undefined, key?: string) {
    const organizationId = this.org(user);
    return this.idempotency.run(key, 'inventory.transfer.receive', organizationId, user.id, async () => {
      const transfer = await this.getTransfer(user, id);
      if (transfer.status !== 'IN_TRANSIT') throw new ApiException('CONFLICT', 409, 'Transfer is not in transit');
      const outgoing = transfer.lines.filter((line) => line.type === 'TRANSFER_OUT');
      await this.db.transaction(async (tx) => {
        for (const line of outgoing) {
          const quantity = Math.abs(line.quantity);
          let [balance] = await tx.select().from(inventoryBalances).where(and(
            eq(inventoryBalances.organizationId, organizationId),
            eq(inventoryBalances.warehouseId, transfer.toWarehouseId),
            eq(inventoryBalances.partId, line.partId),
          )).for('update').limit(1);
          if (!balance) {
            const balanceId = newId();
            await tx.insert(inventoryBalances).values({
              id: balanceId, organizationId, warehouseId: transfer.toWarehouseId, partId: line.partId,
              quantityOnHand: 0, quantityReserved: 0,
            });
            [balance] = await tx.select().from(inventoryBalances).where(eq(inventoryBalances.id, balanceId)).for('update').limit(1);
          }
          const after = balance.quantityOnHand + quantity;
          await tx.update(inventoryBalances).set({ quantityOnHand: after, updatedAt: new Date() })
            .where(eq(inventoryBalances.id, balance.id));
          await tx.insert(inventoryMovements).values({
            id: newId(), organizationId, warehouseId: transfer.toWarehouseId, partId: line.partId, type: 'TRANSFER_IN',
            quantity, balanceAfter: after, referenceType: 'inventory_transfer', referenceId: id,
            note: note ?? null, createdBy: user.id,
          });
        }
        await tx.update(inventoryTransfers).set({ status: 'RECEIVED' }).where(eq(inventoryTransfers.id, id));
        await this.audit.record({
          action: 'inventory.transfer.received', organizationId, entityType: 'inventory_transfer', entityId: id,
          after: { note: note ?? null },
        }, tx as unknown as Pick<Database, 'insert'>);
      });
      markAudited();
      return this.getTransfer(user, id);
    });
  }

  // ---- helpers ----
  private async requireWarehouse(organizationId: string, id: string) {
    const [row] = await this.db.select().from(warehouses)
      .where(and(eq(warehouses.id, id), eq(warehouses.organizationId, organizationId))).limit(1);
    if (!row) throw new ApiException('NOT_FOUND', 404, 'Warehouse not found');
    return row;
  }

  private async requireWorkOrder(organizationId: string, id: string) {
    const [row] = await this.db.select({ id: workOrders.id }).from(workOrders)
      .where(and(eq(workOrders.id, id), eq(workOrders.organizationId, organizationId))).limit(1);
    if (!row) throw new ApiException('NOT_FOUND', 404, 'Work order not found');
    return row;
  }

  /** Used by the report module for inventory value without duplicating joins. */
  async onHandValue(organizationId: string): Promise<number> {
    const [row] = await this.db.select({
      value: sql<string>`COALESCE(SUM(${inventoryBalances.quantityOnHand} * ${parts.unitCost}), 0)`,
    }).from(inventoryBalances)
      .innerJoin(parts, eq(inventoryBalances.partId, parts.id))
      .where(eq(inventoryBalances.organizationId, organizationId));
    return Number(row?.value ?? 0);
  }
}
