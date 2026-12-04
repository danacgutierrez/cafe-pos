// ---------------------------------------------------------------------------
// <app-vincular-cliente> — Figma 3 · Vincular cliente (ventana).
// GET /clients/search?q= (teléfono, correo, id o nombre; mínimo 2 letras).
// ---------------------------------------------------------------------------

import { Component, inject, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { catchError, debounceTime, distinctUntilChanged, map, of, startWith, switchMap } from 'rxjs';
import { Icono } from '../../componentes/icono';
import { Ventana } from '../../componentes/ventana';
import type { ClientSummary } from '../../modelos/panel';
import { mensajeDeApi } from '../../servicios/errores';
import { OrdenesApi } from '../../servicios/ordenes-api';
import { InicialesPipe, MonedaPipe } from '../../utilidades/formato';

interface Busqueda {
  estado: 'corta' | 'buscando' | 'listo' | 'error';
  clientes: ClientSummary[];
  error?: string;
}

@Component({
  selector: 'app-vincular-cliente',
  imports: [Ventana, Icono, ReactiveFormsModule, MonedaPipe, InicialesPipe],
  template: `
    <app-ventana titulo="Vincular cliente" subtitulo="Acumula puntos y puede usar su monedero en esta venta." (cerrar)="cerrar.emit()">
      <label class="buscador" style="background:var(--crema)">
        <app-icono nombre="buscar" [tam]="18" />
        <span class="sr-only">Buscar cliente</span>
        <input type="search" [formControl]="q" placeholder="Teléfono, correo, nombre o número de cliente" autocomplete="off" />
      </label>

      @switch (resultado().estado) {
        @case ('corta') { <p class="apagado">Escribe al menos 2 caracteres.</p> }
        @case ('buscando') { <p class="apagado" aria-live="polite">Buscando…</p> }
        @case ('error') { <div class="aviso aviso--error" role="alert">{{ resultado().error }}</div> }
        @default {
          <div class="lista-simple" role="listbox" aria-label="Clientes encontrados">
            @for (c of resultado().clientes; track c.id) {
              <button type="button" class="resultado-cliente" role="option" (click)="elegido.emit(c)">
                <span class="avatar">{{ c.name | iniciales }}</span>
                <span style="flex:1">
                  <strong style="display:block">{{ c.name }}</strong>
                  <span class="apagado" style="font-size:14px">{{ c.phone }}{{ c.email ? ' · ' + c.email : '' }} · {{ c.ordersCount }} órdenes</span>
                </span>
                <span class="etiqueta etiqueta--verde etiqueta--chica">Monedero {{ c.walletBalance | moneda: true }}</span>
              </button>
            } @empty {
              <p class="apagado">Nadie coincide con "{{ q.value }}". La venta puede seguir sin cuenta.</p>
            }
          </div>
        }
      }
      <button type="button" class="boton boton--borde" (click)="cerrar.emit()">Seguir sin cliente</button>
    </app-ventana>
  `,
})
export class VincularCliente {
  private readonly api = inject(OrdenesApi);

  readonly elegido = output<ClientSummary>();
  readonly cerrar = output<void>();

  protected readonly q = new FormControl('', { nonNullable: true });
  protected readonly resultado = signal<Busqueda>({ estado: 'corta', clientes: [] });

  constructor() {
    this.q.valueChanges
      .pipe(
        debounceTime(300),
        map((t) => t.trim()),
        distinctUntilChanged(),
        switchMap((t) =>
          t.length < 2
            ? of<Busqueda>({ estado: 'corta', clientes: [] })
            : this.api.buscarClientes(t).pipe(
                map((clientes): Busqueda => ({ estado: 'listo', clientes })),
                catchError((e) => of<Busqueda>({ estado: 'error', clientes: [], error: mensajeDeApi(e) })),
                startWith<Busqueda>({ estado: 'buscando', clientes: [] }),
              ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((r) => this.resultado.set(r));
  }
}
