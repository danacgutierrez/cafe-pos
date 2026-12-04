// ---------------------------------------------------------------------------
// <app-inventario> — Figma 4 · Inventario y 8 · Staff · Inventario.
// GET /inventory de la sucursal: existencias, estado y ajuste por insumo.
// ---------------------------------------------------------------------------

import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { AjusteInventario } from '../../componentes/ajuste-inventario';
import { Encabezado } from '../../componentes/encabezado';
import { ESTADOS } from '../../componentes/estados';
import { Icono } from '../../componentes/icono';
import { COLOR_STOCK, ESTADO_STOCK, TIPO_MOVIMIENTO } from '../../modelos/etiquetas';
import type { InventoryItem, InventoryMovement, StockState } from '../../modelos/panel';
import { InventarioApi } from '../../servicios/inventario-api';
import { Sucursal } from '../../servicios/sucursal';
import { consultar } from '../../utilidades/consulta';
import { HacePipe, NumeroPipe, hace, numero } from '../../utilidades/formato';
import { Movimientos } from './movimientos';

@Component({
  selector: 'app-inventario',
  imports: [Encabezado, Icono, ReactiveFormsModule, AjusteInventario, Movimientos, ESTADOS, NumeroPipe, HacePipe],
  template: `
    <app-encabezado titulo="Inventario" [subtitulo]="subtitulo()">
      <button type="button" class="boton" (click)="ajustando.set({ id: null })" [disabled]="!existencias.datos()">
        <app-icono nombre="mas" /> Registrar ajuste
      </button>
    </app-encabezado>

    @if (aviso(); as a) { <div class="aviso aviso--exito" role="status">{{ a }}</div> }

    @if (existencias.cargando()) {
      <app-cargando [cuantas]="3" [rejilla]="true" [alto]="130" />
      <app-cargando [cuantas]="6" [rejilla]="true" [alto]="200" />
    } @else if (!existencias.datos()) {
      <app-error-consulta titulo="No pudimos cargar las existencias" [mensaje]="existencias.error() ?? ''" (reintentar)="existencias.recargar()" />
    } @else {
      @if (existencias.error(); as e) { <app-aviso-desactualizado [mensaje]="e" (reintentar)="existencias.recargar()" /> }

      <section class="contadores">
        <button type="button" class="contador contador--chico" (click)="estado.set(null)">
          <span class="contador__titulo">Insumos activos</span>
          <span class="contador__numero num">{{ dos(todos().length) }}</span>
          <span class="contador__nota">En esta sucursal</span>
        </button>
        <button type="button" class="contador contador--arena contador--chico" (click)="estado.set('LOW')">
          <span class="contador__titulo">Stock bajo</span>
          <span class="contador__numero num">{{ dos(cuenta().LOW) }}</span>
          <span class="contador__nota">Por debajo del mínimo</span>
        </button>
        <button type="button" class="contador contador--coral contador--chico" (click)="estado.set('OUT')">
          <span class="contador__titulo">Agotados</span>
          <span class="contador__numero num">{{ dos(cuenta().OUT) }}</span>
          <span class="contador__nota">Afectan el menú del cliente</span>
        </button>
      </section>

      <div class="barra-filtros">
        <div class="chips" role="group" aria-label="Filtrar por estado">
          <button type="button" class="chip" [class.chip--activo]="estado() === null" (click)="estado.set(null)">Todos <span class="chip__cuenta">{{ todos().length }}</span></button>
          <button type="button" class="chip" [class.chip--activo]="estado() === 'LOW'" (click)="estado.set('LOW')">Stock bajo <span class="chip__cuenta">{{ cuenta().LOW }}</span></button>
          <button type="button" class="chip" [class.chip--activo]="estado() === 'OUT'" (click)="estado.set('OUT')">Agotados <span class="chip__cuenta">{{ cuenta().OUT }}</span></button>
          <button type="button" class="chip" [class.chip--activo]="estado() === 'AVAILABLE'" (click)="estado.set('AVAILABLE')">Disponibles <span class="chip__cuenta">{{ cuenta().AVAILABLE }}</span></button>
        </div>
        <label class="buscador">
          <app-icono nombre="buscar" [tam]="18" />
          <span class="sr-only">Buscar insumo</span>
          <input type="search" [formControl]="busqueda" placeholder="Buscar insumo" autocomplete="off" />
        </label>
      </div>

      @if (!visibles().length) {
        <app-vacio [titulo]="todos().length ? 'Nada coincide con el filtro' : 'Sin insumos en esta sucursal'"
                   [texto]="todos().length ? 'Prueba con Todos o borra la búsqueda.' : 'Un administrador puede darlos de alta en Insumos.'" icono="caja" />
      } @else {
        <div class="rejilla-tarjetas">
          @for (i of visibles(); track i.id) {
            <article class="insumo" [class.insumo--out]="i.state === 'OUT'">
              <div class="insumo__cabeza">
                <span>{{ i.name }}</span>
                <span [class]="'etiqueta etiqueta--punto etiqueta--chica ' + colorStock[i.state]">{{ estadoStock[i.state] }}</span>
              </div>
              <p class="insumo__cantidad num">{{ i.stock | numero }}<small>{{ i.unit }}</small></p>
              <div class="medidor" [class.medidor--low]="i.state === 'LOW'" [class.medidor--out]="i.state === 'OUT'"
                   role="meter" [attr.aria-valuenow]="i.stock" aria-valuemin="0" [attr.aria-valuemax]="i.minStock * 2" [attr.aria-label]="'Existencia de ' + i.name">
                <span [style.width.%]="porcentaje(i)"></span>
              </div>
              <div class="insumo__pie">
                <span>Mínimo {{ i.minStock | numero }} {{ i.unit }}</span>
                @if (i.state === 'AVAILABLE') {
                  <strong class="exito-texto">Todo en orden</strong>
                } @else {
                  <strong class="peligro-texto">Reabastecer{{ i.suggestedReplenishment ? ' ' + numero(i.suggestedReplenishment) + ' ' + i.unit : '' }}</strong>
                }
              </div>
              @if (i.lastMovement; as m) {
                <p class="apagado" style="font-size:13px">Último: {{ tipoMov[m.type] }} {{ m.quantity > 0 ? '+' : '' }}{{ m.quantity | numero }} · {{ m.user }} · {{ m.at | hace }}</p>
              }
              <div class="acciones">
                <button type="button" class="boton crece" [class.boton--borde]="i.state === 'AVAILABLE'" (click)="ajustando.set({ id: i.id })">
                  <app-icono nombre="mas" [tam]="20" /> Ajustar
                </button>
                <button type="button" class="boton boton--borde boton--chico" (click)="viendo.set(i)" [attr.aria-label]="'Movimientos de ' + i.name">
                  <app-icono nombre="reloj" [tam]="18" />
                </button>
              </div>
            </article>
          }
        </div>
      }
    }

    @if (ajustando(); as a) {
      <app-ajuste-inventario [insumos]="todos()" [idInsumo]="a.id" [idLocation]="sucursal.parametro()"
                             (cerrar)="ajustando.set(null)" (hecho)="alAjustar($event)" />
    }
    @if (viendo(); as i) {
      <app-movimientos [insumo]="i" [idLocation]="sucursal.parametro()" (cerrar)="viendo.set(null)" />
    }
  `,
})
export class Inventario {
  private readonly api = inject(InventarioApi);
  protected readonly sucursal = inject(Sucursal);

  protected readonly estadoStock = ESTADO_STOCK;
  protected readonly colorStock = COLOR_STOCK;
  protected readonly tipoMov = TIPO_MOVIMIENTO;
  protected readonly numero = numero;

  protected readonly existencias = consultar(
    () => this.sucursal.parametro(),
    (idLocation) => this.api.existencias({ idLocation }),
    { cadaMs: 60_000 },
  );

  protected readonly todos = computed(() => this.existencias.datos() ?? []);
  protected readonly cuenta = computed(() => {
    const c: Record<StockState, number> = { AVAILABLE: 0, LOW: 0, OUT: 0 };
    for (const i of this.todos()) c[i.state]++;
    return c;
  });

  protected readonly estado = signal<StockState | null>(null);
  protected readonly busqueda = new FormControl('', { nonNullable: true });
  private readonly texto = signal('');

  // Primero lo que se acaba: agotados, luego bajos, luego el resto.
  protected readonly visibles = computed(() => {
    const orden: Record<StockState, number> = { OUT: 0, LOW: 1, AVAILABLE: 2 };
    const t = this.texto().toLowerCase();
    const e = this.estado();
    return this.todos()
      .filter((i) => (!e || i.state === e) && (!t || i.name.toLowerCase().includes(t)))
      .sort((a, b) => orden[a.state] - orden[b.state] || a.name.localeCompare(b.name));
  });

  protected readonly subtitulo = computed(() => {
    const en = this.existencias.estado().actualizadoEn;
    return `Existencias de ${this.sucursal.nombre()}${en ? ' · actualizado ' + hace(new Date(en).toISOString()) : ''}`;
  });

  protected readonly ajustando = signal<{ id: number | null } | null>(null);
  protected readonly viendo = signal<InventoryItem | null>(null);
  protected readonly aviso = signal<string | null>(null);

  constructor() {
    this.busqueda.valueChanges.pipe(takeUntilDestroyed()).subscribe((t) => this.texto.set(t.trim()));
  }

  protected dos(n: number): string {
    return String(n).padStart(2, '0');
  }

  protected porcentaje(i: InventoryItem): number {
    const tope = Math.max(i.minStock * 2, i.stock, 1);
    return Math.min(100, Math.max(i.stock > 0 ? 3 : 0, (i.stock / tope) * 100));
  }

  protected alAjustar(m: InventoryMovement): void {
    this.ajustando.set(null);
    this.aviso.set(`Ajuste guardado: ${m.ingredientName} queda en ${numero(m.balanceAfter)} ${m.unit}.`);
    setTimeout(() => this.aviso.set(null), 6000);
    this.existencias.recargar();
  }
}
