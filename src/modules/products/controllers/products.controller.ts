import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ProductsService } from '@/modules/products/services/products.service';
import { CreateProductDto } from '@/modules/products/dto/create-product.dto';
import { UpdateProductDto } from '@/modules/products/dto/update-product.dto';
import { FilterProductsDto } from '@/modules/products/dto/filter-products.dto';
import { FilterProfitabilityDto } from '@/modules/products/dto/filter-profitability.dto';
import { CreateStockEntryDto } from '@/modules/products/dto/create-stock-entry.dto';
import { BulkImportProductsDto } from '@/modules/products/dto/bulk-import-products.dto';
import { CreateBrandDto } from '@/modules/products/dto/create-brand.dto';
import { CreateCategoryDto } from '@/modules/products/dto/create-category.dto';
import { UpdateCategoryDto } from '@/modules/products/dto/update-category.dto';
import { CreateProductBadgeDto } from '@/modules/products/dto/create-product-badge.dto';
import { UpdateProductBadgeDto } from '@/modules/products/dto/update-product-badge.dto';
import { Public } from '@/common/decorators/public.decorator';
import { RequirePermissions } from '@/common/decorators/permissions.decorator';
import { Permission } from '@/common/enums/permission.enum';

@Controller('products')
export class ProductsController {
  constructor(private readonly productsService: ProductsService) {}

  @Public()
  @Get()
  async findAll(@Query() filterDto: FilterProductsDto) {
    return await this.productsService.findAll(filterDto);
  }

  @Public()
  @Get('brands')
  async findAllBrands() {
    return await this.productsService.findAllBrands();
  }

  @RequirePermissions(Permission.CATEGORIES_MANAGE)
  @Post('brands')
  async createBrand(@Body() createBrandDto: CreateBrandDto) {
    return await this.productsService.createBrand(createBrandDto);
  }

  @Public()
  @Get('categories')
  async findAllCategories() {
    return await this.productsService.findAllCategories();
  }

  @RequirePermissions(Permission.CATEGORIES_MANAGE)
  @Post('categories')
  async createCategory(@Body() createCategoryDto: CreateCategoryDto) {
    return await this.productsService.createCategory(createCategoryDto);
  }

  @Public()
  @Get('categories/:id')
  async findCategoryById(@Param('id') id: string) {
    return await this.productsService.findCategoryById(id);
  }

  @RequirePermissions(Permission.CATEGORIES_MANAGE)
  @Patch('categories/:id')
  async updateCategory(
    @Param('id') id: string,
    @Body() updateCategoryDto: UpdateCategoryDto,
  ) {
    return await this.productsService.updateCategory(id, updateCategoryDto);
  }

  @RequirePermissions(Permission.CATEGORIES_MANAGE)
  @Delete('categories/:id')
  async deleteCategory(@Param('id') id: string) {
    return await this.productsService.deleteCategory(id);
  }

  @Public()
  @Get('badges')
  async findAllBadges(@Query('activeOnly') activeOnly?: string) {
    return await this.productsService.findAllBadges(activeOnly === 'true');
  }

  @RequirePermissions(Permission.CATEGORIES_MANAGE)
  @Post('badges')
  async createBadge(@Body() createBadgeDto: CreateProductBadgeDto) {
    return await this.productsService.createBadge(createBadgeDto);
  }

  @RequirePermissions(Permission.CATEGORIES_MANAGE)
  @Patch('badges/:id')
  async updateBadge(
    @Param('id') id: string,
    @Body() updateBadgeDto: UpdateProductBadgeDto,
  ) {
    return await this.productsService.updateBadge(id, updateBadgeDto);
  }

  @RequirePermissions(Permission.CATEGORIES_MANAGE)
  @Delete('badges/:id')
  async deleteBadge(@Param('id') id: string) {
    return await this.productsService.deleteBadge(id);
  }

  @RequirePermissions(Permission.PRODUCTS_VIEW)
  @Get('stock-entries')
  async findAllStockEntries() {
    return await this.productsService.findAllStockEntries();
  }

  @RequirePermissions(Permission.PRODUCTS_VIEW)
  @Get('reports/profitability')
  async getProfitabilitySummary(@Query() filterDto: FilterProfitabilityDto) {
    return await this.productsService.getProfitabilitySummary(filterDto);
  }

  @RequirePermissions(Permission.PRODUCTS_VIEW)
  @Get('barcode/:barcode')
  async findByBarcode(@Param('barcode') barcode: string) {
    return await this.productsService.findByBarcode(barcode);
  }

  @Public()
  @Get(':id')
  async findById(@Param('id') id: string) {
    return await this.productsService.findById(id);
  }

  @RequirePermissions(Permission.PRODUCTS_VIEW)
  @Get(':id/stock-entries')
  async findStockEntriesByProductId(@Param('id') id: string) {
    return await this.productsService.findStockEntriesByProductId(id);
  }

  @RequirePermissions(Permission.PRODUCTS_CREATE)
  @Post()
  async create(@Body() createProductDto: CreateProductDto) {
    return await this.productsService.create(createProductDto);
  }

  @RequirePermissions(Permission.PRODUCTS_CREATE)
  @Post('bulk-import')
  async bulkImport(@Body() bulkDto: BulkImportProductsDto) {
    return await this.productsService.bulkImport(bulkDto);
  }

  @RequirePermissions(Permission.PRODUCTS_UPDATE)
  @Post(':id/stock-entry')
  async addStockEntry(
    @Param('id') id: string,
    @Body() stockEntryDto: CreateStockEntryDto,
  ) {
    return await this.productsService.addStockEntry(id, stockEntryDto);
  }

  @RequirePermissions(Permission.PRODUCTS_UPDATE)
  @Patch(':id')
  async update(
    @Param('id') id: string,
    @Body() updateProductDto: UpdateProductDto,
  ) {
    return await this.productsService.update(id, updateProductDto);
  }

  @RequirePermissions(Permission.PRODUCTS_DELETE)
  @Delete(':id')
  async delete(@Param('id') id: string) {
    return await this.productsService.delete(id);
  }
}
