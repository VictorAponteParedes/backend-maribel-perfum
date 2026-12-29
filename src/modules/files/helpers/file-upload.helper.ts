import { BadRequestException } from '@nestjs/common';
import { memoryStorage } from 'multer';

export const UPLOAD_DESTINATION = './uploads/images';

export const multerMemoryStorage = memoryStorage();

export const imageFileFilter = (
  _req: unknown,
  file: Express.Multer.File,
  callback: (error: Error | null, acceptFile: boolean) => void,
) => {
  const allowedMimeTypes = [
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/gif',
    'image/svg+xml',
  ];

  if (!allowedMimeTypes.includes(file.mimetype)) {
    return callback(
      new BadRequestException(
        `Tipo de archivo no permitido: ${file.mimetype}. Formatos aceptados: jpg, png, webp, gif, svg.`,
      ),
      false,
    );
  }

  callback(null, true);
};

export const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 MB
