import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import type { ReportesRepository } from '../dominio/reportes.repository';

@Injectable()
export class ReportesPrismaRepository implements ReportesRepository {
    constructor(private readonly prisma: PrismaService) {}

    cuentaDelUsuario(idUsuario: number) {
        return this.prisma.usuario.findUnique({
            where: { id: idUsuario }, select: { idLocation: true, rol: true, isActive: true },
        });
    }

    async existeSucursal(idLocation: number) {
        return !!await this.prisma.location.findUnique({
            where: { id: idLocation }, select: { id: true },
        });
    }

    movimientos(idLocation: number, desde: Date, hastaExclusiva: Date) {
        return this.prisma.inventoryMovement.findMany({
            where: { idLocation, createdAt: { gte: desde, lt: hastaExclusiva } },
            select: {
                idIngredient: true, movementType: true, reason: true, quantity: true,
                ingredient: { select: { name: true, unit: true } },
            },
            orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        });
    }

    existencias(idLocation: number) {
        return this.prisma.ingredientStock.findMany({
            where: { idLocation },
            select: {
                idIngredient: true, stock: true, minStock: true,
                ingredient: { select: { name: true, unit: true, isActive: true } },
            },
            orderBy: { idIngredient: 'asc' },
        });
    }

    ordenes(idLocation: number, desde: Date, hastaExclusiva: Date) {
        return this.prisma.order.findMany({
            where: { idLocation, createdAt: { gte: desde, lt: hastaExclusiva } },
            select: {
                createdAt: true, total: true, status: true, rejectionReason: true,
                payments: { orderBy: { id: 'asc' }, select: { method: true, amount: true, status: true } },
                orderDetails: { select: {
                    idBeverage: true, quantity: true,
                    beverage: { select: { name: true } },
                } },
            },
            orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        });
    }
}
