import { Controller, Get, Param, ParseIntPipe, Patch, Query } from '@nestjs/common';
import { Roles } from '../auth/decoradores/roles.decorator';
import { UsuarioActual } from '../auth/decoradores/usuario-actual.decorator';
import { Rol, type PayloadJwt } from '../auth/dominio/usuario';
import { LocationQueryDto } from '../panel/contrato/operacion.dto';
import { NotificacionesService } from './notificaciones.service';

@Roles(Rol.staff, Rol.admin)
@Controller('notifications')
export class NotificacionesController {
    constructor(private readonly service: NotificacionesService) {}

    @Get()
    lista(@Query() q: LocationQueryDto, @UsuarioActual() usuario: PayloadJwt) {
        return this.service.lista(q, usuario);
    }

    @Patch(':id/read')
    marcar(@Param('id', ParseIntPipe) id: number, @UsuarioActual() usuario: PayloadJwt) {
        return this.service.marcarLeida(id, usuario);
    }
}
