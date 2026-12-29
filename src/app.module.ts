import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import databaseConfig from '@/config/database.config';
import { AppController } from '@/app.controller';
import { AppService } from '@/app.service';
import { FilesModule } from '@/modules/files/files.module';
import { ProductsModule } from '@/modules/products/products.module';
import { CustomersModule } from '@/modules/customers/customers.module';
import { OrdersModule } from '@/modules/orders/orders.module';
import { SalesModule } from '@/modules/sales/sales.module';
import { UsersModule } from '@/modules/users/users.module';
import { AuthModule } from '@/modules/auth/auth.module';
import { CombosModule } from '@/modules/combos/combos.module';
import { WebSettingsModule } from '@/modules/web-settings/web-settings.module';
import { WebSectionsModule } from '@/modules/web-sections/web-sections.module';
import { LocationsModule } from '@/modules/locations/locations.module';
import { JwtAuthGuard } from '@/common/guards/jwt-auth.guard';
import { RolesGuard } from '@/common/guards/roles.guard';
import { PermissionsGuard } from '@/common/guards/permissions.guard';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [databaseConfig],
    }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService) =>
        configService.get('database')!,
    }),
    FilesModule,
    ProductsModule,
    CustomersModule,
    OrdersModule,
    SalesModule,
    UsersModule,
    AuthModule,
    CombosModule,
    WebSettingsModule,
    WebSectionsModule,
    LocationsModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    {
      provide: APP_GUARD,
      useClass: JwtAuthGuard,
    },
    {
      provide: APP_GUARD,
      useClass: RolesGuard,
    },
    {
      provide: APP_GUARD,
      useClass: PermissionsGuard,
    },
  ],
})
export class AppModule {}
