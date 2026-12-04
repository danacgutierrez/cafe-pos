import { Controller, Get, HttpCode, Param, ParseIntPipe, Post } from '@nestjs/common';
import { UsuarioActual } from '../../auth/decoradores/usuario-actual.decorator';
import type { PayloadJwt } from '../../auth/dominio/usuario';
import { StatusService } from '../servicio/status.service';

@Controller('orders')
export class StatusController {
  constructor(private readonly service: StatusService) {}

  // RN-16: el cliente consulta el estado sin preguntar por WhatsApp.
  @Get(':id/status')
  current(@Param('id', ParseIntPipe) id: number, @UsuarioActual() usuario: PayloadJwt) {
    return this.service.currentStatus(id, usuario);
  }

  @Post(':id/repeat')
  @HttpCode(200) // solo calcula la repetición; no crea el pedido
  repeat(@Param('id', ParseIntPipe) id: number, @UsuarioActual() usuario: PayloadJwt) {
    return this.service.repeatOrder(id, usuario);
  }
}
