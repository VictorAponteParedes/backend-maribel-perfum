import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { FileEntity } from '@/modules/files/entities/file.entity';
import { UpdateFileDto } from '@/modules/files/dto/update-file.dto';
import { CloudinaryService } from '@/modules/files/services/cloudinary.service';
import { existsSync, mkdirSync, unlinkSync, writeFileSync } from 'fs';
import { extname, join } from 'path';
import { randomUUID } from 'crypto';
import { UPLOAD_DESTINATION } from '@/modules/files/helpers/file-upload.helper';

@Injectable()
export class FilesService {
  constructor(
    @InjectRepository(FileEntity)
    private readonly fileRepository: Repository<FileEntity>,
    private readonly cloudinaryService: CloudinaryService,
  ) {}

  async saveFile(
    file: Express.Multer.File,
    altText?: string,
  ): Promise<FileEntity> {
    if (!file) {
      throw new BadRequestException('No se ha proporcionado ningún archivo.');
    }

    if (this.cloudinaryService.isConfigured()) {
      const uploaded = await this.cloudinaryService.uploadImage(file.buffer);

      const newFile = this.fileRepository.create({
        filename: uploaded.publicId,
        originalName: file.originalname,
        mimeType: file.mimetype,
        size: uploaded.bytes || file.size,
        path: uploaded.publicId,
        url: uploaded.secureUrl,
        altText: altText ?? null,
      });

      return await this.fileRepository.save(newFile);
    }

    // Respaldo local si Cloudinary no está configurado en entorno local
    if (!existsSync(UPLOAD_DESTINATION)) {
      mkdirSync(UPLOAD_DESTINATION, { recursive: true });
    }

    const fileExtension = extname(file.originalname).toLowerCase();
    const uniqueFilename = `${Date.now()}-${randomUUID()}${fileExtension}`;
    const relativePath = join(UPLOAD_DESTINATION, uniqueFilename);
    writeFileSync(relativePath, file.buffer);

    const baseUrl =
      process.env.APP_URL || `http://localhost:${process.env.PORT || 3000}`;
    const publicUrl = `${baseUrl}/api/v1/files/stream/${uniqueFilename}`;

    const newFile = this.fileRepository.create({
      filename: uniqueFilename,
      originalName: file.originalname,
      mimeType: file.mimetype,
      size: file.size,
      path: relativePath,
      url: publicUrl,
      altText: altText ?? null,
    });

    return await this.fileRepository.save(newFile);
  }

  async saveMultipleFiles(
    files: Express.Multer.File[],
  ): Promise<FileEntity[]> {
    if (!files || files.length === 0) {
      throw new BadRequestException('No se han subido archivos.');
    }

    const savedFiles: FileEntity[] = [];
    for (const file of files) {
      const saved = await this.saveFile(file);
      savedFiles.push(saved);
    }

    return savedFiles;
  }

  async findById(id: string): Promise<FileEntity> {
    const file = await this.fileRepository.findOne({
      where: { id },
    });

    if (!file) {
      throw new NotFoundException(`Archivo con ID "${id}" no encontrado.`);
    }

    return file;
  }

  async findByFilename(filename: string): Promise<FileEntity> {
    const file = await this.fileRepository.findOne({
      where: { filename },
    });

    if (!file) {
      throw new NotFoundException(`Archivo "${filename}" no encontrado.`);
    }

    return file;
  }

  getPhysicalPath(filename: string): string {
    const absolutePath = join(process.cwd(), UPLOAD_DESTINATION, filename);
    if (!existsSync(absolutePath)) {
      throw new NotFoundException(
        `El archivo físico "${filename}" no existe en el servidor.`,
      );
    }
    return absolutePath;
  }

  async update(id: string, updateDto: UpdateFileDto): Promise<FileEntity> {
    const file = await this.findById(id);

    if (updateDto.altText !== undefined) {
      file.altText = updateDto.altText;
    }

    return await this.fileRepository.save(file);
  }

  async remove(id: string): Promise<{ id: string; deleted: boolean }> {
    const file = await this.findById(id);

    if (
      file.url.includes('res.cloudinary.com') &&
      this.cloudinaryService.isConfigured()
    ) {
      await this.cloudinaryService.deleteImage(file.path);
    } else {
      try {
        const fullPath = join(process.cwd(), file.path);
        if (existsSync(fullPath)) {
          unlinkSync(fullPath);
        }
      } catch {
        // Si ya no existe en disco, continuamos con el borrado en BD
      }
    }

    await this.fileRepository.remove(file);

    return { id, deleted: true };
  }
}
