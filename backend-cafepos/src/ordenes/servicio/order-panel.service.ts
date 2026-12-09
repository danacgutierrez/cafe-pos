// Órdenes del panel (staff y admin): A5 · consultar historial de órdenes.
//
// Lee de la base real, escribe order_status_history en cada transición y
// deja una entrada en la bitácora (audit_log).
import {
    BadRequestException,
    ConflictException,
    ForbiddenException,
    Injectable,
    NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { inicioDiaNegocio, siguienteDiaNegocio } from '../../comun/fechas-negocio';
import { AuditoriaService } from '../../auditoria/auditoria.service';
import { OrdersService } from '../orders.service';
import { Rol, type PayloadJwt } from '../../auth/dominio/usuario';
import type {
    ClientSummary,
    Customization,
    OrderDetail,
    OrderLine,
    OrderListItem,
    OrderPayment,
    OrderPaymentState,
    OrderRejection,
    OrderStatus,
    Pagina,
    PaymentMethod,
    RejectionReason,
    StatusStep,
} from '../../panel/contrato/respuestas';
import {
    ChangeOrderStatusDto,
    ListOrdersQueryDto,
    RejectOrderDto,
} from '../../panel/contrato/operacion.dto';
import { PaymentNotApprovedError } from '../../estados/dominio/errores';
import { TRANSICIONES } from '../../estados/dominio/entidades';
import { esClienteMostrador } from '../dominio/mostrador';
import { confirmarInventario, devolverInventario } from '../infra/order-inventory';

// Mismo texto que VentaCajaService.MOTIVO_MONEDERO (no se importa para no
// crear una dependencia circular entre los dos servicios).
const MOTIVO_MONEDERO = 'Monedero aplicado en caja';

const ETIQUETAS: Record<string, string> = {
    PENDING: 'Recibido',
    IN_PROGRESS: 'En preparación',
    READY: 'Listo',
    COMPLETED: 'Entregado',
    CANCELLED: 'Cancelado',
    REJECTED: 'Rechazado',
};

const ETIQUETAS_RECHAZO: Record<RejectionReason, string> = {
    NO_STOCK: 'Sin insumos',
    PRODUCT_UNAVAILABLE: 'Producto no disponible',
    OUT_OF_HOURS: 'Fuera de horario',
    PAYMENT_PROBLEM: 'Problema con el pago',
    OTHER: 'Otro',
};

interface Opcion {
    id: number;
    name: string;
}

@Injectable()
export class OrderPanelService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly orders: OrdersService,
        private readonly auditoria: AuditoriaService,
    ) {}

    async list(q: ListOrdersQueryDto, usuario: PayloadJwt): Promise<Pagina<OrderListItem>> {
        const idLocation = await this.sucursalDe(usuario, q.idLocation);
        const page = this.numero(q.page, 1);
        const pageSize = Math.min(this.numero(q.pageSize, 20), 100);

        const texto = q.q?.trim().replace(/^#/, '');
        const where: any = {
            idLocation,
            ...(q.status ? { status: q.status } : {}),
            ...(q.origin ? { origin: q.origin } : {}),
            ...(q.deliveryMode ? { deliveryMode: q.deliveryMode } : {}),
            ...(q.date
                ? {
                      createdAt: {
                          gte: inicioDiaNegocio(q.date),
                          lt: siguienteDiaNegocio(q.date),
                      },
                  }
                : {}),
        };

        if (texto) {
            where.OR = [
                ...(Number.isSafeInteger(Number(texto)) ? [{ id: Number(texto) }] : []),
                { client: { firstName: { contains: texto } } },
                { client: { lastName: { contains: texto } } },
            ];
        }

        const [total, filas] = await Promise.all([
            this.prisma.order.count({ where }),
            this.prisma.order.findMany({
                where,
                include: this.inclusiones(),
                orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
                skip: (page - 1) * pageSize,
                take: pageSize,
            }),
        ]);

        return {
            items: filas.map((fila) => this.aListado(fila)),
            total,
            page,
            pageSize,
        };
    }

    async detail(id: number, usuario: PayloadJwt): Promise<OrderDetail> {
        const pedido = await this.cargar(id, usuario);
        return this.aDetalle(pedido, await this.opciones());
    }

    // PATCH /orders/:id/status (RN-12/RN-14/RN-15/RN-19).
    async changeStatus(
        id: number,
        dto: ChangeOrderStatusDto,
        usuario: PayloadJwt,
    ): Promise<OrderDetail> {
        const pedido = await this.cargar(id, usuario);
        const actual = pedido.status as string;

        if (actual === dto.status) {
            return this.aDetalle(pedido, await this.opciones());
        }

        const permitidas = (TRANSICIONES as Record<string, string[]>)[actual] ?? [];
        if (!permitidas.includes(dto.status)) {
            throw new ConflictException(
                `No se puede pasar de ${ETIQUETAS[actual] ?? actual} a ${ETIQUETAS[dto.status] ?? dto.status}.`,
            );
        }

        // RN-19/RN-24: con tarjeta no se prepara hasta cubrir el total.
        if (dto.status === 'IN_PROGRESS') {
            await this.verificarPagoConTarjeta(id, Number(pedido.total));
        }

        // Entregar sin cobrar: 409 (contrato del panel).
        if (dto.status === 'COMPLETED') {
            await this.verificarPagoCompleto(id, Number(pedido.total));
        }

        const detalle = dto.status === 'COMPLETED'
            ? await this.orders.complete(id)
            : dto.status === 'CANCELLED'
                ? await this.orders.cancel(id)
                : await this.prisma.$transaction(async (tx) => {
                    const vigente = await confirmarInventario(tx, id, usuario.correo);
                    if (vigente.status !== actual) {
                        throw new ConflictException('La orden cambió de estado; actualiza e intenta nuevamente.');
                    }
                    return tx.order.update({
                      where: { id },
                      data: { status: dto.status },
                    });
                  }, { isolationLevel: 'ReadCommitted' });

        if (!detalle) {
            throw new NotFoundException('Orden no encontrada.');
        }

        await this.registrarHistorial(id, dto.status, usuario, null);
        await this.auditoria.registrarPorUsuario(
            usuario,
            'ORDERS',
            'Cambió estado',
            `#${id}`,
            `${ETIQUETAS[actual] ?? actual} → ${ETIQUETAS[dto.status] ?? dto.status}`,
            pedido.idLocation,
        );

        return this.detail(id, usuario);
    }

    // POST /orders/:id/reject (RN-15). Solo una orden recibida sin preparar.
    async reject(
        id: number,
        dto: RejectOrderDto,
        usuario: PayloadJwt,
    ): Promise<OrderDetail> {
        const pedido = await this.cargar(id, usuario);

        if (pedido.status !== 'PENDING') {
            throw new ConflictException(
                'Solo se puede rechazar una orden recibida que no se ha empezado a preparar.',
            );
        }

        const by = usuario.correo;

        await this.prisma.$transaction(async (tx) => {
            const vigente = await tx.order.update({
                where: { id }, data: { id: { increment: 0 } },
            });
            if (vigente.status !== 'PENDING') {
                throw new ConflictException('Solo se puede rechazar una orden recibida.');
            }
            await devolverInventario(tx, id);
            await tx.order.update({
                where: { id },
                data: {
                    status: 'REJECTED',
                    rejectionReason: dto.reason,
                    rejectionMessage: dto.message,
                    rejectionAt: new Date(),
                    rejectedBy: by,
                },
            });

            await tx.orderStatusHistory.create({
                data: {
                    idOrder: id,
                    status: 'REJECTED',
                    by,
                    note: `${ETIQUETAS_RECHAZO[dto.reason]}: ${dto.message}`,
                },
            });

            // RN-15: si ya estaba pagada, el cobro se reembolsa.
            await tx.payment.updateMany({
                where: { idOrder: id, status: 'APPROVED' },
                data: { status: 'REFUNDED' },
            });

            // RN-42: los puntos o el monedero usados en la orden se regresan
            // con un movimiento inverso (nunca se borra el original).
            const movimientos = await tx.loyaltyTransaction.findMany({ where: { idOrder: id } });
            const yaRevertida = movimientos.some((m) => m.transactionType === 'REVERSE');
            const relevantes = movimientos.filter(
                (m) => m.transactionType === 'EARN' || m.transactionType === 'REDEEM',
            );
            const neto = relevantes.reduce((suma, m) => suma + Number(m.pointsEarned), 0);
            if (!yaRevertida && relevantes.length > 0 && neto !== 0) {
                const cliente = await tx.client.update({
                    where: { id: pedido.idClient },
                    data: { loyaltyBalance: { decrement: neto } },
                });
                await tx.loyaltyTransaction.create({
                    data: {
                        idClient: pedido.idClient,
                        idLoyaltyProgram: relevantes[0].idLoyaltyProgram,
                        idOrder: id,
                        transactionType: 'REVERSE',
                        pointsEarned: -neto,
                        balanceAfter: cliente.loyaltyBalance,
                        reason: `Orden #${id} rechazada (RN-42)`,
                        responsible: by,
                    },
                });
            }
        }, { isolationLevel: 'ReadCommitted' });

        await this.auditoria.registrarPorUsuario(
            usuario,
            'ORDERS',
            'Rechazó orden',
            `#${id}`,
            `Motivo: ${ETIQUETAS_RECHAZO[dto.reason]}`,
            pedido.idLocation,
        );

        return this.detail(id, usuario);
    }

    // POST /orders/:id/arrived (HU 16 del cliente).
    async arrived(id: number, usuario: PayloadJwt): Promise<{ id: number; arrivedAt: string }> {
        const pedido = await this.prisma.order.findUnique({ where: { id } });

        if (!pedido) {
            throw new NotFoundException('Orden no encontrada.');
        }

        if (usuario.rol === Rol.client && usuario.idClient !== pedido.idClient) {
            throw new ForbiddenException('Solo puedes avisar de tus propios pedidos');
        }

        if (!['PENDING', 'IN_PROGRESS', 'READY'].includes(pedido.status)) {
            throw new ConflictException('El pedido ya fue entregado, cancelado o rechazado.');
        }

        if (pedido.deliveryMode !== 'PICKUP') {
            throw new ConflictException('Solo puedes avisar llegada en pedidos para recoger.');
        }

        if (pedido.arrivedAt) {
            return { id, arrivedAt: pedido.arrivedAt.toISOString() };
        }

        const arrivedAt = new Date();
        await this.prisma.order.update({
            where: { id },
            data: { arrivedAt },
        });

        return { id, arrivedAt: arrivedAt.toISOString() };
    }

    /* ---------- lectura ---------- */

    private inclusiones() {
        return {
            client: true,
            location: true,
            orderDetails: {
                include: {
                    beverage: true,
                    product: true,
                },
            },
            statusHistory: { orderBy: [{ at: 'asc' as const }, { id: 'asc' as const }] },
            payments: { orderBy: [{ createdAt: 'desc' as const }, { id: 'desc' as const }] },
            loyaltyTransactions: true,
        };
    }

    private async cargar(id: number, usuario: PayloadJwt) {
        const pedido = await this.prisma.order.findUnique({
            where: { id },
            include: this.inclusiones(),
        });

        if (!pedido) {
            throw new NotFoundException('Orden no encontrada.');
        }

        await this.verificarSucursal(usuario, pedido.idLocation);
        return pedido;
    }

    private async opciones(): Promise<Map<number, string>> {
        const filas: Opcion[] = await this.prisma.menuOption.findMany({
            select: { id: true, name: true },
        });
        return new Map(filas.map((fila) => [fila.id, fila.name]));
    }

    private aListado(pedido: any): OrderListItem {
        const lineas = pedido.orderDetails as any[];
        const itemsSummary = lineas
            .map((linea) => `${linea.quantity} × ${this.nombreLinea(linea)}`)
            .join(', ');
        const itemsCount = lineas.reduce((suma, linea) => suma + linea.quantity, 0);
        const pago = this.estadoPago(pedido, Number(pedido.total));

        return {
            id: pedido.id,
            origin: pedido.origin,
            deliveryMode: pedido.deliveryMode,
            status: pedido.status as OrderStatus,
            statusLabel: ETIQUETAS[pedido.status] ?? pedido.status,
            idLocation: pedido.idLocation,
            idClient: pedido.idClient,
            clientName: pedido.client && !esClienteMostrador(pedido.client)
                ? `${pedido.client.firstName} ${pedido.client.lastName}`.trim()
                : null,
            itemsSummary,
            itemsCount,
            total: Number(pedido.total),
            paymentState: pago.state,
            paymentMethod: pago.method,
            createdAt: pedido.createdAt.toISOString(),
            minutesAgo: Math.max(0, Math.floor((Date.now() - pedido.createdAt.getTime()) / 60000)),
            note: pedido.notes ? pedido.notes : null,
            arrivedAt: pedido.arrivedAt ? pedido.arrivedAt.toISOString() : null,
            vehicle: null,
        };
    }

    private async aDetalle(pedido: any, opciones: Map<number, string>): Promise<OrderDetail> {
        const base = this.aListado(pedido);
        const lineas = (pedido.orderDetails as any[]).map((linea) => this.aLinea(linea, opciones));
        const pago = this.aPago(pedido, Number(pedido.total));
        const cliente = await this.aCliente(pedido.client);
        const historial = (pedido.statusHistory as any[]).length > 0
            ? (pedido.statusHistory as any[]).map((paso) => this.aPaso(paso))
            : [{
                  status: pedido.status as OrderStatus,
                  label: ETIQUETAS[pedido.status] ?? pedido.status,
                  at: pedido.createdAt.toISOString(),
                  by: pedido.createdBy ?? 'Sistema',
              }];

        const rechazo: OrderRejection | null = pedido.rejectionReason
            ? {
                  reason: pedido.rejectionReason as RejectionReason,
                  reasonLabel: ETIQUETAS_RECHAZO[pedido.rejectionReason as RejectionReason]
                      ?? pedido.rejectionReason,
                  message: pedido.rejectionMessage ?? '',
                  at: (pedido.rejectionAt ?? pedido.createdAt).toISOString(),
                  by: pedido.rejectedBy ?? 'Sistema',
              }
            : null;

        return {
            ...base,
            label: base.statusLabel,
            lines: lineas,
            client: cliente,
            history: historial,
            payment: pago,
            rejection: rechazo,
            deliveryNotes: pedido.deliveryNotes ? pedido.deliveryNotes : null,
            scheduleTime: pedido.scheduleTime ? pedido.scheduleTime.toISOString() : null,
            createdBy: pedido.createdBy ?? null,
        };
    }

    private aLinea(linea: any, opciones: Map<number, string>): OrderLine {
        const customization = this.customization(linea.customization);
        const idBeverage = linea.idBeverage ?? linea.idProduct ?? 0;

        return {
            idBeverage,
            name: this.nombreLinea(linea),
            quantity: linea.quantity,
            unitPrice: Number(linea.price),
            lineTotal: Math.round(Number(linea.price) * linea.quantity * 100) / 100,
            customization,
            customizationLabel: this.etiqueta(customization, opciones),
            note: customization.note ?? null,
        };
    }

    private nombreLinea(linea: any): string {
        return linea.beverage?.name ?? linea.product?.name ?? `Producto ${linea.idProduct ?? ''}`.trim();
    }

    private customization(texto: string | null): Customization {
        if (!texto) return {};
        try {
            return JSON.parse(texto) as Customization;
        } catch {
            return {};
        }
    }

    private etiqueta(c: Customization, opciones: Map<number, string>): string {
        const partes: string[] = [];
        for (const id of [c.sizeId, c.milkId, c.sweetenerId, ...(c.extraIds ?? [])]) {
            if (id !== undefined && opciones.has(id)) {
                partes.push(opciones.get(id)!);
            }
        }
        if (c.sweetness !== undefined) {
            partes.push(`${c.sweetness}% dulzor`);
        }
        return partes.join(' · ');
    }

    private estadoPago(pedido: any, total: number): { state: OrderPaymentState; method: PaymentMethod | null } {
        const pagos = (pedido.payments ?? []) as any[];
        if (pagos.length === 0) {
            return { state: 'PENDING', method: null };
        }

        if (pagos.some((pago) => pago.status === 'REFUNDED')) {
            return { state: 'REFUNDED', method: (pagos[0]?.method as PaymentMethod) ?? null };
        }

        const aprobado = pagos
            .filter((pago) => pago.status === 'APPROVED')
            .reduce((suma, pago) => suma + Number(pago.amount), 0);

        const pagado = pagos.find((pago) => pago.status === 'APPROVED') ?? pagos[0];
        return {
            state: aprobado >= total ? 'PAID' : 'PENDING',
            method: (pagado?.method as PaymentMethod) ?? null,
        };
    }

    private aPago(pedido: any, total: number): OrderPayment | null {
        const pagos = (pedido.payments ?? []) as any[];
        if (pagos.length === 0) return null;

        const { state, method } = this.estadoPago(pedido, total);
        const principal = pagos.find((pago) => pago.status === 'APPROVED') ?? pagos[0];

        // Monedero usado en caja: el total ya viene descontado.
        const walletApplied = Math.round(
            ((pedido.loyaltyTransactions ?? []) as any[])
                .filter((m) => m.transactionType === 'REDEEM' && m.reason === MOTIVO_MONEDERO)
                .reduce((suma, m) => suma - Number(m.pointsEarned), 0) * 100,
        ) / 100;

        return {
            method: method ?? 'CASH',
            state,
            cardLast4: null,
            providerPaymentId: principal?.providerPaymentId ?? null,
            subtotal: Math.round((total + walletApplied) * 100) / 100,
            walletApplied,
            total,
        };
    }

    private async aCliente(cliente: any): Promise<ClientSummary | null> {
        if (!cliente || esClienteMostrador(cliente)) return null;

        const ordersCount = await this.prisma.order.count({
            where: { idClient: cliente.id },
        });

        return {
            id: cliente.id,
            name: `${cliente.firstName} ${cliente.lastName}`.trim(),
            phone: cliente.phoneNumber,
            email: null,
            ordersCount,
            walletBalance: Number(cliente.loyaltyBalance ?? 0),
            verified: true,
        };
    }

    private aPaso(paso: any): StatusStep {
        return {
            status: paso.status as OrderStatus,
            label: ETIQUETAS[paso.status] ?? paso.status,
            at: paso.at.toISOString(),
            by: paso.by ?? null,
        };
    }

    /* ---------- reglas ---------- */

    private async verificarPagoConTarjeta(idOrder: number, total: number): Promise<void> {
        const conTarjeta = await this.prisma.payment.findFirst({
            where: { idOrder, method: 'CARD' },
            select: { id: true },
        });

        if (!conTarjeta) return;

        const aprobado = await this.prisma.payment.aggregate({
            where: { idOrder, status: 'APPROVED' },
            _sum: { amount: true },
        });

        if (Number(aprobado._sum.amount ?? 0) < total) {
            throw new PaymentNotApprovedError();
        }
    }

    // RN-19: no se entrega un pedido sin cobrar.
    private async verificarPagoCompleto(idOrder: number, total: number): Promise<void> {
        const aprobado = await this.prisma.payment.aggregate({
            where: { idOrder, status: 'APPROVED' },
            _sum: { amount: true },
        });

        if (Number(aprobado._sum.amount ?? 0) < total) {
            throw new ConflictException('El pedido no está pagado; no se puede entregar.');
        }
    }

    private async registrarHistorial(
        idOrder: number,
        status: string,
        usuario: PayloadJwt,
        note: string | null,
    ): Promise<void> {
        await this.prisma.orderStatusHistory.create({
            data: { idOrder, status, by: usuario.correo, note },
        });
    }

    // Público: también lo usa VentaCajaService.
    async sucursalDe(usuario: PayloadJwt, solicitada?: string): Promise<number> {
        if (solicitada !== undefined &&
            (!Number.isInteger(Number(solicitada)) || Number(solicitada) <= 0)) {
            throw new BadRequestException('Sucursal invalida.');
        }

        const cuenta = await this.prisma.usuario.findUnique({
            where: { id: usuario.sub },
        });

        if (!cuenta || !cuenta.idLocation) {
            throw new ForbiddenException('Usuario sin sucursal asignada.');
        }

        if (cuenta.rol !== Rol.admin &&
            solicitada !== undefined &&
            Number(solicitada) !== cuenta.idLocation) {
            throw new ForbiddenException('No puedes operar otra sucursal.');
        }

        const idLocation = cuenta.rol === Rol.admin && solicitada !== undefined
            ? Number(solicitada)
            : cuenta.idLocation;

        const location = await this.prisma.location.findUnique({ where: { id: idLocation } });
        if (!location) {
            throw new NotFoundException('Sucursal no encontrada.');
        }

        return idLocation;
    }

    private async verificarSucursal(usuario: PayloadJwt, idLocation: number): Promise<void> {
        if (usuario.rol === Rol.admin) return;

        const cuenta = await this.prisma.usuario.findUnique({
            where: { id: usuario.sub },
        });

        if (!cuenta || cuenta.idLocation !== idLocation) {
            throw new ForbiddenException('La orden pertenece a otra sucursal.');
        }
    }

    private numero(valor: string | undefined, porDefecto: number): number {
        const numero = valor === undefined ? porDefecto : Number(valor);
        return Number.isSafeInteger(numero) && numero > 0 ? numero : porDefecto;
    }

}
