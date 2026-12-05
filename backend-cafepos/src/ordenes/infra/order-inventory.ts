import { ConflictException, NotFoundException } from '@nestjs/common';
import type { Prisma } from '../../generado/prisma/client';
import { seleccionarLineasPorTamano } from '../../menu/dominio/receta';

// Siempre dentro de la misma transacción que confirma el pago o cambia el
// estado. El bloqueo de la orden serializa reintentos y evita doble consumo.
export async function confirmarInventario(
    tx: Prisma.TransactionClient,
    id: number,
    responsible = 'Sistema',
) {
    const pedido = await tx.order.update({
        where: { id },
        data: { id: { increment: 0 } },
        include: { orderDetails: true },
    });
    if (!pedido) throw new NotFoundException('Orden no encontrada.');
    if (['CANCELLED', 'REJECTED'].includes(pedido.status)) {
        throw new ConflictException('No se puede confirmar una orden cancelada o rechazada.');
    }
    const note = `Orden #${id}`;
    const consumido = await tx.inventoryMovement.findFirst({
        where: { note, movementType: 'SALE', idLocation: pedido.idLocation },
    });
    if (consumido) return pedido;

    const consumos = new Map<number, { cantidad: number; nombre: string }>();
    for (const detalle of pedido.orderDetails) {
        // Los productos simples no tienen receta en el modelo actual.
        if (!detalle.idBeverage) continue;
        let sizeId: number | null = null;
        if (detalle.customization) {
            try {
                sizeId = JSON.parse(detalle.customization).sizeId ?? null;
            } catch {
                throw new ConflictException('La personalización de la orden es inválida.');
            }
        }
        const receta = seleccionarLineasPorTamano(
            await tx.recipeItem.findMany({
                where: { recipe: { idBeverage: detalle.idBeverage } },
                include: { ingredient: true },
            }),
            sizeId,
        );
        if (!receta.length) {
            throw new ConflictException('La bebida no tiene receta; no se puede confirmar (RN-03).');
        }
        for (const linea of receta) {
            if (!linea.ingredient.isActive) {
                throw new ConflictException(`El insumo ${linea.ingredient.name} está desactivado.`);
            }
            const factor = ['kg', 'L'].includes(linea.ingredient.unit) ? 1000 : 1;
            const cantidad = linea.baseQuantity * detalle.quantity / factor;
            if (!Number.isFinite(cantidad) || cantidad <= 0) {
                throw new ConflictException('La receta contiene una cantidad inválida.');
            }
            const anterior = consumos.get(linea.idIngredient)?.cantidad ?? 0;
            consumos.set(linea.idIngredient, {
                cantidad: Math.round((anterior + cantidad) * 1e9) / 1e9,
                nombre: linea.ingredient.name,
            });
        }
    }
    // Orden estable de bloqueos para pedidos que comparten varios insumos.
    for (const [idIngredient, consumo] of [...consumos].sort(([a], [b]) => a - b)) {
        const llave = { idIngredient, idLocation: pedido.idLocation };
        const actualizado = await tx.ingredientStock.updateMany({
            where: { ...llave, stock: { gte: consumo.cantidad } },
            data: { stock: { decrement: consumo.cantidad } },
        });
        if (actualizado.count !== 1) {
            throw new ConflictException(`No alcanza ${consumo.nombre} en esta sucursal para confirmar la orden (RN-27).`);
        }
        const saldo = await tx.ingredientStock.findUniqueOrThrow({
            where: { idIngredient_idLocation: llave },
        });
        if (pedido.idLocation === 1) {
            await tx.ingredient.update({
                where: { id: idIngredient },
                data: { stock: { decrement: consumo.cantidad } },
            });
        }
        await tx.inventoryMovement.create({
            data: {
                ...llave,
                movementType: 'SALE',
                quantity: -consumo.cantidad,
                balanceAfter: saldo.stock,
                reason: 'Confirmación de orden (RN-25)',
                note,
                responsible,
            },
        });
    }
    return pedido;
}

// RN-31: devolver exactamente lo descontado, no recalcular una receta editada.
export async function devolverInventario(tx: Prisma.TransactionClient, id: number) {
    await tx.order.update({ where: { id }, data: { id: { increment: 0 } } });
    const note = `Orden #${id}`;
    if (await tx.inventoryMovement.findFirst({ where: { note, movementType: 'RETURN' } })) return;
    const ventas = await tx.inventoryMovement.findMany({ where: { note, movementType: 'SALE' } });
    for (const venta of ventas) {
        if (venta.idLocation === null) continue;
        const llave = { idIngredient: venta.idIngredient, idLocation: venta.idLocation };
        const saldo = await tx.ingredientStock.update({
            where: { idIngredient_idLocation: llave },
            data: { stock: { increment: -venta.quantity } },
        });
        if (venta.idLocation === 1) {
            await tx.ingredient.update({
                where: { id: venta.idIngredient },
                data: { stock: { increment: -venta.quantity } },
            });
        }
        await tx.inventoryMovement.create({
            data: {
                ...llave, movementType: 'RETURN', quantity: -venta.quantity,
                balanceAfter: saldo.stock, note,
                reason: 'Orden cancelada o rechazada (RN-31)', responsible: 'Sistema',
            },
        });
    }
}
