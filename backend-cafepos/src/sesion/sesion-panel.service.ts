// Sesión del panel: quién soy, contraseñas y sucursales.
//
//   GET   /auth/yo               el JWT + nombre, sucursal y mustChangePassword
//   PATCH /auth/password         cambiar la contraseña (staff y admin)
//   POST  /auth/password/forgot  pedir enlace para restablecer (público)
//   POST  /auth/password/reset   crear contraseña nueva con el enlace (público)
//   GET   /locations             sucursales (staff y admin)
import { createHash, randomBytes } from 'node:crypto';
import {
    BadRequestException,
    Injectable,
    Logger,
    UnauthorizedException,
} from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import type { PayloadJwt } from '../auth/dominio/usuario';
import { ChangePasswordDto, ForgotPasswordDto, ResetPasswordDto } from '../panel/contrato/operacion.dto';
import type { Location, Mensaje, Rol, SesionPanel } from '../panel/contrato/respuestas';
import { PrismaService } from '../prisma/prisma.service';

// Igual que AuthService: 2^10 vueltas de bcrypt.
const VUELTAS = 10;
const VIGENCIA_MS = 60 * 60 * 1000; // el enlace vence en 1 hora

// La MISMA respuesta exista o no el correo: así no se revela qué cuentas hay.
const RESPUESTA_FORGOT = 'Si el correo está registrado, te enviamos un enlace para crear una nueva contraseña.';

@Injectable()
export class SesionPanelService {
    private readonly logger = new Logger('RecuperarAcceso');

    constructor(private readonly prisma: PrismaService) {}

    async yo(usuario: PayloadJwt): Promise<SesionPanel> {
        const cuenta = await this.prisma.usuario.findUnique({
            where: { id: usuario.sub },
            include: { location: true, client: true },
        });
        if (!cuenta) {
            throw new UnauthorizedException('Tu cuenta ya no existe.');
        }

        const delCliente = cuenta.client
            ? `${cuenta.client.firstName} ${cuenta.client.lastName}`.trim()
            : '';

        return {
            sub: cuenta.id,
            correo: cuenta.correo,
            rol: cuenta.rol as Rol,
            idClient: cuenta.idClient,
            nombre: cuenta.name?.trim() || delCliente || cuenta.correo,
            idLocation: cuenta.idLocation,
            location: cuenta.location ? this.aSucursal(cuenta.location) : null,
            mustChangePassword: cuenta.mustChangePassword,
        };
    }

    // Staff y admin. Tras un alta con contraseña temporal, apaga
    // mustChangePassword. La sesión actual sigue valiendo.
    async cambiarPassword(dto: ChangePasswordDto, usuario: PayloadJwt): Promise<Mensaje> {
        const cuenta = await this.prisma.usuario.findUnique({ where: { id: usuario.sub } });
        if (!cuenta) {
            throw new UnauthorizedException('Tu cuenta ya no existe.');
        }
        // 400 y no 401: un 401 haría que el panel cerrara la sesión.
        if (!(await bcrypt.compare(dto.passwordActual, cuenta.passwordHash))) {
            throw new BadRequestException('La contraseña actual no es correcta.');
        }
        if (dto.passwordActual === dto.passwordNueva) {
            throw new BadRequestException('La contraseña nueva debe ser distinta de la actual.');
        }

        await this.prisma.usuario.update({
            where: { id: cuenta.id },
            data: {
                passwordHash: await bcrypt.hash(dto.passwordNueva, VUELTAS),
                mustChangePassword: false,
            },
        });
        return { mensaje: 'Contraseña actualizada.' };
    }

    async olvide(dto: ForgotPasswordDto): Promise<Mensaje> {
        const correo = dto.correo.trim().toLowerCase();
        const cuenta = await this.prisma.usuario.findUnique({ where: { correo } });

        if (cuenta && cuenta.isActive) {
            const token = randomBytes(32).toString('hex');
            await this.prisma.$transaction([
                // Un enlace nuevo deja sin efecto los anteriores sin usar.
                this.prisma.passwordResetToken.updateMany({
                    where: { idUser: cuenta.id, usedAt: null },
                    data: { usedAt: new Date() },
                }),
                this.prisma.passwordResetToken.create({
                    data: {
                        idUser: cuenta.id,
                        tokenHash: this.hash(token),
                        expiresAt: new Date(Date.now() + VIGENCIA_MS),
                    },
                }),
            ]);

            // No hay servicio de correo en el proyecto: el enlace se escribe en
            // la consola del backend. Para mandarlo por correo, este es el
            // único lugar que hay que cambiar.
            const panel = (process.env.PANEL_URL ?? 'http://localhost:5174').replace(/\/$/, '');
            this.logger.log(`Enlace para ${correo}: ${panel}/restablecer?token=${token}`);
        }

        return { mensaje: RESPUESTA_FORGOT };
    }

    async restablecer(dto: ResetPasswordDto): Promise<Mensaje> {
        const registro = await this.prisma.passwordResetToken.findUnique({
            where: { tokenHash: this.hash(dto.token) },
        });
        if (!registro || registro.usedAt || registro.expiresAt.getTime() < Date.now()) {
            throw new BadRequestException('El enlace no es válido o ya venció. Pide uno nuevo.');
        }

        await this.prisma.$transaction([
            this.prisma.usuario.update({
                where: { id: registro.idUser },
                data: {
                    passwordHash: await bcrypt.hash(dto.password, VUELTAS),
                    mustChangePassword: false,
                    // Cierra las sesiones abiertas con la contraseña anterior.
                    tokenVersion: { increment: 1 },
                },
            }),
            this.prisma.passwordResetToken.update({
                where: { id: registro.id },
                data: { usedAt: new Date() },
            }),
        ]);

        return { mensaje: 'Tu contraseña se actualizó. Ya puedes iniciar sesión.' };
    }

    async sucursales(): Promise<Location[]> {
        const filas = await this.prisma.location.findMany({ orderBy: { id: 'asc' } });
        return filas.map((l) => this.aSucursal(l));
    }

    private aSucursal(l: { id: number; name: string; address: string }): Location {
        return { id: l.id, name: l.name, address: l.address };
    }

    private hash(token: string): string {
        return createHash('sha256').update(token).digest('hex');
    }
}
