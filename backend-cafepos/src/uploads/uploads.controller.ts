// POST /uploads/images · subir la foto de un producto desde el panel (admin).
//
// El archivo se guarda en <raíz del backend>/uploads/ y main.ts lo sirve en
// /uploads/<nombre>. Se responde la URL absoluta, que es la que se guarda en
// beverages.imageUrl.
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
    BadRequestException,
    Controller,
    HttpCode,
    Post,
    Req,
    UploadedFile,
    UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Request } from 'express';
import { Roles } from '../auth/decoradores/roles.decorator';
import { Rol } from '../auth/dominio/usuario';
import type { UploadedImage } from '../panel/contrato/respuestas';

const MAX_BYTES = 2 * 1024 * 1024;

const EXTENSIONES: Record<string, string> = {
    'image/png': 'png',
    'image/jpeg': 'jpg',
    'image/webp': 'webp',
};

// Lo que deja multer en memoria (sin depender de @types/multer).
interface ArchivoSubido {
    originalname: string;
    mimetype: string;
    size: number;
    buffer: Buffer;
}

@Controller('uploads')
export class UploadsController {
    @Roles(Rol.admin)
    @Post('images')
    @HttpCode(201)
    @UseInterceptors(FileInterceptor('imagen', { limits: { fileSize: MAX_BYTES } }))
    async subir(
        @UploadedFile() archivo: ArchivoSubido | undefined,
        @Req() req: Request,
    ): Promise<UploadedImage> {
        if (!archivo) {
            throw new BadRequestException('Falta el archivo en el campo "imagen".');
        }
        const extension = EXTENSIONES[archivo.mimetype];
        if (!extension) {
            throw new BadRequestException('Solo se aceptan imágenes PNG, JPG o WEBP.');
        }
        if (archivo.size > MAX_BYTES) {
            throw new BadRequestException('La imagen pesa más de 2 MB.');
        }

        const carpeta = join(process.cwd(), 'uploads');
        await mkdir(carpeta, { recursive: true });
        const nombre = `${randomUUID()}.${extension}`;
        await writeFile(join(carpeta, nombre), archivo.buffer);

        // PUBLIC_URL permite fijar el dominio si la API corre detrás de un proxy.
        const base = process.env.PUBLIC_URL?.replace(/\/$/, '') ?? `${req.protocol}://${req.get('host')}`;
        return { url: `${base}/uploads/${nombre}` };
    }
}
