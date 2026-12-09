import { AxiosError, CanceledError, type AxiosAdapter } from 'axios';

/**
 * CapacitorHttp no transmite XMLHttpRequest.timeout al transporte nativo.
 * Este límite también funciona cuando el adaptador ignora timeout o abort.
 */
export function conLimiteDeEspera(adaptador: AxiosAdapter): AxiosAdapter {
  return (config) => new Promise((resolve, reject) => {
    const control = new AbortController();
    let terminado = false;
    let temporizador: ReturnType<typeof setTimeout> | undefined;

    function finalizar(accion: () => void) {
      if (terminado) return;
      terminado = true;
      clearTimeout(temporizador);
      config.signal?.removeEventListener?.('abort', cancelar);
      accion();
    }

    function cancelar() {
      finalizar(() => {
        reject(new CanceledError('Petición cancelada', config));
        control.abort();
      });
    }

    if (config.signal?.aborted) {
      cancelar();
      return;
    }
    config.signal?.addEventListener?.('abort', cancelar);

    if (config.timeout && config.timeout > 0) {
      temporizador = setTimeout(() => {
        finalizar(() => {
          reject(new AxiosError('Se agotó el tiempo de conexión', 'ECONNABORTED', config));
          control.abort();
        });
      }, config.timeout);
    }

    // Se observan también rechazos tardíos, sin permitir que cambien el resultado.
    Promise.resolve().then(() => {
      if (terminado) return;
      return adaptador({ ...config, signal: control.signal });
    }).then(
      (respuesta) => { if (respuesta) finalizar(() => resolve(respuesta)); },
      (error: unknown) => finalizar(() => reject(error)),
    );
  });
}
