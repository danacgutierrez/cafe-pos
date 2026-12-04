// ---------------------------------------------------------------------------
// <app-reportes> — Figma 7 · Reportes. Solo admin.
//   GET /reports/sales?from&to      ventas, ticket, por día, más vendidos…
//   GET /reports/inventory?from&to  consumo, merma y ajustes
//   GET /reports/export?type=…      CSV
// Sin fechas el servicio usa los últimos 7 días; from > to responde 400.
// ---------------------------------------------------------------------------

import { Component, computed, inject, signal } from '@angular/core';
import { EMPTY, type Observable } from 'rxjs';
import { Encabezado } from '../../componentes/encabezado';
import { ESTADOS } from '../../componentes/estados';
import { Icono } from '../../componentes/icono';
import { METODO_PAGO } from '../../modelos/etiquetas';
import type { InventoryReport, SalesReport } from '../../modelos/panel';
import { descargar } from '../../servicios/api';
import { mensajeDeApi } from '../../servicios/errores';
import { type Rango, ReportesApi } from '../../servicios/reportes-api';
import { Sucursal } from '../../servicios/sucursal';
import { consultar } from '../../utilidades/consulta';
import { MonedaPipe, NumeroPipe, fechaLarga, isoDia, sumarDias } from '../../utilidades/formato';

type Periodo = 'hoy' | 'semana' | 'mes' | 'otro';

@Component({
  selector: 'app-reportes',
  imports: [Encabezado, Icono, ESTADOS, MonedaPipe, NumeroPipe],
  template: `
    <app-encabezado titulo="Reportes" [subtitulo]="subtitulo()">
      <div class="segmentado segmentado--blanco" role="tablist" aria-label="Periodo">
        <button type="button" role="tab" [class.activo]="periodo() === 'hoy'" (click)="elegir('hoy')">Hoy</button>
        <button type="button" role="tab" [class.activo]="periodo() === 'semana'" (click)="elegir('semana')">Semana</button>
        <button type="button" role="tab" [class.activo]="periodo() === 'mes'" (click)="elegir('mes')">Mes</button>
        <button type="button" role="tab" [class.activo]="periodo() === 'otro'" (click)="periodo.set('otro')">Fechas</button>
      </div>
      <button type="button" class="boton boton--borde" (click)="exportar('sales')" [disabled]="!!exportando() || !!errorRango()">
        <app-icono nombre="descargar" /> {{ exportando() === 'sales' ? 'Exportando…' : 'Ventas CSV' }}
      </button>
      <button type="button" class="boton boton--borde" (click)="exportar('inventory')" [disabled]="!!exportando() || !!errorRango()">
        <app-icono nombre="descargar" /> {{ exportando() === 'inventory' ? 'Exportando…' : 'Inventario CSV' }}
      </button>
    </app-encabezado>

    @if (periodo() === 'otro') {
      <div class="chips">
        <label for="r-desde" class="campo__etiqueta">Desde</label>
        <input id="r-desde" type="date" [value]="desde()" [max]="hoy" (change)="desde.set($any($event.target).value)" style="width:auto;background:var(--blanco)" [class.invalido]="!!errorRango()" />
        <label for="r-hasta" class="campo__etiqueta">Hasta</label>
        <input id="r-hasta" type="date" [value]="hasta()" [max]="hoy" (change)="hasta.set($any($event.target).value)" style="width:auto;background:var(--blanco)" [class.invalido]="!!errorRango()" />
        @if (errorRango(); as e) { <span class="error">{{ e }}</span> }
      </div>
    }
    @if (errorExportar(); as e) { <div class="aviso aviso--error" role="alert">{{ e }}</div> }

    @if (ventas.cargando()) {
      <app-cargando [cuantas]="4" [rejilla]="true" [alto]="120" />
      <app-cargando [cuantas]="2" [rejilla]="true" [alto]="320" />
    } @else if (!ventas.datos()) {
      <app-error-consulta titulo="No pudimos cargar los reportes de ventas" [mensaje]="ventas.error() ?? ''" (reintentar)="ventas.recargar()" />
    } @else {
      @let v = ventas.datos()!;
      @if (ventas.error(); as e) { <app-aviso-desactualizado [mensaje]="e" (reintentar)="ventas.recargar()" /> }

      <section class="contadores">
        <div class="contador contador--chico" style="cursor:default">
          <span class="contador__titulo">Ventas</span>
          <span class="contador__numero num">{{ v.sales | moneda }}</span>
          @if (v.salesChangePct !== null) {
            <span class="metrica__nota" [class.exito-texto]="v.salesChangePct >= 0" [class.peligro-texto]="v.salesChangePct < 0">
              {{ v.salesChangePct >= 0 ? '+' : '' }}{{ v.salesChangePct | numero }} % vs. periodo anterior
            </span>
          }
        </div>
        <div class="contador contador--chico" style="cursor:default">
          <span class="contador__titulo">Órdenes</span>
          <span class="contador__numero num">{{ v.orders }}</span>
        </div>
        <div class="contador contador--chico" style="cursor:default">
          <span class="contador__titulo">Ticket promedio</span>
          <span class="contador__numero num">{{ v.averageTicket | moneda }}</span>
        </div>
        <div class="contador contador--coral contador--chico" style="cursor:default">
          <span class="contador__titulo">Rechazadas</span>
          <span class="contador__numero num">{{ v.rejectedOrders }}</span>
        </div>
      </section>

      @if (!v.orders) {
        <app-vacio titulo="Sin ventas en este periodo" texto="Elige otro periodo o revisa que haya órdenes registradas." icono="grafica" />
      } @else {
        <div class="rejilla-2" style="grid-template-columns:1.4fr 1fr">
          <section class="tarjeta" aria-labelledby="r-dia">
            <div class="tarjeta__titulo">
              <h2 id="r-dia">Ventas por día</h2>
              @if (pico(); as p) { <span class="etiqueta etiqueta--coral-fuerte etiqueta--chica">Día pico: {{ p }}</span> }
            </div>
            <div class="barras" role="img" [attr.aria-label]="'Ventas por día, máximo ' + maximo()">
              @for (d of v.byDay; track d.date) {
                <div class="barras__col" [title]="d.date + ': ' + d.orders + ' órdenes'">
                  <span class="apagado num" style="font-size:12px">{{ d.total | moneda }}</span>
                  <div class="barras__barra" [class.barras__barra--pico]="d.total === maximo() && maximo() > 0"
                       [style.height.%]="maximo() ? (d.total / maximo()) * 80 + 2 : 2"></div>
                  <span class="barras__eti">{{ etiquetaDia(d.date) }}</span>
                </div>
              }
            </div>

            <h3 style="font-size:18px">Métodos de pago</h3>
            <div class="reparto" aria-hidden="true">
              @for (m of v.paymentMethods; track m.method) { <span [style.width.%]="m.pct"></span> }
            </div>
            <div class="chips">
              @for (m of v.paymentMethods; track m.method; let i = $index) {
                <span class="etiqueta etiqueta--chica" [class.etiqueta--azul]="i === 0" [class.etiqueta--coral]="i === 1" [class.etiqueta--verde]="i === 2">
                  {{ metodo[m.method] }} {{ m.pct | numero }} % · {{ m.total | moneda }}
                </span>
              }
            </div>
          </section>

          <section class="tarjeta" aria-labelledby="r-top">
            <h2 id="r-top">Más vendidos</h2>
            <div class="ranking">
              @for (p of v.topProducts; track p.idBeverage; let i = $index) {
                <div class="ranking__fila">
                  <div class="ranking__cabeza"><span>{{ i + 1 }}. {{ p.name }}</span><span class="num" style="font-family:var(--titulo);font-size:20px">{{ p.units }}</span></div>
                  <div class="ranking__barra"><span [style.width.%]="(p.units / maxUnidades()) * 100"></span></div>
                </div>
              } @empty { <p class="apagado">Sin productos vendidos.</p> }
            </div>

            @if (v.rejectionsByReason.length) {
              <h3 style="font-size:18px">Rechazos por motivo</h3>
              <div class="lista-simple">
                @for (r of v.rejectionsByReason; track r.reason) {
                  <p class="dato"><span>{{ r.label }}</span><strong>{{ r.count }}</strong></p>
                }
              </div>
            }
          </section>
        </div>
      }
    }

    <!-- Inventario -->
    @if (inventario.cargando()) {
      <app-cargando [cuantas]="1" [alto]="240" />
    } @else if (!inventario.datos()) {
      <app-error-consulta titulo="No pudimos cargar el reporte de inventario" [mensaje]="inventario.error() ?? ''" (reintentar)="inventario.recargar()" />
    } @else {
      @let inv = inventario.datos()!;
      <div class="rejilla-2" style="grid-template-columns:1fr 1fr">
        <section class="tarjeta" aria-labelledby="r-consumo">
          <h2 id="r-consumo">Consumo de insumos</h2>
          @if (inv.consumption.length) {
            <table class="tabla">
              <thead><tr><th>Insumo</th><th class="der">Consumido</th></tr></thead>
              <tbody>
                @for (c of inv.consumption; track c.idIngredient) {
                  <tr><td>{{ c.name }}</td><td class="der num" style="font-weight:700">{{ c.consumed | numero }} {{ c.unit }}</td></tr>
                }
              </tbody>
            </table>
          } @else { <p class="apagado">Sin consumo registrado en el periodo.</p> }
        </section>
        <section class="tarjeta" aria-labelledby="r-merma">
          <h2 id="r-merma">Merma y ajustes</h2>
          <div class="metricas">
            <div class="metrica"><p class="apagado">Ajustes</p><p class="metrica__valor num">{{ inv.adjustments.count }}</p></div>
            <div class="metrica"><p class="apagado">Entradas</p><p class="metrica__valor num exito-texto">+{{ inv.adjustments.totalIn | numero }}</p></div>
            <div class="metrica"><p class="apagado">Salidas</p><p class="metrica__valor num peligro-texto">-{{ inv.adjustments.totalOut | numero }}</p></div>
          </div>
          @if (inv.waste.length) {
            <table class="tabla">
              <thead><tr><th>Insumo</th><th class="der">Merma</th></tr></thead>
              <tbody>
                @for (w of inv.waste; track w.idIngredient) {
                  <tr><td>{{ w.name }}</td><td class="der num peligro-texto" style="font-weight:700">{{ w.quantity | numero }} {{ w.unit }}</td></tr>
                }
              </tbody>
            </table>
          } @else { <p class="apagado">Sin merma en el periodo.</p> }
        </section>
      </div>
    }
  `,
})
export class Reportes {
  private readonly api = inject(ReportesApi);
  private readonly sucursal = inject(Sucursal);

  protected readonly hoy = isoDia();
  protected readonly metodo = METODO_PAGO;

  protected readonly periodo = signal<Periodo>('semana');
  protected readonly desde = signal(isoDia(sumarDias(new Date(), -6)));
  protected readonly hasta = signal(this.hoy);

  protected readonly errorRango = computed(() =>
    this.desde() && this.hasta() && this.desde() > this.hasta() ? 'La fecha inicial es posterior a la final.' : null,
  );

  private readonly rango = computed<Rango>(() => ({
    from: this.desde(),
    to: this.hasta(),
    idLocation: this.sucursal.parametro(),
  }));

  // Si el rango es inválido no se pide nada: se queda el último resultado y el aviso.
  protected readonly ventas = consultar(() => (this.errorRango() ? null : this.rango()), (r): Observable<SalesReport> => (r ? this.api.ventas(r) : EMPTY));
  protected readonly inventario = consultar(() => (this.errorRango() ? null : this.rango()), (r): Observable<InventoryReport> => (r ? this.api.inventario(r) : EMPTY));

  protected readonly maximo = computed(() => Math.max(0, ...(this.ventas.datos()?.byDay ?? []).map((d) => d.total)));
  protected readonly maxUnidades = computed(() => Math.max(1, ...(this.ventas.datos()?.topProducts ?? []).map((p) => p.units)));
  protected readonly pico = computed(() => {
    const dias = this.ventas.datos()?.byDay ?? [];
    if (dias.length < 2 || !this.maximo()) return null;
    const d = dias.find((x) => x.total === this.maximo());
    return d ? this.etiquetaDia(d.date) : null;
  });

  protected readonly subtitulo = computed(() =>
    this.desde() === this.hasta()
      ? `${fechaLarga(this.desde())} · ${this.sucursal.nombre()}`
      : `Del ${fechaLarga(this.desde())} al ${fechaLarga(this.hasta())} · ${this.sucursal.nombre()}`,
  );

  protected readonly exportando = signal<'sales' | 'inventory' | null>(null);
  protected readonly errorExportar = signal<string | null>(null);

  protected elegir(p: Exclude<Periodo, 'otro'>): void {
    this.periodo.set(p);
    const dias = p === 'hoy' ? 0 : p === 'semana' ? 6 : 29;
    this.desde.set(isoDia(sumarDias(new Date(), -dias)));
    this.hasta.set(this.hoy);
  }

  protected etiquetaDia(iso: string): string {
    const d = new Date(`${iso}T12:00:00`);
    return d.toLocaleDateString('es-MX', { weekday: 'short', day: 'numeric' });
  }

  protected exportar(tipo: 'sales' | 'inventory'): void {
    this.exportando.set(tipo);
    this.errorExportar.set(null);
    this.api.exportar(tipo, this.rango()).subscribe({
      next: (blob) => {
        descargar(blob, `reporte-${tipo === 'sales' ? 'ventas' : 'inventario'}-${this.desde()}-a-${this.hasta()}.csv`);
        this.exportando.set(null);
      },
      error: (e) => {
        this.errorExportar.set(`No se pudo exportar: ${mensajeDeApi(e)}`);
        this.exportando.set(null);
      },
    });
  }
}
