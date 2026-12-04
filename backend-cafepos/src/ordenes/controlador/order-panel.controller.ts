// Órdenes del panel (staff y admin): A5 · consultar historial de órdenes.
//
// Reemplaza los stubs de GET /orders, GET /orders/:id, PATCH /orders/:id/status,
// POST /orders/:id/reject y POST /orders/:id/arrived.
import {
    Body,
    Controller,
    Get,
    HttpCode,
    Param,
    ParseIntPipe,
    Patch,
    Post,
    Query,
    UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { Roles } from '../../auth/decoradores/roles.decorator';
import { UsuarioActual } from '../../auth/decoradores/usuario-actual.decorator';
import { Rol, type PayloadJwt } from '../../auth/dominio/usuario';
import {
    ChangeOrderStatusDto,
    ListOrdersQueryDto,
    RejectOrderDto,
} from '../../panel/contrato/operacion.dto';
import { OrderPanelService } from '../servicio/order-panel.service';

@UseGuards(JwtAuthGuard)
@Controller('orders')
export class OrderPanelController {
    constructor(private readonly service: OrderPanelService) {}

    // Debe ir antes que GET /orders/:id para que /orders/mine no se confunda.
    // (OrdersController, registrado antes, ya cubre /orders/mine.)
    @Roles(Rol.staff, Rol.admin)
    @Get()
    list(@Query() q: ListOrdersQueryDto, @UsuarioActual() usuario: PayloadJwt) {
        return this.service.list(q, usuario);
    }

    @Roles(Rol.staff, Rol.admin)
    @Get(':id')
    detail(@Param('id', ParseIntPipe) id: number, @UsuarioActual() usuario: PayloadJwt) {
        return this.service.detail(id, usuario);
    }

    @Roles(Rol.staff, Rol.admin)
    @Patch(':id/status')
    changeStatus(
        @Param('id', ParseIntPipe) id: number,
        @Body() dto: ChangeOrderStatusDto,
        @UsuarioActual() usuario: PayloadJwt,
    ) {
        return this.service.changeStatus(id, dto, usuario);
    }

    @Roles(Rol.staff, Rol.admin)
    @Post(':id/reject')
    @HttpCode(200)
    reject(
        @Param('id', ParseIntPipe) id: number,
        @Body() dto: RejectOrderDto,
        @UsuarioActual() usuario: PayloadJwt,
    ) {
        return this.service.reject(id, dto, usuario);
    }

    // HU 16 del cliente: avisar que ya llegó a la sucursal.
    @Roles(Rol.client)
    @Post(':id/arrived')
    @HttpCode(200)
    arrived(@Param('id', ParseIntPipe) id: number, @UsuarioActual() usuario: PayloadJwt) {
        return this.service.arrived(id, usuario);
    }
}
