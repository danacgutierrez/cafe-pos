// Pruebas de la venta en caja (HU 06–09 y 27): cálculo del resumen,
// reglas que responden 409 y lo que se guarda al registrar la venta.
// Prisma, el menú y el servicio de órdenes se sustituyen por dobles.
import { ConflictException, NotFoundException } from '@nestjs/common';
import { Rol, type PayloadJwt } from '../../auth/dominio/usuario';
import { VentaCajaService, MOTIVO_MONEDERO } from './venta-caja.service';

jest.mock('../../prisma/prisma.service', () => ({
    PrismaService: class PrismaService {},
}));

const staff = (): PayloadJwt => ({ sub: 1, correo: 'barista@itson.mx', rol: Rol.staff, idClient: null });

// Una línea de receta como la regresa prisma.recipeItem.findMany con include.
function lineaReceta(overrides: any = {}) {
    return {
        id: 1,
        idIngredient: 10,
        baseQuantity: 4,
        idSize: null,
        ingredient: { id: 10, name: 'Matcha ceremonial', unit: 'g', isActive: true, stocks: [{ stock: 350 }] },
        ...overrides,
    };
}

function crear() {
    const tx: any = {
        order: { create: jest.fn().mockResolvedValue({ id: 77 }) },
        orderStatusHistory: { createMany: jest.fn().mockResolvedValue({ count: 2 }) },
        payment: { create: jest.fn().mockResolvedValue({}) },
        ingredientStock: {
            updateMany: jest.fn().mockResolvedValue({ count: 1 }),
            findUniqueOrThrow: jest.fn().mockResolvedValue({ stock: 342 }),
        },
        ingredient: { update: jest.fn().mockResolvedValue({}) },
        inventoryMovement: { create: jest.fn().mockResolvedValue({}) },
        client: { update: jest.fn().mockResolvedValue({ loyaltyBalance: 0 }) },
        loyaltyTransaction: { create: jest.fn().mockResolvedValue({}) },
    };
    const prisma: any = {
        menuOption: { findMany: jest.fn().mockResolvedValue([{ id: 2, name: 'Mediano' }]) },
        beverage: { findUnique: jest.fn().mockResolvedValue({ name: 'Matcha Latte' }) },
        recipeItem: { findMany: jest.fn().mockResolvedValue([lineaReceta()]) },
        client: {
            findUnique: jest.fn().mockResolvedValue(null),
            upsert: jest.fn().mockResolvedValue({ id: 999 }),
        },
        loyaltyProgram: { findFirst: jest.fn().mockResolvedValue({ id: 1 }) },
        usuario: { findUnique: jest.fn().mockResolvedValue({ id: 1, name: 'Ana Torres' }) },
        $transaction: jest.fn(async (cb: any) => cb(tx)),
    };
    const menu = { quote: jest.fn().mockResolvedValue({ total: 85, warnings: [] }) };
    const panel = {
        sucursalDe: jest.fn().mockResolvedValue(1),
        detail: jest.fn().mockResolvedValue({ id: 77, status: 'IN_PROGRESS' }),
    };
    const auditoria = { registrarPorUsuario: jest.fn().mockResolvedValue(undefined) };
    const service = new VentaCajaService(prisma, menu as any, panel as any, auditoria as any);
    return { service, prisma, tx, menu, panel, auditoria };
}

describe('VentaCajaService · resumen (POST /orders/preview)', () => {
    it('calcula líneas con el precio del menú y el subtotal', async () => {
        const { service, menu } = crear();

        const r = await service.preview(
            { items: [{ idBeverage: 1, quantity: 2, customization: { sizeId: 2, note: 'poco hielo' } }] } as any,
            staff(),
        );

        expect(menu.quote).toHaveBeenCalledWith({ idBeverage: 1, customization: { sizeId: 2, note: 'poco hielo' } });
        expect(r.lines[0]).toMatchObject({
            idBeverage: 1, name: 'Matcha Latte', quantity: 2, unitPrice: 85, lineTotal: 170,
            customizationLabel: 'Mediano', note: 'poco hielo',
        });
        expect(r).toMatchObject({ subtotal: 170, walletApplied: 0, total: 170 });
        expect(r.warnings).toEqual([]);
    });

    it('avisa si no se eligió tamaño', async () => {
        const { service } = crear();
        const r = await service.preview({ items: [{ idBeverage: 1, quantity: 1 }] } as any, staff());
        expect(r.warnings[0]).toContain('no se eligió tamaño');
    });

    it('sin receta responde 409 (RN-03)', async () => {
        const { service, prisma } = crear();
        prisma.recipeItem.findMany.mockResolvedValue([]);
        await expect(service.preview({ items: [{ idBeverage: 1, quantity: 1 }] } as any, staff()))
            .rejects.toBeInstanceOf(ConflictException);
    });

    it('si no alcanza la existencia de la sucursal responde 409', async () => {
        const { service, prisma } = crear();
        prisma.recipeItem.findMany.mockResolvedValue([
            lineaReceta({ ingredient: { id: 10, name: 'Matcha ceremonial', unit: 'g', isActive: true, stocks: [{ stock: 3 }] } }),
        ]);
        await expect(service.preview({ items: [{ idBeverage: 1, quantity: 1 }] } as any, staff()))
            .rejects.toThrow('No alcanza Matcha ceremonial');
    });

    it('un cliente que no existe responde 404', async () => {
        const { service } = crear();
        await expect(service.preview({ items: [{ idBeverage: 1, quantity: 1 }], idClient: 5 } as any, staff()))
            .rejects.toBeInstanceOf(NotFoundException);
    });

    it('aplica el monedero hasta cubrir el subtotal', async () => {
        const { service, prisma } = crear();
        prisma.client.findUnique.mockResolvedValue({ id: 5, phoneNumber: '644', loyaltyBalance: 20 });

        const r = await service.preview(
            { items: [{ idBeverage: 1, quantity: 1, customization: { sizeId: 2 } }], idClient: 5, useWallet: true } as any,
            staff(),
        );

        expect(r).toMatchObject({ subtotal: 85, walletAvailable: 20, walletApplied: 20, total: 65 });
    });
});

describe('VentaCajaService · registrar venta (POST /orders/in-store)', () => {
    it('guarda la orden IN_STORE en preparación, pagada y descuenta inventario', async () => {
        const { service, tx, panel, auditoria } = crear();

        const venta = await service.crear(
            { items: [{ idBeverage: 1, quantity: 2, customization: { sizeId: 2 } }], paymentMethod: 'CASH', cashReceived: 200 } as any,
            staff(),
        );

        expect(tx.order.create).toHaveBeenCalledWith({
            data: expect.objectContaining({
                idClient: 999, // cliente de mostrador
                idLocation: 1,
                origin: 'IN_STORE',
                status: 'IN_PROGRESS',
                total: 170,
                createdBy: 'Ana Torres',
            }),
        });
        expect(tx.payment.create).toHaveBeenCalledWith({
            data: expect.objectContaining({ idOrder: 77, method: 'CASH', amount: 170, status: 'APPROVED' }),
        });
        // 4 g por bebida × 2 bebidas.
        expect(tx.ingredientStock.updateMany).toHaveBeenCalledWith({
            where: { idIngredient: 10, idLocation: 1, stock: { gte: 8 } },
            data: { stock: { decrement: 8 } },
        });
        expect(tx.inventoryMovement.create).toHaveBeenCalledWith({
            data: expect.objectContaining({ movementType: 'SALE', quantity: -8, balanceAfter: 342, note: 'Orden #77' }),
        });
        expect(auditoria.registrarPorUsuario).toHaveBeenCalled();
        expect(panel.detail).toHaveBeenCalledWith(77, staff());
        expect(venta.change).toBe(30);
    });

    it('convierte la receta a kg o L cuando la existencia se guarda así', async () => {
        const { service, prisma, tx } = crear();
        prisma.recipeItem.findMany.mockResolvedValue([
            lineaReceta({ baseQuantity: 180, ingredient: { id: 11, name: 'Leche', unit: 'L', isActive: true, stocks: [{ stock: 18 }] }, idIngredient: 11 }),
        ]);

        await service.crear({ items: [{ idBeverage: 1, quantity: 1 }], paymentMethod: 'CARD' } as any, staff());

        expect(tx.ingredientStock.updateMany).toHaveBeenCalledWith({
            where: { idIngredient: 11, idLocation: 1, stock: { gte: 0.18 } },
            data: { stock: { decrement: 0.18 } },
        });
        expect(tx.payment.create).toHaveBeenCalledWith({
            data: expect.objectContaining({ method: 'CARD', providerPaymentId: expect.stringMatching(/^DEMO-77-/) }),
        });
    });

    it('efectivo menor al total responde 409 y no guarda nada', async () => {
        const { service, prisma } = crear();
        await expect(
            service.crear({ items: [{ idBeverage: 1, quantity: 1 }], paymentMethod: 'CASH', cashReceived: 10 } as any, staff()),
        ).rejects.toThrow('El efectivo recibido no cubre el total.');
        expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('si otra caja gastó la existencia a medio camino, la transacción falla con 409', async () => {
        const { service, tx } = crear();
        tx.ingredientStock.updateMany.mockResolvedValue({ count: 0 });
        await expect(
            service.crear({ items: [{ idBeverage: 1, quantity: 1 }], paymentMethod: 'CASH' } as any, staff()),
        ).rejects.toBeInstanceOf(ConflictException);
    });

    it('con monedero descuenta el saldo y deja un movimiento REDEEM', async () => {
        const { service, prisma, tx } = crear();
        prisma.client.findUnique.mockResolvedValue({ id: 5, phoneNumber: '644', loyaltyBalance: 20 });

        await service.crear(
            { items: [{ idBeverage: 1, quantity: 1 }], idClient: 5, useWallet: true, paymentMethod: 'CASH' } as any,
            staff(),
        );

        expect(tx.order.create).toHaveBeenCalledWith({ data: expect.objectContaining({ idClient: 5, total: 65 }) });
        expect(tx.client.update).toHaveBeenCalledWith({ where: { id: 5 }, data: { loyaltyBalance: { decrement: 20 } } });
        expect(tx.loyaltyTransaction.create).toHaveBeenCalledWith({
            data: expect.objectContaining({ idOrder: 77, transactionType: 'REDEEM', pointsEarned: -20, reason: MOTIVO_MONEDERO }),
        });
    });
});
