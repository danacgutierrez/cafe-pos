// GET /notifications y PATCH /notifications/:id/read (staff y admin).
//
// No hay una tabla de notificaciones: se calculan de lo que pasa en la
// sucursal (órdenes nuevas, clientes que llegaron, pagos pendientes e
// insumos agotados). El id es estable para poder marcarlas como leídas:
//   orden × 10 + 1  cliente llegó        orden × 10 + 3  pago pendiente
//   orden × 10 + 2  orden nueva          900000 + insumo  insumo agotado
import {
    BadRequestException,
    ForbiddenException,
    Injectable,
    NotFoundException,
} from '@nestjs/common';
import { Rol, type PayloadJwt } from '../auth/dominio/usuario';
import { LocationQueryDto } from '../panel/contrato/operacion.dto';
import type { Mensaje, PanelNotification } from '../panel/contrato/respuestas';
import { PrismaService } from '../prisma/prisma.service';

const MAXIMO = 50;
const BASE_INSUMO = 900000;

@Injectable()
export class NotificacionesService {
    constructor(private readonly prisma: PrismaService) {}

    async lista(q: LocationQueryDto, usuario: PayloadJwt): Promise<PanelNotification[]> {
        const idLocation = await this.sucursalDe(usuario, q.idLocation);

        const [ordenes, agotados, leidas] = await Promise.all([
            this.prisma.order.findMany({
                where: { idLocation, status: { in: ['PENDING', 'IN_PROGRESS', 'READY'] } },
                select: {
                    id: true, status: true, total: true, createdAt: true, arrivedAt: true,
                    client: { select: { firstName: true, lastName: true } },
                    payments: { select: { status: true, amount: true } },
                },
            }),
            this.prisma.ingredientStock.findMany({
                where: { idLocation, stock: { lte: 0 }, ingredient: { isActive: true } },
                select: { idIngredient: true, ingredient: { select: { name: true } } },
            }),
            this.prisma.notificationRead.findMany({
                where: { idUser: usuario.sub },
                select: { idNotification: true },
            }),
        ]);

        const lista: Omit<PanelNotification, 'read'>[] = [];
        for (const o of ordenes) {
            const nombre = `${o.client.firstName} ${o.client.lastName}`.trim() || 'El cliente';
            const pagado = o.payments
                .filter((p) => p.status === 'APPROVED')
                .reduce((s, p) => s + Math.round(p.amount * 100), 0) >= Math.round(o.total * 100);

            if (o.arrivedAt && o.status === 'READY') {
                lista.push({ id: o.id * 10 + 1, type: 'CLIENT_ARRIVED', message: `${nombre} llegó por la orden #${o.id}`,
                    idOrder: o.id, at: o.arrivedAt.toISOString() });
            }
            if (o.status === 'PENDING') {
                lista.push({ id: o.id * 10 + 2, type: 'NEW_ORDER', message: `Nueva orden #${o.id}`,
                    idOrder: o.id, at: o.createdAt.toISOString() });
            }
            if (!pagado) {
                lista.push({ id: o.id * 10 + 3, type: 'PAYMENT_PENDING', message: `Orden #${o.id} con pago pendiente`,
                    idOrder: o.id, at: o.createdAt.toISOString() });
            }
        }

        // La fecha de un insumo agotado es la de su último movimiento.
        for (const s of agotados) {
            const ultimo = await this.prisma.inventoryMovement.findFirst({
                where: { idIngredient: s.idIngredient, idLocation },
                orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
                select: { createdAt: true },
            });
            lista.push({ id: BASE_INSUMO + s.idIngredient, type: 'LOW_STOCK', message: `${s.ingredient.name} está agotado`,
                idOrder: null, at: (ultimo?.createdAt ?? new Date()).toISOString() });
        }

        const vistas = new Set(leidas.map((l) => l.idNotification));
        return lista
            .map((n) => ({ ...n, read: vistas.has(n.id) }))
            .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
            .slice(0, MAXIMO);
    }

    async marcarLeida(id: number, usuario: PayloadJwt): Promise<Mensaje> {
        await this.prisma.notificationRead.upsert({
            where: { idUser_idNotification: { idUser: usuario.sub, idNotification: id } },
            create: { idUser: usuario.sub, idNotification: id },
            update: {},
        });
        return { mensaje: 'Notificación marcada como leída.' };
    }

    // Igual que el dashboard: el staff solo su sucursal; el admin puede pedir otra.
    private async sucursalDe(usuario: PayloadJwt, solicitada?: string): Promise<number> {
        const cuenta = await this.prisma.usuario.findUnique({ where: { id: usuario.sub } });
        if (!cuenta?.idLocation) {
            throw new ForbiddenException('Usuario sin sucursal asignada.');
        }
        const idLocation = solicitada === undefined ? cuenta.idLocation : Number(solicitada);
        if (!Number.isSafeInteger(idLocation) || idLocation <= 0) {
            throw new BadRequestException('Sucursal inválida.');
        }
        if (cuenta.rol !== Rol.admin && idLocation !== cuenta.idLocation) {
            throw new ForbiddenException('No puedes operar otra sucursal.');
        }
        if (!(await this.prisma.location.findUnique({ where: { id: idLocation } }))) {
            throw new NotFoundException('Sucursal no encontrada.');
        }
        return idLocation;
    }
}
