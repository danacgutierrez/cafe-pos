// STUB · Menú para la venta en caja.
//
// Productos y recetas YA SON REALES (menu/controlador/menu.controller.ts):
// GET /menu/admin/products, GET /menu/admin/ingredients,
// GET|PATCH /menu/beverages/:id, POST /menu/beverages,
// PUT /menu/beverages/:id/recipe y PATCH /menu/beverages/:id/active.
// Las imágenes también son reales: POST /uploads/images (uploads/).
import { Controller, Get, Query } from '@nestjs/common';
import { Publico } from '../../auth/decoradores/publico.decorator';
import { MenuService } from '../../menu/servicio/menu.service';
import type { MenuPanel } from '../contrato/respuestas';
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
