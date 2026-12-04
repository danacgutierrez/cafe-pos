// Pruebas unitarias de HU 4 · Gestionar staff (PersonalService).
import {
    BadRequestException,
    ConflictException,
    ForbiddenException,
    NotFoundException,
} from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { Rol, type PayloadJwt } from '../auth/dominio/usuario';
import { PersonalService } from './personal.service';

jest.mock('../prisma/prisma.service', () => ({
    PrismaService: class PrismaService {},
}));

const admin = (overrides: Partial<PayloadJwt> = {}): PayloadJwt => ({
    sub: 1,
    correo: 'admin@itson.mx',
    rol: Rol.admin,
    idClient: null,
    ...overrides,
});

function crearPrisma() {
    const prisma: any = {
        usuario: {
            findUnique: jest.fn(),
            findFirst: jest.fn(),
            findMany: jest.fn().mockResolvedValue([]),
            create: jest.fn(),
            update: jest.fn(),
        },
        location: {
            findUnique: jest.fn().mockResolvedValue({ id: 1, name: 'Sucursal Centro' }),
        },
    };
    prisma.usuario.findUnique.mockImplementation(async ({ where }: any) => {
        if (where.id === 1) {
            return {
                id: 1,
                correo: 'admin@itson.mx',
                rol: Rol.admin,
                name: 'Luis Pérez',
                phone: '6441000001',
                isActive: true,
                idLocation: 1,
                lastLoginAt: null,
                mustChangePassword: false,
                tokenVersion: 0,
                location: { id: 1, name: 'Sucursal Centro' },
            };
        }
        return null;
    });
    return prisma;
}

function crearServicio(prisma: any = crearPrisma()) {
    const auditoria = { registrarPorUsuario: jest.fn().mockResolvedValue(undefined) };
    const service = new PersonalService(prisma, auditoria as any);
    return { service, prisma, auditoria };
}

describe('PersonalService · HU 4 (Gestionar staff)', () => {
    describe('list', () => {
        it('lista el personal de la sucursal del admin con filtros status y q', async () => {
            const { service, prisma } = crearServicio();
            const acceso = new Date('2026-12-03T12:00:00Z');
            prisma.usuario.findMany.mockResolvedValue([
                {
                    id: 2,
                    correo: 'barista@itson.mx',
                    rol: Rol.staff,
                    name: 'Ana Torres',
                    phone: '6441000002',
                    isActive: true,
                    idLocation: 1,
                    lastLoginAt: acceso,
                    mustChangePassword: false,
                    location: { id: 1, name: 'Sucursal Centro' },
                },
            ]);

            const res = await service.list({ status: 'active', q: 'Ana' }, admin());

            expect(prisma.usuario.findMany).toHaveBeenCalledWith(
                expect.objectContaining({
                    where: expect.objectContaining({
                        idLocation: 1,
                        isActive: true,
                    }),
                }),
            );
            expect(res).toEqual([
                {
                    id: 2,
                    name: 'Ana Torres',
                    email: 'barista@itson.mx',
                    phone: '6441000002',
                    role: 'staff',
                    isActive: true,
                    idLocation: 1,
                    locationName: 'Sucursal Centro',
                    lastLoginAt: acceso.toISOString(),
                    mustChangePassword: false,
                },
            ]);
        });

        it('permite consultar otra sucursal si existe y rechaza si no existe', async () => {
            const { service, prisma } = crearServicio();
            prisma.location.findUnique.mockResolvedValueOnce({ id: 2, name: 'Sucursal Norte' });

            await service.list({ idLocation: '2' }, admin());
            expect(prisma.usuario.findMany).toHaveBeenCalledWith(
                expect.objectContaining({
                    where: expect.objectContaining({ idLocation: 2 }),
                }),
            );

            prisma.location.findUnique.mockResolvedValueOnce(null);
            await expect(service.list({ idLocation: '99' }, admin())).rejects.toBeInstanceOf(
                NotFoundException,
            );
        });

        it('rechaza idLocation inválido con 400 y admin sin sucursal con 403', async () => {
            const { service, prisma } = crearServicio();

            await expect(service.list({ idLocation: 'abc' }, admin())).rejects.toBeInstanceOf(
                BadRequestException,
            );

            prisma.usuario.findUnique.mockResolvedValueOnce({ id: 1, idLocation: null });
            await expect(service.list({}, admin())).rejects.toBeInstanceOf(
                ForbiddenException,
            );
        });
    });

    describe('create', () => {
        it('crea una cuenta staff en la sucursal del admin con contraseña temporal hasheada y auditoría', async () => {
            const { service, prisma, auditoria } = crearServicio();
            prisma.usuario.create.mockImplementation(async ({ data }: any) => ({
                id: 5,
                ...data,
                location: { id: 1, name: 'Sucursal Centro' },
            }));

            const creado = await service.create(
                {
                    name: '  Rosa Félix  ',
                    email: 'Rosa@MiMaMatcha.mx',
                    phone: '6441000006',
                    temporaryPassword: 'temporal-2026',
                },
                admin(),
            );

            const payloadCreate = prisma.usuario.create.mock.calls[0][0].data;
            expect(payloadCreate.correo).toBe('rosa@mimamatcha.mx');
            expect(payloadCreate.rol).toBe(Rol.staff);
            expect(payloadCreate.idLocation).toBe(1);
            expect(payloadCreate.mustChangePassword).toBe(true);
            expect(payloadCreate.isActive).toBe(true);
            expect(payloadCreate.tokenVersion).toBe(0);
            expect(await bcrypt.compare('temporal-2026', payloadCreate.passwordHash)).toBe(true);

            expect(auditoria.registrarPorUsuario).toHaveBeenCalledWith(
                expect.objectContaining({ sub: 1 }),
                'STAFF',
                'Dio de alta staff',
                'Rosa Félix',
                'Rol Staff',
                1,
            );
            expect(creado).toMatchObject({
                id: 5,
                name: 'Rosa Félix',
                email: 'rosa@mimamatcha.mx',
                phone: '6441000006',
                role: 'staff',
                isActive: true,
                idLocation: 1,
                locationName: 'Sucursal Centro',
                mustChangePassword: true,
            });
        });

        it('rechaza correo duplicado (409) y nombre vacío (400)', async () => {
            const { service, prisma } = crearServicio();

            await expect(
                service.create(
                    {
                        name: '   ',
                        email: 'rosa@mimamatcha.mx',
                        phone: '6441000006',
                        temporaryPassword: 'temporal-2026',
                    },
                    admin(),
                ),
            ).rejects.toBeInstanceOf(BadRequestException);

            prisma.usuario.findUnique.mockImplementation(async ({ where }: any) => {
                if (where.id === 1) return { id: 1, idLocation: 1, rol: Rol.admin };
                if (where.correo === 'rosa@mimamatcha.mx') return { id: 9, correo: 'rosa@mimamatcha.mx' };
                return null;
            });

            await expect(
                service.create(
                    {
                        name: 'Rosa Félix',
                        email: 'rosa@mimamatcha.mx',
                        phone: '6441000006',
                        temporaryPassword: 'temporal-2026',
                    },
                    admin(),
                ),
            ).rejects.toBeInstanceOf(ConflictException);
        });
    });

    describe('update', () => {
        it('edita datos de contacto del staff en la misma sucursal y registra auditoría', async () => {
            const { service, prisma, auditoria } = crearServicio();
            prisma.usuario.findUnique.mockImplementation(async ({ where }: any) => {
                if (where.id === 1) return { id: 1, idLocation: 1, rol: Rol.admin };
                if (where.id === 3) {
                    return {
                        id: 3,
                        correo: 'diego@mimamatcha.mx',
                        rol: Rol.staff,
                        name: 'Diego Ramos',
                        phone: '6441000003',
                        isActive: true,
                        idLocation: 1,
                        lastLoginAt: null,
                        mustChangePassword: true,
                        location: { id: 1, name: 'Sucursal Centro' },
                    };
                }
                return null;
            });
            prisma.usuario.findFirst.mockResolvedValue(null);
            prisma.usuario.update.mockResolvedValue({
                id: 3,
                correo: 'diego.nuevo@mimamatcha.mx',
                rol: Rol.staff,
                name: 'Diego R.',
                phone: '6449999999',
                isActive: true,
                idLocation: 1,
                lastLoginAt: null,
                mustChangePassword: true,
                location: { id: 1, name: 'Sucursal Centro' },
            });

            const res = await service.update(
                3,
                { name: 'Diego R.', email: 'Diego.Nuevo@MiMaMatcha.mx', phone: '6449999999' },
                admin(),
            );

            expect(prisma.usuario.update).toHaveBeenCalledWith(
                expect.objectContaining({
                    where: { id: 3 },
                    data: {
                        name: 'Diego R.',
                        correo: 'diego.nuevo@mimamatcha.mx',
                        phone: '6449999999',
                    },
                }),
            );
            expect(auditoria.registrarPorUsuario).toHaveBeenCalledWith(
                expect.objectContaining({ sub: 1 }),
                'STAFF',
                'Editó staff',
                'Diego R.',
                'Datos de contacto',
                1,
            );
            expect(res.phone).toBe('6449999999');
        });

        it('rechaza correo duplicado (409), cliente o inexistente (404) y staff de otra sucursal (403)', async () => {
            const { service, prisma } = crearServicio();
            prisma.usuario.findUnique.mockImplementation(async ({ where }: any) => {
                if (where.id === 1) return { id: 1, idLocation: 1, rol: Rol.admin };
                if (where.id === 3) return { id: 3, rol: Rol.staff, idLocation: 1 };
                if (where.id === 5) return { id: 5, rol: Rol.staff, idLocation: 2 };
                if (where.id === 8) return { id: 8, rol: Rol.client, idLocation: null };
                return null;
            });

            prisma.usuario.findFirst.mockResolvedValueOnce({ id: 2, correo: 'otro@itson.mx' });
            await expect(service.update(3, { email: 'otro@itson.mx' }, admin())).rejects.toBeInstanceOf(
                ConflictException,
            );

            await expect(service.update(5, { phone: '6440000000' }, admin())).rejects.toBeInstanceOf(
                ForbiddenException,
            );

            await expect(service.update(8, { phone: '6440000000' }, admin())).rejects.toBeInstanceOf(
                NotFoundException,
            );

            await expect(service.update(999, { phone: '6440000000' }, admin())).rejects.toBeInstanceOf(
                NotFoundException,
            );
        });
    });

    describe('setActive', () => {
        it('desactiva staff incrementando tokenVersion para invalidar sesiones y registra auditoría', async () => {
            const { service, prisma, auditoria } = crearServicio();
            prisma.usuario.findUnique.mockImplementation(async ({ where }: any) => {
                if (where.id === 1) return { id: 1, idLocation: 1, rol: Rol.admin };
                if (where.id === 4) {
                    return {
                        id: 4,
                        correo: 'paola@mimamatcha.mx',
                        rol: Rol.staff,
                        name: 'Paola Cruz',
                        phone: '6441000004',
                        isActive: true,
                        idLocation: 1,
                        location: { id: 1, name: 'Sucursal Centro' },
                    };
                }
                return null;
            });
            prisma.usuario.update.mockResolvedValue({
                id: 4,
                correo: 'paola@mimamatcha.mx',
                rol: Rol.staff,
                name: 'Paola Cruz',
                phone: '6441000004',
                isActive: false,
                idLocation: 1,
                lastLoginAt: null,
                mustChangePassword: false,
                location: { id: 1, name: 'Sucursal Centro' },
            });

            const res = await service.setActive(4, false, admin());

            expect(prisma.usuario.update).toHaveBeenCalledWith(
                expect.objectContaining({
                    where: { id: 4 },
                    data: {
                        isActive: false,
                        tokenVersion: { increment: 1 },
                    },
                }),
            );
            expect(auditoria.registrarPorUsuario).toHaveBeenCalledWith(
                expect.objectContaining({ sub: 1 }),
                'STAFF',
                'Desactivó staff',
                'Paola Cruz',
                'Estado → Inactivo',
                1,
            );
            expect(res.isActive).toBe(false);
        });

        it('impide que el admin desactive su propia cuenta (409)', async () => {
            const { service, prisma } = crearServicio();

            await expect(service.setActive(1, false, admin())).rejects.toBeInstanceOf(
                ConflictException,
            );
            expect(prisma.usuario.update).not.toHaveBeenCalled();
        });
    });
});
