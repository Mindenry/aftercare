import {
  Body,
  Controller,
  Delete,
  Get,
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
import { CatalogService } from './catalog.service';
import {
  BrandDto,
  CategoryDto,
  ListCategoriesQueryDto,
  ListModelsQueryDto,
  ListProductsQueryDto,
  ListQueryDto,
  LookupProductQueryDto,
  ProductDocumentDto,
  ProductDto,
  ProductModelDto,
  UpdateBrandDto,
  UpdateCategoryDto,
  UpdateProductDto,
  UpdateProductModelDto,
} from './dto/catalog.dto';

@ApiTags('catalog')
@Controller()
export class CatalogController {
  constructor(private readonly catalog: CatalogService) {}

  @Get('brands')
  @Permissions(PERMISSIONS.PRODUCT_READ)
  listBrands(@CurrentUser() user: SessionUser, @Query() query: ListQueryDto) {
    return this.catalog.listBrands(user, query);
  }

  @Post('brands')
  @Permissions(PERMISSIONS.PRODUCT_WRITE)
  createBrand(@CurrentUser() user: SessionUser, @Body() dto: BrandDto) {
    return this.catalog.createBrand(user, dto);
  }

  @Get('brands/:id')
  @Permissions(PERMISSIONS.PRODUCT_READ)
  getBrand(@CurrentUser() user: SessionUser, @Param('id') id: string) {
    return this.catalog.getBrand(user, id);
  }

  @Patch('brands/:id')
  @Permissions(PERMISSIONS.PRODUCT_WRITE)
  updateBrand(@CurrentUser() user: SessionUser, @Param('id') id: string, @Body() dto: UpdateBrandDto) {
    return this.catalog.updateBrand(user, id, dto);
  }

  @Delete('brands/:id')
  @HttpCode(204)
  @Permissions(PERMISSIONS.PRODUCT_WRITE)
  async removeBrand(@CurrentUser() user: SessionUser, @Param('id') id: string) {
    await this.catalog.removeBrand(user, id);
  }

  @Get('product-categories')
  @Permissions(PERMISSIONS.PRODUCT_READ)
  listCategories(@CurrentUser() user: SessionUser, @Query() query: ListCategoriesQueryDto) {
    return this.catalog.listCategories(user, query);
  }

  @Post('product-categories')
  @Permissions(PERMISSIONS.PRODUCT_WRITE)
  createCategory(@CurrentUser() user: SessionUser, @Body() dto: CategoryDto) {
    return this.catalog.createCategory(user, dto);
  }

  @Get('product-categories/:id')
  @Permissions(PERMISSIONS.PRODUCT_READ)
  getCategory(@CurrentUser() user: SessionUser, @Param('id') id: string) {
    return this.catalog.getCategory(user, id);
  }

  @Patch('product-categories/:id')
  @Permissions(PERMISSIONS.PRODUCT_WRITE)
  updateCategory(@CurrentUser() user: SessionUser, @Param('id') id: string, @Body() dto: UpdateCategoryDto) {
    return this.catalog.updateCategory(user, id, dto);
  }

  @Delete('product-categories/:id')
  @HttpCode(204)
  @Permissions(PERMISSIONS.PRODUCT_WRITE)
  async removeCategory(@CurrentUser() user: SessionUser, @Param('id') id: string) {
    await this.catalog.removeCategory(user, id);
  }

  @Get('product-models')
  @Permissions(PERMISSIONS.PRODUCT_READ)
  listModels(@CurrentUser() user: SessionUser, @Query() query: ListModelsQueryDto) {
    return this.catalog.listModels(user, query);
  }

  @Post('product-models')
  @Permissions(PERMISSIONS.PRODUCT_WRITE)
  createModel(@CurrentUser() user: SessionUser, @Body() dto: ProductModelDto) {
    return this.catalog.createModel(user, dto);
  }

  @Get('product-models/:id/documents')
  @Permissions(PERMISSIONS.PRODUCT_READ)
  listDocuments(@CurrentUser() user: SessionUser, @Param('id') id: string) {
    return this.catalog.listDocuments(user, id);
  }

  @Post('product-models/:id/documents')
  @Permissions(PERMISSIONS.PRODUCT_WRITE)
  addDocument(@CurrentUser() user: SessionUser, @Param('id') id: string, @Body() dto: ProductDocumentDto) {
    return this.catalog.addDocument(user, id, dto);
  }

  @Delete('product-models/:id/documents/:documentId')
  @HttpCode(204)
  @Permissions(PERMISSIONS.PRODUCT_WRITE)
  async removeDocument(
    @CurrentUser() user: SessionUser,
    @Param('id') id: string,
    @Param('documentId') documentId: string,
  ) {
    await this.catalog.removeDocument(user, id, documentId);
  }

  @Get('product-models/:id')
  @Permissions(PERMISSIONS.PRODUCT_READ)
  getModel(@CurrentUser() user: SessionUser, @Param('id') id: string, @Query('include') include?: string) {
    return this.catalog.getModel(user, id, include);
  }

  @Patch('product-models/:id')
  @Permissions(PERMISSIONS.PRODUCT_WRITE)
  updateModel(@CurrentUser() user: SessionUser, @Param('id') id: string, @Body() dto: UpdateProductModelDto) {
    return this.catalog.updateModel(user, id, dto);
  }

  @Delete('product-models/:id')
  @HttpCode(204)
  @Permissions(PERMISSIONS.PRODUCT_WRITE)
  async removeModel(@CurrentUser() user: SessionUser, @Param('id') id: string) {
    await this.catalog.removeModel(user, id);
  }

  @Get('products/lookup')
  @Permissions(PERMISSIONS.PRODUCT_READ)
  lookup(@CurrentUser() user: SessionUser, @Query() query: LookupProductQueryDto) {
    return this.catalog.lookup(user, query.serial, query.qrToken);
  }

  @Get('products')
  @Permissions(PERMISSIONS.PRODUCT_READ)
  listProducts(@CurrentUser() user: SessionUser, @Query() query: ListProductsQueryDto) {
    return this.catalog.listProducts(user, query);
  }

  @Post('products')
  @Permissions(PERMISSIONS.PRODUCT_WRITE)
  createProduct(@CurrentUser() user: SessionUser, @Body() dto: ProductDto) {
    return this.catalog.createProduct(user, dto);
  }

  @Get('products/:id')
  @Permissions(PERMISSIONS.PRODUCT_READ)
  getProduct(@CurrentUser() user: SessionUser, @Param('id') id: string, @Query('include') include?: string) {
    return this.catalog.getProduct(user, id, include);
  }

  @Patch('products/:id')
  @Permissions(PERMISSIONS.PRODUCT_WRITE)
  updateProduct(@CurrentUser() user: SessionUser, @Param('id') id: string, @Body() dto: UpdateProductDto) {
    return this.catalog.updateProduct(user, id, dto);
  }

  @Delete('products/:id')
  @HttpCode(204)
  @Permissions(PERMISSIONS.PRODUCT_WRITE)
  async removeProduct(@CurrentUser() user: SessionUser, @Param('id') id: string) {
    await this.catalog.removeProduct(user, id);
  }
}
