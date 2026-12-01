// STUB · Menú para la venta en caja e imágenes.
//
// Productos y recetas YA SON REALES (menu/controlador/menu.controller.ts):
// GET /menu/admin/products, GET /menu/admin/ingredients,
// GET|PATCH /menu/beverages/:id, POST /menu/beverages,
// PUT /menu/beverages/:id/recipe y PATCH /menu/beverages/:id/active.
import {
    BadRequestException,
    Controller,
    Get,
    Post,
    Query,
    UploadedFile,
    UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Publico } from '../../auth/decoradores/publico.decorator';
import { Roles } from '../../auth/decoradores/roles.decorator';
import { Rol } from '../../auth/dominio/usuario';
import { MenuService } from '../../menu/servicio/menu.service';
import type { MenuPanel, UploadedImage } from '../contrato/respuestas';
import { LocationQueryDto } from '../contrato/operacion.dto';
import { almacen } from './almacen';

/* ======================================================================
 * SOBRESCRIBE una ruta existente (módulo "antes")
 * ==================================================================== */

@Controller('menu')
export class MenuOverrideStubController {
    constructor(private readonly menuReal: MenuService) {}

    // Real: MenuService.listCatalog → agregar availability y canMake a cada
    // bebida, calculados para ?idLocation (ya trae description e imageUrl).
    // En modo stub: SIN idLocation responde el menú real (portal del cliente
    // y productos creados en el panel); CON idLocation responde el menú de
    // ejemplo que usa la venta en caja, que sigue siendo stub.
    @Publico()
    @Get()
    async catalog(@Query() q: LocationQueryDto): Promise<MenuPanel | unknown> {
        if (!q.idLocation) return this.menuReal.listCatalog();
        const idLocation = Number(q.idLocation);
        almacen.location(idLocation);
        return {
            drinkTypes: almacen.drinkTypes.filter((t) => t.isActive),
            flavors: almacen.flavors.filter((f) => f.isActive),
            options: almacen.options.filter((o) => o.isActive),
            beverages: almacen.beverages.filter((b) => b.isActive).map((b) => almacen.aMenuBebida(b, idLocation)),
        } satisfies MenuPanel;
    }
}

/* ======================================================================
 * NUEVA ruta (módulo "después")
 * ==================================================================== */

@Controller('uploads')
export class UploadsStubController {
    // Real: guardar el archivo (disco o almacenamiento externo) y devolver
    // su URL pública. Campo multipart: "imagen". PNG, JPG o WEBP, máx. 2 MB.
    // Mientras tanto el panel también acepta pegar una URL de imagen.
    @Roles(Rol.admin)
    @Post('images')
    @UseInterceptors(FileInterceptor('imagen'))
    upload(@UploadedFile() archivo: { originalname: string; mimetype: string; size: number } | undefined): UploadedImage {
        if (!archivo) throw new BadRequestException('Falta el archivo en el campo "imagen".');
        if (!['image/png', 'image/jpeg', 'image/webp'].includes(archivo.mimetype)) {
            throw new BadRequestException('Solo se aceptan imágenes PNG, JPG o WEBP.');
        }
        if (archivo.size > 2 * 1024 * 1024) throw new BadRequestException('La imagen pesa más de 2 MB.');
        return { url: `https://placehold.co/600x600/png?text=${encodeURIComponent(archivo.originalname)}` };
    }
}
