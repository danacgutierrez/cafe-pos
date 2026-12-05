import { Module } from '@nestjs/common';
import { MenuModule } from '../menu/modulo/menu.module';
import { OrdersController } from './orders.controller';
import { OrderPanelController } from './controlador/order-panel.controller';
import { OrdersService } from './orders.service';
import { OrderPanelService } from './servicio/order-panel.service';
import { VentaCajaService } from './servicio/venta-caja.service';
import { ORDER_REPOSITORY } from './orders.tokens';
import { PrismaOrderRepository } from './infra/order-prisma.repository';

@Module({
  imports: [MenuModule],
  // OrdersController va primero: GET /orders/mine debe registrarse antes que
  // GET /orders/:id (OrderPanelController).
  controllers: [OrdersController, OrderPanelController],
  providers: [
    OrdersService,
    OrderPanelService,
    VentaCajaService,
    {
      provide: ORDER_REPOSITORY,
      useClass: PrismaOrderRepository,
    },
  ],
  exports: [OrdersService],
})
export class OrdersModule {}
