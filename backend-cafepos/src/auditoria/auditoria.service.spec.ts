import { BadRequestException } from '@nestjs/common';
import { Rol, type PayloadJwt } from '../auth/dominio/usuario';
import { PrismaService } from '../prisma/prisma.service';
import { AuditoriaService } from './auditoria.service';

jest.mock('../prisma/prisma.service', () => ({ PrismaService: class PrismaService {} }));

describe('Historial: fecha final incluye todo el día local', () => {
    const usuario: PayloadJwt = { sub: 1, correo: 'admin@test.mx', rol: Rol.admin, idClient: null };
    const prisma = {
        usuario: { findUnique: jest.fn().mockResolvedValue({ idLocation: 1 }) },
        location: { findUnique: jest.fn().mockResolvedValue({ id: 1 }) },
        auditLog: { count: jest.fn().mockResolvedValue(0), findMany: jest.fn().mockResolvedValue([]) },
    };
    const service = new AuditoriaService(prisma as unknown as PrismaService);
    beforeEach(() => jest.clearAllMocks());

    it('listado y exportación usan el mismo intervalo semiabierto de Sonora', async () => {
        const q = { from: '2026-12-04', to: '2026-12-04', module: 'INVENTORY' as const };
        await service.list(q, usuario);
        await service.exportarCsv(q, usuario);
        const where = {
            idLocation: 1, module: 'INVENTORY',
            at: { gte: new Date('2026-12-04T07:00:00Z'), lt: new Date('2026-12-05T07:00:00Z') },
        };
        expect(prisma.auditLog.count).toHaveBeenCalledWith({ where });
        for (const [consulta] of prisma.auditLog.findMany.mock.calls) expect(consulta.where).toEqual(where);
    });
    it('rechaza rangos invertidos sin consultar el historial', async () => {
        await expect(service.list({ from: '2026-12-05', to: '2026-12-04' }, usuario)).rejects.toBeInstanceOf(BadRequestException);
        expect(prisma.auditLog.findMany).not.toHaveBeenCalled();
    });
});
