import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { Rol, type PayloadJwt } from '../auth/dominio/usuario';
import { PrismaService } from '../prisma/prisma.service';
import { ReportesService } from '../reportes/reportes.service';
import { DashboardService } from './dashboard.service';

jest.mock('../prisma/prisma.service', () => ({ PrismaService: class PrismaService {} }));

describe('Dashboard real: agregación, permisos y sucursales', () => {
    const usuario: PayloadJwt = { sub: 1, correo: 'admin@test.mx', rol: Rol.admin, idClient: null };
    const prisma = {
        usuario: { findUnique: jest.fn() }, location: { findUnique: jest.fn() },
        order: { findMany: jest.fn(), count: jest.fn() }, ingredientStock: { findMany: jest.fn() },
    };
    const reportes = { ventas: jest.fn() };
    const service = new DashboardService(prisma as unknown as PrismaService, reportes as unknown as ReportesService);
    beforeEach(() => {
        jest.resetAllMocks();
        jest.useFakeTimers().setSystemTime(new Date('2026-12-05T01:00:00Z'));
        prisma.usuario.findUnique.mockResolvedValue({ isActive: true, rol: Rol.admin, idLocation: 1 });
        prisma.location.findUnique.mockResolvedValue({ id: 1 });
        prisma.order.findMany.mockResolvedValue([]);
        prisma.order.count.mockResolvedValue(0);
        prisma.ingredientStock.findMany.mockResolvedValue([]);
        reportes.ventas.mockResolvedValue({ sales: 100, orders: 2, averageTicket: 50 });
    });
    afterEach(() => jest.useRealTimers());

    it('responde ceros y listas vacías si no hay operación, sin inventar datos', async () => {
        reportes.ventas.mockResolvedValue({ sales: 0, orders: 0, averageTicket: 0 });
        expect(await service.summary({}, usuario)).toEqual({
            idLocation: 1, date: '2026-12-04',
            counts: { pending: 0, inProgress: 0, ready: 0, completedToday: 0 },
            salesToday: { total: 0, orders: 0, averageTicket: 0 }, attention: [], inventoryAlerts: [],
        });
    });
    it('cuenta estados, prioriza llegadas pagadas y cobra pagos parciales antes de entregar', async () => {
        const base = { total: 50, createdAt: new Date('2026-12-04T22:00:00Z'), arrivedAt: null,
            client: { firstName: 'Ana', lastName: 'Pérez' }, _count: { orderDetails: 2 },
            payments: [{ status: 'APPROVED', amount: 50 }] };
        prisma.order.findMany.mockResolvedValue([
            { ...base, id: 1, status: 'PENDING' },
            { ...base, id: 2, status: 'READY', arrivedAt: new Date('2026-12-04T23:00:00Z') },
            { ...base, id: 3, status: 'READY', arrivedAt: new Date(), payments: [{ status: 'APPROVED', amount: 20 }] },
            { ...base, id: 4, status: 'IN_PROGRESS' },
        ]);
        prisma.order.count.mockResolvedValue(3);
        prisma.ingredientStock.findMany.mockResolvedValue([
            { idIngredient: 1, stock: 0, minStock: 2, ingredient: { name: 'Café', unit: 'g' } },
            { idIngredient: 2, stock: 2, minStock: 2, ingredient: { name: 'Vaso', unit: 'pz' } },
            { idIngredient: 3, stock: 9, minStock: 2, ingredient: { name: 'Leche', unit: 'ml' } },
        ]);
        const r = await service.summary({ idLocation: '2' }, usuario);
        expect(r.counts).toEqual({ pending: 1, inProgress: 1, ready: 2, completedToday: 3 });
        expect(r.attention.map(a => [a.idOrder, a.action])).toEqual([[2, 'DELIVER'], [1, 'ACCEPT'], [3, 'CHARGE']]);
        expect(r.inventoryAlerts.map(i => i.state)).toEqual(['OUT', 'LOW']);
        expect(r.salesToday).toEqual({ total: 100, orders: 2, averageTicket: 50 });
        expect(reportes.ventas).toHaveBeenCalledWith({ from: '2026-12-04', to: '2026-12-04', idLocation: '2' }, usuario);
        expect(prisma.order.findMany.mock.calls[0][0].where.idLocation).toBe(2);
        expect(prisma.order.count.mock.calls[0][0].where.OR[0].statusHistory.some.at).toEqual({
            gte: new Date('2026-12-04T07:00:00Z'), lt: new Date('2026-12-05T07:00:00Z'),
        });
    });
    it('staff recibe operación de su sucursal sin ventas ni acceso a otra sucursal', async () => {
        prisma.usuario.findUnique.mockResolvedValue({ isActive: true, rol: Rol.staff, idLocation: 1 });
        expect((await service.summary({}, { ...usuario, rol: Rol.staff })).salesToday).toBeNull();
        expect(reportes.ventas).not.toHaveBeenCalled();
        await expect(service.summary({ idLocation: '2' }, { ...usuario, rol: Rol.staff })).rejects.toBeInstanceOf(ForbiddenException);
    });
    it('rechaza clientes, cuentas inactivas y sucursal inexistente o inválida', async () => {
        for (const cuenta of [null, { isActive: false, rol: Rol.admin }, { isActive: true, rol: Rol.client }]) {
            prisma.usuario.findUnique.mockResolvedValue(cuenta);
            await expect(service.summary({}, usuario)).rejects.toBeInstanceOf(ForbiddenException);
        }
        prisma.usuario.findUnique.mockResolvedValue({ isActive: true, rol: Rol.admin, idLocation: 1 });
        await expect(service.summary({ idLocation: '1.5' }, usuario)).rejects.toBeInstanceOf(BadRequestException);
        prisma.location.findUnique.mockResolvedValue(null);
        await expect(service.summary({}, usuario)).rejects.toBeInstanceOf(NotFoundException);
    });
});
