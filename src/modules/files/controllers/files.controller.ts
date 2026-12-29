import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Res,
  UploadedFile,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor, FilesInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { FilesService } from '@/modules/files/services/files.service';
import { UpdateFileDto } from '@/modules/files/dto/update-file.dto';
import {
  MAX_FILE_SIZE,
  imageFileFilter,
  multerMemoryStorage,
} from '@/modules/files/helpers/file-upload.helper';
import { Public } from '@/common/decorators/public.decorator';
import { RequirePermissions } from '@/common/decorators/permissions.decorator';
import { Permission } from '@/common/enums/permission.enum';

@Controller('files')
export class FilesController {
  constructor(private readonly filesService: FilesService) {}

  @RequirePermissions(Permission.FILES_UPLOAD)
  @Post('upload')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: multerMemoryStorage,
      fileFilter: imageFileFilter,
      limits: { fileSize: MAX_FILE_SIZE },
    }),
  )
  async uploadFile(
    @UploadedFile() file: Express.Multer.File,
    @Body('altText') altText?: string,
  ) {
    return await this.filesService.saveFile(file, altText);
  }

  @RequirePermissions(Permission.FILES_UPLOAD)
  @Post('upload-multiple')
  @UseInterceptors(
    FilesInterceptor('files', 10, {
      storage: multerMemoryStorage,
      fileFilter: imageFileFilter,
      limits: { fileSize: MAX_FILE_SIZE },
    }),
  )
  async uploadMultipleFiles(
    @UploadedFiles() files: Express.Multer.File[],
  ) {
    return await this.filesService.saveMultipleFiles(files);
  }

  @Public()
  @Get(':id')
  async getFileMetadata(@Param('id') id: string) {
    return await this.filesService.findById(id);
  }

  @Public()
  @Get('stream/:filename')
  async streamFile(
    @Param('filename') filename: string,
    @Res() res: Response,
  ) {
    const physicalPath = this.filesService.getPhysicalPath(filename);
    res.sendFile(physicalPath);
  }

  @RequirePermissions(Permission.FILES_UPLOAD)
  @Patch(':id')
  async updateMetadata(
    @Param('id') id: string,
    @Body() updateDto: UpdateFileDto,
  ) {
    return await this.filesService.update(id, updateDto);
  }

  @RequirePermissions(Permission.PRODUCTS_DELETE)
  @Delete(':id')
  async deleteFile(@Param('id') id: string) {
    return await this.filesService.remove(id);
  }
}
