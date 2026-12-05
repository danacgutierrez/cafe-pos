// ---------------------------------------------------------------------------
// sesion/guardias.ts — quién puede entrar a qué pantalla.
//
// Igual que soloAdmin de gimnasio-admin, y con la misma advertencia: esto NO
// es seguridad. Ocultar una opción no la protege; lo que protege es el
// @Roles(...) del servicio, que responde 403. Esto evita pantallas vacías y
// una lluvia de errores.
// ---------------------------------------------------------------------------

import { inject } from '@angular/core';
import { type CanActivateFn, Router } from '@angular/router';
import { Sesion } from './sesion';

/** Ninguna pantalla del panel sin sesión de staff o admin. */
export const soloPersonal: CanActivateFn = () => {
  const sesion = inject(Sesion);
  if (sesion.esPersonal()) return true;
  return inject(Router).createUrlTree(['/login'], { queryParams: { motivo: 'sin-sesion' } });
};

/** Zona "Administración". El staff ve la pantalla de acceso restringido. */
export const soloAdmin: CanActivateFn = () => {
  if (inject(Sesion).esAdmin()) return true;
  return inject(Router).createUrlTree(['/acceso-restringido']);
};

/** Alta con contraseña temporal: primero se cambia (contrato: mustChangePassword). */
export const passwordAlDia: CanActivateFn = () => {
  if (!inject(Sesion).debeCambiarPassword()) return true;
  return inject(Router).createUrlTree(['/cambiar-password']);
};

/** Login y recuperar acceso: si ya hay sesión, directo al panel. */
export const sinSesion: CanActivateFn = () => {
  const sesion = inject(Sesion);
  // "Salir": la sesión se borra aquí, cuando la navegación ya pasó los
  // canDeactivate de la pantalla anterior.
  if (sesion.completarSalida()) return true;
  if (!sesion.esPersonal()) return true;
  return inject(Router).createUrlTree(['/']);
};
