// A4: solicitudes HTTP con controlador/servicio reales, JWT y validación.
// Prisma se sustituye por datos en memoria: no toca la base de desarrollo.
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { Reflector } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { Rol } from '../auth/dominio/usuario';
import { USUARIO_REPOSITORY } from '../auth/dominio/usuario.repository';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { JwtStrategy } from '../auth/jwt.strategy';
import { PrismaService } from '../prisma/prisma.service';
import { PersonalController } from './personal.controller';
import { PersonalService } from './personal.service';

jest.mock('../prisma/prisma.service', () => ({ PrismaService: class PrismaService {} }));

process.env.JWT_SECRET = 'pruebas-http-a4-no-produccion';

describe('A4 · gestión de personal vía HTTP', () => {
    let app: INestApplication;
    let jwt: JwtService;
    let cuentas: any[];
    const auditoria = { registrarPorUsuario: jest.fn() };
    const account = (id: number, rol: Rol, overrides = {}) => ({
        id, rol, correo: `usuario${id}@cafe.test`, name: `Persona ${id}`,
        phone: '6441234567', idLocation: 1, isActive: true, tokenVersion: 0,
        lastLoginAt: null, mustChangePassword: false,
        location: { id: 1, name: 'Centro' }, ...overrides,
    });
    const prisma = {
        usuario: {
            findUnique: jest.fn(async ({ where }: any) => cuentas.find((c) => where.id ? c.id === where.id : c.correo === where.correo) ?? null),
            findFirst: jest.fn(async ({ where }: any) => cuentas.find((c) => c.correo === where.correo && c.id !== where.id.not) ?? null),
            findMany: jest.fn(async () => cuentas.filter((c) => c.rol !== Rol.client)),
            create: jest.fn(async ({ data }: any) => {
                const c = account(10, Rol.staff, data); cuentas.push(c); return c;
            }),
            update: jest.fn(async ({ where, data }: any) => {
                const c = cuentas.find((c) => c.id === where.id);
                const { tokenVersion, ...rest } = data;
                Object.assign(c, rest);
                if (tokenVersion?.increment) c.tokenVersion += tokenVersion.increment;
                return c;
            }),
        },
        location: { findUnique: jest.fn(async () => ({ id: 1, name: 'Centro' })) },
    };

    beforeAll(async () => {
        const module = await Test.createTestingModule({
            imports: [PassportModule, JwtModule.register({ secret: process.env.JWT_SECRET })],
            controllers: [PersonalController],
            providers: [PersonalService, JwtStrategy,
                { provide: PrismaService, useValue: prisma },
                { provide: AuditoriaService, useValue: auditoria },
                { provide: USUARIO_REPOSITORY, useValue: { buscarPorId: (id: number) => Promise.resolve(cuentas.find((c) => c.id === id) ?? null) } },
            ],
        }).compile();
        app = module.createNestApplication();
        const reflector = module.get(Reflector);
        app.useGlobalGuards(new JwtAuthGuard(reflector), new RolesGuard(reflector));
        app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true }));
        await app.init();
        jwt = module.get(JwtService);
    });
    beforeEach(() => {
        jest.clearAllMocks();
        cuentas = [account(1, Rol.admin), account(2, Rol.staff), account(3, Rol.client), account(4, Rol.staff, { idLocation: 2 }), account(5, Rol.admin)];
    });
    afterAll(async () => { await app.close(); });

    function token(id = 1, overrides = {}) {
        const c = cuentas.find((c) => c.id === id);
        return jwt.sign({ sub: id, correo: c.correo, rol: c.rol, idClient: null, tokenVersion: c.tokenVersion, ...overrides });
    }
    const alta = { name: 'Ana Torres', email: 'ana@cafe.test', phone: '6449876543', temporaryPassword: 'temporal-2026' };

    it('rechaza sin sesión (401)', async () => {
        await request(app.getHttpServer()).get('/staff').expect(401);
    });
    it.each([2, 3])('rechaza el rol de la cuenta %i en todos los endpoints (403)', async (id) => {
        const auth = `Bearer ${token(id)}`;
        await request(app.getHttpServer()).get('/staff').set('Authorization', auth).expect(403);
        await request(app.getHttpServer()).get('/staff/2').set('Authorization', auth).expect(403);
        await request(app.getHttpServer()).post('/staff').set('Authorization', auth).send(alta).expect(403);
        await request(app.getHttpServer()).patch('/staff/2').set('Authorization', auth).send({ name: 'X' }).expect(403);
        await request(app.getHttpServer()).patch('/staff/2/active').set('Authorization', auth).send({ isActive: false }).expect(403);
    });
    it('permite alta → detalle → edición → desactivación, sin exponer contraseña', async () => {
        const auth = `Bearer ${token()}`;
        const created = await request(app.getHttpServer()).post('/staff').set('Authorization', auth).send(alta).expect(201);
        expect(created.body).toMatchObject({ name: 'Ana Torres', role: 'staff', isActive: true });
        expect(created.body.passwordHash).toBeUndefined();
        expect(created.body.temporaryPassword).toBeUndefined();
        expect(cuentas.find((c) => c.id === 10).passwordHash).not.toBe(alta.temporaryPassword);
        await request(app.getHttpServer()).get('/staff/10').set('Authorization', auth).expect(200);
        const edited = await request(app.getHttpServer()).patch('/staff/10').set('Authorization', auth).send({ name: 'Ana nueva' }).expect(200);
        expect(edited.body.name).toBe('Ana nueva');
        const deactivated = await request(app.getHttpServer()).patch('/staff/10/active').set('Authorization', auth).send({ isActive: false }).expect(200);
        expect(deactivated.body.isActive).toBe(false);
        expect(cuentas.find((c) => c.id === 10).tokenVersion).toBe(1);
        expect(auditoria.registrarPorUsuario).toHaveBeenCalledTimes(3);
    });
    it('envía búsqueda y filtros al servicio y no filtra contraseñas', async () => {
        const res = await request(app.getHttpServer()).get('/staff?status=active&q=Persona').set('Authorization', `Bearer ${token()}`).expect(200);
        expect(prisma.usuario.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ idLocation: 1, isActive: true, OR: expect.any(Array) }) }));
        expect(res.body[0].passwordHash).toBeUndefined();
    });
    it.each([
        { ...alta, email: 'incorrecto' },
        { ...alta, name: '' },
        { ...alta, phone: 'abcdefghi' },
        { ...alta, temporaryPassword: 'corta' },
        { ...alta, temporaryPassword: 'é'.repeat(40) },
        { ...alta, role: 'admin' },
        { ...alta, idLocation: 2 },
    ])('rechaza campos inválidos o escalamiento de permisos: %j', async (body) => {
        await request(app.getHttpServer()).post('/staff').set('Authorization', `Bearer ${token()}`).send(body).expect(400);
        expect(prisma.usuario.create).not.toHaveBeenCalled();
    });
    it('rechaza correo duplicado con motivo (409)', async () => {
        const res = await request(app.getHttpServer()).post('/staff').set('Authorization', `Bearer ${token()}`).send({ ...alta, email: cuentas[1].correo }).expect(409);
        expect(res.body.message).toMatch(/correo/i);
    });
    it('devuelve 404 para cuenta inexistente o cliente y 400 para id inválido', async () => {
        const auth = `Bearer ${token()}`;
        for (const id of [999, 3]) await request(app.getHttpServer()).get(`/staff/${id}`).set('Authorization', auth).expect(404);
        await request(app.getHttpServer()).get('/staff/abc').set('Authorization', auth).expect(400);
    });
    it('no permite editar otro administrador ni personal de otra sucursal', async () => {
        for (const id of [4, 5]) await request(app.getHttpServer()).patch(`/staff/${id}`).set('Authorization', `Bearer ${token()}`).send({ name: 'Cambio' }).expect(403);
    });
    it('impide la autodesactivación (409)', async () => {
        await request(app.getHttpServer()).patch('/staff/1/active').set('Authorization', `Bearer ${token()}`).send({ isActive: false }).expect(409);
    });
    it('rechaza administrador desactivado aunque conserve un JWT firmado', async () => {
        const old = token();
        cuentas[0].isActive = false;
        await request(app.getHttpServer()).get('/staff').set('Authorization', `Bearer ${old}`).expect(401);
    });
    it('el servicio no permite administrar con un rol obsoleto en el token', async () => {
        const old = token();
        cuentas[0].rol = Rol.staff;
        await request(app.getHttpServer()).post('/staff').set('Authorization', `Bearer ${old}`).send(alta).expect(403);
        expect(prisma.usuario.create).not.toHaveBeenCalled();
    });
    it('invalida el token anterior al desactivar y no lo recupera al reactivar', async () => {
        const old = token(2);
        const auth = `Bearer ${token()}`;
        await request(app.getHttpServer()).patch('/staff/2/active').set('Authorization', auth).send({ isActive: false }).expect(200);
        // Antes de desactivar, este token habría devuelto 403 (rol staff), no 401.
        await request(app.getHttpServer()).get('/staff').set('Authorization', `Bearer ${old}`).expect(401);
        await request(app.getHttpServer()).patch('/staff/2/active').set('Authorization', auth).send({ isActive: true }).expect(200);
        await request(app.getHttpServer()).get('/staff').set('Authorization', `Bearer ${old}`).expect(401);
    });
});
