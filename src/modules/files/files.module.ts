import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { FileEntity } from '@/modules/files/entities/file.entity';
import { FilesService } from '@/modules/files/services/files.service';
import { CloudinaryService } from '@/modules/files/services/cloudinary.service';
import { FilesController } from '@/modules/files/controllers/files.controller';

@Module({
  imports: [TypeOrmModule.forFeature([FileEntity])],
  controllers: [FilesController],
  providers: [CloudinaryService, FilesService],
  exports: [FilesService, CloudinaryService, TypeOrmModule],
})
export class FilesModule {}
