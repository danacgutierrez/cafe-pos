import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { Rol, type PayloadJwt } from '../auth/dominio/usuario';
import type { MovimientoParaReporte } from './dominio/reportes.repository';
import { ReportesService } from './reportes.service';

const usuario: PayloadJwt = { sub: 1, correo: 'admin@cafe.test', rol: Rol.admin, idClient: null };
const filtros = { from: '2026-12-01', to: '2026-12-03' };
const movimiento = (datos: Partial<MovimientoParaReporte> = {}): MovimientoParaReporte => ({
    idIngredient: 1, movementType: 'SALE', quantity: -0.125, reason: null,
    ingredient: { name: 'Matcha inactivo', unit: 'kg' }, ...datos,
});

describe('HU A8 · reportes de inventario', () => {
    const repo = { cuentaDelUsuario: jest.fn(), existeSucursal: jest.fn(), ordenes: jest.fn(), movimientos: jest.fn(), existencias: jest.fn() };
    const cabecera = '\ufeffsucursal_id,desde,hasta,insumo_id,insumo,unidad,activo,existencia_actual,minimo_actual,consumo,merma,entradas,salidas,ajustes';
    const service = new ReportesService(repo);
    beforeEach(() => {
        jest.resetAllMocks();
        repo.cuentaDelUsuario.mockResolvedValue({ idLocation: 1, rol: Rol.admin, isActive: true });
        repo.existeSucursal.mockResolvedValue(true);
        repo.movimientos.mockResolvedValue([]);
        repo.existencias.mockResolvedValue([]);
    });

    it('devuelve el contrato vacío y exporta solo encabezados cuando no hay movimientos', async () => {
        expect(await service.inventario(filtros, usuario)).toEqual({ ...filtros, idLocation: 1,
            consumption: [], waste: [], adjustments: { count: 0, totalIn: 0, totalOut: 0 } });
        expect(await service.exportarInventario(filtros, usuario)).toBe(cabecera);
    });

    it('acumula consumo bruto, merma directa y por motivo, entradas, devoluciones y correcciones sin modificar el historial', async () => {
        const datos = [
            movimiento(), movimiento({ quantity: -0.2 }),
            movimiento({ movementType: 'WASTE', quantity: -0.1 }),
            movimiento({ movementType: 'ADJUSTMENT', reason: 'WASTE', quantity: -0.05 }),
            movimiento({ movementType: 'ENTRY', quantity: 5 }),
            movimiento({ movementType: 'RETURN', quantity: 0.125 }),
            movimiento({ movementType: 'ADJUSTMENT', reason: 'COUNT_CORRECTION', quantity: -0.2 }),
            movimiento({ movementType: 'ADJUSTMENT', reason: 'WASTE', quantity: 0.025 }),
        ];
        const copia = JSON.stringify(datos);
        repo.movimientos.mockResolvedValue(datos);
        const r = await service.inventario(filtros, usuario);
        expect(r.consumption).toEqual([{ idIngredient: 1, name: 'Matcha inactivo', unit: 'kg', consumed: 0.325 }]);
        expect(r.waste).toEqual([{ idIngredient: 1, name: 'Matcha inactivo', unit: 'kg', quantity: 0.15 }]);
        expect(r.adjustments).toEqual({ count: 6, totalIn: 5.15, totalOut: 0.35 });
        expect(JSON.stringify(datos)).toBe(copia);
        expect(repo.ordenes).not.toHaveBeenCalled();
    });

    it('no mezcla insumos, conserva milésimas y ordena rankings con desempate por id', async () => {
        repo.movimientos.mockResolvedValue([3, 2, 1].flatMap(idIngredient => [
            movimiento({ idIngredient, quantity: -0.001 }),
            movimiento({ idIngredient, movementType: 'WASTE', quantity: -0.002 }),
        ]));
        const r = await service.inventario(filtros, usuario);
        expect(r.consumption.map(f => [f.idIngredient, f.consumed])).toEqual([[1, 0.001], [2, 0.001], [3, 0.001]]);
        expect(r.waste.map(f => [f.idIngredient, f.quantity])).toEqual([[1, 0.002], [2, 0.002], [3, 0.002]]);
    });

    it('usa una lectura por sucursal con ambos días inclusivos en Sonora', async () => {
        await service.inventario({ ...filtros, idLocation: '2' }, usuario);
        expect(repo.movimientos).toHaveBeenCalledTimes(1);
        expect(repo.movimientos).toHaveBeenCalledWith(2, new Date('2026-12-01T07:00:00Z'), new Date('2026-12-04T07:00:00Z'));
    });

    it('usa siete días por defecto y admite un año bisiesto', async () => {
        jest.useFakeTimers().setSystemTime(new Date('2026-12-03T23:00:00Z'));
        try {
            expect(await service.inventario({}, usuario)).toMatchObject({ from: '2026-11-27', to: '2026-12-03' });
            await service.inventario({ from: '2024-01-01', to: '2024-12-31' }, usuario);
        } finally { jest.useRealTimers(); }
    });

    it.each([
        { from: '2026-02-30' }, { from: '2026-12-04', to: '2026-12-03' },
        { from: '2024-01-01', to: '2025-01-01' }, { to: '2026-12-01T12:00:00Z' },
        { idLocation: '0' }, { idLocation: '1.5' }, { idLocation: '9007199254740992' },
    ])('rechaza filtros inválidos tanto en reporte como en exportación: %j', async q => {
        await expect(service.inventario(q, usuario)).rejects.toBeInstanceOf(BadRequestException);
        await expect(service.exportarInventario(q, usuario)).rejects.toBeInstanceOf(BadRequestException);
        expect(repo.movimientos).not.toHaveBeenCalled();
    });

    it('exige admin vigente, activo y una sucursal existente', async () => {
        for (const rol of [Rol.client, Rol.staff]) {
            await expect(service.inventario(filtros, { ...usuario, rol })).rejects.toBeInstanceOf(ForbiddenException);
        }
        for (const cuenta of [null, { idLocation: 1, rol: Rol.staff, isActive: true }, { idLocation: 1, rol: Rol.admin, isActive: false }, { idLocation: null, rol: Rol.admin, isActive: true }]) {
            repo.cuentaDelUsuario.mockResolvedValue(cuenta);
            await expect(service.inventario(filtros, usuario)).rejects.toBeInstanceOf(ForbiddenException);
        }
        repo.cuentaDelUsuario.mockResolvedValue({ idLocation: null, rol: Rol.admin, isActive: true });
        expect(await service.inventario({ ...filtros, idLocation: '2' }, usuario)).toMatchObject({ idLocation: 2 });
        repo.existeSucursal.mockResolvedValue(false);
        await expect(service.inventario({ ...filtros, idLocation: '999' }, usuario)).rejects.toBeInstanceOf(NotFoundException);
    });

    it('exporta el consumo del mismo reporte con BOM, escape CSV y protección contra fórmulas', async () => {
        repo.movimientos.mockResolvedValue([
            movimiento({ ingredient: { name: 'Té, "verde"\r\norgánico', unit: 'kg' } }),
            movimiento({ idIngredient: 2, ingredient: { name: '=1+1', unit: 'g' }, quantity: -0.001 }),
        ]);
        const csv = await service.exportarInventario(filtros, usuario);
        expect(csv).toBe(cabecera + '\r\n1,2026-12-01,2026-12-03,1,"Té, ""verde""\r\norgánico",kg,,,,0.125,0,0,0,0\r\n1,2026-12-01,2026-12-03,2,\'=1+1,g,,,,0.001,0,0,0,0');
    });

    it('cuenta una merma una sola vez aunque su tipo y motivo sean WASTE', async () => {
        repo.movimientos.mockResolvedValue([movimiento({ movementType: 'WASTE', reason: 'WASTE', quantity: -2 })]);
        const r = await service.inventario(filtros, usuario);
        expect(r.consumption).toEqual([]);
        expect(r.waste[0].quantity).toBe(2);
        expect(r.adjustments).toEqual({ count: 1, totalIn: 0, totalOut: 2 });
    });

    it('no interpreta una compra ni una corrección como consumo o merma', async () => {
        repo.movimientos.mockResolvedValue([
            movimiento({ movementType: 'ADJUSTMENT', reason: 'PURCHASE', quantity: 10 }),
            movimiento({ movementType: 'ADJUSTMENT', reason: 'COUNT_CORRECTION', quantity: -3 }),
        ]);
        expect(await service.inventario(filtros, usuario)).toMatchObject({
            consumption: [], waste: [], adjustments: { count: 2, totalIn: 10, totalOut: 3 },
        });
    });

    it('agrupa por identificador, no por nombre o unidad del insumo', async () => {
        repo.movimientos.mockResolvedValue([
            movimiento({ idIngredient: 1, quantity: -2 }),
            movimiento({ idIngredient: 2, quantity: -3 }),
        ]);
        const r = await service.inventario(filtros, usuario);
        expect(r.consumption.map(f => [f.idIngredient, f.consumed])).toEqual([[2, 3], [1, 2]]);
    });

    it('acumula fracciones antes de redondear el total a milésimas', async () => {
        repo.movimientos.mockResolvedValue([
            movimiento({ quantity: -0.0004 }), movimiento({ quantity: -0.0004 }),
            movimiento({ quantity: -0.0004 }),
        ]);
        expect((await service.inventario(filtros, usuario)).consumption[0].consumed).toBe(0.001);
    });

    it.each([
        ['=SUM(1)', "'=SUM(1)"], ['+1', "'+1"], ['-1', "'-1"],
        ['@SUM(1)', "'@SUM(1)"], ['  =1', "'  =1"], ['Café', 'Café'],
    ])('protege el nombre %s al exportar sin alterar el JSON', async (name, esperado) => {
        repo.movimientos.mockResolvedValue([movimiento({ ingredient: { name, unit: 'kg' } })]);
        expect((await service.inventario(filtros, usuario)).consumption[0].name).toBe(name);
        expect(await service.exportarInventario(filtros, usuario)).toBe(`${cabecera}\r\n1,2026-12-01,2026-12-03,1,${esperado},kg,,,,0.125,0,0,0,0`);
    });

    it('repite la consulta y refleja nuevos movimientos sin guardar un reporte obsoleto', async () => {
        repo.movimientos.mockResolvedValueOnce([movimiento()]).mockResolvedValueOnce([movimiento(), movimiento()]);
        expect((await service.inventario(filtros, usuario)).consumption[0].consumed).toBe(0.125);
        expect((await service.inventario(filtros, usuario)).consumption[0].consumed).toBe(0.25);
    });

    it('no oculta un fallo de lectura como si el historial estuviera vacío', async () => {
        const error = new Error('Fallo de lectura simulado');
        repo.movimientos.mockRejectedValue(error);
        await expect(service.inventario(filtros, usuario)).rejects.toBe(error);
        await expect(service.exportarInventario(filtros, usuario)).rejects.toBe(error);
    });

    it('resuelve from o to individualmente y acepta un periodo de un solo día', async () => {
        jest.useFakeTimers().setSystemTime(new Date('2026-12-04T00:30:00Z'));
        try {
            expect(await service.inventario({ from: '2026-12-01' }, usuario)).toMatchObject({ from: '2026-12-01', to: '2026-12-03' });
            expect(await service.inventario({ to: '2026-03-01' }, usuario)).toMatchObject({ from: '2026-02-23', to: '2026-03-01' });
            await service.inventario({ from: '2026-12-03', to: '2026-12-03' }, usuario);
            expect(repo.movimientos).toHaveBeenLastCalledWith(1, new Date('2026-12-03T07:00:00Z'), new Date('2026-12-04T07:00:00Z'));
        } finally { jest.useRealTimers(); }
    });

    it('exporta ajustes sin ventas, existencias actuales e insumos inactivos o sin movimientos', async () => {
        repo.movimientos.mockResolvedValue([
            movimiento({ movementType: 'ENTRY', quantity: 100.5 }),
            movimiento({ movementType: 'ADJUSTMENT', reason: 'COUNT_CORRECTION', quantity: -20.25 }),
            movimiento({ movementType: 'WASTE', quantity: -0.125 }),
        ]);
        repo.existencias.mockResolvedValue([
            { idIngredient: 1, stock: 80.125, minStock: 5, ingredient: { name: 'Matcha inactivo', unit: 'kg', isActive: false } },
            { idIngredient: 2, stock: 9, minStock: 1, ingredient: { name: 'Vaso', unit: 'pz', isActive: true } },
        ]);
        const csv = await service.exportarInventario(filtros, usuario);
        expect(csv).toBe(cabecera +
            '\r\n1,2026-12-01,2026-12-03,1,Matcha inactivo,kg,no,80.125,5,0,0.125,100.5,20.375,3' +
            '\r\n1,2026-12-01,2026-12-03,2,Vaso,pz,si,9,1,0,0,0,0,0');
        expect(repo.existencias).toHaveBeenCalledWith(1);
    });
});
