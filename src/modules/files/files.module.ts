import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { FileEntity } from '@/modules/files/entities/file.entity';
import { FilesService } from '@/modules/files/services/files.service';
import { FilesController } from '@/modules/files/controllers/files.controller';

@Module({
  imports: [TypeOrmModule.forFeature([FileEntity])],
  controllers: [FilesController],
  providers: [FilesService],
  exports: [FilesService, TypeOrmModule],
})
export class FilesModule {}
