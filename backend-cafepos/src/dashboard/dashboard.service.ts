import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Rol, type PayloadJwt } from '../auth/dominio/usuario';
import { fechaDelNegocio, inicioDiaNegocio, siguienteDiaNegocio } from '../comun/fechas-negocio';
import { LocationQueryDto } from '../panel/contrato/operacion.dto';
import type { AttentionItem, DashboardSummary, IngredientUnit } from '../panel/contrato/respuestas';
import { PrismaService } from '../prisma/prisma.service';
import { ReportesService } from '../reportes/reportes.service';

@Injectable()
export class DashboardService {
    constructor(private readonly prisma: PrismaService, private readonly reportes: ReportesService) {}

    async summary(q: LocationQueryDto, usuario: PayloadJwt): Promise<DashboardSummary> {
        const cuenta = await this.prisma.usuario.findUnique({ where: { id: usuario.sub } });
        if (!cuenta?.isActive || ![Rol.admin, Rol.staff].includes(cuenta.rol as Rol)) {
            throw new ForbiddenException('Solo el personal activo puede consultar el tablero.');
        }
        const idLocation = q.idLocation === undefined ? cuenta.idLocation : Number(q.idLocation);
        if (idLocation === null) throw new ForbiddenException('Usuario sin sucursal asignada.');
        if (!Number.isSafeInteger(idLocation) || idLocation <= 0) throw new BadRequestException('Sucursal inválida.');
        if (cuenta.rol !== Rol.admin && idLocation !== cuenta.idLocation) {
            throw new ForbiddenException('No puedes operar otra sucursal.');
        }
        if (!await this.prisma.location.findUnique({ where: { id: idLocation } })) {
            throw new NotFoundException('Sucursal no encontrada.');
        }
        const date = fechaDelNegocio();
        const periodo = { gte: inicioDiaNegocio(date), lt: siguienteDiaNegocio(date) };
        const [activas, completedToday, stocks, ventas] = await Promise.all([
            this.prisma.order.findMany({
                where: { idLocation, status: { in: ['PENDING', 'IN_PROGRESS', 'READY'] } },
                select: {
                    id: true, status: true, total: true, createdAt: true, arrivedAt: true,
                    client: { select: { firstName: true, lastName: true } },
                    payments: { select: { status: true, amount: true } },
                    _count: { select: { orderDetails: true } },
                },
                orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
            }),
            this.prisma.order.count({
                where: {
                    idLocation, status: 'COMPLETED',
                    OR: [
                        { statusHistory: { some: { status: 'COMPLETED', at: periodo } } },
                        // Compatibilidad con órdenes antiguas sin historial de entrega.
                        { statusHistory: { none: { status: 'COMPLETED' } }, createdAt: periodo },
                    ],
                },
            }),
            this.prisma.ingredientStock.findMany({
                where: { idLocation, ingredient: { isActive: true } },
                select: {
                    idIngredient: true, stock: true, minStock: true,
                    ingredient: { select: { name: true, unit: true } },
                },
                orderBy: { idIngredient: 'asc' },
            }),
            // RN-47: el staff recibe operación, nunca importes agregados de ventas.
            cuenta.rol === Rol.admin
                ? this.reportes.ventas({ from: date, to: date, idLocation: String(idLocation) }, usuario)
                : Promise.resolve(null),
        ]);
        const attention: AttentionItem[] = [];
        for (const o of activas) {
            const clientName = `${o.client.firstName} ${o.client.lastName}`.trim() || null;
            const pagado = o.payments.filter(p => p.status === 'APPROVED')
                .reduce((sum, p) => sum + Math.round(p.amount * 100), 0) >= Math.round(o.total * 100);
            if (!pagado) {
                attention.push({ idOrder: o.id, clientName, reason: 'PAYMENT_PENDING',
                    detail: 'Pago pendiente', since: o.createdAt.toISOString(), action: 'CHARGE' });
            } else if (o.status === 'READY' && o.arrivedAt) {
                attention.push({ idOrder: o.id, clientName, reason: 'CLIENT_ARRIVED',
                    detail: 'El cliente ya llegó a la sucursal', since: o.arrivedAt.toISOString(), action: 'DELIVER' });
            } else if (o.status === 'PENDING') {
                attention.push({ idOrder: o.id, clientName, reason: 'NEW_ORDER',
                    detail: `Nueva orden · ${o._count.orderDetails} producto(s)`, since: o.createdAt.toISOString(), action: 'ACCEPT' });
            }
        }
        attention.sort((a, b) => Number(b.reason === 'CLIENT_ARRIVED') - Number(a.reason === 'CLIENT_ARRIVED') ||
            Date.parse(a.since) - Date.parse(b.since) || a.idOrder - b.idOrder);
        return {
            idLocation, date,
            counts: {
                pending: activas.filter(o => o.status === 'PENDING').length,
                inProgress: activas.filter(o => o.status === 'IN_PROGRESS').length,
                ready: activas.filter(o => o.status === 'READY').length,
                completedToday,
            },
            salesToday: ventas ? { total: ventas.sales, averageTicket: ventas.averageTicket, orders: ventas.orders } : null,
            attention,
            inventoryAlerts: stocks.filter(s => s.stock <= s.minStock).map(s => ({
                idIngredient: s.idIngredient, name: s.ingredient.name, unit: s.ingredient.unit as IngredientUnit,
                stock: s.stock, minStock: s.minStock, state: s.stock <= 0 ? 'OUT' : 'LOW',
            })),
        };
    }
}
