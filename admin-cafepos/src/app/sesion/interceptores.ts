// ---------------------------------------------------------------------------
// sesion/interceptores.ts — ven pasar TODAS las peticiones de HttpClient.
//
// conToken: de subida pone el Authorization. Ninguna pantalla se ocupa de
//           eso (requisito del avance).
// alFallar: de bajada, si el servicio dice que la credencial ya no vale
//           (401), se cierra la sesión y se regresa al login.
// ---------------------------------------------------------------------------

import { HttpErrorResponse, type HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { Sesion } from './sesion';

/** Rutas públicas cuyo 401 significa "datos equivocados", no "sesión vencida". */
const PUBLICAS = ['/auth/login', '/auth/password/forgot', '/auth/password/reset'];

export const conToken: HttpInterceptorFn = (req, next) => {
  const token = inject(Sesion).token();
  // Las peticiones son INMUTABLES: se clona con el encabezado nuevo.
  if (!token || req.headers.has('Authorization')) return next(req);
  return next(req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }));
};

export const alFallar: HttpInterceptorFn = (req, next) => {
  const sesion = inject(Sesion);
  const router = inject(Router);

  return next(req).pipe(
    catchError((error: unknown) => {
      const publica = PUBLICAS.some((ruta) => req.url.includes(ruta));
      if (error instanceof HttpErrorResponse && error.status === 401 && !publica) {
        const habiaSesion = sesion.token() !== null;
        sesion.salir();
        router.navigate(['/login'], habiaSesion ? { queryParams: { motivo: 'vencio' } } : {});
      }
      // Se vuelve a lanzar SIEMPRE: la pantalla tiene que saber que falló.
      return throwError(() => error);
    }),
  );
};
