// Estrategia de Passport que lee y verifica el token.
import { Inject, Injectable, Optional, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { PayloadJwt } from './dominio/usuario';
import { USUARIO_REPOSITORY, type UsuarioRepository } from './dominio/usuario.repository';

// PassportStrategy(Strategy) registra la estrategia con el nombre "jwt".
// Ese nombre es el que usa AuthGuard('jwt') en el guard.
@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    @Optional()
    @Inject(USUARIO_REPOSITORY)
    private readonly usuarios?: UsuarioRepository,
  ) {
    super({
      // De donde se saca el token: del encabezado Authorization: Bearer <token>
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false, // un token vencido se rechaza con 401
      // OJO: aqui se llama secretOrKey. En el JwtModule se llama secret.
      // Tiene que ser el MISMO valor, o ningun token va a pasar.
      secretOrKey: process.env.JWT_SECRET!,
    });
  }

  // Solo corre si la firma cuadra y no vencio. Lo que regresa queda en
  // req.user, y de ahi lo toma @UsuarioActual().
  async validate(payload: PayloadJwt): Promise<PayloadJwt> {
    if (this.usuarios?.buscarPorId) {
      const usuario = await this.usuarios.buscarPorId(payload.sub);
      if (!usuario || usuario.isActive === false) {
        throw new UnauthorizedException('Tu cuenta está desactivada o ya no existe.');
      }
      if ((usuario.tokenVersion ?? 0) !== (payload.tokenVersion ?? 0)) {
        throw new UnauthorizedException('Tu sesión fue cerrada. Inicia sesión nuevamente.');
      }
    }
    return payload;
  }
}
