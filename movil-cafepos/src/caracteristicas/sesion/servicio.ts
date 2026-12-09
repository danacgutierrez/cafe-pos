import { api } from '../../compartido/api/api.ts';
import type { ActualizarPerfilDto, DatosPerfil, PayloadJwt, Sesion, TokenRespuesta } from '../../compartido/api/tipos.ts';
import { esCliente } from './validacion.ts';

export async function validarSesion(token: string, signal?: AbortSignal): Promise<Sesion> {
  const { data: usuario } = await api.get<PayloadJwt>('/auth/yo', {
    headers: { Authorization: `Bearer ${token}` },
    signal,
  });
  if (!esCliente(usuario)) throw new Error('Esta aplicación es para clientes. Usa el panel para cuentas de personal o administración.');
  return { token, usuario };
}

export async function iniciarSesion(correo: string, password: string, signal?: AbortSignal): Promise<Sesion> {
  const { data } = await api.post<TokenRespuesta>('/auth/login', { correo: correo.trim(), password }, { signal });
  if (!data.access_token) throw new Error('El servicio no devolvió una sesión válida.');
  // No persistir nada hasta que el servicio confirme la identidad y el rol.
  return validarSesion(data.access_token, signal);
}

export async function traerPerfil(signal?: AbortSignal): Promise<DatosPerfil> {
  return (await api.get<DatosPerfil>('/clients/me', { signal })).data;
}

export async function actualizarPerfil(datos: ActualizarPerfilDto, signal?: AbortSignal): Promise<DatosPerfil> {
  // El cliente nunca elige el id: el backend lo obtiene del JWT.
  return (await api.patch<DatosPerfil>('/clients/me', {
    firstName: datos.firstName?.trim(),
    lastName: datos.lastName?.trim(),
    phoneNumber: datos.phoneNumber?.trim(),
  }, { signal })).data;
}
