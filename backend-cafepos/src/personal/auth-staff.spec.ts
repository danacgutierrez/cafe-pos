// Pruebas de autenticación e invalidación de sesión para cuentas de personal (HU 4).
import { UnauthorizedException } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { AuthService } from '../auth/auth.service';
import { Rol } from '../auth/dominio/usuario';
import { JwtStrategy } from '../auth/jwt.strategy';

process.env.JWT_SECRET = 'secreto-de-prueba-staff';

describe('AuthService.login y JwtStrategy · cuentas activas/desactivadas', () => {
    it('rechaza el inicio de sesión de una cuenta desactivada', async () => {
        const passwordHash = await bcrypt.hash('cafeteria2026', 10);
        const usuarios = {
            buscarPorCorreo: jest.fn().mockResolvedValue({
                id: 4,
                correo: 'paola@mimamatcha.mx',
                passwordHash,
                rol: Rol.staff,
                idClient: null,
                isActive: false,
                tokenVersion: 1,
                creadoEn: new Date(),
            }),
            registrarAcceso: jest.fn(),
            guardar: jest.fn(),
            guardarConCliente: jest.fn(),
        };
        const clientes = { findByPhone: jest.fn() };
        const jwt = { signAsync: jest.fn() };
        const auth = new AuthService(usuarios as any, clientes as any, jwt as any);

        await expect(
            auth.login({ correo: 'paola@mimamatcha.mx', password: 'cafeteria2026' }),
        ).rejects.toBeInstanceOf(UnauthorizedException);

        expect(usuarios.registrarAcceso).not.toHaveBeenCalled();
        expect(jwt.signAsync).not.toHaveBeenCalled();
    });

    it('registra lastLoginAt e incluye tokenVersion en el JWT al iniciar sesión', async () => {
        const passwordHash = await bcrypt.hash('cafeteria2026', 10);
        const usuarios = {
            buscarPorCorreo: jest.fn().mockResolvedValue({
                id: 2,
                correo: 'barista@itson.mx',
                passwordHash,
                rol: Rol.staff,
                idClient: null,
                isActive: true,
                tokenVersion: 3,
                creadoEn: new Date(),
            }),
            registrarAcceso: jest.fn().mockResolvedValue(undefined),
            guardar: jest.fn(),
            guardarConCliente: jest.fn(),
        };
        const clientes = { findByPhone: jest.fn() };
        const jwt = { signAsync: jest.fn().mockResolvedValue('jwt-token') };
        const auth = new AuthService(usuarios as any, clientes as any, jwt as any);

        const res = await auth.login({ correo: 'barista@itson.mx', password: 'cafeteria2026' });

        expect(usuarios.registrarAcceso).toHaveBeenCalledWith(2);
        expect(jwt.signAsync).toHaveBeenCalledWith({
            sub: 2,
            correo: 'barista@itson.mx',
            rol: Rol.staff,
            idClient: null,
            tokenVersion: 3,
        });
        expect(res.access_token).toBe('jwt-token');
    });

    it('JwtStrategy invalida tokens cuando el usuario fue desactivado o cambió tokenVersion', async () => {
        const repo = {
            buscarPorId: jest.fn(),
        };
        const strategy = new JwtStrategy(repo as any);

        repo.buscarPorId.mockResolvedValueOnce({
            id: 2,
            correo: 'barista@itson.mx',
            rol: Rol.staff,
            idClient: null,
            isActive: true,
            tokenVersion: 0,
        });
        await expect(
            strategy.validate({
                sub: 2,
                correo: 'barista@itson.mx',
                rol: Rol.staff,
                idClient: null,
                tokenVersion: 0,
            }),
        ).resolves.toMatchObject({ sub: 2 });

        repo.buscarPorId.mockResolvedValueOnce({
            id: 2,
            correo: 'barista@itson.mx',
            rol: Rol.staff,
            idClient: null,
            isActive: false,
            tokenVersion: 1,
        });
        await expect(
            strategy.validate({
                sub: 2,
                correo: 'barista@itson.mx',
                rol: Rol.staff,
                idClient: null,
                tokenVersion: 0,
            }),
        ).rejects.toBeInstanceOf(UnauthorizedException);

        repo.buscarPorId.mockResolvedValueOnce({
            id: 2,
            correo: 'barista@itson.mx',
            rol: Rol.staff,
            idClient: null,
            isActive: true,
            tokenVersion: 1,
        });
        await expect(
            strategy.validate({
                sub: 2,
                correo: 'barista@itson.mx',
                rol: Rol.staff,
                idClient: null,
                tokenVersion: 0,
            }),
        ).rejects.toBeInstanceOf(UnauthorizedException);
    });
});
