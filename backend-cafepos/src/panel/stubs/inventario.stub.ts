// STUB · Inventario por sucursal e insumos.
import {
    Body,
    ConflictException,
    Controller,
    Get,
    Param,
    ParseIntPipe,
    Patch,
    Post,
    Query,
} from '@nestjs/common';
import { Roles } from '../../auth/decoradores/roles.decorator';
import { UsuarioActual } from '../../auth/decoradores/usuario-actual.decorator';
import { Rol, type PayloadJwt } from '../../auth/dominio/usuario';
import type {
    IngredientActiveResult,
    IngredientAdmin,
    IngredientUsage,
    InventoryItem,
    InventoryMovement,
} from '../contrato/respuestas';
import {
    ActiveQueryDto,
    CreateIngredientDto,
    SetActivePanelDto,
    UpdateIngredientDto,
} from '../contrato/administracion.dto';
import {
    InventoryAdjustmentDto,
    InventoryQueryDto,
    MovementsQueryDto,
} from '../contrato/operacion.dto';
import { almacen } from './almacen';

/* ======================================================================
 * SOBRESCRIBEN rutas existentes (módulo "antes")
 * ==================================================================== */

@Controller('inventory')
export class InventarioOverrideStubController {
    // Real: InventoryService.list → leer ingredient_stocks de la sucursal,
    // solo insumos activos, con unidad, estado y último movimiento.
    @Roles(Rol.staff, Rol.admin)
    @Get()
    list(@Query() q: InventoryQueryDto, @UsuarioActual() usuario: PayloadJwt): InventoryItem[] {
        const idLocation = almacen.sucursalDe(usuario, q.idLocation);
        const texto = q.q?.toLowerCase();
        return almacen.ingredients
            .filter((i) => i.isActive)
            .filter((i) => !texto || i.name.toLowerCase().includes(texto))
            .map((i) => almacen.aInventario(i, idLocation))
            .filter((i) => !q.state || i.state === q.state);
    }

    @Roles(Rol.staff, Rol.admin)
    @Get('movements')
    movements(@Query() q: MovementsQueryDto, @UsuarioActual() usuario: PayloadJwt): InventoryMovement[] {
        const idLocation = almacen.sucursalDe(usuario, q.idLocation);
        return almacen.movements
            .filter((m) => m.idLocation === idLocation)
            .filter((m) => !q.idIngredient || m.idIngredient === Number(q.idIngredient));
    }

    // Real: reemplaza a POST /inventory/adjustments actual (que era solo
    // admin y con cantidad con signo). Ahora staff y admin, con dirección.
    @Roles(Rol.staff, Rol.admin)
    @Post('adjustments')
    adjust(@Body() dto: InventoryAdjustmentDto, @UsuarioActual() usuario: PayloadJwt): InventoryMovement {
        const idLocation = almacen.sucursalDe(usuario, dto.idLocation);
        return almacen.ajustar(usuario, idLocation, dto.idIngredient, dto.direction, dto.quantity, dto.reason, dto.note);
    }
}

/* ======================================================================
 * NUEVAS rutas (módulo "después")
 * ==================================================================== */

@Controller('ingredients')
export class InsumosStubController {
    @Roles(Rol.admin)
    @Get()
    list(@Query() q: ActiveQueryDto, @UsuarioActual() usuario: PayloadJwt): IngredientAdmin[] {
        const idLocation = almacen.sucursalDe(usuario, q.idLocation);
        const texto = q.q?.toLowerCase();
        return almacen.ingredients
            .filter((i) => !q.status || i.isActive === (q.status === 'active'))
            .filter((i) => !texto || i.name.toLowerCase().includes(texto))
            .map((i) => almacen.aInsumoAdmin(i, idLocation));
    }

    // Real: crear el insumo y una fila en ingredient_stocks por sucursal
    // (existencia 0). El mínimo indicado aplica a la sucursal elegida.
    @Roles(Rol.admin)
    @Post()
    create(@Body() dto: CreateIngredientDto, @UsuarioActual() usuario: PayloadJwt): IngredientAdmin {
        const nombre = dto.name.trim();
        if (almacen.ingredients.some((i) => i.name.toLowerCase() === nombre.toLowerCase())) {
            throw new ConflictException('Ya existe un insumo con ese nombre.');
        }
        const idLocation = almacen.sucursalDe(usuario, dto.idLocation);
        const insumo = { id: Math.max(...almacen.ingredients.map((i) => i.id)) + 1, name: nombre, unit: dto.unit, isActive: true };
        almacen.ingredients.push(insumo);
        for (const l of almacen.locations) {
            almacen.existencia(l.id, insumo.id).minStock = l.id === idLocation ? dto.minStock : 0;
        }
        almacen.registrar(usuario, 'CATALOG', 'Creó insumo', insumo.name, `Unidad ${insumo.unit}`, idLocation);
        return almacen.aInsumoAdmin(insumo, idLocation);
    }

    // La existencia no se cambia aquí: solo con POST /inventory/adjustments.
    @Roles(Rol.admin)
    @Patch(':id')
    update(
        @Param('id', ParseIntPipe) id: number,
        @Body() dto: UpdateIngredientDto,
        @UsuarioActual() usuario: PayloadJwt,
    ): IngredientAdmin {
        const insumo = almacen.insumo(id);
        const idLocation = almacen.sucursalDe(usuario, dto.idLocation);
        const cambios: string[] = [];
        if (dto.name && dto.name !== insumo.name) {
            cambios.push(`Nombre ${insumo.name} → ${dto.name}`);
            insumo.name = dto.name.trim();
        }
        if (dto.unit && dto.unit !== insumo.unit) {
            cambios.push(`Unidad ${insumo.unit} → ${dto.unit}`);
            insumo.unit = dto.unit;
        }
        if (dto.minStock !== undefined) {
            const e = almacen.existencia(idLocation, id);
            cambios.push(`Mínimo ${e.minStock} → ${dto.minStock}`);
            e.minStock = dto.minStock;
        }
        almacen.registrar(usuario, 'CATALOG', 'Modificó insumo', insumo.name, cambios.join(' · ') || 'Sin cambios', idLocation);
        return almacen.aInsumoAdmin(insumo, idLocation);
    }

    // Para el aviso del modal "Desactivar insumo" (pantalla 15).
    @Roles(Rol.admin)
    @Get(':id/usage')
    usage(@Param('id', ParseIntPipe) id: number): IngredientUsage {
        almacen.insumo(id);
        return {
            idIngredient: id,
            products: almacen.productosQueUsan(id).map((b) => ({ id: b.id, name: b.name, isActive: b.isActive })),
        };
    }

    // Real: al desactivar, los productos que lo usan pasan a "Sin insumos"
    // (no se desactivan: vuelven solos al reactivar el insumo).
    @Roles(Rol.admin)
    @Patch(':id/active')
    setActive(
        @Param('id', ParseIntPipe) id: number,
        @Body() dto: SetActivePanelDto,
        @UsuarioActual() usuario: PayloadJwt,
    ): IngredientActiveResult {
        const insumo = almacen.insumo(id);
        insumo.isActive = dto.isActive;
        const idLocation = almacen.sucursalDe(usuario);
        almacen.registrar(
            usuario, 'CATALOG', dto.isActive ? 'Reactivó insumo' : 'Desactivó insumo', insumo.name,
            `Estado → ${dto.isActive ? 'Activo' : 'Inactivo'}`, idLocation,
        );
        return {
            ingredient: almacen.aInsumoAdmin(insumo, idLocation),
            affectedProducts: dto.isActive
                ? []
                : almacen.productosQueUsan(id).filter((b) => b.isActive).map((b) => ({ id: b.id, name: b.name })),
        };
    }
}
