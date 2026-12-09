// Pruebas de la historia A5 · Consultar historial de órdenes (staff y admin).
//
// Cubre listado con filtros/paginación, detalle, transiciones de estado,
// validación de pago, rechazo con reembolso y aviso de llegada. El acceso a
// datos se simula con un doble de PrismaService.
import { ConflictException, ForbiddenException } from '@nestjs/common';
import { Rol, type PayloadJwt } from '../../auth/dominio/usuario';
import { PaymentNotApprovedError } from '../../estados/dominio/errores';
import { OrderPanelService } from './order-panel.service';

// Se aísla Prisma: el cliente generado no lo resuelve ts-jest y la suite
// inyecta su propio doble. Solo se necesita la clase como token de DI.
jest.mock('../../prisma/prisma.service', () => ({
    PrismaService: class PrismaService {},
}));

/* ---------- datos de prueba ---------- */

const staff = (): PayloadJwt => ({
    sub: 1,
    correo: 'staff@itson.mx',
    rol: Rol.staff,
    idClient: null,
});

const admin = (): PayloadJwt => ({
    sub: 9,
    correo: 'duena@itson.mx',
    rol: Rol.admin,
    idClient: null,
});

const cliente = (idClient: number): PayloadJwt => ({
    sub: idClient + 100,
    correo: 'cliente@itson.mx',
    rol: Rol.client,
    idClient,
});

function pedido(overrides: any = {}) {
    return {
        id: 1,
        scheduleTime: new Date('2026-12-03T10:00:00Z'),
        notes: null,
        total: 100,
        deliveryNotes: null,
        deliveryMode: 'PICKUP',
        fulfillmentType: 'IMMEDIATE',
        status: 'PENDING',
        idLocation: 1,
        origin: 'APP_PICKUP',
        arrivedAt: null,
        createdBy: 'staff@itson.mx',
        rejectionReason: null,
        rejectionMessage: null,
        rejectionAt: null,
        rejectedBy: null,
        deliveryFee: 0,
        createdAt: new Date('2026-12-03T10:00:00Z'),
        idClient: 5,
        client: {
            id: 5,
            firstName: 'Ana',
            lastName: 'Lopez',
            phoneNumber: '6441234567',
            loyaltyBalance: 20,
        },
        location: { id: 1, name: 'Centro' },
        orderDetails: [
            {
                id: 1,
                quantity: 2,
                price: 50,
                idProduct: null,
                idBeverage: 1,
                customization: JSON.stringify({ sizeId: 10, sweetness: 50 }),
                beverage: { id: 1, name: 'Matcha Latte' },
                product: null,
            },
        ],
        statusHistory: [],
        payments: [],
        ...overrides,
    };
}

function crearPrisma() {
    const prisma: any = {
        usuario: {
            findUnique: jest.fn().mockResolvedValue({ id: 1, idLocation: 1, rol: Rol.staff }),
        },
        location: { findUnique: jest.fn().mockResolvedValue({ id: 1, name: 'Centro' }) },
        order: {
            count: jest.fn().mockResolvedValue(0),
            findMany: jest.fn().mockResolvedValue([]),
            findUnique: jest.fn(),
            update: jest.fn().mockResolvedValue(pedido()),
        },
        menuOption: { findMany: jest.fn().mockResolvedValue([]) },
        inventoryMovement: {
            findFirst: jest.fn().mockResolvedValue({ id: 1 }),
            findMany: jest.fn().mockResolvedValue([]),
        },
        payment: {
            findFirst: jest.fn().mockResolvedValue(null),
            aggregate: jest.fn().mockResolvedValue({ _sum: { amount: 0 } }),
            updateMany: jest.fn().mockResolvedValue({ count: 0 }),
        },
        orderStatusHistory: { create: jest.fn().mockResolvedValue({}) },
        loyaltyTransaction: {
            findMany: jest.fn().mockResolvedValue([]),
            create: jest.fn().mockResolvedValue({}),
        },
        client: { update: jest.fn().mockResolvedValue({ loyaltyBalance: 0 }) },
    };
    prisma.$transaction = jest.fn(async (cb: any) => cb(prisma));
    return prisma;
}

function crearServicio(prisma: any = crearPrisma()) {
    const orders = { complete: jest.fn(), cancel: jest.fn() };
    const auditoria = { registrarPorUsuario: jest.fn().mockResolvedValue(undefined) };
    const service = new OrderPanelService(prisma, orders as any, auditoria as any);
    return { service, prisma, orders, auditoria };
}

/* ---------- listado ---------- */

describe('OrderPanelService · A5 listado', () => {
    it('filtra por estado, origen, modalidad, fecha, texto y pagina en la sucursal del staff', async () => {
        const { service, prisma } = crearServicio();
        prisma.order.count.mockResolvedValue(1);
        prisma.order.findMany.mockResolvedValue([pedido()]);

        const pagina = await service.list(
            {
                status: 'READY',
                origin: 'APP_PICKUP',
                deliveryMode: 'PICKUP',
                date: '2026-12-03',
                q: '#1',
                page: '2',
                pageSize: '10',
            } as any,
            staff(),
        );

        expect(pagina).toMatchObject({ total: 1, page: 2, pageSize: 10 });
        expect(pagina.items).toHaveLength(1);
        expect(pagina.items[0]).toMatchObject({
            id: 1,
            status: 'PENDING',
            statusLabel: 'Recibido',
            itemsSummary: '2 × Matcha Latte',
            itemsCount: 2,
            total: 100,
            clientName: 'Ana Lopez',
        });

        const consulta = prisma.order.findMany.mock.calls[0][0];
        expect(consulta.where).toMatchObject({
            idLocation: 1,
            status: 'READY',
            origin: 'APP_PICKUP',
            deliveryMode: 'PICKUP',
        });
        expect(consulta.where.createdAt.gte).toBeInstanceOf(Date);
        expect(consulta.where.createdAt.lt).toBeInstanceOf(Date);
        expect(consulta.where.OR).toEqual(
            expect.arrayContaining([
                { id: 1 },
                { client: { firstName: { contains: '1' } } },
            ]),
        );
        expect(consulta).toMatchObject({ skip: 10, take: 10 });
    });

    it('el staff no puede consultar otra sucursal', async () => {
        const { service } = crearServicio();

        await expect(service.list({ idLocation: '2' } as any, staff())).rejects.toBeInstanceOf(
            ForbiddenException,
        );
    });

    it('el admin puede consultar otra sucursal', async () => {
        const { service, prisma } = crearServicio();
        prisma.usuario.findUnique.mockResolvedValue({ id: 9, idLocation: 1, rol: Rol.admin });
        prisma.order.findMany.mockResolvedValue([]);

        await service.list({ idLocation: '2' } as any, admin());

        expect(prisma.order.findMany.mock.calls[0][0].where.idLocation).toBe(2);
    });
});

/* ---------- detalle ---------- */

describe('OrderPanelService · A5 detalle', () => {
    it('devuelve líneas, cliente, historial, pago y rechazo', async () => {
        const { service, prisma } = crearServicio();
        prisma.order.findUnique.mockResolvedValue(
            pedido({
                statusHistory: [
                    {
                        status: 'PENDING',
                        at: new Date('2026-12-03T10:00:00Z'),
                        by: 'staff@itson.mx',
                        note: null,
                    },
                ],
            }),
        );
        prisma.menuOption.findMany.mockResolvedValue([{ id: 10, name: 'Chico' }]);

        const detalle = await service.detail(1, staff());

        expect(detalle).toMatchObject({ id: 1, label: 'Recibido', status: 'PENDING' });
        expect(detalle.lines).toHaveLength(1);
        expect(detalle.lines[0]).toMatchObject({
            name: 'Matcha Latte',
            quantity: 2,
            unitPrice: 50,
            lineTotal: 100,
            customizationLabel: 'Chico · 50% dulzor',
        });
        expect(detalle.client).toMatchObject({ id: 5, name: 'Ana Lopez', walletBalance: 20 });
        expect(detalle.history[0]).toMatchObject({
            status: 'PENDING',
            label: 'Recibido',
            by: 'staff@itson.mx',
        });
        expect(detalle.payment).toBeNull();
        expect(detalle.rejection).toBeNull();
    });

    it('el staff no puede ver el detalle de otra sucursal', async () => {
        const { service, prisma } = crearServicio();
        prisma.order.findUnique.mockResolvedValue(pedido({ idLocation: 2 }));

        await expect(service.detail(1, staff())).rejects.toBeInstanceOf(ForbiddenException);
    });
});

/* ---------- cambio de estado ---------- */

describe('OrderPanelService · A5 cambio de estado', () => {
    it('no acepta una orden sin insumos ni registra avance o auditoría (RN-27)', async () => {
        const { service, prisma, auditoria } = crearServicio();
        prisma.order.findUnique.mockResolvedValue(pedido());
        prisma.inventoryMovement.findFirst.mockResolvedValue(null);
        prisma.recipeItem = { findMany: jest.fn().mockResolvedValue([
            {
                idIngredient: 1, idSize: null, baseQuantity: 8,
                ingredient: { name: 'Matcha', unit: 'g', isActive: true },
            },
        ]) };
        prisma.ingredientStock = { updateMany: jest.fn().mockResolvedValue({ count: 0 }) };

        await expect(
            service.changeStatus(1, { status: 'IN_PROGRESS' } as any, staff()),
        ).rejects.toThrow('No alcanza Matcha');

        expect(prisma.order.update).not.toHaveBeenCalledWith({
            where: { id: 1 }, data: { status: 'IN_PROGRESS' },
        });
        expect(prisma.orderStatusHistory.create).not.toHaveBeenCalled();
        expect(auditoria.registrarPorUsuario).not.toHaveBeenCalled();
    });

    it('rechaza una transición no permitida (RN-12)', async () => {
        const { service, prisma } = crearServicio();
        prisma.order.findUnique.mockResolvedValue(pedido({ status: 'PENDING' }));

        await expect(
            service.changeStatus(1, { status: 'READY' } as any, staff()),
        ).rejects.toBeInstanceOf(ConflictException);
    });

    it('pasa a preparación y registra historial + auditoría', async () => {
        const { service, prisma, auditoria } = crearServicio();
        prisma.order.findUnique
            .mockResolvedValueOnce(pedido({ status: 'PENDING' }))
            .mockResolvedValueOnce(pedido({ status: 'IN_PROGRESS' }));
        prisma.order.update
            .mockResolvedValueOnce(pedido({ status: 'PENDING' }))
            .mockResolvedValue(pedido({ status: 'IN_PROGRESS' }));

        const detalle = await service.changeStatus(1, { status: 'IN_PROGRESS' } as any, staff());

        expect(prisma.order.update).toHaveBeenCalledWith({
            where: { id: 1 },
            data: { status: 'IN_PROGRESS' },
        });
        expect(prisma.orderStatusHistory.create).toHaveBeenCalledWith({
            data: { idOrder: 1, status: 'IN_PROGRESS', by: 'staff@itson.mx', note: null },
        });
        expect(auditoria.registrarPorUsuario).toHaveBeenCalledWith(
            staff(),
            'ORDERS',
            'Cambió estado',
            '#1',
            'Recibido → En preparación',
            1,
        );
        expect(detalle.status).toBe('IN_PROGRESS');
    });

    it('no permite preparar con tarjeta si el pago no está aprobado (RN-19)', async () => {
        const { service, prisma } = crearServicio();
        prisma.order.findUnique.mockResolvedValue(pedido({ status: 'PENDING', total: 100 }));
        prisma.payment.findFirst.mockResolvedValue({ id: 1 });
        prisma.payment.aggregate.mockResolvedValue({ _sum: { amount: 0 } });

        await expect(
            service.changeStatus(1, { status: 'IN_PROGRESS' } as any, staff()),
        ).rejects.toBeInstanceOf(PaymentNotApprovedError);
    });

    it('no permite entregar un pedido sin cobrar (409)', async () => {
        const { service, prisma } = crearServicio();
        prisma.order.findUnique.mockResolvedValue(pedido({ status: 'READY', total: 100 }));
        prisma.payment.aggregate.mockResolvedValue({ _sum: { amount: 0 } });

        await expect(
            service.changeStatus(1, { status: 'COMPLETED' } as any, staff()),
        ).rejects.toThrow('El pedido no está pagado; no se puede entregar.');

        expect(prisma.order.update).not.toHaveBeenCalled();
    });

    it('completa el pedido pagado delegando en OrdersService', async () => {
        const { service, prisma, orders } = crearServicio();
        prisma.order.findUnique
            .mockResolvedValueOnce(pedido({ status: 'READY', total: 100 }))
            .mockResolvedValueOnce(pedido({ status: 'COMPLETED' }));
        prisma.payment.aggregate.mockResolvedValue({ _sum: { amount: 100 } });
        orders.complete.mockResolvedValue({ id: 1, status: 'COMPLETED' });

        const detalle = await service.changeStatus(1, { status: 'COMPLETED' } as any, staff());

        expect(orders.complete).toHaveBeenCalledWith(1);
        expect(prisma.orderStatusHistory.create).toHaveBeenCalledWith({
            data: { idOrder: 1, status: 'COMPLETED', by: 'staff@itson.mx', note: null },
        });
        expect(detalle.status).toBe('COMPLETED');
    });
});

/* ---------- rechazo ---------- */

describe('OrderPanelService · A5 rechazo', () => {
    it('solo rechaza una orden recibida sin preparar', async () => {
        const { service, prisma } = crearServicio();
        prisma.order.findUnique.mockResolvedValue(pedido({ status: 'IN_PROGRESS' }));

        await expect(
            service.reject(1, { reason: 'NO_STOCK', message: 'sin matcha' } as any, staff()),
        ).rejects.toBeInstanceOf(ConflictException);

        expect(prisma.orderStatusHistory.create).not.toHaveBeenCalled();
    });

    it('rechaza, guarda motivo, reembolsa y deja auditoría', async () => {
        const { service, prisma, auditoria } = crearServicio();
        const final = pedido({
            status: 'REJECTED',
            rejectionReason: 'NO_STOCK',
            rejectionMessage: 'sin matcha',
            rejectionAt: new Date('2026-12-03T11:00:00Z'),
            rejectedBy: 'staff@itson.mx',
            payments: [
                {
                    id: 1,
                    status: 'REFUNDED',
                    method: 'CARD',
                    amount: 100,
                    providerPaymentId: 'PAY-1',
                    createdAt: new Date('2026-12-03T10:05:00Z'),
                },
            ],
        });
        prisma.order.findUnique
            .mockResolvedValueOnce(pedido({ status: 'PENDING' }))
            .mockResolvedValueOnce(final);
        prisma.order.update.mockResolvedValueOnce(pedido()).mockResolvedValue(final);

        const detalle = await service.reject(
            1,
            { reason: 'NO_STOCK', message: 'sin matcha' } as any,
            staff(),
        );

        expect(prisma.$transaction).toHaveBeenCalledTimes(1);
        expect(prisma.order.update).toHaveBeenCalledWith({
            where: { id: 1 },
            data: expect.objectContaining({
                status: 'REJECTED',
                rejectionReason: 'NO_STOCK',
                rejectionMessage: 'sin matcha',
            }),
        });
        expect(prisma.orderStatusHistory.create).toHaveBeenCalledWith({
            data: expect.objectContaining({
                idOrder: 1,
                status: 'REJECTED',
                by: 'staff@itson.mx',
            }),
        });
        expect(prisma.payment.updateMany).toHaveBeenCalledWith({
            where: { idOrder: 1, status: 'APPROVED' },
            data: { status: 'REFUNDED' },
        });
        expect(auditoria.registrarPorUsuario).toHaveBeenCalledWith(
            staff(),
            'ORDERS',
            'Rechazó orden',
            '#1',
            'Motivo: Sin insumos',
            1,
        );
        expect(detalle.status).toBe('REJECTED');
        expect(detalle.rejection).toMatchObject({
            reason: 'NO_STOCK',
            reasonLabel: 'Sin insumos',
            message: 'sin matcha',
        });
        // Sin movimientos de lealtad no hay nada que revertir.
        expect(prisma.loyaltyTransaction.create).not.toHaveBeenCalled();
    });

    it('al rechazar regresa los puntos usados en la orden (RN-42)', async () => {
        const { service, prisma } = crearServicio();
        prisma.order.findUnique
            .mockResolvedValueOnce(pedido({ status: 'PENDING' }))
            .mockResolvedValueOnce(pedido({ status: 'REJECTED' }));
        prisma.loyaltyTransaction.findMany.mockResolvedValue([
            { transactionType: 'REDEEM', pointsEarned: -9, idLoyaltyProgram: 1 },
        ]);
        prisma.client.update.mockResolvedValue({ loyaltyBalance: 29 });

        await service.reject(1, { reason: 'OTHER', message: 'cerramos' } as any, staff());

        expect(prisma.client.update).toHaveBeenCalledWith({
            where: { id: 5 },
            data: { loyaltyBalance: { decrement: -9 } },
        });
        expect(prisma.loyaltyTransaction.create).toHaveBeenCalledWith({
            data: expect.objectContaining({
                idClient: 5,
                idOrder: 1,
                transactionType: 'REVERSE',
                pointsEarned: 9,
                balanceAfter: 29,
            }),
        });
    });

    it('no revierte dos veces los puntos de una orden', async () => {
        const { service, prisma } = crearServicio();
        prisma.order.findUnique
            .mockResolvedValueOnce(pedido({ status: 'PENDING' }))
            .mockResolvedValueOnce(pedido({ status: 'REJECTED' }));
        prisma.loyaltyTransaction.findMany.mockResolvedValue([
            { transactionType: 'REDEEM', pointsEarned: -9, idLoyaltyProgram: 1 },
            { transactionType: 'REVERSE', pointsEarned: 9, idLoyaltyProgram: 1 },
        ]);

        await service.reject(1, { reason: 'OTHER', message: 'cerramos' } as any, staff());

        expect(prisma.loyaltyTransaction.create).not.toHaveBeenCalled();
    });
});

/* ---------- llegada del cliente ---------- */

describe('OrderPanelService · A5 aviso de llegada', () => {
    it('no acepta llegada para entrega a domicilio', async () => {
        const { service, prisma } = crearServicio();
        prisma.order.findUnique.mockResolvedValue(pedido({ idClient: 5, deliveryMode: 'DELIVERY' }));
        await expect(service.arrived(1, cliente(5))).rejects.toBeInstanceOf(ConflictException);
        expect(prisma.order.update).not.toHaveBeenCalled();
    });

    it('conserva la primera llegada al reintentar', async () => {
        const { service, prisma } = crearServicio();
        const arrivedAt = new Date('2026-12-03T12:00:00Z');
        prisma.order.findUnique.mockResolvedValue(pedido({ idClient: 5, status: 'READY', arrivedAt }));
        await expect(service.arrived(1, cliente(5))).resolves.toEqual({ id: 1, arrivedAt: arrivedAt.toISOString() });
        expect(prisma.order.update).not.toHaveBeenCalled();
    });

    it('solo el dueño puede avisar que llegó', async () => {
        const { service, prisma } = crearServicio();
        prisma.order.findUnique.mockResolvedValue(pedido({ idClient: 5, status: 'READY' }));

        await expect(service.arrived(1, cliente(6))).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('no acepta el aviso de un pedido ya cerrado', async () => {
        const { service, prisma } = crearServicio();
        prisma.order.findUnique.mockResolvedValue(pedido({ idClient: 5, status: 'COMPLETED' }));

        await expect(service.arrived(1, cliente(5))).rejects.toBeInstanceOf(ConflictException);
    });

    it('guarda la hora de llegada del dueño', async () => {
        const { service, prisma } = crearServicio();
        const actual = pedido({ idClient: 5, status: 'READY', arrivedAt: null });
        prisma.order.findUnique.mockResolvedValue(actual);
        prisma.order.update.mockResolvedValue({
            ...actual,
            arrivedAt: new Date('2026-12-03T12:00:00Z'),
        });

        const resultado = await service.arrived(1, cliente(5));

        expect(prisma.order.update).toHaveBeenCalledWith({
            where: { id: 1 },
            data: { arrivedAt: expect.any(Date) },
        });
        expect(resultado.id).toBe(1);
        expect(typeof resultado.arrivedAt).toBe('string');
    });
});
