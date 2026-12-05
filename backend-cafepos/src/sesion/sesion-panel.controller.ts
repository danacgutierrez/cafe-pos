import { Body, Controller, Get, HttpCode, Patch, Post } from '@nestjs/common';
import { Publico } from '../auth/decoradores/publico.decorator';
import { Roles } from '../auth/decoradores/roles.decorator';
import { UsuarioActual } from '../auth/decoradores/usuario-actual.decorator';
import { Rol, type PayloadJwt } from '../auth/dominio/usuario';
import { ChangePasswordDto, ForgotPasswordDto, ResetPasswordDto } from '../panel/contrato/operacion.dto';
import { SesionPanelService } from './sesion-panel.service';

// Rutas de /auth que usa el panel. /auth/login y /auth/registro siguen en
// AuthController.
@Controller('auth')
export class SesionPanelController {
    constructor(private readonly service: SesionPanelService) {}

    // Todos los roles. Para el portal del cliente es el mismo contenido del
    // JWT de siempre, más campos nuevos.
    @Get('yo')
    yo(@UsuarioActual() usuario: PayloadJwt) {
        return this.service.yo(usuario);
    }

    @Roles(Rol.staff, Rol.admin)
    @Patch('password')
    cambiar(@Body() dto: ChangePasswordDto, @UsuarioActual() usuario: PayloadJwt) {
        return this.service.cambiarPassword(dto, usuario);
    }

    @Publico()
    @Post('password/forgot')
    @HttpCode(202)
    olvide(@Body() dto: ForgotPasswordDto) {
        return this.service.olvide(dto);
    }

    @Publico()
    @Post('password/reset')
    @HttpCode(200)
    restablecer(@Body() dto: ResetPasswordDto) {
        return this.service.restablecer(dto);
    }
}

@Controller('locations')
export class SucursalesController {
    constructor(private readonly service: SesionPanelService) {}

    @Roles(Rol.staff, Rol.admin)
    @Get()
    lista() {
        return this.service.sucursales();
    }
}
