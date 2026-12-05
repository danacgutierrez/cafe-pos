import { PrismaService } from '../../prisma/prisma.service';
import { ReportesPrismaRepository } from './reportes-prisma.repository';

jest.mock('../../prisma/prisma.service', () => ({ PrismaService: class PrismaService {} }));

describe('Adaptador de lectura de reportes', () => {
    it('lee existencias actuales por sucursal, también de insumos inactivos', async () => {
        const prisma = { ingredientStock: { findMany: jest.fn().mockResolvedValue([]) } };
        const repo = new ReportesPrismaRepository(prisma as unknown as PrismaService);
        await repo.existencias(2);
        expect(prisma.ingredientStock.findMany).toHaveBeenCalledWith({
            where: { idLocation: 2 },
            select: { idIngredient: true, stock: true, minStock: true,
                ingredient: { select: { name: true, unit: true, isActive: true } } },
            orderBy: { idIngredient: 'asc' },
        });
    });
    it('HU A8 filtra movimientos por sucursal y periodo sin excluir insumos inactivos ni escribir', async () => {
        const prisma = { inventoryMovement: { findMany: jest.fn().mockResolvedValue([]) } };
        const repo = new ReportesPrismaRepository(prisma as unknown as PrismaService);
        const desde = new Date('2026-12-01T00:00:00Z');
        const hasta = new Date('2026-12-04T00:00:00Z');
        await repo.movimientos(2, desde, hasta);
        expect(prisma.inventoryMovement.findMany).toHaveBeenCalledWith({
            where: { idLocation: 2, createdAt: { gte: desde, lt: hasta } },
            select: { idIngredient: true, movementType: true, reason: true, quantity: true,
                ingredient: { select: { name: true, unit: true } } },
            orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        });
        expect(Object.keys(prisma.inventoryMovement)).toEqual(['findMany']);
    });
    it('consulta únicamente rol, estado y sucursal de la cuenta, sin contraseñas', async () => {
        const cuenta = { idLocation: 2, rol: 'admin', isActive: true };
        const prisma = { usuario: { findUnique: jest.fn().mockResolvedValue(cuenta) } };
        const repo = new ReportesPrismaRepository(prisma as unknown as PrismaService);
        expect(await repo.cuentaDelUsuario(15)).toEqual(cuenta);
        expect(prisma.usuario.findUnique).toHaveBeenCalledWith({
            where: { id: 15 }, select: { idLocation: true, rol: true, isActive: true },
        });
    });

    it.each([null, { id: 2 }])('comprueba existencia de sucursal: %j', async location => {
        const prisma = { location: { findUnique: jest.fn().mockResolvedValue(location) } };
        const repo = new ReportesPrismaRepository(prisma as unknown as PrismaService);
        expect(await repo.existeSucursal(2)).toBe(location !== null);
        expect(prisma.location.findUnique).toHaveBeenCalledWith({ where: { id: 2 }, select: { id: true } });
    });

    it('filtra en la base por sucursal y límites temporales, sin consultar precios actuales ni escribir', async () => {
        const prisma = { order: { findMany: jest.fn().mockResolvedValue([]) } };
        const repo = new ReportesPrismaRepository(prisma as unknown as PrismaService);
        const desde = new Date('2026-11-28T00:00:00Z');
        const hasta = new Date('2026-12-04T00:00:00Z');
        await repo.ordenes(2, desde, hasta);
        const consulta = prisma.order.findMany.mock.calls[0][0];
        expect(consulta.where).toEqual({ idLocation: 2, createdAt: { gte: desde, lt: hasta } });
        expect(consulta.select.total).toBe(true);
        expect(consulta.select.orderDetails.select.beverage.select).toEqual({ name: true });
        expect(consulta.select.payments.orderBy).toEqual({ id: 'asc' });
        expect(Object.keys(prisma.order)).toEqual(['findMany']);
    });
});
