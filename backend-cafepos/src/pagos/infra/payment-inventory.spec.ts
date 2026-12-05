import { PrismaPaymentRepository } from './payment-prisma.repository';
import { PaymentMethod, PaymentStatus } from '../dominio/entidades';

jest.mock('../../prisma/prisma.service', () => ({
    PrismaService: class PrismaService {},
}));

describe('Confirmación de pago e inventario', () => {
    function contexto() {
        let stock = 10;
        let movimientos: any[] = [];
        const tx = {
            order: { update: jest.fn().mockResolvedValue({
                id: 1, idLocation: 2, status: 'PENDING',
                orderDetails: [{ idBeverage: 1, quantity: 1, customization: null }],
            }) },
            recipeItem: { findMany: jest.fn().mockResolvedValue([
                { idIngredient: 1, idSize: null, baseQuantity: 5, ingredient: { name: 'Matcha', unit: 'g', isActive: true } },
                { idIngredient: 2, idSize: null, baseQuantity: 1, ingredient: { name: 'Vaso', unit: 'pz', isActive: true } },
            ]) },
            inventoryMovement: {
                findFirst: jest.fn(async () => movimientos[0] ?? null),
                create: jest.fn(async ({ data }) => { movimientos.push(data); }),
            },
            ingredientStock: {
                updateMany: jest.fn(async ({ where, data }) => {
                    if (where.idIngredient === 2) return { count: 0 };
                    stock -= data.stock.decrement;
                    return { count: 1 };
                }),
                findUniqueOrThrow: jest.fn(async () => ({ stock })),
            },
            payment: {
                create: jest.fn(),
                findUniqueOrThrow: jest.fn().mockResolvedValue({ id: 7, idOrder: 1 }),
                update: jest.fn(),
            },
        };
        // Doble transaccional: un error revierte los cambios, como Prisma.
        const prisma = {
            $transaction: jest.fn(async (cb) => {
                const antes = { stock, movimientos: [...movimientos] };
                try { return await cb(tx); }
                catch (error) {
                    stock = antes.stock;
                    movimientos = antes.movimientos;
                    throw error;
                }
            }),
        };
        return {
            repo: new PrismaPaymentRepository(prisma as any), tx,
            saldo: () => stock, movimientos: () => movimientos,
        };
    }

    it('si falta un insumo no registra el pago ni conserva descuentos parciales', async () => {
        const c = contexto();
        await expect(c.repo.create({
            idOrder: 1, method: PaymentMethod.CASH, amount: 50, status: PaymentStatus.APPROVED,
        })).rejects.toThrow('No alcanza Vaso');
        expect(c.tx.payment.create).not.toHaveBeenCalled();
        expect(c.saldo()).toBe(10);
        expect(c.movimientos()).toEqual([]);
    });

    it('un webhook o aprobación tampoco aprueba sin insumos', async () => {
        const c = contexto();
        await expect(c.repo.updateStatus(7, PaymentStatus.APPROVED)).rejects.toThrow('No alcanza Vaso');
        expect(c.tx.payment.update).not.toHaveBeenCalled();
        expect(c.saldo()).toBe(10);
        expect(c.movimientos()).toEqual([]);
    });

    it('la tarjeta pendiente no consume insumos antes de la aprobación (RN-19)', async () => {
        const c = contexto();
        c.tx.payment.create.mockResolvedValue({
            id: 7, idOrder: 1, method: 'CARD', amount: 50,
            status: 'PENDING', providerPaymentId: 'proveedor-7', createdAt: new Date(),
        });
        await c.repo.create({
            idOrder: 1, method: PaymentMethod.CARD, amount: 50, status: PaymentStatus.PENDING,
        });
        expect(c.tx.order.update).not.toHaveBeenCalled();
        expect(c.saldo()).toBe(10);
    });
});
