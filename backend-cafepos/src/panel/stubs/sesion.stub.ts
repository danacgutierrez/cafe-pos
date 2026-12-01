// STUB · Sesión, sucursales, dashboard y notificaciones.
import { Body, Controller, Get, HttpCode, Param, ParseIntPipe, Patch, Post, Query } from '@nestjs/common';
import { Publico } from '../../auth/decoradores/publico.decorator';
import { Roles } from '../../auth/decoradores/roles.decorator';
import { UsuarioActual } from '../../auth/decoradores/usuario-actual.decorator';
import { Rol, type PayloadJwt } from '../../auth/dominio/usuario';
import type {
    DashboardSummary,
    Location,
    Mensaje,
    PanelNotification,
    SesionPanel,
} from '../contrato/respuestas';
import {
    ChangePasswordDto,
    ForgotPasswordDto,
    LocationQueryDto,
    ResetPasswordDto,
} from '../contrato/operacion.dto';
import { almacen, hoy, redondear } from './almacen';

// SOBRESCRIBE GET /auth/yo (va en el módulo "antes").
@Controller('auth')
export class AuthYoStubController {
    // Real: AuthController.yo → agregar nombre, idLocation, location y
    // mustChangePassword leyendo el usuario de la base.
    @Get('yo')
    yo(@UsuarioActual() usuario: PayloadJwt): SesionPanel {
        return almacen.sesion(usuario);
    }
}

// NUEVOS
@Controller('auth')
export class PasswordStubController {
    // Real: generar token de un solo uso (tabla password_reset_tokens,
    // vence en 1 h) y enviarlo por correo. Responde igual aunque el correo
    // no exista, para no revelar qué cuentas hay.
    @Publico()
    @Post('password/forgot')
    @HttpCode(202)
    forgot(@Body() _dto: ForgotPasswordDto): Mensaje {
        return { mensaje: 'Si el correo está registrado, te enviamos un enlace para crear una nueva contraseña.' };
    }

    // Stub: acepta cualquier token de 10+ caracteres.
    @Publico()
    @Post('password/reset')
    @HttpCode(200)
    reset(@Body() _dto: ResetPasswordDto): Mensaje {
        return { mensaje: 'Tu contraseña se actualizó. Ya puedes iniciar sesión.' };
    }

    // Real: verificar passwordActual con bcrypt, guardar el hash nuevo y
    // poner mustChangePassword en false.
    @Roles(Rol.staff, Rol.admin)
    @Patch('password')
    change(@Body() _dto: ChangePasswordDto, @UsuarioActual() usuario: PayloadJwt): Mensaje {
        almacen.staffDe(usuario).mustChangePassword = false;
        return { mensaje: 'Contraseña actualizada.' };
    }
}

@Controller('locations')
export class LocationsStubController {
    @Roles(Rol.staff, Rol.admin)
    @Get()
    list(): Location[] {
        return almacen.locations;
    }
}

@Controller('dashboard')
export class DashboardStubController {
    // Real: una sola consulta agregada por sucursal y día.
    @Roles(Rol.staff, Rol.admin)
    @Get('summary')
    summary(@Query() q: LocationQueryDto, @UsuarioActual() usuario: PayloadJwt): DashboardSummary {
        const idLocation = almacen.sucursalDe(usuario, q.idLocation);
        const fecha = hoy();
        const deLaSucursal = almacen.orders.filter((o) => o.idLocation === idLocation);
        const deHoy = deLaSucursal.filter((o) => o.createdAt.slice(0, 10) === fecha);
        const vendidas = deHoy.filter((o) => o.status !== 'CANCELLED' && o.status !== 'REJECTED');
        const total = redondear(vendidas.reduce((s, o) => s + o.total, 0));

        const attention: DashboardSummary['attention'] = [];
        for (const o of deLaSucursal) {
            const nombre = almacen.aCliente(o.idClient)?.name ?? null;
            if (o.arrivedAt && o.status === 'READY') {
                const v = o.vehicle;
                attention.push({
                    idOrder: o.id, clientName: nombre, reason: 'CLIENT_ARRIVED',
                    detail: v ? `Ya llegó en su auto · ${v.model} ${v.color} ${v.plate}` : 'Ya llegó a la sucursal',
                    since: o.arrivedAt, action: 'DELIVER',
                });
            } else if (o.payment?.state === 'PENDING' && o.status !== 'CANCELLED' && o.status !== 'REJECTED') {
                attention.push({ idOrder: o.id, clientName: nombre, reason: 'PAYMENT_PENDING', detail: `Pago pendiente · $${o.total}`, since: o.createdAt, action: 'CHARGE' });
            } else if (o.status === 'PENDING') {
                attention.push({ idOrder: o.id, clientName: nombre, reason: 'NEW_ORDER', detail: `Nueva orden · ${o.lines.length} producto(s)`, since: o.createdAt, action: 'ACCEPT' });
            }
        }

        return {
            idLocation,
            date: fecha,
            counts: {
                pending: deLaSucursal.filter((o) => o.status === 'PENDING').length,
                inProgress: deLaSucursal.filter((o) => o.status === 'IN_PROGRESS').length,
                ready: deLaSucursal.filter((o) => o.status === 'READY').length,
                completedToday: deHoy.filter((o) => o.status === 'COMPLETED').length,
            },
            salesToday: {
                total,
                averageTicket: vendidas.length ? redondear(total / vendidas.length) : 0,
                orders: vendidas.length,
            },
            attention,
            inventoryAlerts: almacen.ingredients
                .filter((i) => i.isActive)
                .map((i) => almacen.aInventario(i, idLocation))
                .filter((i) => i.state !== 'AVAILABLE')
                .map((i) => ({ idIngredient: i.id, name: i.name, stock: i.stock, unit: i.unit, minStock: i.minStock, state: i.state })),
        };
    }
}

@Controller('notifications')
export class NotificationsStubController {
    // Real: tabla de notificaciones o derivarlas de eventos recientes. El
    // panel la consulta cada 15-30 s.
    @Roles(Rol.staff, Rol.admin)
    @Get()
    list(@Query() q: LocationQueryDto, @UsuarioActual() usuario: PayloadJwt): PanelNotification[] {
        const idLocation = almacen.sucursalDe(usuario, q.idLocation);
        const lista: PanelNotification[] = [];
        for (const o of almacen.orders.filter((x) => x.idLocation === idLocation)) {
            if (o.arrivedAt && o.status === 'READY') {
                lista.push({ id: o.id * 10 + 1, type: 'CLIENT_ARRIVED', message: `${almacen.aCliente(o.idClient)?.name ?? 'Cliente'} llegó por la orden #${o.id}`, idOrder: o.id, at: o.arrivedAt, read: false });
            }
            if (o.status === 'PENDING') {
                lista.push({ id: o.id * 10 + 2, type: 'NEW_ORDER', message: `Nueva orden #${o.id}`, idOrder: o.id, at: o.createdAt, read: false });
            }
        }
        for (const i of almacen.ingredients.filter((x) => x.isActive)) {
            const inv = almacen.aInventario(i, idLocation);
            if (inv.state === 'OUT') {
                lista.push({ id: 900000 + i.id, type: 'LOW_STOCK', message: `${i.name} está agotado`, idOrder: null, at: new Date().toISOString(), read: false });
            }
        }
        return lista
            .map((n) => ({ ...n, read: almacen.readNotifications.has(n.id) }))
            .sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
    }

    @Roles(Rol.staff, Rol.admin)
    @Patch(':id/read')
    markRead(@Param('id', ParseIntPipe) id: number): Mensaje {
        almacen.readNotifications.add(id);
        return { mensaje: 'Notificación marcada como leída.' };
    }
}
