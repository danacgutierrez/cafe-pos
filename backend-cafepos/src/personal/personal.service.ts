import {
    BadRequestException,
    ConflictException,
    ForbiddenException,
    Injectable,
    NotFoundException,
} from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { Rol, type PayloadJwt } from '../auth/dominio/usuario';
import {
    ActiveQueryDto,
    CreateStaffDto,
    UpdateStaffDto,
} from '../panel/contrato/administracion.dto';
import type { StaffMember } from '../panel/contrato/respuestas';
import { PrismaService } from '../prisma/prisma.service';

const VUELTAS_BCRYPT = 10;

@Injectable()
export class PersonalService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly auditoria: AuditoriaService,
    ) {}

    private async cuentaAdmin(usuario: PayloadJwt) {
        const cuenta = await this.prisma.usuario.findUnique({
            where: { id: usuario.sub },
        });

        if (!cuenta || cuenta.isActive === false || cuenta.rol !== Rol.admin || usuario.rol !== Rol.admin) {
            throw new ForbiddenException('Solo un administrador activo puede gestionar staff.');
        }

        if (!cuenta.idLocation) {
            throw new ForbiddenException('Usuario sin sucursal asignada.');
        }

        return cuenta;
    }

    private async sucursalConsulta(
        propia: number,
        solicitada?: string,
    ): Promise<number> {
        if (solicitada === undefined || solicitada === '') {
            return propia;
        }

        const id = Number(solicitada);
        if (!Number.isSafeInteger(id) || id <= 0) {
            throw new BadRequestException('Sucursal invalida.');
        }

        const location = await this.prisma.location.findUnique({
            where: { id },
        });

        if (!location) {
            throw new NotFoundException('Sucursal no encontrada.');
        }

        return id;
    }

    private async buscarPersonalEnSucursal(
        id: number,
        idLocationAdmin: number,
        idAdmin: number,
    ) {
        const target = await this.prisma.usuario.findUnique({
            where: { id },
            include: { location: true },
        });

        if (!target || target.rol === Rol.client) {
            throw new NotFoundException('Personal no encontrado.');
        }

        if (target.idLocation !== idLocationAdmin) {
            throw new ForbiddenException(
                'No puedes gestionar personal de otra sucursal.',
            );
        }

        if (target.rol === Rol.admin && target.id !== idAdmin) {
            throw new ForbiddenException(
                'No puedes modificar otra cuenta de administrador.',
            );
        }

        return target;
    }

    private aStaff(u: {
        id: number;
        correo: string;
        rol: string;
        name: string | null;
        phone: string | null;
        isActive: boolean;
        idLocation: number | null;
        lastLoginAt: Date | null;
        mustChangePassword: boolean;
        location: { id: number; name: string } | null;
    }): StaffMember {
        return {
            id: u.id,
            name: u.name?.trim() || u.correo.split('@')[0],
            email: u.correo,
            phone: u.phone ?? '',
            role: u.rol === Rol.admin ? 'admin' : 'staff',
            isActive: u.isActive,
            idLocation: u.idLocation ?? 1,
            locationName: u.location?.name ?? 'Sucursal',
            lastLoginAt: u.lastLoginAt ? u.lastLoginAt.toISOString() : null,
            mustChangePassword: u.mustChangePassword,
        };
    }

    async list(q: ActiveQueryDto, usuario: PayloadJwt): Promise<StaffMember[]> {
        const admin = await this.cuentaAdmin(usuario);
        const idLocation = await this.sucursalConsulta(
            admin.idLocation!,
            q.idLocation,
        );
        const texto = q.q?.trim();

        const filas = await this.prisma.usuario.findMany({
            where: {
                idLocation,
                rol: { in: [Rol.staff, Rol.admin] },
                ...(q.status ? { isActive: q.status === 'active' } : {}),
                ...(texto
                    ? {
                          OR: [
                              { name: { contains: texto } },
                              { correo: { contains: texto.toLowerCase() } },
                          ],
                      }
                    : {}),
            },
            include: { location: true },
            orderBy: { id: 'asc' },
        });

        return filas.map((f) => this.aStaff(f));
    }

    async create(
        dto: CreateStaffDto,
        usuario: PayloadJwt,
    ): Promise<StaffMember> {
        const admin = await this.cuentaAdmin(usuario);
        const name = dto.name.trim();
        if (!name) {
            throw new BadRequestException('El nombre es obligatorio.');
        }

        const email = dto.email.trim().toLowerCase();
        const phone = dto.phone.trim();

        const existente = await this.prisma.usuario.findUnique({
            where: { correo: email },
        });
        if (existente) {
            throw new ConflictException('Ese correo ya está registrado');
        }

        const passwordHash = await bcrypt.hash(
            dto.temporaryPassword,
            VUELTAS_BCRYPT,
        );

        const creado = await this.prisma.usuario.create({
            data: {
                correo: email,
                name,
                phone,
                passwordHash,
                rol: Rol.staff,
                idLocation: admin.idLocation!,
                idClient: null,
                isActive: dto.isActive ?? true,
                mustChangePassword: true,
                lastLoginAt: null,
                tokenVersion: 0,
            },
            include: { location: true },
        });

        await this.auditoria.registrarPorUsuario(
            usuario,
            'STAFF',
            'Dio de alta staff',
            name,
            'Rol Staff',
            admin.idLocation!,
        );

        return this.aStaff(creado);
    }

    async detail(id: number, usuario: PayloadJwt): Promise<StaffMember> {
        const admin = await this.cuentaAdmin(usuario);
        const target = await this.buscarPersonalEnSucursal(id, admin.idLocation!, usuario.sub);
        return this.aStaff(target);
    }

    async update(
        id: number,
        dto: UpdateStaffDto,
        usuario: PayloadJwt,
    ): Promise<StaffMember> {
        const admin = await this.cuentaAdmin(usuario);
        const target = await this.buscarPersonalEnSucursal(
            id,
            admin.idLocation!,
            usuario.sub,
        );

        let name: string | undefined;
        if (dto.name !== undefined) {
            name = dto.name.trim();
            if (!name) {
                throw new BadRequestException('El nombre es obligatorio.');
            }
        }

        let email: string | undefined;
        if (dto.email !== undefined) {
            email = dto.email.trim().toLowerCase();
            const duplicado = await this.prisma.usuario.findFirst({
                where: {
                    correo: email,
                    id: { not: id },
                },
            });
            if (duplicado) {
                throw new ConflictException('Ese correo ya está registrado');
            }
        }

        const phone = dto.phone !== undefined ? dto.phone.trim() : undefined;

        const actualizado = await this.prisma.usuario.update({
            where: { id: target.id },
            data: {
                ...(name !== undefined ? { name } : {}),
                ...(email !== undefined ? { correo: email } : {}),
                ...(phone !== undefined ? { phone } : {}),
            },
            include: { location: true },
        });

        await this.auditoria.registrarPorUsuario(
            usuario,
            'STAFF',
            'Editó staff',
            actualizado.name?.trim() || actualizado.correo,
            'Datos de contacto',
            admin.idLocation!,
        );

        return this.aStaff(actualizado);
    }

    async setActive(
        id: number,
        isActive: boolean,
        usuario: PayloadJwt,
    ): Promise<StaffMember> {
        const admin = await this.cuentaAdmin(usuario);
        const target = await this.buscarPersonalEnSucursal(
            id,
            admin.idLocation!,
            usuario.sub,
        );

        if (target.id === usuario.sub && !isActive) {
            throw new ConflictException(
                'No puedes desactivar tu propia cuenta.',
            );
        }

        const actualizado = await this.prisma.usuario.update({
            where: { id: target.id },
            data: {
                isActive,
                ...(!isActive ? { tokenVersion: { increment: 1 } } : {}),
            },
            include: { location: true },
        });

        await this.auditoria.registrarPorUsuario(
            usuario,
            'STAFF',
            isActive ? 'Reactivó staff' : 'Desactivó staff',
            actualizado.name?.trim() || actualizado.correo,
            `Estado → ${isActive ? 'Activo' : 'Inactivo'}`,
            admin.idLocation!,
        );

        return this.aStaff(actualizado);
    }
}
