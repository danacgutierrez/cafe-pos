// Bitácora real del panel (RN-49/RN-50).
//
// Cada acción sensible deja una fila en audit_log. El registro nunca se
// edita ni se borra: solo se agregan entradas.
import {
    BadRequestException,
    ForbiddenException,
    Injectable,
    NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { Rol, type PayloadJwt } from '../auth/dominio/usuario';
import { AuditQueryDto } from '../panel/contrato/administracion.dto';
import type {
    AuditEntry,
    AuditModule,
    Pagina,
} from '../panel/contrato/respuestas';

export interface NuevoRegistroAuditoria {
    usuario?: PayloadJwt;
    idUser?: number;
    userName: string;
    userRole: string;
    module: AuditModule;
    action: string;
    reference: string;
    details?: string | null;
    idLocation?: number;
}

@Injectable()
export class AuditoriaService {
    constructor(private readonly prisma: PrismaService) {}

    // Escribe una entrada. Los servicios de órdenes/inventario la llaman
    // después de aplicar el cambio.
    async registrar(datos: NuevoRegistroAuditoria): Promise<void> {
        const idLocation = datos.idLocation ?? (datos.usuario
            ? await this.sucursalDelUsuario(datos.usuario)
            : 1);

        await this.prisma.auditLog.create({
            data: {
                idUser: datos.idUser ?? datos.usuario?.sub ?? null,
                userName: datos.userName,
                userRole: datos.userRole,
                module: datos.module,
                action: datos.action,
                reference: datos.reference,
                details: datos.details ?? null,
                idLocation,
            },
        });
    }

    // Azúcar para los servicios que tienen el PayloadJwt a la mano.
    async registrarPorUsuario(
        usuario: PayloadJwt,
        module: AuditModule,
        action: string,
        reference: string,
        details?: string | null,
        idLocation?: number,
    ): Promise<void> {
        const sucursal = idLocation ?? await this.sucursalDelUsuario(usuario);
        await this.registrar({
            usuario,
            userName: usuario.correo,
            userRole: usuario.rol,
            module,
            action,
            reference,
            details,
            idLocation: sucursal,
        });
    }

    async list(q: AuditQueryDto, usuario: PayloadJwt): Promise<Pagina<AuditEntry>> {
        const idLocation = await this.sucursalDe(usuario, q.idLocation);
        const where = this.filtros(q, idLocation);

        const page = this.numeroPositivo(q.page, 1);
        const pageSize = Math.min(this.numeroPositivo(q.pageSize, 50), 200);

        const [total, filas] = await Promise.all([
            this.prisma.auditLog.count({ where }),
            this.prisma.auditLog.findMany({
                where,
                orderBy: [{ at: 'desc' }, { id: 'desc' }],
                skip: (page - 1) * pageSize,
                take: pageSize,
            }),
        ]);

        return {
            items: filas.map((fila) => this.aEntrada(fila)),
            total,
            page,
            pageSize,
        };
    }

    // GET /audit-log/export: mismo filtro, en CSV.
    async exportarCsv(q: AuditQueryDto, usuario: PayloadJwt): Promise<string> {
        const idLocation = await this.sucursalDe(usuario, q.idLocation);

        const filas = await this.prisma.auditLog.findMany({
            where: this.filtros(q, idLocation),
            orderBy: [{ at: 'desc' }, { id: 'desc' }],
        });

        const lineas = filas.map((fila) => [
            fila.at.toISOString(),
            fila.userName,
            fila.userRole,
            fila.module,
            fila.action,
            fila.reference,
            fila.details,
        ]);

        return this.csv([
            ['fecha', 'usuario', 'rol', 'modulo', 'accion', 'referencia', 'detalle'],
            ...lineas,
        ]);
    }

    private filtros(q: AuditQueryDto, idLocation: number) {
        const texto = q.q?.trim();

        return {
            idLocation,
            ...(q.module ? { module: q.module } : {}),
            ...(q.idUser ? { idUser: Number(q.idUser) } : {}),
            ...(q.from || q.to
                ? {
                      at: {
                          ...(q.from ? { gte: this.inicioDelDia(q.from) } : {}),
                          ...(q.to ? { lte: this.finDelDia(q.to) } : {}),
                      },
                  }
                : {}),
            ...(texto
                ? {
                      OR: [
                          { action: { contains: texto } },
                          { reference: { contains: texto } },
                          { details: { contains: texto } },
                          { userName: { contains: texto } },
                      ],
                  }
                : {}),
        };
    }

    private aEntrada(fila: {
        id: number;
        at: Date;
        idUser: number | null;
        userName: string;
        userRole: string;
        module: string;
        action: string;
        reference: string;
        details: string | null;
        idLocation: number;
    }): AuditEntry {
        return {
            id: fila.id,
            at: fila.at.toISOString(),
            user: {
                id: fila.idUser ?? 0,
                name: fila.userName,
                role: fila.userRole === Rol.admin ? 'admin' : 'staff',
            },
            module: fila.module as AuditModule,
            action: fila.action,
            reference: fila.reference,
            details: fila.details ?? '',
            idLocation: fila.idLocation,
        };
    }

    // Solo admin. Sin idLocation usa la sucursal del usuario; si el admin
    // pide otra, se valida que exista.
    private async sucursalDe(usuario: PayloadJwt, solicitada?: string): Promise<number> {
        if (solicitada !== undefined &&
            (!Number.isInteger(Number(solicitada)) || Number(solicitada) <= 0)) {
            throw new BadRequestException('Sucursal invalida.');
        }

        const cuenta = await this.prisma.usuario.findUnique({
            where: { id: usuario.sub },
        });

        if (!cuenta || !cuenta.idLocation) {
            throw new ForbiddenException('Usuario sin sucursal asignada.');
        }

        const idLocation = solicitada !== undefined
            ? Number(solicitada)
            : cuenta.idLocation;

        const location = await this.prisma.location.findUnique({
            where: { id: idLocation },
        });

        if (!location) {
            throw new NotFoundException('Sucursal no encontrada.');
        }

        return idLocation;
    }

    private async sucursalDelUsuario(usuario: PayloadJwt): Promise<number> {
        const cuenta = await this.prisma.usuario.findUnique({
            where: { id: usuario.sub },
        });
        return cuenta?.idLocation ?? 1;
    }

    private numeroPositivo(valor: string | undefined, porDefecto: number): number {
        const numero = valor === undefined ? porDefecto : Number(valor);
        return Number.isSafeInteger(numero) && numero > 0 ? numero : porDefecto;
    }

    private inicioDelDia(fecha: string): Date {
        const d = new Date(fecha);
        d.setHours(0, 0, 0, 0);
        return d;
    }

    private finDelDia(fecha: string): Date {
        const d = new Date(fecha);
        d.setHours(23, 59, 59, 999);
        return d;
    }

    private csv(filas: (string | number | null)[][]): string {
        const celda = (v: string | number | null) => {
            const t = v === null ? '' : String(v);
            return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
        };
        return '\ufeff' + filas.map((fila) => fila.map(celda).join(',')).join('\n');
    }
}
