import { Body, Controller, Get, Param, ParseIntPipe, Patch, Post, Query } from '@nestjs/common';
import { Roles } from '../../auth/decoradores/roles.decorator';
import { UsuarioActual } from '../../auth/decoradores/usuario-actual.decorator';
import { Rol, type PayloadJwt } from '../../auth/dominio/usuario';
import {
    MoveStockDto,
    RegisterEntryDto,
    RegisterWasteDto,
    SetMinStockDto,
} from '../dto/inventory.dto';
import {
    InventoryQueryDto,
    MovementsQueryDto,
    InventoryAdjustmentDto,
} from '../../panel/contrato/operacion.dto';
import { InventoryService } from '../servicio/inventory.service';
import { InventoryPanelService } from '../servicio/inventory-panel.service';

@Controller('inventory')
export class InventoryController {
    constructor(
        private readonly service: InventoryService,
        private readonly panel: InventoryPanelService,
    ) {}

    @Roles(Rol.admin, Rol.staff)
    @Get()
    list(@Query() q: InventoryQueryDto, @UsuarioActual() usuario: PayloadJwt) {
        return this.panel.list(q, usuario);
    }

    @Roles(Rol.admin, Rol.staff)
    @Get('movements')
    movements(@Query() q: MovementsQueryDto, @UsuarioActual() usuario: PayloadJwt) {
        return this.panel.movements(q, usuario);
    }

    @Roles(Rol.admin, Rol.staff)
    @Post('entries')
    entry(@Body() dto: RegisterEntryDto, @UsuarioActual() usuario: PayloadJwt) {
        return this.service.registerEntry(dto, usuario.correo);
    }

    @Roles(Rol.admin, Rol.staff)
    @Post('consume')
    consume(@Body() dto: MoveStockDto, @UsuarioActual() usuario: PayloadJwt) {
        return this.service.consume(dto, usuario.correo);
    }

    @Roles(Rol.admin, Rol.staff)
    @Post('return')
    returnStock(@Body() dto: MoveStockDto, @UsuarioActual() usuario: PayloadJwt) {
        return this.service.returnStock(dto, usuario.correo);
    }

    @Roles(Rol.admin)
    @Patch(':id/min-stock')
    setMinStock(@Param('id', ParseIntPipe) id: number, @Body() dto: SetMinStockDto) {
        return this.service.setMinStock(id, dto);
    }

    @Roles(Rol.admin)
    @Post('waste')
    registerWaste(@Body() dto: RegisterWasteDto, @UsuarioActual() usuario: PayloadJwt) {
        return this.service.registerWaste(dto, usuario.correo);
    }

    @Roles(Rol.admin, Rol.staff)
    @Post('adjustments')
    adjustStock(@Body() dto: InventoryAdjustmentDto, @UsuarioActual() usuario: PayloadJwt) {
        return this.panel.adjust(dto, usuario);
    }
}
