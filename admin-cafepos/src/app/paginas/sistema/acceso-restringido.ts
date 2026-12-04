import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Icono } from '../../componentes/icono';

/** Figma 8 · Staff · Acceso restringido. */
@Component({
  selector: 'app-acceso-restringido',
  imports: [RouterLink, Icono],
  template: `
    <div class="estado" style="background:transparent;min-height:70vh">
      <div class="estado__icono"><app-icono nombre="candado" [tam]="40" /></div>
      <h1>Solo para administradores</h1>
      <p class="estado__texto">Tu cuenta es de staff. Pide a un administrador que haga este cambio o vuelve a tus órdenes.</p>
      <a routerLink="/ordenes" class="boton"><app-icono nombre="recibo" [tam]="20" /> Volver a Órdenes</a>
    </div>
  `,
})
export class AccesoRestringido {}
