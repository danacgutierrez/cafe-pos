// Módulos de stubs del panel de staff y administración.
//
// Solo se activan con PANEL_STUBS=true en el .env. Apagados no registran
// ninguna ruta y la API se comporta exactamente como antes.
//
// Hay DOS módulos porque Nest registra las rutas en el orden en que se
// importan los módulos, y Express responde con la primera que coincide:
//
//   PanelStubsAntesModule   → primer import de AppModule. Sus rutas
//                             SOBRESCRIBEN rutas existentes cuya respuesta
//                             cambia en el contrato (GET /orders, GET /menu…).
//   PanelStubsDespuesModule → último import de AppModule. Sus rutas son
//                             NUEVAS; van al final para que, por ejemplo,
//                             GET /orders/:id no atrape GET /orders/mine.
//
// Cómo se retiran: cuando el endpoint real esté listo, borra su método del
// stub (o el controlador completo) y quítalo de estas listas. Cuando las
// listas queden vacías, borra la carpeta src/panel/stubs y estos módulos.
import { DynamicModule, Module } from '@nestjs/common';
import { MenuModule } from '../menu/modulo/menu.module';
import { PaymentsModule } from '../pagos/modulo/payments.module';
import {
    HistorialStubController,
    PersonalStubController,
    ReportesStubController,
} from './stubs/administracion.stub';
import { MenuOverrideStubController, UploadsStubController } from './stubs/catalogo.stub';
import { InsumosStubController, InventarioOverrideStubController } from './stubs/inventario.stub';
import {
    ClientesStubController,
    OrdenesOverrideStubController,
    OrdenesStubController,
    PagosOverrideStubController,
} from './stubs/ordenes.stub';
import {
    AuthYoStubController,
    DashboardStubController,
    LocationsStubController,
    NotificationsStubController,
    PasswordStubController,
} from './stubs/sesion.stub';

const activos = () => process.env.PANEL_STUBS === 'true';

@Module({})
export class PanelStubsAntesModule {
    static registrar(): DynamicModule {
        if (!activos()) return { module: PanelStubsAntesModule };
        return {
            module: PanelStubsAntesModule,
            // MenuService y PaymentsService: GET /menu y POST /payments pasan
            // al servicio real cuando la petición no es del panel.
            imports: [MenuModule, PaymentsModule],
            controllers: [
                AuthYoStubController,
                OrdenesOverrideStubController,
                PagosOverrideStubController,
                MenuOverrideStubController,
                InventarioOverrideStubController,
            ],
        };
    }
}

@Module({})
export class PanelStubsDespuesModule {
    static registrar(): DynamicModule {
        if (!activos()) return { module: PanelStubsDespuesModule };
        return {
            module: PanelStubsDespuesModule,
            controllers: [
                PasswordStubController,
                LocationsStubController,
                DashboardStubController,
                NotificationsStubController,
                OrdenesStubController,
                ClientesStubController,
                UploadsStubController,
                InsumosStubController,
                PersonalStubController,
                HistorialStubController,
                ReportesStubController,
            ],
        };
    }
}
