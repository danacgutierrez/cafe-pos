import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { USUARIO_REPOSITORY } from '../auth/dominio/usuario.repository';
import { Rol } from '../auth/dominio/usuario';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { JwtStrategy } from '../auth/jwt.strategy';
import { SobreInterceptor } from '../comun/interceptores/sobre.interceptor';
import { REPORTES_REPOSITORY } from './dominio/reportes.repository';
import { ReportesController } from './reportes.controller';
import { ReportesService } from './reportes.service';

describe('HU A7 y A8 · reportes vía HTTP', () => {
    let app: INestApplication;
    let jwt: JwtService;
    const repo = {
        cuentaDelUsuario: jest.fn(), existeSucursal: jest.fn(), ordenes: jest.fn(), movimientos: jest.fn(), existencias: jest.fn(),
    };
    const cuentas = [Rol.admin, Rol.staff, Rol.client].map((rol, i) => ({
        id: i + 1, correo: `${rol}@cafe.test`, rol, isActive: true, tokenVersion: 0,
    }));
    const bandera = process.env.PANEL_STUBS;
    const cabecera = '\ufeffsucursal_id,desde,hasta,insumo_id,insumo,unidad,activo,existencia_actual,minimo_actual,consumo,merma,entradas,salidas,ajustes';
    const secreto = process.env.JWT_SECRET;

    beforeAll(async () => {
        process.env.JWT_SECRET = 'pruebas-reportes-no-produccion';
        const module = await Test.createTestingModule({
            imports: [PassportModule, JwtModule.register({ secret: process.env.JWT_SECRET })],
            controllers: [ReportesController],
            providers: [ReportesService, JwtStrategy,
                { provide: REPORTES_REPOSITORY, useValue: repo },
                { provide: USUARIO_REPOSITORY, useValue: { buscarPorId: (id: number) => Promise.resolve(cuentas.find(c => c.id === id)) } },
            ],
        }).compile();
        app = module.createNestApplication();
        const reflector = module.get(Reflector);
        app.useGlobalGuards(new JwtAuthGuard(reflector), new RolesGuard(reflector));
        app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true }));
        app.useGlobalInterceptors(new SobreInterceptor());
        await app.init();
        jwt = module.get(JwtService);
    });
    beforeEach(() => {
        process.env.PANEL_STUBS = 'false';
        jest.clearAllMocks();
        repo.cuentaDelUsuario.mockResolvedValue({ idLocation: 1, rol: Rol.admin, isActive: true });
        repo.existeSucursal.mockResolvedValue(true);
        repo.ordenes.mockResolvedValue([]);
        repo.movimientos.mockResolvedValue([]);
        repo.existencias.mockResolvedValue([]);
        cuentas.forEach(c => { c.isActive = true; c.tokenVersion = 0; });
    });
    afterAll(async () => {
        await app.close();
        if (bandera === undefined) delete process.env.PANEL_STUBS;
        else process.env.PANEL_STUBS = bandera;
        if (secreto === undefined) delete process.env.JWT_SECRET;
        else process.env.JWT_SECRET = secreto;
    });
    const auth = (id = 1, extra = {}) => `Bearer ${jwt.sign({ sub: id, correo: cuentas[id - 1].correo, rol: cuentas[id - 1].rol, tokenVersion: 0, ...extra })}`;

    it.each(['/reports/sales', '/reports/export?type=sales', '/reports/inventory', '/reports/export?type=inventory'])('exige sesión y rol admin en %s', async url => {
        await request(app.getHttpServer()).get(url).expect(401);
        for (const id of [2, 3]) await request(app.getHttpServer()).get(url).set('Authorization', auth(id)).expect(403);
        await request(app.getHttpServer()).get(url).set('Authorization', auth(1, { exp: 1 })).expect(401);
        expect(repo.ordenes).not.toHaveBeenCalled();
        expect(repo.movimientos).not.toHaveBeenCalled();
    });

    it('devuelve el contrato envuelto, con días vacíos y sucursal solicitada', async () => {
        const res = await request(app.getHttpServer()).get('/reports/sales?from=2026-12-01&to=2026-12-03&idLocation=2').set('Authorization', auth()).expect(200);
        expect(res.body.data).toMatchObject({ sales: 0, orders: 0, idLocation: 2 });
        expect(res.body.data.byDay).toHaveLength(3);
        expect(res.body.meta).toBeDefined();
    });

    it.each([
        'from=2026-02-30', 'from=2026-12-01T00:00:00Z',
        'from=2026-12-04&to=2026-12-03', 'from=2024-01-01&to=2026-12-03',
        'idLocation=1.5', 'idLocation=0', 'idLocation=-2', 'q=no-permitido',
    ])('valida filtros en JSON y CSV: %s', async query => {
        for (const url of [`/reports/sales?${query}`, `/reports/export?type=sales&${query}`, `/reports/inventory?${query}`, `/reports/export?type=inventory&${query}`]) {
            await request(app.getHttpServer()).get(url).set('Authorization', auth()).expect(400);
        }
        expect(repo.ordenes).not.toHaveBeenCalled();
    });

    it('responde 404 cuando la sucursal no existe', async () => {
        repo.existeSucursal.mockResolvedValue(false);
        await request(app.getHttpServer()).get('/reports/sales?idLocation=999').set('Authorization', auth()).expect(404);
    });

    it.each(['false', 'true'])('exporta CSV real sin sobre, incluso con PANEL_STUBS=%s', async flag => {
        process.env.PANEL_STUBS = flag;
        const res = await request(app.getHttpServer()).get('/reports/export?type=sales&from=2026-12-03&to=2026-12-03').set('Authorization', auth()).expect(200);
        expect(res.headers['content-type']).toContain('text/csv');
        expect(res.headers['content-disposition']).toContain('reporte-sales.csv');
        expect(res.text).toContain('fecha,ventas,ordenes\r\n2026-12-03,0.00,0');
        expect(res.text).not.toContain('inventoryStub');
        expect(repo.ordenes).toHaveBeenCalledTimes(1);
    });

    it.each(['false', 'true'])('HU A8 responde con historial real y CSV con PANEL_STUBS=%s', async flag => {
        process.env.PANEL_STUBS = flag;
        repo.movimientos.mockResolvedValue([{
            idIngredient: 3, movementType: 'SALE', reason: null, quantity: -0.125,
            ingredient: { name: 'Matcha', unit: 'kg' },
        }]);
        const query = 'from=2026-12-01&to=2026-12-03&idLocation=2';
        const json = await request(app.getHttpServer()).get(`/reports/inventory?${query}`).set('Authorization', auth()).expect(200);
        expect(json.body.data).toEqual({
            from: '2026-12-01', to: '2026-12-03', idLocation: 2,
            consumption: [{ idIngredient: 3, name: 'Matcha', unit: 'kg', consumed: 0.125 }],
            waste: [], adjustments: { count: 0, totalIn: 0, totalOut: 0 },
        });
        expect(json.body.meta).toBeDefined();
        const csv = await request(app.getHttpServer()).get(`/reports/export?type=inventory&${query}`).set('Authorization', auth()).expect(200);
        expect(csv.headers['content-type']).toContain('text/csv');
        expect(csv.headers['content-disposition']).toContain('reporte-inventory.csv');
        expect(csv.text).toBe(cabecera + '\r\n2,2026-12-01,2026-12-03,3,Matcha,kg,,,,0.125,0,0,0,0');
        expect(repo.movimientos).toHaveBeenCalledWith(2, new Date('2026-12-01T07:00:00Z'), new Date('2026-12-04T07:00:00Z'));
        expect(repo.ordenes).not.toHaveBeenCalled();
    });

    it('rechaza tipo ausente o desconocido', async () => {
        for (const query of ['', '?type=other']) await request(app.getHttpServer()).get(`/reports/export${query}`).set('Authorization', auth()).expect(400);
    });

    it('JSON y CSV coinciden para un reporte con ventas reales y varios métodos de pago', async () => {
        repo.ordenes.mockResolvedValue([{
            createdAt: new Date('2026-12-02T23:59:59.999Z'), total: 125.5,
            status: 'READY', rejectionReason: null,
            payments: [
                { method: 'CARD', amount: 125.5, status: 'REJECTED' },
                { method: 'CASH', amount: 100, status: 'APPROVED' },
                { method: 'TRANSFER', amount: 25.5, status: 'APPROVED' },
            ],
            orderDetails: [{ idBeverage: 8, quantity: 2, beverage: { name: 'Chai' } }],
        }]);
        const query = 'from=2026-12-01&to=2026-12-03&idLocation=1';
        const json = await request(app.getHttpServer()).get(`/reports/sales?${query}`).set('Authorization', auth()).expect(200);
        const csv = await request(app.getHttpServer()).get(`/reports/export?type=sales&${query}`).set('Authorization', auth()).expect(200);
        const reporte = json.body.data;
        expect(reporte).toMatchObject({ sales: 125.5, orders: 1, averageTicket: 125.5 });
        expect(reporte.topProducts).toEqual([{ idBeverage: 8, name: 'Chai', units: 2 }]);
        expect(csv.text.replace(/^\ufeff/, '').split('\r\n')).toEqual([
            'fecha,ventas,ordenes',
            ...reporte.byDay.map((d: { date: string; total: number; orders: number }) => `${d.date},${d.total.toFixed(2)},${d.orders}`),
        ]);
    });

    it.each(['/reports/sales', '/reports/export?type=sales', '/reports/inventory', '/reports/export?type=inventory'])('rechaza cuenta desactivada y token revocado en %s', async url => {
        const tokenAnterior = auth();
        cuentas[0].isActive = false;
        await request(app.getHttpServer()).get(url).set('Authorization', tokenAnterior).expect(401);
        cuentas[0].isActive = true;
        cuentas[0].tokenVersion = 1;
        await request(app.getHttpServer()).get(url).set('Authorization', tokenAnterior).expect(401);
        expect(repo.ordenes).not.toHaveBeenCalled();
    });

    it('rechaza el acceso si el admin perdió el rol después de emitir su JWT', async () => {
        repo.cuentaDelUsuario.mockResolvedValue({ rol: Rol.staff, isActive: true, idLocation: 1 });
        for (const url of ['/reports/sales', '/reports/export?type=sales', '/reports/inventory', '/reports/export?type=inventory']) {
            await request(app.getHttpServer()).get(url).set('Authorization', auth()).expect(403);
        }
        expect(repo.ordenes).not.toHaveBeenCalled();
    });

    it.each(['from=2026-12-01&from=2026-12-02', 'idLocation[]=1', 'idLocation=9007199254740992'])('rechaza filtros repetidos, arreglos o IDs inseguros: %s', async query => {
        for (const url of [`/reports/sales?${query}`, `/reports/inventory?${query}`, `/reports/export?type=inventory&${query}`]) {
            await request(app.getHttpServer()).get(url).set('Authorization', auth()).expect(400);
        }
        expect(repo.ordenes).not.toHaveBeenCalled();
        expect(repo.movimientos).not.toHaveBeenCalled();
    });

    it.each(['/reports/inventory', '/reports/export?type=inventory'])('HU A8 no consulta movimientos de una sucursal inexistente en %s', async url => {
        repo.existeSucursal.mockResolvedValue(false);
        await request(app.getHttpServer()).get(`${url}${url.includes('?') ? '&' : '?'}idLocation=999`).set('Authorization', auth()).expect(404);
        expect(repo.movimientos).not.toHaveBeenCalled();
    });

    it.each(['/reports/inventory', '/reports/export?type=inventory'])('HU A8 exige sucursal y permite elegirla explícitamente en %s', async url => {
        repo.cuentaDelUsuario.mockResolvedValue({ idLocation: null, rol: Rol.admin, isActive: true });
        await request(app.getHttpServer()).get(url).set('Authorization', auth()).expect(403);
        expect(repo.movimientos).not.toHaveBeenCalled();
        await request(app.getHttpServer()).get(`${url}${url.includes('?') ? '&' : '?'}idLocation=2`).set('Authorization', auth()).expect(200);
        expect(repo.movimientos.mock.calls[0][0]).toBe(2);
    });

    it('HU A8 mantiene el contrato vacío y exporta solo encabezados sin JSON', async () => {
        const json = await request(app.getHttpServer()).get('/reports/inventory?from=2026-12-03&to=2026-12-03').set('Authorization', auth()).expect(200);
        expect(json.body.data).toEqual({ from: '2026-12-03', to: '2026-12-03', idLocation: 1,
            consumption: [], waste: [], adjustments: { count: 0, totalIn: 0, totalOut: 0 } });
        const csv = await request(app.getHttpServer()).get('/reports/export?type=inventory&from=2026-12-03&to=2026-12-03').set('Authorization', auth()).expect(200);
        expect(csv.text).toBe(cabecera);
        expect(csv.headers['content-type']).toContain('text/csv');
    });

    it('HU A8 responde consumo, merma del panel y ajustes con las mismas cantidades en CSV', async () => {
        const base = { idIngredient: 1, ingredient: { name: 'Café', unit: 'kg' }, reason: null };
        repo.movimientos.mockResolvedValue([
            { ...base, movementType: 'SALE', quantity: -0.125 },
            { ...base, movementType: 'SALE', quantity: -0.2 },
            { ...base, movementType: 'ADJUSTMENT', reason: 'WASTE', quantity: -0.05 },
            { ...base, movementType: 'ENTRY', quantity: 5 },
            { ...base, movementType: 'RETURN', quantity: 0.1 },
        ]);
        const query = 'from=2026-12-01&to=2026-12-03';
        const json = await request(app.getHttpServer()).get(`/reports/inventory?${query}`).set('Authorization', auth()).expect(200);
        expect(json.body.data.consumption).toEqual([{ idIngredient: 1, name: 'Café', unit: 'kg', consumed: 0.325 }]);
        expect(json.body.data.waste).toEqual([{ idIngredient: 1, name: 'Café', unit: 'kg', quantity: 0.05 }]);
        expect(json.body.data.adjustments).toEqual({ count: 3, totalIn: 5.1, totalOut: 0.05 });
        const csv = await request(app.getHttpServer()).get(`/reports/export?type=inventory&${query}`).set('Authorization', auth()).expect(200);
        expect(csv.text).toBe(cabecera + '\r\n1,2026-12-01,2026-12-03,1,Café,kg,,,,0.325,0.05,5.1,0.05,3');
    });
});
