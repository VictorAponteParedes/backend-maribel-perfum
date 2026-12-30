import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ProductEntity } from '@/modules/products/entities/product.entity';
import { BrandEntity } from '@/modules/products/entities/brand.entity';
import { CategoryEntity } from '@/modules/products/entities/category.entity';
import { ProductBadgeEntity } from '@/modules/products/entities/product-badge.entity';
import { InventoryStockEntity } from '@/modules/products/entities/inventory-stock.entity';
import { StockEntryEntity } from '@/modules/products/entities/stock-entry.entity';
import { FileEntity } from '@/modules/files/entities/file.entity';
import { ProductsService } from '@/modules/products/services/products.service';
import { ProductsController } from '@/modules/products/controllers/products.controller';
import { FilesModule } from '@/modules/files/files.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      ProductEntity,
      BrandEntity,
      CategoryEntity,
      ProductBadgeEntity,
      InventoryStockEntity,
      StockEntryEntity,
      FileEntity,
    ]),
    FilesModule,
  ],
  controllers: [ProductsController],
  providers: [ProductsService],
  exports: [ProductsService, TypeOrmModule],
})
export class ProductsModule {}
