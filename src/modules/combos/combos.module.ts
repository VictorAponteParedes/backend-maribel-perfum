import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ComboEntity } from '@/modules/combos/entities/combo.entity';
import { ComboItemEntity } from '@/modules/combos/entities/combo-item.entity';
import { ProductEntity } from '@/modules/products/entities/product.entity';
import { FileEntity } from '@/modules/files/entities/file.entity';
import { CombosService } from '@/modules/combos/services/combos.service';
import { CombosController } from '@/modules/combos/controllers/combos.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      ComboEntity,
      ComboItemEntity,
      ProductEntity,
      FileEntity,
    ]),
  ],
  controllers: [CombosController],
  providers: [CombosService],
  exports: [CombosService, TypeOrmModule],
})
export class CombosModule {}
