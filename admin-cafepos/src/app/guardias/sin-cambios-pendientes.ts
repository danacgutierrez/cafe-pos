import type { CanDeactivateFn } from '@angular/router';

/** Cualquier pantalla con formulario que no se debe abandonar a medio llenar. */
export interface ConCambiosPendientes {
  puedeSalir(): boolean;
}

export const sinCambiosPendientes: CanDeactivateFn<ConCambiosPendientes> = (pantalla) =>
  pantalla.puedeSalir() || confirm('Hay cambios sin guardar. ¿Salir de todos modos?');
