import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { OrderEntity } from '@/modules/orders/entities/order.entity';
import { OrderItemEntity } from '@/modules/orders/entities/order-item.entity';
import { OrderLocationEntity } from '@/modules/orders/entities/order-location.entity';
import { OrdersService } from '@/modules/orders/services/orders.service';
import { OrdersController } from '@/modules/orders/controllers/orders.controller';
import { CustomersModule } from '@/modules/customers/customers.module';
import { ProductsModule } from '@/modules/products/products.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      OrderEntity,
      OrderItemEntity,
      OrderLocationEntity,
    ]),
    CustomersModule,
    ProductsModule,
  ],
  controllers: [OrdersController],
  providers: [OrdersService],
  exports: [OrdersService, TypeOrmModule],
})
export class OrdersModule {}
