import {
    Injectable,
    BadRequestException,
    ConflictException,
    NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditoriaService } from '../../auditoria/auditoria.service';
import { InsumosService } from '../../insumos/insumos.service';
import type { PayloadJwt } from '../../auth/dominio/usuario';
import {
    InventoryQueryDto,
    MovementsQueryDto,
    InventoryAdjustmentDto,
} from '../../panel/contrato/operacion.dto';
import type {
    InventoryItem,
    InventoryMovement,
    IngredientUnit,
    MovementType,
    StockState,
} from '../../panel/contrato/respuestas';
import { DIAS_CONSUMO, DIAS_OBJETIVO } from '../dominio/entidades';

@Injectable()
export class InventoryPanelService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly insumos: InsumosService,
        private readonly auditoria: AuditoriaService,
    ) {}

    private convertirMovimiento(m: {
        id: number;
        idIngredient: number;
        idLocation: number | null;
        movementType: string;
        quantity: number;
        balanceAfter: number;
        reason: string | null;
        note: string | null;
        responsible: string | null;
        createdAt: Date;
        ingredient: { name: string; unit: string };
    }): InventoryMovement {
        return {
            id: m.id,
            idIngredient: m.idIngredient,
            ingredientName: m.ingredient.name,
            unit: m.ingredient.unit as IngredientUnit,
            idLocation: m.idLocation ?? 1,
            movementType: m.movementType as MovementType,
            direction: m.quantity < 0 ? 'OUT' : 'IN',
            quantity: m.quantity,
            balanceAfter: m.balanceAfter,
            reason: m.reason,
            note: m.note,
            responsible: m.responsible ?? 'Sistema',
            createdAt: m.createdAt.toISOString(),
        };
    }

    async list(q: InventoryQueryDto, usuario: PayloadJwt) {
        const idLocation = await this.insumos.sucursalDe(
            usuario, q.idLocation,
        );

        const stocks = await this.prisma.ingredientStock.findMany({
            where: {
                idLocation,
                ingredient: {
                    isActive: true,
                    ...(q.q ? { name: { contains: q.q.trim() } } : {}),
                },
            },
            include: { ingredient: true },
            orderBy: { ingredient: { name: 'asc' } },
        });

        const desde = new Date(
            Date.now() - DIAS_CONSUMO * 86400000,
        );

        const items = await Promise.all(stocks.map(async s => {
            const where = {
                idIngredient: s.idIngredient,
                idLocation,
            };

            const ultimo = await this.prisma.inventoryMovement.findFirst({
                where,
                orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
            });

            const consumo = await this.prisma.inventoryMovement.aggregate({
                where: {
                    ...where,
                    movementType: 'SALE',
                    createdAt: { gte: desde },
                },
                _sum: { quantity: true },
            });

            const promedio =
                Math.abs(consumo._sum.quantity ?? 0) / DIAS_CONSUMO;

            const state: StockState = s.stock <= 0
                ? 'OUT'
                : s.stock <= s.minStock
                    ? 'LOW'
                    : 'AVAILABLE';

            const item: InventoryItem = {
                id: s.idIngredient,
                name: s.ingredient.name,
                unit: s.ingredient.unit as IngredientUnit,
                stock: s.stock,
                minStock: s.minStock,
                isLow: s.stock <= s.minStock,
                state,
                idLocation,
                daysOfCoverage: promedio > 0
                    ? Math.round(s.stock / promedio * 100) / 100
                    : null,
                suggestedReplenishment: Math.max(
                    0,
                    Math.ceil(Math.max(
                        s.minStock,
                        promedio * DIAS_OBJETIVO,
                    ) - s.stock),
                ),
                lastMovement: ultimo ? {
                    at: ultimo.createdAt.toISOString(),
                    user: ultimo.responsible ?? 'Sistema',
                    quantity: ultimo.quantity,
                    type: ultimo.movementType as MovementType,
                } : null,
            };

            return item;
        }));

        return items.filter(i => !q.state || i.state === q.state);
    }

    async movements(q: MovementsQueryDto, usuario: PayloadJwt) {
        const idLocation = await this.insumos.sucursalDe(
            usuario, q.idLocation,
        );

        const idIngredient = q.idIngredient === undefined
            ? undefined
            : Number(q.idIngredient);

        if (idIngredient !== undefined &&
            (!Number.isSafeInteger(idIngredient) || idIngredient <= 0)) {
            throw new BadRequestException('Identificador de insumo invalido.');
        }

        const movimientos = await this.prisma.inventoryMovement.findMany({
            where: {
                idLocation,
                ...(idIngredient !== undefined ? { idIngredient } : {}),
            },
            include: { ingredient: true },
            orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        });

        return movimientos.map(m => this.convertirMovimiento(m));
    }

    async adjust(dto: InventoryAdjustmentDto, usuario: PayloadJwt) {
        const idLocation = await this.insumos.sucursalDe(
            usuario, dto.idLocation,
        );

        const quantity = dto.direction === 'IN'
            ? dto.quantity
            : -dto.quantity;

        const movimiento = await this.prisma.$transaction(async tx => {
            const ingrediente = await tx.ingredient.findUnique({
                where: { id: dto.idIngredient },
            });

            if (!ingrediente) {
                throw new NotFoundException('Insumo no encontrado.');
            }

            if (!ingrediente.isActive) {
                throw new ConflictException('El insumo esta inactivo.');
            }

            const key = {
                idIngredient: dto.idIngredient,
                idLocation,
            };

            await tx.ingredientStock.upsert({
                where: { idIngredient_idLocation: key },
                create: { ...key, stock: 0, minStock: 0 },
                update: {},
            });

            const actualizado = await tx.ingredientStock.updateMany({
                where: {
                    ...key,
                    ...(quantity < 0
                        ? { stock: { gte: Math.abs(quantity) } }
                        : {}),
                },
                data: { stock: { increment: quantity } },
            });

            if (actualizado.count !== 1) {
                throw new ConflictException('Existencias insuficientes.');
            }

            const stock = await tx.ingredientStock.findUniqueOrThrow({
                where: { idIngredient_idLocation: key },
            });

            if (idLocation === 1) {
                await tx.ingredient.update({
                    where: { id: dto.idIngredient },
                    data: { stock: { increment: quantity } },
                });
            }

            return tx.inventoryMovement.create({
                data: {
                    ...key,
                    movementType: 'ADJUSTMENT',
                    quantity,
                    balanceAfter: stock.stock,
                    reason: dto.reason,
                    note: dto.note,
                    responsible: usuario.correo,
                },
                include: { ingredient: true },
            });
        });

        await this.auditoria.registrarPorUsuario(
            usuario,
            'INVENTORY',
            quantity >= 0 ? 'Aumentó inventario' : 'Disminuyó inventario',
            movimiento.ingredient.name,
            `Existencia ${movimiento.balanceAfter} ${movimiento.ingredient.unit} · Motivo ${dto.reason}`,
            idLocation,
        );

        return this.convertirMovimiento(movimiento);
    }
}
