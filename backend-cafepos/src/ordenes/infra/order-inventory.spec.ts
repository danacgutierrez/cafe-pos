import { ConflictException } from '@nestjs/common';
import { confirmarInventario, devolverInventario } from './order-inventory';

describe('Inventario de órdenes (RN-25/RN-27/RN-28/RN-31)', () => {
    function contexto() {
        const pedido = {
            id: 8, status: 'PENDING', idLocation: 2,
            orderDetails: [
                { idBeverage: 1, quantity: 2, customization: '{"sizeId":3}' },
                { idBeverage: 1, quantity: 1, customization: '{"sizeId":3}' },
            ],
        };
        const tx = {
            order: { update: jest.fn().mockResolvedValue(pedido) },
            recipeItem: { findMany: jest.fn().mockResolvedValue([
                { idIngredient: 10, idSize: null, baseQuantity: 5, ingredient: { name: 'Matcha', unit: 'g', isActive: true } },
                { idIngredient: 10, idSize: 3, baseQuantity: 8, ingredient: { name: 'Matcha', unit: 'g', isActive: true } },
                { idIngredient: 11, idSize: 3, baseQuantity: 180, ingredient: { name: 'Leche', unit: 'L', isActive: true } },
            ]) },
            ingredientStock: {
                updateMany: jest.fn().mockResolvedValue({ count: 1 }),
                findUniqueOrThrow: jest.fn().mockResolvedValue({ stock: 10 }),
                update: jest.fn().mockResolvedValue({ stock: 30 }),
            },
            ingredient: { update: jest.fn() },
            inventoryMovement: {
                findFirst: jest.fn().mockResolvedValue(null),
                findMany: jest.fn().mockResolvedValue([]),
                create: jest.fn(),
            },
        };
        return { tx, pedido };
    }

    it('suma todas las bebidas, usa la receta del tamaño y convierte ml a L', async () => {
        const { tx } = contexto();
        await confirmarInventario(tx as any, 8);
        expect(tx.ingredientStock.updateMany).toHaveBeenNthCalledWith(1, {
            where: { idIngredient: 10, idLocation: 2, stock: { gte: 24 } },
            data: { stock: { decrement: 24 } },
        });
        expect(tx.ingredientStock.updateMany).toHaveBeenNthCalledWith(2, {
            where: { idIngredient: 11, idLocation: 2, stock: { gte: 0.54 } },
            data: { stock: { decrement: 0.54 } },
        });
        expect(tx.ingredient.update).not.toHaveBeenCalled();
    });

    it('bloquea la confirmación si el descuento condicional no encuentra stock suficiente', async () => {
        const { tx } = contexto();
        tx.ingredientStock.updateMany.mockResolvedValue({ count: 0 });
        await expect(confirmarInventario(tx as any, 8)).rejects.toThrow('No alcanza Matcha');
        expect(tx.inventoryMovement.create).not.toHaveBeenCalled();
    });

    it('no descuenta otra vez al preparar o entregar una orden ya confirmada', async () => {
        const { tx, pedido } = contexto();
        pedido.status = 'READY';
        tx.inventoryMovement.findFirst.mockResolvedValue({ id: 1 });
        await confirmarInventario(tx as any, 8);
        expect(tx.recipeItem.findMany).not.toHaveBeenCalled();
        expect(tx.ingredientStock.updateMany).not.toHaveBeenCalled();
    });

    it('las órdenes antiguas sin descuento tampoco pueden entregarse sin insumos', async () => {
        const { tx, pedido } = contexto();
        pedido.status = 'READY';
        tx.ingredientStock.updateMany.mockResolvedValue({ count: 0 });
        await expect(confirmarInventario(tx as any, 8)).rejects.toThrow(ConflictException);
    });

    it('rechaza bebidas sin receta e insumos desactivados', async () => {
        const { tx } = contexto();
        tx.recipeItem.findMany.mockResolvedValueOnce([]);
        await expect(confirmarInventario(tx as any, 8)).rejects.toThrow('no tiene receta');
        tx.recipeItem.findMany.mockResolvedValueOnce([
            { idIngredient: 10, idSize: 3, baseQuantity: 8, ingredient: { name: 'Matcha', unit: 'g', isActive: false } },
        ]);
        await expect(confirmarInventario(tx as any, 8)).rejects.toThrow('desactivado');
        expect(tx.ingredientStock.updateMany).not.toHaveBeenCalled();
    });

    it('devuelve lo descontado sin consultar la receta actual y solo una vez', async () => {
        const { tx } = contexto();
        tx.inventoryMovement.findMany.mockResolvedValue([
            { idIngredient: 10, idLocation: 2, quantity: -24 },
        ]);
        await devolverInventario(tx as any, 8);
        expect(tx.ingredientStock.update).toHaveBeenCalledWith({
            where: { idIngredient_idLocation: { idIngredient: 10, idLocation: 2 } },
            data: { stock: { increment: 24 } },
        });
        tx.inventoryMovement.findFirst.mockResolvedValue({ id: 2 });
        await devolverInventario(tx as any, 8);
        expect(tx.ingredientStock.update).toHaveBeenCalledTimes(1);
    });
});
