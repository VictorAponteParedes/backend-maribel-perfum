import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { WebSectionEntity } from '@/modules/web-sections/entities/web-section.entity';
import { WebSectionProductEntity } from '@/modules/web-sections/entities/web-section-product.entity';
import { ProductEntity } from '@/modules/products/entities/product.entity';
import { WebSectionsController } from '@/modules/web-sections/controllers/web-sections.controller';
import { WebSectionsService } from '@/modules/web-sections/services/web-sections.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      WebSectionEntity,
      WebSectionProductEntity,
      ProductEntity,
    ]),
  ],
  controllers: [WebSectionsController],
  providers: [WebSectionsService],
  exports: [WebSectionsService],
})
export class WebSectionsModule {}
