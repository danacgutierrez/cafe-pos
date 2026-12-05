import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { Rol, type PayloadJwt } from '../auth/dominio/usuario';
import type { OrdenParaReporte } from './dominio/reportes.repository';
import { ReportesService } from './reportes.service';

const usuario: PayloadJwt = { sub: 1, correo: 'admin@cafe.test', rol: Rol.admin, idClient: null };
const orden = (datos: Partial<OrdenParaReporte> = {}): OrdenParaReporte => ({
    createdAt: new Date('2026-12-02T12:00:00Z'), total: 100, status: 'COMPLETED', rejectionReason: null,
    payments: [{ method: 'CASH', amount: 100, status: 'APPROVED' }],
    orderDetails: [{ idBeverage: 1, quantity: 1, beverage: { name: 'Matcha desactivado' } }],
    ...datos,
});

describe('HU A7 · reportes de órdenes', () => {
    const repo = {
        cuentaDelUsuario: jest.fn(), existeSucursal: jest.fn(), ordenes: jest.fn(), movimientos: jest.fn(), existencias: jest.fn(),
    };
    const service = new ReportesService(repo);
    const filtros = { from: '2026-12-01', to: '2026-12-03' };
    beforeEach(() => {
        jest.resetAllMocks();
        repo.cuentaDelUsuario.mockResolvedValue({ idLocation: 1, rol: Rol.admin, isActive: true });
        repo.existeSucursal.mockResolvedValue(true);
        repo.ordenes.mockResolvedValue([]);
    });

    it('devuelve ceros, arreglos vacíos y días sin ventas, sin inventar datos', async () => {
        const r = await service.ventas(filtros, usuario);
        expect(r).toMatchObject({ sales: 0, orders: 0, averageTicket: 0, rejectedOrders: 0, salesChangePct: null, topProducts: [], rejectionsByReason: [] });
        expect(r.byDay).toEqual(['2026-12-01', '2026-12-02', '2026-12-03'].map(date => ({ date, total: 0, orders: 0 })));
        expect(r.paymentMethods.every(m => m.total === 0 && m.pct === 0)).toBe(true);
    });

    it('usa total congelado, acumula unidades e ignora intentos fallidos, pagos pendientes, cancelaciones y reembolsos', async () => {
        repo.ordenes.mockResolvedValue([
            orden({ total: 120.50, payments: [
                { method: 'CARD', amount: 120.50, status: 'REJECTED' },
                { method: 'CASH', amount: 120.50, status: 'APPROVED' },
            ], orderDetails: [{ idBeverage: 1, quantity: 2, beverage: { name: 'Matcha desactivado' } }] }),
            orden({ total: 40, payments: [{ method: 'CARD', amount: 40, status: 'APPROVED' }] }),
            orden({ status: 'CANCELLED' }),
            orden({ status: 'REJECTED', rejectionReason: 'NO_STOCK' }),
            orden({ payments: [{ method: 'CASH', amount: 100, status: 'PENDING' }] }),
            orden({ payments: [{ method: 'CARD', amount: 100, status: 'REFUNDED' }] }),
        ]);
        const r = await service.ventas(filtros, usuario);
        expect(r).toMatchObject({ sales: 160.5, orders: 2, averageTicket: 80.25, rejectedOrders: 1 });
        expect(r.topProducts).toEqual([{ idBeverage: 1, name: 'Matcha desactivado', units: 3 }]);
        expect(r.paymentMethods).toEqual([
            { method: 'CARD', total: 40, pct: 24.92 }, { method: 'CASH', total: 120.5, pct: 75.08 }, { method: 'TRANSFER', total: 0, pct: 0 },
        ]);
        expect(r.rejectionsByReason).toEqual([{ reason: 'NO_STOCK', label: 'Sin insumos', count: 1 }]);
    });

    it.each(['CANCELLED', 'REJECTED'])('excluye del contador Órdenes una orden %s aunque esté totalmente pagada', async status => {
        repo.ordenes.mockResolvedValue([orden(), orden({ status })]);
        const r = await service.ventas(filtros, usuario);
        expect(r.orders).toBe(1);
        expect(r.sales).toBe(100);
        expect(r.byDay[1].orders).toBe(1);
    });

    it.each(['READY', 'COMPLETED'])('incluye una orden pagada %s que no esté cancelada ni rechazada', async status => {
        repo.ordenes.mockResolvedValue([orden({ status })]);
        const r = await service.ventas(filtros, usuario);
        expect(r.orders).toBe(1);
        expect(r.byDay[1].orders).toBe(1);
    });

    it('el 17 de noviembre cuenta solo una entregada si las otras cuatro están canceladas o rechazadas', async () => {
        const createdAt = new Date('2026-11-17T18:00:00Z');
        repo.ordenes.mockResolvedValue([
            orden({ createdAt }),
            orden({ createdAt, status: 'CANCELLED' }),
            orden({ createdAt, status: 'CANCELLED' }),
            orden({ createdAt, status: 'REJECTED' }),
            orden({ createdAt, status: 'REJECTED' }),
        ]);
        const r = await service.ventas({ from: '2026-11-17', to: '2026-11-17' }, usuario);
        expect(r.orders).toBe(1);
        expect(r.byDay).toEqual([{ date: '2026-11-17', total: 100, orders: 1 }]);
    });

    it.each(['PENDING', 'IN_PROGRESS'])('excluye del contador una orden %s aunque esté pagada, sin cambiar los importes', async status => {
        repo.ordenes.mockResolvedValue([orden({ status })]);
        const r = await service.ventas(filtros, usuario);
        expect(r.orders).toBe(0);
        expect(r.byDay[1].orders).toBe(0);
        expect(r.sales).toBe(100);
        expect(r.averageTicket).toBe(100);
    });

    it('de cinco pagadas cuenta solo la entregada y la lista, no las pendientes ni en preparación', async () => {
        repo.ordenes.mockResolvedValue(
            ['COMPLETED', 'PENDING', 'IN_PROGRESS', 'IN_PROGRESS', 'READY'].map(status => orden({ status })),
        );
        const r = await service.ventas(filtros, usuario);
        expect(r.orders).toBe(2);
        expect(r.byDay[1].orders).toBe(2);
        expect(r.sales).toBe(500);
        expect(r.averageTicket).toBe(100);
    });

    it('cuenta la orden una sola vez, acepta pagos parciales sumados y limita sobrepagos', async () => {
        repo.ordenes.mockResolvedValue([orden({ payments: [
            { method: 'CASH', amount: 30, status: 'APPROVED' },
            { method: 'TRANSFER', amount: 80, status: 'APPROVED' },
        ] }), orden({ payments: [{ method: 'CASH', amount: 99, status: 'APPROVED' }] })]);
        const r = await service.ventas(filtros, usuario);
        expect(r.orders).toBe(1);
        expect(r.paymentMethods.map(p => p.total)).toEqual([0, 30, 70]);
    });

    it('compara con el periodo anterior de igual duración y usa límites de Sonora exclusivos', async () => {
        repo.ordenes.mockResolvedValue([orden(), orden({ total: 50, createdAt: new Date('2026-11-28T00:00:00Z') })]);
        const r = await service.ventas({ ...filtros, idLocation: '2' }, usuario);
        expect(r.salesChangePct).toBe(100);
        expect(r.idLocation).toBe(2);
        expect(repo.ordenes).toHaveBeenCalledWith(2, new Date('2026-11-28T07:00:00Z'), new Date('2026-12-04T07:00:00Z'));
    });

    it('usa los últimos siete días por defecto', async () => {
        jest.useFakeTimers().setSystemTime(new Date('2026-12-03T18:00:00Z'));
        try {
            const r = await service.ventas({}, usuario);
            expect(r.from).toBe('2026-11-27');
            expect(r.to).toBe('2026-12-03');
            expect(r.byDay).toHaveLength(7);
        } finally { jest.useRealTimers(); }
    });

    it.each([
        { from: '2026-12-04', to: '2026-12-03' },
        { from: '2026-02-30' }, { to: '2026-13-01' },
        { from: '2026-12-01T00:00:00Z' },
        { from: '2025-01-01', to: '2026-12-03' },
        { idLocation: '-1' }, { idLocation: '1.5' }, { idLocation: '9007199254740992' },
    ])('rechaza filtros inválidos: %j', async q => {
        await expect(service.ventas(q, usuario)).rejects.toBeInstanceOf(BadRequestException);
        expect(repo.ordenes).not.toHaveBeenCalled();
    });

    it('informa sucursal inexistente y cuenta sin sucursal', async () => {
        repo.existeSucursal.mockResolvedValue(false);
        await expect(service.ventas(filtros, usuario)).rejects.toBeInstanceOf(NotFoundException);
        repo.cuentaDelUsuario.mockResolvedValue({ rol: Rol.admin, isActive: true, idLocation: null });
        await expect(service.ventas(filtros, usuario)).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('no permite staff, clientes ni administradores cuyo rol vigente cambió', async () => {
        for (const rol of [Rol.staff, Rol.client]) {
            await expect(service.ventas(filtros, { ...usuario, rol })).rejects.toBeInstanceOf(ForbiddenException);
        }
        repo.cuentaDelUsuario.mockResolvedValue({ rol: Rol.staff, isActive: true, idLocation: 1 });
        await expect(service.ventas(filtros, usuario)).rejects.toBeInstanceOf(ForbiddenException);
        expect(repo.ordenes).not.toHaveBeenCalled();
    });

    it('exporta exactamente el resumen diario en CSV con BOM y ceros', async () => {
        repo.ordenes.mockResolvedValue([orden()]);
        const csv = await service.exportarVentas(filtros, usuario);
        expect(csv).toBe('\ufefffecha,ventas,ordenes\r\n2026-12-01,0.00,0\r\n2026-12-02,100.00,1\r\n2026-12-03,0.00,0');
    });

    it('incluye medianoche y última milésima del día de Sonora y separa el periodo anterior', async () => {
        repo.ordenes.mockResolvedValue([
            orden({ createdAt: new Date('2026-12-01T06:59:59.999Z') }),
            orden({ createdAt: new Date('2026-12-01T07:00:00.000Z') }),
            orden({ createdAt: new Date('2026-12-04T06:59:59.999Z') }),
        ]);
        const r = await service.ventas(filtros, usuario);
        expect(r.sales).toBe(200);
        expect(r.orders).toBe(2);
        expect(r.salesChangePct).toBe(100);
        expect(r.byDay.map(d => d.orders)).toEqual([1, 0, 1]);
    });

    it('acepta un año bisiesto de 366 días y rechaza el día adicional', async () => {
        const r = await service.ventas({ from: '2024-01-01', to: '2024-12-31' }, usuario);
        expect(r.byDay).toHaveLength(366);
        expect(r.byDay).toContainEqual({ date: '2024-02-29', total: 0, orders: 0 });
        await expect(service.ventas({ from: '2024-01-01', to: '2025-01-01' }, usuario)).rejects.toBeInstanceOf(BadRequestException);
    });

    it('resuelve rangos con solo from o solo to sin depender de la hora local', async () => {
        jest.useFakeTimers().setSystemTime(new Date('2026-12-03T01:00:00Z'));
        try {
            const inicio = await service.ventas({ from: '2026-12-01' }, usuario);
            expect([inicio.from, inicio.to, inicio.byDay.length]).toEqual(['2026-12-01', '2026-12-02', 2]);
            const fin = await service.ventas({ to: '2026-02-28' }, usuario);
            expect([fin.from, fin.to, fin.byDay.length]).toEqual(['2026-02-22', '2026-02-28', 7]);
        } finally { jest.useRealTimers(); }
    });

    it('calcula una caída del 100% cuando solo hubo ventas en el periodo anterior', async () => {
        repo.ordenes.mockResolvedValue([orden({ createdAt: new Date('2026-11-29T12:00:00Z') })]);
        const r = await service.ventas(filtros, usuario);
        expect(r).toMatchObject({ sales: 0, orders: 0, salesChangePct: -100 });
    });

    it('acumula importes pequeños en centavos sin errores de punto flotante', async () => {
        repo.ordenes.mockResolvedValue([0.1, 0.2, 0.3].map(total => orden({
            total, payments: [{ method: 'CASH', amount: total, status: 'APPROVED' }],
        })));
        const r = await service.ventas(filtros, usuario);
        expect(r.sales).toBe(0.6);
        expect(r.averageTicket).toBe(0.2);
        expect(r.byDay[1].total).toBe(0.6);
        expect(r.paymentMethods.find(p => p.method === 'CASH')).toEqual({ method: 'CASH', total: 0.6, pct: 100 });
    });

    it('limita el ranking a cinco bebidas y resuelve empates por identificador', async () => {
        repo.ordenes.mockResolvedValue([orden({ orderDetails: [7, 6, 5, 4, 3, 2, 1].map(idBeverage => ({
            idBeverage, quantity: 2, beverage: { name: `Bebida ${idBeverage}` },
        })) })]);
        const r = await service.ventas(filtros, usuario);
        expect(r.topProducts.map(p => p.idBeverage)).toEqual([1, 2, 3, 4, 5]);
        expect(r.topProducts.every(p => p.units === 2)).toBe(true);
    });

    it('incluye ventas antiguas sin idBeverage en los ingresos pero no en el ranking', async () => {
        repo.ordenes.mockResolvedValue([orden({ orderDetails: [{ idBeverage: null, quantity: 3, beverage: null }] })]);
        const r = await service.ventas(filtros, usuario);
        expect(r).toMatchObject({ sales: 100, orders: 1, topProducts: [] });
    });

    it('agrupa motivos de rechazo ausentes o desconocidos y excluye canceladas', async () => {
        repo.ordenes.mockResolvedValue([
            orden({ status: 'REJECTED' }),
            orden({ status: 'REJECTED', rejectionReason: 'MOTIVO_ANTIGUO' }),
            orden({ status: 'REJECTED', rejectionReason: 'PAYMENT_PROBLEM' }),
            orden({ status: 'CANCELLED' }),
        ]);
        const r = await service.ventas(filtros, usuario);
        expect(r.rejectedOrders).toBe(3);
        expect(r.rejectionsByReason).toEqual([
            { reason: 'PAYMENT_PROBLEM', label: 'Problema con el pago', count: 1 },
            { reason: 'OTHER', label: 'Otro', count: 2 },
        ]);
        expect(r.sales).toBe(0);
    });

    it.each([null, { rol: Rol.admin, isActive: false, idLocation: 1 }])('rechaza cuenta inexistente o desactivada: %j', async cuenta => {
        repo.cuentaDelUsuario.mockResolvedValue(cuenta);
        await expect(service.ventas(filtros, usuario)).rejects.toBeInstanceOf(ForbiddenException);
        await expect(service.exportarVentas(filtros, usuario)).rejects.toBeInstanceOf(ForbiddenException);
        expect(repo.ordenes).not.toHaveBeenCalled();
    });

    it('permite al admin sin sucursal elegir explícitamente una sucursal existente', async () => {
        repo.cuentaDelUsuario.mockResolvedValue({ rol: Rol.admin, isActive: true, idLocation: null });
        const r = await service.ventas({ ...filtros, idLocation: '2' }, usuario);
        expect(r.idLocation).toBe(2);
        expect(repo.existeSucursal).toHaveBeenCalledWith(2);
    });
});
