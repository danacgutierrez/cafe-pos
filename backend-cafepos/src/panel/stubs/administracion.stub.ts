// STUB · Personal, historial (bitácora) y reportes. Todo es solo admin.
import {
    BadRequestException,
    Body,
    ConflictException,
    Controller,
    Get,
    Param,
    ParseIntPipe,
    Patch,
    Post,
    Query,
    Res,
} from '@nestjs/common';
import type { Response } from 'express';
import { Roles } from '../../auth/decoradores/roles.decorator';
import { UsuarioActual } from '../../auth/decoradores/usuario-actual.decorator';
import { Rol, type PayloadJwt } from '../../auth/dominio/usuario';
import type {
    AuditEntry,
    InventoryReport,
    Pagina,
    PaymentMethod,
    RejectionReason,
    SalesReport,
    StaffMember,
} from '../contrato/respuestas';
import {
    ActiveQueryDto,
    AuditQueryDto,
    CreateStaffDto,
    ReportExportQueryDto,
    ReportQueryDto,
    SetActivePanelDto,
    UpdateStaffDto,
} from '../contrato/administracion.dto';
import { almacen, ETIQUETAS_RECHAZO, paginar, redondear } from './almacen';

const DIA = 864e5;

function csv(filas: (string | number | null)[][]): string {
    const celda = (v: string | number | null) => {
        const t = v === null ? '' : String(v);
        return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
    };
    return '﻿' + filas.map((f) => f.map(celda).join(',')).join('\n');
}

function rango(from?: string, to?: string): { desde: string; hasta: string; dias: string[] } {
    const hasta = (to ?? new Date().toISOString()).slice(0, 10);
    const desde = (from ?? new Date(Date.parse(hasta) - 6 * DIA).toISOString()).slice(0, 10);
    if (desde > hasta) throw new BadRequestException('"from" no puede ser posterior a "to".');
    const dias: string[] = [];
    for (let t = Date.parse(desde); t <= Date.parse(hasta); t += DIA) dias.push(new Date(t).toISOString().slice(0, 10));
    if (dias.length > 366) throw new BadRequestException('El rango máximo es de un año.');
    return { desde, hasta, dias };
}

@Controller('staff')
export class PersonalStubController {
    @Roles(Rol.admin)
    @Get()
    list(@Query() q: ActiveQueryDto, @UsuarioActual() usuario: PayloadJwt): StaffMember[] {
        const idLocation = almacen.sucursalDe(usuario, q.idLocation);
        const texto = q.q?.toLowerCase();
        return almacen.staff
            .filter((s) => s.idLocation === idLocation)
            .filter((s) => !q.status || s.isActive === (q.status === 'active'))
            .filter((s) => !texto || s.name.toLowerCase().includes(texto) || s.email.includes(texto))
            .map((s) => almacen.aStaff(s));
    }

    // Real: crear Usuario con rol staff, idLocation del admin, hash de la
    // contraseña temporal y mustChangePassword = true.
    @Roles(Rol.admin)
    @Post()
    create(@Body() dto: CreateStaffDto, @UsuarioActual() usuario: PayloadJwt): StaffMember {
        const correo = dto.email.toLowerCase();
        if (almacen.staff.some((s) => s.email === correo)) {
            throw new ConflictException('Ese correo ya está registrado');
        }
        const admin = almacen.staffDe(usuario);
        const nuevo = {
            id: Math.max(...almacen.staff.map((s) => s.id)) + 1,
            name: dto.name.trim(),
            email: correo,
            phone: dto.phone,
            role: 'staff' as const,
            isActive: dto.isActive ?? true,
            idLocation: admin.idLocation,
            lastLoginAt: null,
            mustChangePassword: true,
        };
        almacen.staff.push(nuevo);
        almacen.registrar(usuario, 'STAFF', 'Dio de alta staff', nuevo.name, 'Rol Staff', admin.idLocation);
        return almacen.aStaff(nuevo);
    }

    @Roles(Rol.admin)
    @Patch(':id')
    update(
        @Param('id', ParseIntPipe) id: number,
        @Body() dto: UpdateStaffDto,
        @UsuarioActual() usuario: PayloadJwt,
    ): StaffMember {
        const s = this.buscar(id, usuario);
        if (dto.email && almacen.staff.some((x) => x.email === dto.email!.toLowerCase() && x.id !== id)) {
            throw new ConflictException('Ese correo ya está registrado');
        }
        s.name = dto.name?.trim() ?? s.name;
        s.email = dto.email?.toLowerCase() ?? s.email;
        s.phone = dto.phone ?? s.phone;
        almacen.registrar(usuario, 'STAFF', 'Editó staff', s.name, 'Datos de contacto', s.idLocation);
        return almacen.aStaff(s);
    }

    // Real: además invalidar sus tokens (p. ej. campo tokenVersion en el
    // usuario que la JwtStrategy compare) para que pierda acceso de inmediato.
    @Roles(Rol.admin)
    @Patch(':id/active')
    setActive(
        @Param('id', ParseIntPipe) id: number,
        @Body() dto: SetActivePanelDto,
        @UsuarioActual() usuario: PayloadJwt,
    ): StaffMember {
        const s = this.buscar(id, usuario);
        if (s.email === usuario.correo && !dto.isActive) {
            throw new ConflictException('No puedes desactivar tu propia cuenta.');
        }
        s.isActive = dto.isActive;
        almacen.registrar(usuario, 'STAFF', dto.isActive ? 'Reactivó staff' : 'Desactivó staff', s.name, `Estado → ${dto.isActive ? 'Activo' : 'Inactivo'}`, s.idLocation);
        return almacen.aStaff(s);
    }

    private buscar(id: number, usuario: PayloadJwt) {
        const s = almacen.staff.find((x) => x.id === id);
        if (!s || s.idLocation !== almacen.staffDe(usuario).idLocation) {
            throw new BadRequestException('Staff no encontrado en tu sucursal.');
        }
        return s;
    }
}

@Controller('audit-log')
export class HistorialStubController {
    // Real: tabla audit_log escrita desde cada servicio (órdenes, inventario,
    // catálogo, personal). Pantalla 21.
    @Roles(Rol.admin)
    @Get()
    list(@Query() q: AuditQueryDto, @UsuarioActual() usuario: PayloadJwt): Pagina<AuditEntry> {
        return paginar(this.filtrar(q, usuario), q.page, q.pageSize ?? '50');
    }

    @Roles(Rol.admin)
    @Get('export')
    export(@Query() q: AuditQueryDto, @UsuarioActual() usuario: PayloadJwt, @Res() res: Response): void {
        const filas = this.filtrar(q, usuario).map((e) => [e.at, e.user.name, e.user.role, e.module, e.action, e.reference, e.details]);
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', 'attachment; filename="historial.csv"');
        res.send(csv([['fecha', 'usuario', 'rol', 'modulo', 'accion', 'referencia', 'detalle'], ...filas]));
    }

    private filtrar(q: AuditQueryDto, usuario: PayloadJwt): AuditEntry[] {
        const idLocation = almacen.sucursalDe(usuario, q.idLocation);
        const texto = q.q?.toLowerCase();
        return almacen.audit
            .filter((e) => e.idLocation === idLocation)
            .filter((e) => !q.module || e.module === q.module)
            .filter((e) => !q.from || e.at.slice(0, 10) >= q.from.slice(0, 10))
            .filter((e) => !q.to || e.at.slice(0, 10) <= q.to.slice(0, 10))
            .filter((e) => !q.idUser || e.user.id === Number(q.idUser))
            .filter((e) => !texto || `${e.action} ${e.reference} ${e.details}`.toLowerCase().includes(texto));
    }
}

@Controller('reports')
export class ReportesStubController {
    // Real: consultas agregadas sobre orders, order_details y payments del
    // rango. El stub combina las órdenes de ejemplo con un historial
    // sintético para que las gráficas tengan datos.
    @Roles(Rol.admin)
    @Get('sales')
    sales(@Query() q: ReportQueryDto, @UsuarioActual() usuario: PayloadJwt): SalesReport {
        return this.ventas(q, usuario);
    }

    @Roles(Rol.admin)
    @Get('inventory')
    inventory(@Query() q: ReportQueryDto, @UsuarioActual() usuario: PayloadJwt): InventoryReport {
        return this.inventario(q, usuario);
    }

    @Roles(Rol.admin)
    @Get('export')
    export(@Query() q: ReportExportQueryDto, @UsuarioActual() usuario: PayloadJwt, @Res() res: Response): void {
        let contenido: string;
        if (q.type === 'sales') {
            const r = this.ventas(q, usuario);
            contenido = csv([['fecha', 'ventas', 'ordenes'], ...r.byDay.map((d) => [d.date, d.total, d.orders])]);
        } else {
            const r = this.inventario(q, usuario);
            contenido = csv([['insumo', 'unidad', 'consumo'], ...r.consumption.map((c) => [c.name, c.unit, c.consumed])]);
        }
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', `attachment; filename="reporte-${q.type}.csv"`);
        res.send(contenido);
    }

    private ventas(q: ReportQueryDto, usuario: PayloadJwt): SalesReport {
        const idLocation = almacen.sucursalDe(usuario, q.idLocation);
        const { desde, hasta, dias } = rango(q.from, q.to);
        const reales = almacen.orders.filter((o) => o.idLocation === idLocation && o.createdAt.slice(0, 10) >= desde && o.createdAt.slice(0, 10) <= hasta);
        const vendidas = reales.filter((o) => o.status !== 'CANCELLED' && o.status !== 'REJECTED');

        // Historial sintético estable: depende solo de la fecha.
        const sintetico = (d: string) => {
            const n = Number(d.replace(/-/g, '')) % 7;
            return { total: 1200 + n * 350 + (idLocation === 2 ? -400 : 0), orders: 10 + n * 3 };
        };
        const byDay = dias.map((d) => {
            const delDia = vendidas.filter((o) => o.createdAt.slice(0, 10) === d);
            const s = sintetico(d);
            return { date: d, total: redondear(s.total + delDia.reduce((t, o) => t + o.total, 0)), orders: s.orders + delDia.length };
        });
        const sales = redondear(byDay.reduce((t, d) => t + d.total, 0));
        const orders = byDay.reduce((t, d) => t + d.orders, 0);

        const unidades = new Map<number, number>();
        for (const o of vendidas) for (const l of o.lines) unidades.set(l.idBeverage, (unidades.get(l.idBeverage) ?? 0) + l.quantity);
        const topProducts = almacen.beverages
            .map((b) => ({ idBeverage: b.id, name: b.name, units: (unidades.get(b.id) ?? 0) + (dias.length * (8 - b.id)) }))
            .filter((p) => p.units > 0)
            .sort((a, b) => b.units - a.units)
            .slice(0, 5);

        const reparto: [PaymentMethod, number][] = [['CARD', 0.58], ['CASH', 0.3], ['TRANSFER', 0.12]];
        const rechazadas = reales.filter((o) => o.status === 'REJECTED');
        const porMotivo = new Map<RejectionReason, number>();
        for (const o of rechazadas) if (o.rejection) porMotivo.set(o.rejection.reason, (porMotivo.get(o.rejection.reason) ?? 0) + 1);
        porMotivo.set('PRODUCT_UNAVAILABLE', (porMotivo.get('PRODUCT_UNAVAILABLE') ?? 0) + 1);
        porMotivo.set('OUT_OF_HOURS', (porMotivo.get('OUT_OF_HOURS') ?? 0) + 1);
        const rejectedOrders = [...porMotivo.values()].reduce((a, b) => a + b, 0);

        return {
            from: desde,
            to: hasta,
            idLocation,
            sales,
            orders,
            averageTicket: orders ? redondear(sales / orders) : 0,
            rejectedOrders,
            salesChangePct: 8,
            byDay,
            topProducts,
            paymentMethods: reparto.map(([method, pct]) => ({ method, total: redondear(sales * pct), pct: Math.round(pct * 100) })),
            rejectionsByReason: [...porMotivo.entries()].map(([reason, count]) => ({ reason, label: ETIQUETAS_RECHAZO[reason], count })),
        };
    }

    private inventario(q: ReportQueryDto, usuario: PayloadJwt): InventoryReport {
        const idLocation = almacen.sucursalDe(usuario, q.idLocation);
        const { desde, hasta } = rango(q.from, q.to);
        const delRango = almacen.movements.filter((m) => m.idLocation === idLocation && m.createdAt.slice(0, 10) >= desde && m.createdAt.slice(0, 10) <= hasta);
        const sumar = (tipo: string) => {
            const mapa = new Map<number, number>();
            for (const m of delRango.filter((x) => x.movementType === tipo)) mapa.set(m.idIngredient, (mapa.get(m.idIngredient) ?? 0) - m.quantity);
            return [...mapa.entries()].map(([id, cantidad]) => {
                const i = almacen.insumo(id);
                return { idIngredient: id, name: i.name, unit: i.unit, cantidad: redondear(cantidad) };
            });
        };
        const ajustes = delRango.filter((m) => m.movementType !== 'SALE');
        return {
            from: desde,
            to: hasta,
            idLocation,
            consumption: sumar('SALE').map(({ cantidad, ...r }) => ({ ...r, consumed: cantidad })).sort((a, b) => b.consumed - a.consumed),
            waste: sumar('WASTE').map(({ cantidad, ...r }) => ({ ...r, quantity: cantidad })),
            adjustments: {
                count: ajustes.length,
                totalIn: redondear(ajustes.filter((m) => m.quantity > 0).reduce((t, m) => t + m.quantity, 0)),
                totalOut: redondear(-ajustes.filter((m) => m.quantity < 0).reduce((t, m) => t + m.quantity, 0)),
            },
        };
    }
}
