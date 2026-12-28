import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SaleEntity } from '@/modules/sales/entities/sale.entity';
import { SaleItemEntity } from '@/modules/sales/entities/sale-item.entity';
import { SalesService } from '@/modules/sales/services/sales.service';
import { SalesController } from '@/modules/sales/controllers/sales.controller';
import { ProductsModule } from '@/modules/products/products.module';
import { OrdersModule } from '@/modules/orders/orders.module';
import { CustomersModule } from '@/modules/customers/customers.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([SaleEntity, SaleItemEntity]),
    ProductsModule,
    OrdersModule,
    CustomersModule,
  ],
  controllers: [SalesController],
  providers: [SalesService],
  exports: [SalesService, TypeOrmModule],
})
export class SalesModule {}
