import { ConflictException, Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import type { Prisma } from '../../generado/prisma/client';
import { Ingredient, InventoryMovement, MovementType } from '../dominio/entidades';
import {
    IngredientNotFoundError,
    InsufficientStockError,
    NegativeStockError,
} from '../dominio/errores';
import {
    InventoryRepository,
    MoveDatos,
    MovementDatos,
} from '../dominio/inventory.repository';

@Injectable()
export class PrismaInventoryRepository implements InventoryRepository {
    private readonly idLocation = 1;

    constructor(private readonly prisma: PrismaService) {}

    async findAll(): Promise<Ingredient[]> {
        return await this.prisma.ingredient.findMany({
            orderBy: { id: 'asc' },
        });
    }

    async findById(id: number): Promise<Ingredient | null> {
        return await this.prisma.ingredient.findUnique({
            where: { id },
        });
    }

    async findMovements(idIngredient?: number): Promise<InventoryMovement[]> {
        return (await this.prisma.inventoryMovement.findMany({
            where: {
                idLocation: this.idLocation,
                ...(idIngredient !== undefined ? { idIngredient } : {}),
            },
            orderBy: { createdAt: 'desc' },
        })) as InventoryMovement[];
    }

    async averageDailyConsumption(idIngredient: number, days: number): Promise<number> {
        const desde = new Date(Date.now() - days * 86400000);

        const total = await this.prisma.inventoryMovement.aggregate({
            where: {
                idIngredient,
                idLocation: this.idLocation,
                movementType: MovementType.SALE,
                createdAt: { gte: desde },
            },
            _sum: { quantity: true },
        });

        return Math.abs(Number(total._sum.quantity ?? 0)) / days;
    }

    private async mover(
        tx: Prisma.TransactionClient,
        idIngredient: number,
        quantity: number,
        movementType: MovementType,
        reason: string,
        responsible?: string,
    ): Promise<InventoryMovement> {
        const ingrediente = await tx.ingredient.findUnique({
            where: { id: idIngredient },
        });

        if (!ingrediente) {
            throw new IngredientNotFoundError();
        }

        if (!ingrediente.isActive && movementType !== MovementType.RETURN) {
            throw new ConflictException('El insumo esta inactivo.');
        }

        const key = {
            idIngredient,
            idLocation: this.idLocation,
        };

        await tx.ingredientStock.upsert({
            where: { idIngredient_idLocation: key },
            update: {},
            create: {
                ...key,
                stock: ingrediente.stock,
                minStock: ingrediente.minStock,
            },
        });

        const actualizado = await tx.ingredientStock.updateMany({
            where: {
                ...key,
                ...(quantity < 0
                    ? { stock: { gte: Math.abs(quantity) } }
                    : {}),
            },
            data: {
                stock: { increment: quantity },
            },
        });

        if (actualizado.count !== 1) {
            if (movementType === MovementType.SALE) {
                throw new InsufficientStockError(ingrediente.name);
            }

            throw new NegativeStockError();
        }

        const existencia = await tx.ingredientStock.findUniqueOrThrow({
            where: { idIngredient_idLocation: key },
        });

        await tx.ingredient.update({
            where: { id: idIngredient },
            data: { stock: existencia.stock },
        });

        const creado = await tx.inventoryMovement.create({
            data: {
                ...key,
                movementType,
                quantity,
                balanceAfter: existencia.stock,
                reason,
                responsible,
            },
        });

        return creado as InventoryMovement;
    }

    async registerEntry(
        idIngredient: number,
        quantity: number,
        responsible?: string,
    ): Promise<InventoryMovement> {
        return this.prisma.$transaction((tx) =>
            this.mover(
                tx,
                idIngredient,
                quantity,
                MovementType.ENTRY,
                'Entrada de insumo',
                responsible,
            ),
        );
    }

    async consume(datos: MoveDatos): Promise<InventoryMovement[]> {
        return this.prisma.$transaction(async (tx) => {
            const creados: InventoryMovement[] = [];

            for (const movimiento of datos.movements) {
                creados.push(await this.mover(
                    tx,
                    movimiento.idIngredient,
                    -movimiento.quantity,
                    MovementType.SALE,
                    datos.reason ?? 'Consumo por pedido',
                    datos.responsible,
                ));
            }

            return creados;
        });
    }

    async returnStock(datos: MoveDatos): Promise<InventoryMovement[]> {
        return this.prisma.$transaction(async (tx) => {
            const creados: InventoryMovement[] = [];

            for (const movimiento of datos.movements) {
                creados.push(await this.mover(
                    tx,
                    movimiento.idIngredient,
                    movimiento.quantity,
                    MovementType.RETURN,
                    datos.reason ?? 'Devolucion por cancelacion',
                    datos.responsible,
                ));
            }

            return creados;
        });
    }

    async setMinStock(idIngredient: number, minStock: number): Promise<Ingredient> {
        return this.prisma.$transaction(async (tx) => {
            const ingrediente = await tx.ingredient.findUnique({
                where: { id: idIngredient },
            });

            if (!ingrediente) {
                throw new IngredientNotFoundError();
            }

            const key = {
                idIngredient,
                idLocation: this.idLocation,
            };

            await tx.ingredientStock.upsert({
                where: { idIngredient_idLocation: key },
                update: { minStock },
                create: {
                    ...key,
                    stock: ingrediente.stock,
                    minStock,
                },
            });

            return tx.ingredient.update({
                where: { id: idIngredient },
                data: { minStock },
            });
        });
    }

    async registerMovement(datos: MovementDatos): Promise<InventoryMovement> {
        return this.prisma.$transaction((tx) =>
            this.mover(
                tx,
                datos.idIngredient,
                datos.quantity,
                datos.movementType,
                datos.reason,
                datos.responsible,
            ),
        );
    }
}
