import { Inject, Injectable } from '@nestjs/common';
import type { SessionUser } from '@aftercare/shared';
import { randomBytes } from 'node:crypto';
import { and, asc, desc, eq, inArray, like, or, sql } from 'drizzle-orm';
import {
  brands,
  files,
  inventoryMovements,
  productCategories,
  productDocuments,
  productModels,
  productRegistrations,
  products,
  serviceCases,
  warrantyRegistrations,
  type Database,
} from '@aftercare/db';
import { ApiException } from '../common/api-error';
import { DB } from '../common/platform/tokens';
import { newId } from '../common/ids';
import { markAudited } from '../common/async-context';
import { AuditService } from '../audit/audit.service';
import { TenancyService } from '../tenancy/tenancy.service';
import { normalizePagination, pageOf } from '../common/pagination';
import { isCustomerSession } from '../common/subject-scope';
import type {
  BrandDto,
  CategoryDto,
  ListCategoriesQueryDto,
  ListModelsQueryDto,
  ListProductsQueryDto,
  ListQueryDto,
  ProductDocumentDto,
  ProductDto,
  ProductModelDto,
  UpdateBrandDto,
  UpdateCategoryDto,
  UpdateProductDto,
  UpdateProductModelDto,
} from './dto/catalog.dto';

@Injectable()
export class CatalogService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly tenancy: TenancyService,
    private readonly audit: AuditService,
  ) {}

  private org(user: SessionUser): string {
    return this.tenancy.organizationId(user);
  }

  private slug(name: string): string {
    return (
      name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 70) ||
      'item'
    );
  }

  // ---- brands ----
  async listBrands(user: SessionUser, query: ListQueryDto) {
    const organizationId = this.org(user);
    const p = normalizePagination(query, 'name');
    const where = and(
      eq(brands.organizationId, organizationId),
      query.search ? like(brands.name, `%${query.search}%`) : sql`1 = 1`,
    );
    const [rows, total] = await Promise.all([
      this.db.select().from(brands).where(where).orderBy(asc(brands.name)).limit(p.pageSize).offset(p.offset),
      this.db.select({ count: sql<number>`count(*)` }).from(brands).where(where),
    ]);
    return pageOf(rows, Number(total[0]?.count ?? 0), p);
  }

  async createBrand(user: SessionUser, dto: BrandDto) {
    const organizationId = this.org(user);
    const id = newId();
    try {
      await this.db.insert(brands).values({
        id,
        organizationId,
        name: dto.name,
        slug: dto.slug ?? this.slug(dto.name),
        logoFileId: dto.logoFileId ?? null,
      });
    } catch (error) {
      this.duplicate(error, 'Brand slug already exists', 'slug');
    }
    await this.audit.record({ action: 'brand.created', organizationId, entityType: 'brand', entityId: id, after: dto });
    markAudited();
    return this.getBrand(user, id);
  }

  async getBrand(user: SessionUser, id: string) {
    const [row] = await this.db
      .select()
      .from(brands)
      .where(and(eq(brands.id, id), eq(brands.organizationId, this.org(user))))
      .limit(1);
    if (!row) throw new ApiException('NOT_FOUND', 404, 'Brand not found');
    return row;
  }

  async updateBrand(user: SessionUser, id: string, dto: UpdateBrandDto) {
    const before = await this.getBrand(user, id);
    try {
      await this.db.update(brands).set({
        ...(dto.name !== undefined ? { name: dto.name } : {}),
        ...(dto.slug !== undefined ? { slug: dto.slug } : {}),
        ...(dto.logoFileId !== undefined ? { logoFileId: dto.logoFileId } : {}),
      }).where(eq(brands.id, id));
    } catch (error) {
      this.duplicate(error, 'Brand slug already exists', 'slug');
    }
    await this.audit.record({ action: 'brand.updated', organizationId: before.organizationId, entityType: 'brand', entityId: id, before, after: dto });
    markAudited();
    return this.getBrand(user, id);
  }

  async removeBrand(user: SessionUser, id: string) {
    const before = await this.getBrand(user, id);
    const [models] = await this.db.select({ count: sql<number>`count(*)` }).from(productModels).where(eq(productModels.brandId, id));
    if (Number(models?.count ?? 0) > 0) throw new ApiException('CONFLICT', 409, 'Brand has models');
    await this.db.delete(brands).where(eq(brands.id, id));
    await this.audit.record({ action: 'brand.deleted', organizationId: before.organizationId, entityType: 'brand', entityId: id, before });
    markAudited();
  }

  // ---- categories ----
  async listCategories(user: SessionUser, query: ListCategoriesQueryDto) {
    const organizationId = this.org(user);
    const p = normalizePagination(query, 'name');
    const where = and(
      eq(productCategories.organizationId, organizationId),
      query.parentId ? eq(productCategories.parentId, query.parentId) : sql`1 = 1`,
      query.search ? like(productCategories.name, `%${query.search}%`) : sql`1 = 1`,
    );
    const [rows, total] = await Promise.all([
      this.db.select().from(productCategories).where(where).orderBy(asc(productCategories.name)).limit(p.pageSize).offset(p.offset),
      this.db.select({ count: sql<number>`count(*)` }).from(productCategories).where(where),
    ]);
    if (query.include === 'tree') {
      const all = await this.db.select().from(productCategories).where(eq(productCategories.organizationId, organizationId)).orderBy(asc(productCategories.name));
      return this.buildTree(all);
    }
    return pageOf(rows, Number(total[0]?.count ?? 0), p);
  }

  private buildTree(rows: Array<typeof productCategories.$inferSelect>) {
    const byId = new Map(rows.map((row) => [row.id, { ...row, children: [] as unknown[] }]));
    const roots: unknown[] = [];
    for (const node of byId.values()) {
      const parent = node.parentId ? byId.get(node.parentId) : undefined;
      if (parent) parent.children.push(node);
      else roots.push(node);
    }
    return roots;
  }

  async createCategory(user: SessionUser, dto: CategoryDto) {
    const organizationId = this.org(user);
    if (dto.parentId) await this.assertCategory(organizationId, dto.parentId);
    const id = newId();
    try {
      await this.db.insert(productCategories).values({
        id,
        organizationId,
        parentId: dto.parentId ?? null,
        name: dto.name,
        slug: dto.slug ?? this.slug(dto.name),
        description: dto.description ?? null,
      });
    } catch (error) {
      this.duplicate(error, 'Category slug already exists', 'slug');
    }
    await this.audit.record({ action: 'product_category.created', organizationId, entityType: 'product_category', entityId: id, after: dto });
    markAudited();
    return this.getCategory(user, id);
  }

  async getCategory(user: SessionUser, id: string) {
    await this.assertCategory(this.org(user), id);
    const [row] = await this.db.select().from(productCategories).where(eq(productCategories.id, id)).limit(1);
    return row;
  }

  async updateCategory(user: SessionUser, id: string, dto: UpdateCategoryDto) {
    const organizationId = this.org(user);
    const before = await this.getCategory(user, id);
    if (dto.parentId) {
      if (dto.parentId === id) throw new ApiException('VALIDATION_FAILED', 400, 'Category cannot be its own parent');
      await this.assertCategory(organizationId, dto.parentId);
      let cursor: string | null = dto.parentId;
      for (let i = 0; i < 32 && cursor; i += 1) {
        const [parent] = await this.db.select({ parentId: productCategories.parentId }).from(productCategories).where(eq(productCategories.id, cursor)).limit(1);
        if (!parent) break;
        if (parent.parentId === id) throw new ApiException('VALIDATION_FAILED', 400, 'Category cycle detected');
        cursor = parent.parentId;
      }
    }
    try {
      await this.db.update(productCategories).set({
        ...(dto.name !== undefined ? { name: dto.name } : {}),
        ...(dto.slug !== undefined ? { slug: dto.slug } : {}),
        ...(dto.description !== undefined ? { description: dto.description } : {}),
        ...(dto.parentId !== undefined ? { parentId: dto.parentId } : {}),
      }).where(eq(productCategories.id, id));
    } catch (error) {
      this.duplicate(error, 'Category slug already exists', 'slug');
    }
    await this.audit.record({ action: 'product_category.updated', organizationId, entityType: 'product_category', entityId: id, before, after: dto });
    markAudited();
    return this.getCategory(user, id);
  }

  async removeCategory(user: SessionUser, id: string) {
    const before = await this.getCategory(user, id);
    const [children] = await this.db.select({ count: sql<number>`count(*)` }).from(productCategories).where(eq(productCategories.parentId, id));
    const [models] = await this.db.select({ count: sql<number>`count(*)` }).from(productModels).where(eq(productModels.categoryId, id));
    if (Number(children?.count ?? 0) + Number(models?.count ?? 0) > 0) {
      throw new ApiException('CONFLICT', 409, 'Category has children or models');
    }
    await this.db.delete(productCategories).where(eq(productCategories.id, id));
    await this.audit.record({ action: 'product_category.deleted', organizationId: before.organizationId, entityType: 'product_category', entityId: id, before });
    markAudited();
  }

  // ---- models ----
  async listModels(user: SessionUser, query: ListModelsQueryDto) {
    const organizationId = this.org(user);
    const p = normalizePagination(query, 'name');
    const where = and(
      eq(productModels.organizationId, organizationId),
      query.brandId ? eq(productModels.brandId, query.brandId) : sql`1 = 1`,
      query.categoryId ? eq(productModels.categoryId, query.categoryId) : sql`1 = 1`,
      query.search
        ? or(like(productModels.name, `%${query.search}%`), like(productModels.modelCode, `%${query.search}%`))!
        : sql`1 = 1`,
    );
    const [rows, total] = await Promise.all([
      this.db.select().from(productModels).where(where).orderBy(asc(productModels.name)).limit(p.pageSize).offset(p.offset),
      this.db.select({ count: sql<number>`count(*)` }).from(productModels).where(where),
    ]);
    return pageOf(rows, Number(total[0]?.count ?? 0), p);
  }

  async createModel(user: SessionUser, dto: ProductModelDto) {
    const organizationId = this.org(user);
    await this.assertBrand(organizationId, dto.brandId);
    if (dto.categoryId) await this.assertCategory(organizationId, dto.categoryId);
    const id = newId();
    try {
      await this.db.insert(productModels).values({
        id,
        organizationId,
        brandId: dto.brandId,
        categoryId: dto.categoryId ?? null,
        name: dto.name,
        modelCode: dto.modelCode,
        description: dto.description ?? null,
        specs: dto.specs ?? null,
        imageFileId: dto.imageFileId ?? null,
      });
    } catch (error) {
      this.duplicate(error, 'Model code already exists', 'modelCode');
    }
    await this.audit.record({ action: 'product_model.created', organizationId, entityType: 'product_model', entityId: id, after: dto });
    markAudited();
    return this.getModel(user, id);
  }

  async getModel(user: SessionUser, id: string, include?: string) {
    const [row] = await this.db
      .select()
      .from(productModels)
      .where(and(eq(productModels.id, id), eq(productModels.organizationId, this.org(user))))
      .limit(1);
    if (!row) throw new ApiException('NOT_FOUND', 404, 'Product model not found');
    if (include === 'documents') {
      // B-02/F-01: customers only see documents explicitly marked PUBLIC.
      const conditions = [eq(productDocuments.productModelId, id)];
      if (isCustomerSession(user)) conditions.push(eq(productDocuments.visibility, 'PUBLIC'));
      const docs = await this.db.select().from(productDocuments).where(and(...conditions));
      return { ...row, documents: docs };
    }
    return row;
  }

  async updateModel(user: SessionUser, id: string, dto: UpdateProductModelDto) {
    const before = await this.getModel(user, id);
    if (dto.categoryId) await this.assertCategory(this.org(user), dto.categoryId);
    try {
      await this.db.update(productModels).set({
        ...(dto.name !== undefined ? { name: dto.name } : {}),
        ...(dto.categoryId !== undefined ? { categoryId: dto.categoryId } : {}),
        ...(dto.description !== undefined ? { description: dto.description } : {}),
        ...(dto.specs !== undefined ? { specs: dto.specs } : {}),
        ...(dto.imageFileId !== undefined ? { imageFileId: dto.imageFileId } : {}),
      }).where(eq(productModels.id, id));
    } catch (error) {
      this.duplicate(error, 'Model code already exists', 'modelCode');
    }
    await this.audit.record({ action: 'product_model.updated', organizationId: before.organizationId, entityType: 'product_model', entityId: id, before, after: dto });
    markAudited();
    return this.getModel(user, id);
  }

  async removeModel(user: SessionUser, id: string) {
    const before = await this.getModel(user, id);
    const [used] = await this.db.select({ count: sql<number>`count(*)` }).from(products).where(eq(products.productModelId, id));
    if (Number(used?.count ?? 0) > 0) throw new ApiException('CONFLICT', 409, 'Model has products');
    await this.db.delete(productModels).where(eq(productModels.id, id));
    await this.audit.record({ action: 'product_model.deleted', organizationId: before.organizationId, entityType: 'product_model', entityId: id, before });
    markAudited();
  }

  async listDocuments(user: SessionUser, modelId: string) {
    await this.getModel(user, modelId);
    const conditions = [eq(productDocuments.productModelId, modelId)];
    if (isCustomerSession(user)) conditions.push(eq(productDocuments.visibility, 'PUBLIC'));
    const rows = await this.db.select().from(productDocuments).where(and(...conditions)).orderBy(desc(productDocuments.createdAt));
    return pageOf(rows, rows.length, normalizePagination({ pageSize: 100 }, 'createdAt'));
  }

  async addDocument(user: SessionUser, modelId: string, dto: ProductDocumentDto) {
    const model = await this.getModel(user, modelId);
    const [file] = await this.db.select({ id: files.id }).from(files).where(and(eq(files.id, dto.fileId), eq(files.organizationId, model.organizationId))).limit(1);
    if (!file) throw new ApiException('VALIDATION_FAILED', 400, 'File is not completed', { field: 'fileId' });
    const id = newId();
    await this.db.insert(productDocuments).values({
      id,
      organizationId: model.organizationId,
      productModelId: modelId,
      fileId: dto.fileId,
      title: dto.title,
      kind: dto.kind,
      visibility: dto.visibility ?? 'INTERNAL',
    });
    await this.audit.record({ action: 'product_document.created', organizationId: model.organizationId, entityType: 'product_document', entityId: id, after: dto });
    markAudited();
    const [row] = await this.db.select().from(productDocuments).where(eq(productDocuments.id, id)).limit(1);
    return row;
  }

  async removeDocument(user: SessionUser, modelId: string, documentId: string) {
    const model = await this.getModel(user, modelId);
    const [row] = await this.db.select().from(productDocuments).where(and(eq(productDocuments.id, documentId), eq(productDocuments.productModelId, modelId))).limit(1);
    if (!row) throw new ApiException('NOT_FOUND', 404, 'Document not found');
    await this.db.delete(productDocuments).where(eq(productDocuments.id, documentId));
    await this.audit.record({ action: 'product_document.deleted', organizationId: model.organizationId, entityType: 'product_document', entityId: documentId, before: row });
    markAudited();
  }

  // ---- products ----
  async listProducts(user: SessionUser, query: ListProductsQueryDto) {
    const organizationId = this.org(user);
    const p = normalizePagination(query, 'createdAt');
    const where = and(
      eq(products.organizationId, organizationId),
      query.modelId ? eq(products.productModelId, query.modelId) : sql`1 = 1`,
      query.status ? eq(products.status, query.status) : sql`1 = 1`,
      query.serial ? like(products.serialNumber, `%${query.serial}%`) : sql`1 = 1`,
      query.search ? or(like(products.serialNumber, `%${query.search}%`), like(products.sku, `%${query.search}%`))! : sql`1 = 1`,
    );
    const [rows, total] = await Promise.all([
      this.db.select().from(products).where(where).orderBy(desc(products.createdAt)).limit(p.pageSize).offset(p.offset),
      this.db.select({ count: sql<number>`count(*)` }).from(products).where(where),
    ]);
    return pageOf(rows, Number(total[0]?.count ?? 0), p);
  }

  async createProduct(user: SessionUser, dto: ProductDto) {
    const organizationId = this.org(user);
    await this.getModel(user, dto.productModelId);
    const id = newId();
    try {
      await this.db.insert(products).values({
        id,
        organizationId,
        productModelId: dto.productModelId,
        sku: dto.sku,
        serialNumber: dto.serialNumber,
        status: 'IN_STOCK',
        manufacturedAt: dto.manufacturedAt ? new Date(dto.manufacturedAt) : null,
        attributes: dto.attributes ?? null,
        qrToken: randomBytes(16).toString('hex'),
      });
    } catch (error) {
      this.duplicate(error, 'Serial number or QR token already exists', 'serialNumber');
    }
    await this.audit.record({ action: 'product.created', organizationId, entityType: 'product', entityId: id, after: dto });
    markAudited();
    return this.getProduct(user, id);
  }

  async getProduct(user: SessionUser, id: string, include?: string): Promise<any> {
    const organizationId = this.org(user);
    const customer = isCustomerSession(user);
    const [row] = await this.db.select().from(products).where(and(eq(products.id, id), eq(products.organizationId, organizationId))).limit(1);
    if (!row) throw new ApiException('NOT_FOUND', 404, 'Product not found');
    // B-02: a customer may only open a product it owns through a registration.
    const ownership = customer
      ? [eq(productRegistrations.productId, id), eq(productRegistrations.customerUserId, user.id)]
      : [eq(productRegistrations.productId, id)];
    if (customer) {
      const [owned] = await this.db.select({ id: productRegistrations.id }).from(productRegistrations)
        .where(and(...ownership)).limit(1);
      if (!owned) throw new ApiException('NOT_FOUND', 404, 'Product not found');
    }
    if (!include) return row;
    const result: Record<string, unknown> = { ...row };
    if (include.includes('warranty')) {
      const regIds = (await this.db.select({ id: productRegistrations.id }).from(productRegistrations)
        .where(and(...ownership))).map((r) => r.id);
      result.warrantyRegistrations = regIds.length
        ? await this.db.select().from(warrantyRegistrations).where(inArray(warrantyRegistrations.productRegistrationId, regIds))
        : [];
    }
    if (include.includes('registrations')) {
      result.registrations = await this.db.select().from(productRegistrations).where(and(...ownership));
    }
    return result;
  }

  async updateProduct(user: SessionUser, id: string, dto: UpdateProductDto) {
    const before = await this.getProduct(user, id);
    try {
      await this.db.update(products).set({
        ...(dto.sku !== undefined ? { sku: dto.sku } : {}),
        ...(dto.status !== undefined ? { status: dto.status } : {}),
        ...(dto.manufacturedAt !== undefined ? { manufacturedAt: dto.manufacturedAt ? new Date(dto.manufacturedAt) : null } : {}),
        ...(dto.attributes !== undefined ? { attributes: dto.attributes } : {}),
      }).where(eq(products.id, id));
    } catch (error) {
      this.duplicate(error, 'Product constraint conflict', 'sku');
    }
    await this.audit.record({ action: 'product.updated', organizationId: before.organizationId, entityType: 'product', entityId: id, before, after: dto });
    markAudited();
    return this.getProduct(user, id);
  }

  async removeProduct(user: SessionUser, id: string) {
    const before = await this.getProduct(user, id);
    const [regs] = await this.db.select({ count: sql<number>`count(*)` }).from(productRegistrations).where(eq(productRegistrations.productId, id));
    const [cases] = await this.db.select({ count: sql<number>`count(*)` }).from(serviceCases).where(eq(serviceCases.productId, id));
    const [movements] = await this.db.select({ count: sql<number>`count(*)` }).from(inventoryMovements).where(eq(inventoryMovements.referenceId, id));
    if (Number(regs?.count ?? 0) + Number(cases?.count ?? 0) + Number(movements?.count ?? 0) > 0) {
      throw new ApiException('CONFLICT', 409, 'Product has registrations, cases or movements');
    }
    await this.db.delete(products).where(eq(products.id, id));
    await this.audit.record({ action: 'product.deleted', organizationId: before.organizationId, entityType: 'product', entityId: id, before });
    markAudited();
  }

  async lookup(user: SessionUser, serial?: string, qrToken?: string) {
    if (!serial && !qrToken) throw new ApiException('VALIDATION_FAILED', 400, 'serial or qrToken is required');
    const organizationId = this.org(user);
    const condition = serial ? eq(products.serialNumber, serial) : eq(products.qrToken, qrToken!);
    const [row] = await this.db.select().from(products).where(and(eq(products.organizationId, organizationId), condition)).limit(1);
    if (!row) throw new ApiException('NOT_FOUND', 404, 'Product not found');
    return row;
  }

  async assertProduct(organizationId: string, id: string) {
    const [row] = await this.db.select({ id: products.id, status: products.status }).from(products).where(and(eq(products.id, id), eq(products.organizationId, organizationId))).limit(1);
    if (!row) throw new ApiException('NOT_FOUND', 404, 'Product not found');
    return row;
  }

  private async assertBrand(organizationId: string, id: string) {
    const [row] = await this.db.select({ id: brands.id }).from(brands).where(and(eq(brands.id, id), eq(brands.organizationId, organizationId))).limit(1);
    if (!row) throw new ApiException('NOT_FOUND', 404, 'Brand not found');
  }

  private async assertCategory(organizationId: string, id: string) {
    const [row] = await this.db.select({ id: productCategories.id }).from(productCategories).where(and(eq(productCategories.id, id), eq(productCategories.organizationId, organizationId))).limit(1);
    if (!row) throw new ApiException('NOT_FOUND', 404, 'Category not found');
  }

  private duplicate(error: unknown, message: string, field: string): never {
    if (error && typeof error === 'object' && (error as { code?: string }).code === 'ER_DUP_ENTRY') {
      throw new ApiException('CONFLICT', 409, message, { field });
    }
    throw error;
  }
}
