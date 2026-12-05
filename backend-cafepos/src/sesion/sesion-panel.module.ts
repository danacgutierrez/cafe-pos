// Sesión, sucursales y notificaciones del panel. PrismaModule es @Global().
import { Module } from '@nestjs/common';
import { NotificacionesController } from './notificaciones.controller';
import { NotificacionesService } from './notificaciones.service';
import { SesionPanelController, SucursalesController } from './sesion-panel.controller';
import { SesionPanelService } from './sesion-panel.service';

@Module({
    controllers: [SesionPanelController, SucursalesController, NotificacionesController],
    providers: [SesionPanelService, NotificacionesService],
})
export class SesionPanelModule {}
