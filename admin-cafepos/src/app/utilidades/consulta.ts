// ---------------------------------------------------------------------------
// utilidades/consulta.ts — el patrón del Catálogo de gimnasio-admin, en una
// sola función para no repetirlo en cada pantalla.
//
//   filtros (signal) ──toObservable──► switchMap(pedir) ──toSignal──► estado
//
// Cada pantalla que pide datos tiene las mismas cuatro situaciones:
// cargando, con información, vacía y con error. `estado()` las cubre todas.
//
// - Cambiar un filtro vuelve a pedir (y cancela la petición anterior).
// - recargar() vuelve a pedir SIN borrar lo que se ve: es lo que se llama
//   después de guardar, para que el listado refleje el cambio solo.
// - cadaMs hace que la pantalla se actualice sola (dashboard, órdenes).
//
// Se llama en el inicializador de un campo del componente (contexto de
// inyección), igual que toSignal.
// ---------------------------------------------------------------------------

import { computed, type Signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import {
  EMPTY,
  Subject,
  catchError,
  interval,
  map,
  merge,
  type Observable,
  of,
  startWith,
  switchMap,
  tap,
} from 'rxjs';
import { esEstado, mensajeDeApi } from '../servicios/errores';

export interface Estado<T> {
  cargando: boolean;
  error: string | null;
  datos: T | null;
  noEncontrado: boolean;
  actualizadoEn: number | null;
}

export interface Consulta<T> {
  readonly estado: Signal<Estado<T>>;
  readonly datos: Signal<T | null>;
  /** Primera carga (sin nada que mostrar todavía). */
  readonly cargando: Signal<boolean>;
  readonly error: Signal<string | null>;
  readonly noEncontrado: Signal<boolean>;
  recargar(): void;
}

const INICIAL: Estado<never> = {
  cargando: true,
  error: null,
  datos: null,
  noEncontrado: false,
  actualizadoEn: null,
};

export function consultar<F, T>(
  filtros: () => F,
  pedir: (f: F) => Observable<T>,
  opciones: { cadaMs?: number } = {},
): Consulta<T> {
  const recargas$ = new Subject<void>();
  let ultimo: T | null = null;
  let actualizadoEn: number | null = null;

  const flujo$ = toObservable(computed(filtros)).pipe(
    switchMap((f) => {
      const silenciosas$ = merge(
        recargas$,
        opciones.cadaMs ? interval(opciones.cadaMs) : EMPTY,
      ).pipe(map(() => true));

      return merge(of(false), silenciosas$).pipe(
        switchMap((silenciosa) => {
          const peticion$ = pedir(f).pipe(
            map(
              (datos): Estado<T> => ({
                cargando: false,
                error: null,
                datos,
                noEncontrado: false,
                actualizadoEn: Date.now(),
              }),
            ),
            catchError((e: unknown) =>
              of<Estado<T>>({
                cargando: false,
                error: mensajeDeApi(e),
                // Si falla una actualización silenciosa se conserva lo que ya
                // se veía y se avisa arriba; si falla la primera, no hay nada.
                datos: silenciosa ? ultimo : null,
                noEncontrado: esEstado(e, 404),
                actualizadoEn,
              }),
            ),
          );
          return silenciosa
            ? peticion$
            : peticion$.pipe(
                startWith<Estado<T>>({ ...INICIAL, datos: ultimo, actualizadoEn }),
              );
        }),
      );
    }),
    tap((e) => {
      if (!e.cargando) {
        ultimo = e.datos;
        if (!e.error) actualizadoEn = e.actualizadoEn;
      }
    }),
  );

  const estado = toSignal(flujo$, { initialValue: INICIAL as Estado<T> });

  return {
    estado,
    datos: computed(() => estado().datos),
    cargando: computed(() => estado().cargando && estado().datos === null),
    error: computed(() => estado().error),
    noEncontrado: computed(() => estado().noEncontrado),
    recargar: () => recargas$.next(),
  };
}
