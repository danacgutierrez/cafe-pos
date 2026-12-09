import type { ActualizarPerfilDto, PayloadJwt } from '../../compartido/api/tipos.ts';

export function esCliente(valor: unknown): valor is PayloadJwt {
  if (!valor || typeof valor !== 'object') return false;
  const usuario = valor as Partial<PayloadJwt>;
  return usuario.rol === 'client'
    && typeof usuario.correo === 'string'
    && Number.isInteger(usuario.sub)
    && Number.isInteger(usuario.idClient)
    && (usuario.idClient ?? 0) > 0;
}

export function validarAcceso(correo: string, password: string): string {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo.trim())) return 'Escribe un correo electrónico válido.';
  if (!password) return 'Escribe tu contraseña.';
  return '';
}

export function validarPerfil(datos: ActualizarPerfilDto): string {
  if (!datos.firstName?.trim() || datos.firstName.trim().length > 100) {
    return 'El nombre debe tener entre 1 y 100 caracteres.';
  }
  if (!datos.lastName?.trim() || datos.lastName.trim().length > 100) {
    return 'El apellido debe tener entre 1 y 100 caracteres.';
  }
  if (!datos.phoneNumber?.trim() || datos.phoneNumber.trim().length > 20) {
    return 'El teléfono debe tener entre 1 y 20 caracteres.';
  }
  return '';
}
