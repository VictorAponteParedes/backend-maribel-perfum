import {
  Injectable,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  v2 as cloudinary,
  type UploadApiErrorResponse,
  type UploadApiResponse,
} from 'cloudinary';

export interface CloudinaryUploadResult {
  publicId: string;
  secureUrl: string;
  bytes: number;
  format?: string;
}

@Injectable()
export class CloudinaryService {
  private readonly logger = new Logger(CloudinaryService.name);
  private readonly configured: boolean;
  private readonly folder: string;

  constructor(private readonly configService: ConfigService) {
    const cloudName = this.configService.get<string>('CLOUDINARY_CLOUD_NAME');
    const apiKey = this.configService.get<string>('CLOUDINARY_API_KEY');
    const apiSecret = this.configService.get<string>('CLOUDINARY_API_SECRET');

    this.folder =
      this.configService.get<string>('CLOUDINARY_FOLDER') || 'maribel-perfum';

    this.configured = Boolean(cloudName && apiKey && apiSecret);

    if (this.configured) {
      cloudinary.config({
        cloud_name: cloudName,
        api_key: apiKey,
        api_secret: apiSecret,
        secure: true,
      });
      this.logger.log(
        `Cloudinary configurado correctamente (carpeta: ${this.folder})`,
      );
    } else {
      this.logger.warn(
        'Cloudinary no está configurado. Se usará almacenamiento local como respaldo.',
      );
    }
  }

  isConfigured(): boolean {
    return this.configured;
  }

  async uploadImage(buffer: Buffer): Promise<CloudinaryUploadResult> {
    if (!this.configured) {
      throw new InternalServerErrorException(
        'Cloudinary no está configurado en el servidor.',
      );
    }

    return await new Promise<CloudinaryUploadResult>((resolve, reject) => {
      const uploadStream = cloudinary.uploader.upload_stream(
        {
          folder: this.folder,
          resource_type: 'image',
          transformation: [{ quality: 'auto', fetch_format: 'auto' }],
        },
        (
          error: UploadApiErrorResponse | undefined,
          result: UploadApiResponse | undefined,
        ) => {
          if (error || !result) {
            this.logger.error(
              `Error subiendo imagen a Cloudinary: ${error?.message ?? 'sin resultado'}`,
            );
            reject(
              new InternalServerErrorException(
                'No se pudo subir la imagen a Cloudinary.',
              ),
            );
            return;
          }

          resolve({
            publicId: result.public_id,
            secureUrl: result.secure_url,
            bytes: result.bytes,
            format: result.format,
          });
        },
      );

      uploadStream.end(buffer);
    });
  }

  async deleteImage(publicId: string): Promise<void> {
    if (!this.configured || !publicId) {
      return;
    }

    try {
      await cloudinary.uploader.destroy(publicId, { resource_type: 'image' });
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'Error desconocido';
      this.logger.warn(
        `No se pudo eliminar la imagen "${publicId}" en Cloudinary: ${message}`,
      );
    }
  }
}
