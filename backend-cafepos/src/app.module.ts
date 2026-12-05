import { InsumosModule } from './insumos/insumos.module';
import { PersonalModule } from './personal/personal.module';
import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AuthModule } from './auth/auth.module';
import { PeticionIdMiddleware } from './comun/middleware/peticion-id.middleware';
import { OrdersModule } from './ordenes/orders.module';
import { ProductsModule } from './productos/products.module';
import { ClientsModule } from './clientes/clients.module';
import { PrismaModule } from './prisma/prisma.module';
import { MenuModule } from './menu/modulo/menu.module';
import { InventoryModule } from './inventario/modulo/inventory.module';
import { PaymentsModule } from './pagos/modulo/payments.module';
import { RewardsModule } from './recompensas/modulo/rewards.module';
import { StatusModule } from './estados/modulo/status.module';
import { AuditoriaModule } from './auditoria/auditoria.module';
import { UploadsModule } from './uploads/uploads.module';
import { ReportesModule } from './reportes/reportes.module';
import { DashboardModule } from './dashboard/dashboard.module';
import { SesionPanelModule } from './sesion/sesion-panel.module';

@Module({
  imports: [
    AuthModule,
    OrdersModule,
    ProductsModule,
    ClientsModule,
    MenuModule,
    InventoryModule,
    InsumosModule,
    PersonalModule,
    PaymentsModule,
    RewardsModule,
    StatusModule,
    AuditoriaModule,
    UploadsModule,
    ReportesModule,
    DashboardModule,
    // Sesión del panel: /auth/yo, contraseñas, /locations y /notifications.
    SesionPanelModule,
    PrismaModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
// Un middleware no va en providers: se registra en configure().
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer
      .apply(PeticionIdMiddleware)
      .forRoutes('*');
  }
}
