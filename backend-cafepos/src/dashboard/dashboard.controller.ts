import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '../auth/decoradores/roles.decorator';
import { UsuarioActual } from '../auth/decoradores/usuario-actual.decorator';
import { Rol, type PayloadJwt } from '../auth/dominio/usuario';
import { LocationQueryDto } from '../panel/contrato/operacion.dto';
import { DashboardService } from './dashboard.service';

@ApiTags('Dashboard')
@Roles(Rol.admin, Rol.staff)
@Controller('dashboard')
export class DashboardController {
    constructor(private readonly service: DashboardService) {}

    @Get('summary')
    @ApiOperation({ summary: 'Resumen real de operación; ventas solo para administradores (día de Sonora)' })
    summary(@Query() q: LocationQueryDto, @UsuarioActual() usuario: PayloadJwt) {
        return this.service.summary(q, usuario);
    }
}
