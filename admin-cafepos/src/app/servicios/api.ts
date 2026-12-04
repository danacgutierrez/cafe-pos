// ---------------------------------------------------------------------------
// servicios/api.ts — la base de todos los servicios de datos.
//
// Quita el sobre { data, meta } y limpia los query params vacíos. El token
// lo pone el interceptor; aquí no se toca.
// ---------------------------------------------------------------------------

import { HttpClient } from '@angular/common/http';
import { Service, inject } from '@angular/core';
import { map, type Observable } from 'rxjs';
import { API_URL } from '../config';
import type { Sobre } from '../modelos/panel';

export type Parametros = Record<string, string | number | boolean | null | undefined>;

/** Deja fuera los filtros vacíos para no mandar `?q=&status=`. */
export function limpiar(p: Parametros = {}): Record<string, string> {
  const fuera: Record<string, string> = {};
  for (const [llave, valor] of Object.entries(p)) {
    if (valor === null || valor === undefined || valor === '') continue;
    fuera[llave] = String(valor);
  }
  return fuera;
}

@Service()
export class Api {
  private readonly http = inject(HttpClient);

  get<T>(ruta: string, params?: Parametros): Observable<T> {
    return this.http
      .get<Sobre<T>>(`${API_URL}${ruta}`, { params: limpiar(params) })
      .pipe(map((r) => r.data));
  }

  post<T>(ruta: string, cuerpo: unknown = {}): Observable<T> {
    return this.http.post<Sobre<T>>(`${API_URL}${ruta}`, cuerpo).pipe(map((r) => r.data));
  }

  patch<T>(ruta: string, cuerpo: unknown = {}): Observable<T> {
    return this.http.patch<Sobre<T>>(`${API_URL}${ruta}`, cuerpo).pipe(map((r) => r.data));
  }

  put<T>(ruta: string, cuerpo: unknown = {}): Observable<T> {
    return this.http.put<Sobre<T>>(`${API_URL}${ruta}`, cuerpo).pipe(map((r) => r.data));
  }

  /** Las exportaciones CSV NO vienen en sobre: llegan como archivo. */
  archivo(ruta: string, params?: Parametros): Observable<Blob> {
    return this.http.get(`${API_URL}${ruta}`, { params: limpiar(params), responseType: 'blob' });
  }
}

/** Descarga un Blob en el navegador con el nombre indicado. */
export function descargar(blob: Blob, nombre: string): void {
  const url = URL.createObjectURL(blob);
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = nombre;
  document.body.appendChild(enlace);
  enlace.click();
  enlace.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
