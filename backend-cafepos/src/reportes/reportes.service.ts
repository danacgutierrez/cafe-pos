import { BadRequestException, ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { fechaDelNegocio, inicioDiaNegocio } from '../comun/fechas-negocio';
import { Rol, type PayloadJwt } from '../auth/dominio/usuario';
import { ReportQueryDto } from '../panel/contrato/administracion.dto';
import type { IngredientUnit, InventoryReport, PaymentMethod, RejectionReason, SalesReport } from '../panel/contrato/respuestas';
import { REPORTES_REPOSITORY, type OrdenParaReporte, type ReportesRepository } from './dominio/reportes.repository';

const DIA = 86400000;
const centavos = (n: number) => Math.round(n * 100);
const redondear = (n: number) => Math.round(n * 100) / 100;
const MOTIVOS: Record<RejectionReason, string> = {
    NO_STOCK: 'Sin insumos', PRODUCT_UNAVAILABLE: 'Producto no disponible',
    OUT_OF_HOURS: 'Fuera de horario', PAYMENT_PROBLEM: 'Problema con el pago', OTHER: 'Otro',
};

@Injectable()
export class ReportesService {
    constructor(@Inject(REPORTES_REPOSITORY) private readonly repo: ReportesRepository) {}

    async ventas(q: ReportQueryDto, usuario: PayloadJwt): Promise<SalesReport> {
        const { desde, hasta, dias } = this.rango(q);
        const idLocation = await this.sucursal(q, usuario);

        // Una sola lectura incluye ambos periodos, evitando consultas por cada día/producto.
        const anterior = desde - dias.length * DIA;
        const todas = await this.repo.ordenes(idLocation, new Date(anterior), new Date(hasta + DIA));
        const actuales = todas.filter(o => o.createdAt.getTime() >= desde);
        const vendidas = actuales.filter(o => this.esVenta(o));
        const contarOrden = (o: OrdenParaReporte) => !['PENDING', 'IN_PROGRESS'].includes(o.status);
        const previas = todas.filter(o => o.createdAt.getTime() < desde && this.esVenta(o));
        const suma = (ordenes: OrdenParaReporte[]) => ordenes.reduce((t, o) => t + centavos(o.total), 0);
        const total = suma(vendidas);
        const previo = suma(previas);
        const porDia = new Map(dias.map(date => [date, { date, total: 0, orders: 0 }]));
        const productos = new Map<number, { idBeverage: number; name: string; units: number }>();
        const metodos: Record<PaymentMethod, number> = { CARD: 0, CASH: 0, TRANSFER: 0 };
        for (const orden of vendidas) {
            const dia = porDia.get(fechaDelNegocio(orden.createdAt))!;
            dia.total += centavos(orden.total);
            if (contarOrden(orden)) dia.orders++;
            for (const linea of orden.orderDetails) {
                if (linea.idBeverage === null || !linea.beverage) continue;
                const producto = productos.get(linea.idBeverage) ?? { idBeverage: linea.idBeverage, name: linea.beverage.name, units: 0 };
                producto.units += linea.quantity;
                productos.set(linea.idBeverage, producto);
            }
            // No duplica la venta por múltiples intentos; limita cualquier sobrepago al total.
            let pendiente = centavos(orden.total);
            for (const pago of orden.payments) {
                if (pago.status !== 'APPROVED' || !Object.hasOwn(metodos, pago.method)) continue;
                const importe = Math.min(pendiente, Math.max(0, centavos(pago.amount)));
                metodos[pago.method as PaymentMethod] += importe;
                pendiente -= importe;
            }
        }
        const rechazadas = actuales.filter(o => o.status === 'REJECTED');
        return {
            from: dias[0], to: dias[dias.length - 1], idLocation,
            sales: total / 100, orders: vendidas.filter(contarOrden).length,
            averageTicket: vendidas.length ? redondear(total / 100 / vendidas.length) : 0,
            rejectedOrders: rechazadas.length,
            salesChangePct: previo ? redondear((total - previo) / previo * 100) : null,
            byDay: [...porDia.values()].map(d => ({ ...d, total: d.total / 100 })),
            topProducts: [...productos.values()].sort((a, b) => b.units - a.units || a.idBeverage - b.idBeverage).slice(0, 5),
            paymentMethods: (Object.keys(metodos) as PaymentMethod[]).map(method => ({ method, total: metodos[method] / 100, pct: total ? redondear(metodos[method] / total * 100) : 0 })),
            rejectionsByReason: (Object.keys(MOTIVOS) as RejectionReason[]).map(reason => ({
                reason, label: MOTIVOS[reason],
                count: rechazadas.filter(o => (o.rejectionReason && Object.hasOwn(MOTIVOS, o.rejectionReason) ? o.rejectionReason : 'OTHER') === reason).length,
            })).filter(r => r.count > 0),
        };
    }

    async exportarVentas(q: ReportQueryDto, usuario: PayloadJwt): Promise<string> {
        const reporte = await this.ventas(q, usuario);
        // Se mantiene el contrato CSV del panel: resumen diario del mismo reporte.
        return '\ufefffecha,ventas,ordenes\r\n' + reporte.byDay.map(d => `${d.date},${d.total.toFixed(2)},${d.orders}`).join('\r\n');
    }

    async inventario(q: ReportQueryDto, usuario: PayloadJwt): Promise<InventoryReport> {
        const { desde, hasta, dias } = this.rango(q);
        const idLocation = await this.sucursal(q, usuario);
        const movimientos = await this.repo.movimientos(idLocation, new Date(desde), new Date(hasta + DIA));
        const consumo = new Map<number, InventoryReport['consumption'][number]>();
        const merma = new Map<number, InventoryReport['waste'][number]>();
        let count = 0, totalIn = 0, totalOut = 0;
        for (const m of movimientos) {
            const insumo = { idIngredient: m.idIngredient, name: m.ingredient.name, unit: m.ingredient.unit as IngredientUnit };
            // Las devoluciones se muestran como entradas, no como consumo negativo.
            if (m.movementType === 'SALE' && m.quantity < 0) {
                const fila = consumo.get(m.idIngredient) ?? { ...insumo, consumed: 0 };
                fila.consumed -= m.quantity;
                consumo.set(m.idIngredient, fila);
            }
            if (m.quantity < 0 && (m.movementType === 'WASTE' || (m.movementType === 'ADJUSTMENT' && m.reason === 'WASTE'))) {
                const fila = merma.get(m.idIngredient) ?? { ...insumo, quantity: 0 };
                fila.quantity -= m.quantity;
                merma.set(m.idIngredient, fila);
            }
            // Contrato: todo movimiento distinto de SALE es un ajuste (incluye entradas y devoluciones).
            if (m.movementType !== 'SALE') {
                count++;
                if (m.quantity > 0) totalIn += m.quantity;
                else totalOut -= m.quantity;
            }
        }
        const cantidad = (n: number) => Math.round(n * 1000) / 1000;
        return {
            from: dias[0], to: dias[dias.length - 1], idLocation,
            consumption: [...consumo.values()].map(f => ({ ...f, consumed: cantidad(f.consumed) }))
                .sort((a, b) => b.consumed - a.consumed || a.idIngredient - b.idIngredient),
            waste: [...merma.values()].map(f => ({ ...f, quantity: cantidad(f.quantity) }))
                .sort((a, b) => b.quantity - a.quantity || a.idIngredient - b.idIngredient),
            adjustments: { count, totalIn: cantidad(totalIn), totalOut: cantidad(totalOut) },
        };
    }

    async exportarInventario(q: ReportQueryDto, usuario: PayloadJwt): Promise<string> {
        const { desde, hasta, dias } = this.rango(q);
        const idLocation = await this.sucursal(q, usuario);
        const [movimientos, stocks] = await Promise.all([
            this.repo.movimientos(idLocation, new Date(desde), new Date(hasta + DIA)),
            this.repo.existencias(idLocation),
        ]);
        const filas = new Map<number, {
            name: string; unit: string; active: string; stock: number | string; minStock: number | string;
            consumed: number; waste: number; incoming: number; outgoing: number; adjustments: number;
        }>();
        for (const s of stocks) {
            filas.set(s.idIngredient, {
                name: s.ingredient.name, unit: s.ingredient.unit, active: s.ingredient.isActive ? 'si' : 'no',
                stock: s.stock, minStock: s.minStock,
                consumed: 0, waste: 0, incoming: 0, outgoing: 0, adjustments: 0,
            });
        }
        for (const m of movimientos) {
            const f = filas.get(m.idIngredient) ?? {
                name: m.ingredient.name, unit: m.ingredient.unit, active: '', stock: '', minStock: '',
                consumed: 0, waste: 0, incoming: 0, outgoing: 0, adjustments: 0,
            };
            if (m.movementType === 'SALE' && m.quantity < 0) f.consumed -= m.quantity;
            if (m.quantity < 0 && (m.movementType === 'WASTE' || (m.movementType === 'ADJUSTMENT' && m.reason === 'WASTE'))) {
                f.waste -= m.quantity;
            }
            if (m.movementType !== 'SALE') {
                f.adjustments++;
                if (m.quantity > 0) f.incoming += m.quantity;
                else f.outgoing -= m.quantity;
            }
            filas.set(m.idIngredient, f);
        }
        const celda = (valor: string | number) => {
            // Evita fórmulas al abrir nombres de insumos en una hoja de cálculo.
            const texto = typeof valor === 'string' && /^[\s]*[=+\-@]/.test(valor) ? `'${valor}` : String(valor);
            return /[",\r\n]/.test(texto) ? `"${texto.replace(/"/g, '""')}"` : texto;
        };
        const cantidad = (n: number) => Math.round(n * 1000) / 1000;
        // Las existencias son ACTUALES, no un saldo histórico inferido al final del rango.
        // Entradas/salidas y conteo de ajustes excluyen SALE, igual que el reporte JSON.
        return '\ufeff' + [
            ['sucursal_id', 'desde', 'hasta', 'insumo_id', 'insumo', 'unidad', 'activo', 'existencia_actual', 'minimo_actual', 'consumo', 'merma', 'entradas', 'salidas', 'ajustes'],
            ...[...filas.entries()].sort(([a], [b]) => a - b).map(([id, f]) => [
                idLocation, dias[0], dias[dias.length - 1], id, f.name, f.unit, f.active, f.stock, f.minStock,
                cantidad(f.consumed), cantidad(f.waste), cantidad(f.incoming), cantidad(f.outgoing), f.adjustments,
            ]),
        ]
            .map(f => f.map(celda).join(',')).join('\r\n');
    }

    private async sucursal(q: ReportQueryDto, usuario: PayloadJwt): Promise<number> {
        if (usuario.rol !== Rol.admin) throw new ForbiddenException('Solo la administradora puede consultar reportes.');
        const cuenta = await this.repo.cuentaDelUsuario(usuario.sub);
        if (!cuenta?.isActive || cuenta.rol !== Rol.admin) throw new ForbiddenException('La cuenta no tiene permisos de administración.');
        const idLocation = q.idLocation === undefined ? cuenta.idLocation : Number(q.idLocation);
        if (idLocation === null) throw new ForbiddenException('Usuario sin sucursal asignada.');
        if (!Number.isSafeInteger(idLocation) || idLocation <= 0) throw new BadRequestException('Sucursal inválida.');
        if (!await this.repo.existeSucursal(idLocation)) throw new NotFoundException('Sucursal no encontrada.');
        return idLocation;
    }

    private esVenta(o: OrdenParaReporte): boolean {
        return !['CANCELLED', 'REJECTED'].includes(o.status) &&
            o.payments.filter(p => p.status === 'APPROVED').reduce((t, p) => t + centavos(p.amount), 0) >= centavos(o.total);
    }

    private rango(q: ReportQueryDto) {
        const fecha = (valor: string) => {
            return inicioDiaNegocio(valor).getTime();
        };
        const hasta = fecha(q.to ?? fechaDelNegocio());
        const desde = q.from === undefined ? hasta - 6 * DIA : fecha(q.from);
        if (desde > hasta) throw new BadRequestException('"from" no puede ser posterior a "to".');
        const cantidad = (hasta - desde) / DIA + 1;
        if (cantidad > 366) throw new BadRequestException('El rango máximo es de 366 días.');
        const dias = Array.from({ length: cantidad }, (_, i) => fechaDelNegocio(new Date(desde + i * DIA)));
        return { desde, hasta, dias };
    }
}
