// Login y registro contra el servicio. El token se obtiene de /auth/login o
// /auth/registro; los datos de la persona se leen de /auth/yo.
import { api } from '../../../compartido/api/api.ts';
import { iniciarSesion, validarSesion, traerPerfil as traerPerfilMovil, actualizarPerfil as actualizarPerfilMovil } from '../../../../caracteristicas/sesion/servicio.ts';
import type {
  TokenRespuesta,
  Sesion,
  DatosPerfil,
  ActualizarPerfilDto,
} from '../../../compartido/api/tipos.ts';

function usuarioConToken(token: string): Promise<Sesion> {
  return validarSesion(token);
}

export async function entrar(correo: string, password: string): Promise<Sesion> {
  return iniciarSesion(correo, password);
}

export interface DatosRegistro {
  correo: string;
  password: string;
  firstName?: string;
  lastName?: string;
  phoneNumber?: string;
}

// Quien se registra ya queda con sesión (el token trae idClient).
export async function registrar(datos: DatosRegistro): Promise<Sesion> {
  const r = await api.post<TokenRespuesta>('/auth/registro', datos);
  return usuarioConToken(r.data.access_token);
}

// El perfil no está en el JWT: se consulta al módulo de clientes con el token.
// El interceptor de api.ts agrega el Bearer y desenvuelve { data, meta }.
export function traerPerfil(signal?: AbortSignal): Promise<DatosPerfil> {
  return traerPerfilMovil(signal);
}

export function actualizarPerfil(datos: ActualizarPerfilDto): Promise<DatosPerfil> {
  return actualizarPerfilMovil(datos);
}
