// ---------------------------------------------------------------------------
// servicios/errores.ts — traduce un error HTTP a una frase para el operador.
//
// La regla del avance: cuando el servicio rechaza algo por una regla de
// negocio (409), el panel muestra el MOTIVO que mandó el servidor, tal cual.
// El operador tiene que entender qué hizo mal sin preguntarle a nadie.
// ---------------------------------------------------------------------------

import { HttpErrorResponse } from '@angular/common/http';

export function mensajeDeApi(error: unknown): string {
  if (!(error instanceof HttpErrorResponse)) {
    return 'Algo falló y no fue la red. Revisa la consola.';
  }

  // status 0 = la petición nunca llegó: la API está apagada, o CORS la bloqueó.
  if (error.status === 0) {
    return 'No se pudo contactar al servidor. Revisa tu conexión o que la API esté corriendo.';
  }

  const delServidor = mensajesDelCuerpo(error.error).join('. ') || null;

  switch (error.status) {
    case 400:
      return delServidor ?? 'Los datos que mandaste no son válidos.';
    case 401:
      if (delServidor && delServidor !== 'Unauthorized') return traducirLogin(delServidor);
      return 'Tu sesión no es válida o venció. Vuelve a entrar.';
    case 403:
      return delServidor && delServidor !== 'Forbidden resource'
        ? delServidor
        : 'Tu cuenta no tiene permiso para hacer esto.';
    case 404:
      return delServidor ?? 'Eso ya no existe.';
    case 409:
      // Regla de negocio: el motivo del servidor es justo lo que hay que mostrar.
      return delServidor ?? 'La operación no se pudo completar por una regla del negocio.';
    default:
      return error.status >= 500
        ? 'El servidor tuvo un problema. Inténtalo de nuevo.'
        : (delServidor ?? `Error ${error.status}.`);
  }
}

/**
 * Los mensajes que mandó el servidor, siempre como arreglo. El ValidationPipe
 * de Nest manda `message` como ARREGLO (uno por regla) y los demás errores
 * como texto.
 */
export function mensajesDelCuerpo(cuerpo: unknown): string[] {
  if (!cuerpo || typeof cuerpo !== 'object') return [];
  const m = (cuerpo as { message?: unknown }).message;
  if (typeof m === 'string') return [m];
  if (Array.isArray(m)) return m.map(String);
  return [];
}

export function esEstado(error: unknown, status: number): boolean {
  return error instanceof HttpErrorResponse && error.status === status;
}

function traducirLogin(m: string): string {
  return m === 'Credenciales invalidas' ? 'Correo o contraseña incorrectos.' : m;
}
