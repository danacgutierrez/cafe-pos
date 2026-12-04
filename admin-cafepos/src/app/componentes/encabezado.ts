// ---------------------------------------------------------------------------
// <app-encabezado> — título de la página, la sucursal y la campana.
//
// - Staff: la sucursal se muestra con candado (se la fija el servicio).
// - Admin: puede elegir otra sucursal; todas las pantallas la usan.
// - La campana consulta GET /notifications cada 20 s.
// Lo que va entre las etiquetas (botones de la página) se pinta a la derecha.
// ---------------------------------------------------------------------------

import { Component, computed, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { REFRESCO_MS } from '../config';
import type { PanelNotification } from '../modelos/panel';
import { Sucursal } from '../servicios/sucursal';
import { TableroApi } from '../servicios/tablero-api';
import { Sesion } from '../sesion/sesion';
import { consultar } from '../utilidades/consulta';
import { HacePipe } from '../utilidades/formato';
import { Icono } from './icono';

@Component({
  selector: 'app-encabezado',
  imports: [Icono, RouterLink, HacePipe],
  template: `
    <header class="encabezado">
      <div>
        @if (volverA()) {
          <a class="volver" [routerLink]="volverA()">
            <app-icono nombre="chevron-izq" [tam]="18" /> {{ volverTexto() }}
          </a>
        }
        <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap">
          <h1>{{ titulo() }}</h1>
          <ng-content select="[etiquetas]" />
        </div>
        @if (subtitulo()) {
          <p class="encabezado__sub">{{ subtitulo() }}</p>
        }
        <ng-content select="[debajo]" />
      </div>

      <div class="encabezado__acciones">
        <ng-content />

        @if (conSucursal()) {
          @if (sesion.esAdmin() && sucursal.lista().length > 1) {
            <label class="sucursal">
              <app-icono nombre="pin" [tam]="18" />
              <span class="sr-only">Sucursal</span>
              <select [value]="sucursal.id()" (change)="elegir($event)">
                @for (l of sucursal.lista(); track l.id) {
                  <option [value]="l.id" [selected]="l.id === sucursal.id()">{{ l.name }}</option>
                }
              </select>
            </label>
          } @else {
            <span class="sucursal" title="Tu sucursal">
              <app-icono nombre="pin" [tam]="18" /> {{ sucursal.nombre() }}
              @if (!sesion.esAdmin()) { <app-icono nombre="candado" [tam]="16" /> }
            </span>
          }
        }

        <div style="position:relative">
          <button type="button" class="campana" (click)="abierta.set(!abierta())"
                  [attr.aria-expanded]="abierta()" aria-label="Notificaciones">
            <app-icono nombre="campana" />
            @if (sinLeer() > 0) {
              <span class="campana__punto" aria-hidden="true"></span>
              <span class="sr-only">{{ sinLeer() }} sin leer</span>
            }
          </button>
          @if (abierta()) {
            <div class="desplegable" role="menu" (keydown.escape)="abierta.set(false)">
              @if (avisos.error() && !avisos.datos()) {
                <p class="error" style="padding:10px">{{ avisos.error() }}</p>
              } @else if (!avisos.datos()) {
                <p class="apagado" style="padding:10px">Cargando…</p>
              } @else {
                @for (n of avisos.datos() ?? []; track n.id) {
                  <button type="button" class="desplegable__item" [class.desplegable__item--nuevo]="!n.read"
                          role="menuitem" (click)="abrir(n)">
                    <app-icono [nombre]="iconoDe(n)" />
                    <span style="flex:1">
                      <strong style="display:block;font-size:15px">{{ n.message }}</strong>
                      <span class="apagado" style="font-size:13px">{{ n.at | hace }}</span>
                    </span>
                  </button>
                } @empty {
                  <p class="apagado" style="padding:10px">Sin notificaciones por ahora.</p>
                }
              }
            </div>
          }
        </div>
      </div>
    </header>
  `,
})
export class Encabezado {
  protected readonly sesion = inject(Sesion);
  protected readonly sucursal = inject(Sucursal);
  private readonly api = inject(TableroApi);
  private readonly router = inject(Router);

  readonly titulo = input.required<string>();
  readonly subtitulo = input('');
  readonly volverA = input<string | null>(null);
  readonly volverTexto = input('Volver');
  readonly conSucursal = input(true);

  protected readonly abierta = signal(false);

  protected readonly avisos = consultar(
    () => this.sucursal.parametro(),
    (idLocation) => this.api.notificaciones(idLocation),
    { cadaMs: REFRESCO_MS },
  );

  protected readonly sinLeer = computed(() => (this.avisos.datos() ?? []).filter((n) => !n.read).length);

  constructor() {
    this.sucursal.cargar();
  }

  protected elegir(evento: Event): void {
    this.sucursal.elegir(Number((evento.target as HTMLSelectElement).value));
  }

  protected iconoDe(n: PanelNotification): string {
    switch (n.type) {
      case 'CLIENT_ARRIVED': return 'carro';
      case 'LOW_STOCK': return 'caja';
      case 'PAYMENT_PENDING': return 'tarjeta';
      default: return 'recibo';
    }
  }

  protected abrir(n: PanelNotification): void {
    this.abierta.set(false);
    if (!n.read) {
      this.api.marcarLeida(n.id).subscribe({ next: () => this.avisos.recargar(), error: () => {} });
    }
    if (n.idOrder) this.router.navigate(['/ordenes', n.idOrder]);
    else if (n.type === 'LOW_STOCK') this.router.navigate(['/inventario']);
  }
}
