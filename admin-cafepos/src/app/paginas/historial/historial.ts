// ---------------------------------------------------------------------------
// <app-historial> — Figma 7 · Historial. Solo admin. Dos pestañas:
//
// Órdenes terminadas: GET /orders?status&date (entregadas, rechazadas o
//   canceladas de un día) + resumen de GET /reports/sales de ese día.
// Movimientos: GET /audit-log (quién hizo qué: órdenes, inventario,
//   catálogo, personal) con filtros y paginación; exporta a CSV.
// ---------------------------------------------------------------------------

import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { EMPTY, type Observable, debounceTime, distinctUntilChanged, map } from 'rxjs';
import { Encabezado } from '../../componentes/encabezado';
import { ESTADOS } from '../../componentes/estados';
import { Icono } from '../../componentes/icono';
import { Paginacion } from '../../componentes/paginacion';
import { COLOR_ESTADO_ORDEN, ESTADO_ORDEN, METODO_PAGO, MODULO, ORIGEN_CORTO } from '../../modelos/etiquetas';
import type { AuditEntry, AuditModule, OrderListItem, OrderStatus, Pagina, SalesReport } from '../../modelos/panel';
import { descargar } from '../../servicios/api';
import { mensajeDeApi } from '../../servicios/errores';
import { OrdenesApi } from '../../servicios/ordenes-api';
import { ReportesApi } from '../../servicios/reportes-api';
import { Sucursal } from '../../servicios/sucursal';
import { consultar } from '../../utilidades/consulta';
import { FechaHoraPipe, HoraPipe, MonedaPipe, fechaLarga, isoDia, sumarDias } from '../../utilidades/formato';

type Pestana = 'ordenes' | 'movimientos';
const TAMANO = 20;
const MODULOS: AuditModule[] = ['ORDERS', 'INVENTORY', 'CATALOG', 'STAFF'];
const TERMINADAS: OrderStatus[] = ['COMPLETED', 'REJECTED', 'CANCELLED'];

@Component({
  selector: 'app-historial',
  imports: [Encabezado, Icono, ReactiveFormsModule, Paginacion, ESTADOS, MonedaPipe, HoraPipe, FechaHoraPipe],
  template: `
    <app-encabezado titulo="Historial" [subtitulo]="subtitulo()">
      <button type="button" class="boton boton--borde" (click)="exportar()" [disabled]="exportando()">
        <app-icono nombre="descargar" /> {{ exportando() ? 'Exportando…' : 'Exportar CSV' }}
      </button>
    </app-encabezado>

    @if (errorExportar(); as e) { <div class="aviso aviso--error" role="alert">{{ e }}</div> }

    <div class="segmentado segmentado--blanco" role="tablist" style="align-self:flex-start">
      <button type="button" role="tab" [class.activo]="pestana() === 'ordenes'" [attr.aria-selected]="pestana() === 'ordenes'" (click)="cambiar('ordenes')">
        <app-icono nombre="recibo" [tam]="18" /> Órdenes terminadas
      </button>
      <button type="button" role="tab" [class.activo]="pestana() === 'movimientos'" [attr.aria-selected]="pestana() === 'movimientos'" (click)="cambiar('movimientos')">
        <app-icono nombre="reloj" [tam]="18" /> Movimientos
      </button>
    </div>

    <div class="barra-filtros">
      <div class="chips">
        @if (pestana() === 'ordenes') {
          <button type="button" class="chip" [class.chip--activo]="dia() === hoy" (click)="elegirDia(hoy)">Hoy</button>
          <button type="button" class="chip" [class.chip--activo]="dia() === ayer" (click)="elegirDia(ayer)">Ayer</button>
          <label class="chip" [class.chip--activo]="dia() !== hoy && dia() !== ayer">
            <app-icono nombre="calendario" [tam]="18" />
            <span class="sr-only">Elegir fecha</span>
            <input type="date" [value]="dia()" [max]="hoy" (change)="elegirDia($any($event.target).value)"
                   style="border:0;background:transparent;min-height:0;padding:0;width:auto;color:inherit;font-weight:700" />
          </label>
          <label class="sr-only" for="h-estado">Estado</label>
          <select id="h-estado" style="width:auto;background:var(--blanco)" (change)="estado.set($any($event.target).value); pagina.set(1)">
            @for (e of terminadas; track e) { <option [value]="e" [selected]="estado() === e">{{ etiquetaEstado[e] }}s</option> }
          </select>
        } @else {
          <button type="button" class="chip" [class.chip--activo]="modulo() === null" (click)="modulo.set(null); pagina.set(1)">Todo</button>
          @for (m of modulos; track m) {
            <button type="button" class="chip" [class.chip--activo]="modulo() === m" (click)="modulo.set(m); pagina.set(1)">{{ etiquetaModulo[m] }}</button>
          }
          <label class="sr-only" for="h-desde">Desde</label>
          <input id="h-desde" type="date" [value]="desde()" [max]="hasta()" (change)="desde.set($any($event.target).value); pagina.set(1)" style="width:auto;background:var(--blanco)" />
          <span class="apagado">a</span>
          <label class="sr-only" for="h-hasta">Hasta</label>
          <input id="h-hasta" type="date" [value]="hasta()" [min]="desde()" [max]="hoy" (change)="hasta.set($any($event.target).value); pagina.set(1)" style="width:auto;background:var(--blanco)" />
        }
      </div>
      <label class="buscador">
        <app-icono nombre="buscar" [tam]="18" />
        <span class="sr-only">Buscar</span>
        <input type="search" [formControl]="busqueda" [placeholder]="pestana() === 'ordenes' ? 'Buscar # de orden o cliente' : 'Buscar acción, referencia o detalle'" autocomplete="off" />
      </label>
    </div>

    @if (pestana() === 'ordenes') {
      @if (resumen.datos(); as r) {
        <section class="contadores">
          <div class="contador contador--chico" style="cursor:default"><span class="contador__titulo">Ventas del día</span><span class="contador__numero num">{{ r.sales | moneda }}</span></div>
          <div class="contador contador--verde contador--chico" style="cursor:default"><span class="contador__titulo">Entregadas</span><span class="contador__numero num">{{ r.orders }}</span></div>
          <div class="contador contador--azul contador--chico" style="cursor:default"><span class="contador__titulo">Ticket promedio</span><span class="contador__numero num">{{ r.averageTicket | moneda }}</span></div>
          <div class="contador contador--coral contador--chico" style="cursor:default"><span class="contador__titulo">Rechazadas</span><span class="contador__numero num">{{ r.rejectedOrders }}</span></div>
        </section>
      }

      @if (ordenes.cargando()) {
        <app-cargando [cuantas]="8" />
      } @else if (!ordenes.datos()) {
        <app-error-consulta titulo="No pudimos cargar las órdenes terminadas" [mensaje]="ordenes.error() ?? ''" (reintentar)="ordenes.recargar()" />
      } @else {
        @let p = ordenes.datos()!;
        @if (!p.items.length) {
          <app-vacio titulo="Sin órdenes terminadas" [texto]="'No hay órdenes ' + etiquetaEstado[estado()].toLowerCase() + 's el ' + fechaLarga(dia()).toLowerCase() + '.'" icono="recibo" />
        } @else {
          <div class="tabla-marco">
            <table class="tabla">
              <thead><tr><th>Hora</th><th>Orden</th><th>Cliente</th><th>Productos</th><th>Canal</th><th class="der">Total</th><th>Pago</th><th>Estado</th></tr></thead>
              <tbody>
                @for (o of p.items; track o.id) {
                  <tr class="clicable" tabindex="0" (click)="abrir(o.id)" (keydown.enter)="abrir(o.id)">
                    <td class="num apagado">{{ o.createdAt | hora }}</td>
                    <td class="principal-celda">#{{ o.id }}</td>
                    <td style="font-weight:700">{{ o.clientName ?? 'Sin cuenta' }}</td>
                    <td>{{ o.itemsSummary }}</td>
                    <td>{{ origen[o.origin] }}</td>
                    <td class="der num" style="font-weight:700">{{ o.total | moneda }}</td>
                    <td>{{ o.paymentMethod ? metodo[o.paymentMethod] : '—' }}</td>
                    <td><span [class]="'etiqueta etiqueta--punto etiqueta--chica ' + colorEstado[o.status]">{{ o.statusLabel || etiquetaEstado[o.status] }}</span></td>
                  </tr>
                }
              </tbody>
            </table>
            <app-paginacion [pagina]="p.page" [tamano]="p.pageSize" [total]="p.total" (cambiar)="pagina.set($event)" />
          </div>
        }
      }
    } @else {
      @if (movimientos.cargando()) {
        <app-cargando [cuantas]="8" />
      } @else if (!movimientos.datos()) {
        <app-error-consulta titulo="No pudimos cargar el historial" [mensaje]="movimientos.error() ?? ''" (reintentar)="movimientos.recargar()" />
      } @else {
        @let p = movimientos.datos()!;
        @if (!p.items.length) {
          <app-vacio titulo="Sin movimientos en este periodo" texto="Cambia el módulo, las fechas o la búsqueda." icono="reloj" />
        } @else {
          <div class="tabla-marco">
            <table class="tabla">
              <thead><tr><th>Fecha</th><th>Quién</th><th>Módulo</th><th>Acción</th><th>Referencia</th><th>Detalle</th></tr></thead>
              <tbody>
                @for (m of p.items; track m.id) {
                  <tr>
                    <td class="num apagado">{{ m.at | fechaHora }}</td>
                    <td><span style="font-weight:700">{{ m.user.name }}</span><div class="sub">{{ m.user.role === 'admin' ? 'Administrador' : 'Staff' }}</div></td>
                    <td><span class="etiqueta etiqueta--chica">{{ etiquetaModulo[m.module] }}</span></td>
                    <td style="font-weight:700">{{ m.action }}</td>
                    <td>{{ m.reference }}</td>
                    <td class="apagado">{{ m.details }}</td>
                  </tr>
                }
              </tbody>
            </table>
            <app-paginacion [pagina]="p.page" [tamano]="p.pageSize" [total]="p.total" (cambiar)="pagina.set($event)" />
          </div>
        }
      }
    }
  `,
})
export class Historial {
  private readonly ordenesApi = inject(OrdenesApi);
  private readonly reportesApi = inject(ReportesApi);
  private readonly sucursal = inject(Sucursal);
  private readonly router = inject(Router);

  protected readonly hoy = isoDia();
  protected readonly ayer = isoDia(sumarDias(new Date(), -1));
  protected readonly modulos = MODULOS;
  protected readonly terminadas = TERMINADAS;
  protected readonly etiquetaModulo = MODULO;
  protected readonly etiquetaEstado = ESTADO_ORDEN;
  protected readonly colorEstado = COLOR_ESTADO_ORDEN;
  protected readonly metodo = METODO_PAGO;
  protected readonly origen = ORIGEN_CORTO;
  protected readonly fechaLarga = fechaLarga;

  protected readonly pestana = signal<Pestana>('ordenes');
  protected readonly pagina = signal(1);
  protected readonly busqueda = new FormControl('', { nonNullable: true });
  private readonly texto = signal('');

  /* ---------- órdenes terminadas ---------- */
  protected readonly dia = signal(this.hoy);
  protected readonly estado = signal<OrderStatus>('COMPLETED');

  protected readonly ordenes = consultar(
    () => ({
      activa: this.pestana() === 'ordenes',
      idLocation: this.sucursal.parametro(),
      status: this.estado(),
      date: this.dia(),
      q: this.texto() || undefined,
      page: this.pagina(),
      pageSize: TAMANO,
    }),
    ({ activa, ...f }): Observable<Pagina<OrderListItem>> => (activa ? this.ordenesApi.listar(f) : EMPTY),
  );

  protected readonly resumen = consultar(
    () => ({ activa: this.pestana() === 'ordenes', from: this.dia(), to: this.dia(), idLocation: this.sucursal.parametro() }),
    ({ activa, ...r }): Observable<SalesReport> => (activa ? this.reportesApi.ventas(r) : EMPTY),
  );

  /* ---------- movimientos ---------- */
  protected readonly modulo = signal<AuditModule | null>(null);
  protected readonly desde = signal(isoDia(sumarDias(new Date(), -6)));
  protected readonly hasta = signal(this.hoy);

  private readonly filtrosMovimientos = computed(() => ({
    module: this.modulo() ?? undefined,
    from: this.desde() || undefined,
    to: this.hasta() || undefined,
    q: this.texto() || undefined,
    idLocation: this.sucursal.parametro(),
    page: this.pagina(),
    pageSize: TAMANO,
  }));

  protected readonly movimientos = consultar(
    () => ({ activa: this.pestana() === 'movimientos', ...this.filtrosMovimientos() }),
    ({ activa, ...f }): Observable<Pagina<AuditEntry>> => (activa ? this.reportesApi.historial(f) : EMPTY),
  );

  protected readonly subtitulo = computed(() =>
    this.pestana() === 'ordenes'
      ? `Órdenes terminadas de ${this.sucursal.nombre()} · ${fechaLarga(this.dia())}`
      : `Quién hizo qué en ${this.sucursal.nombre()}`,
  );

  protected readonly exportando = signal(false);
  protected readonly errorExportar = signal<string | null>(null);

  constructor() {
    this.busqueda.valueChanges
      .pipe(debounceTime(300), map((t) => t.trim()), distinctUntilChanged(), takeUntilDestroyed())
      .subscribe((t) => {
        this.texto.set(t);
        this.pagina.set(1);
      });
  }

  protected cambiar(p: Pestana): void {
    this.pestana.set(p);
    this.pagina.set(1);
  }

  protected elegirDia(d: string): void {
    if (!d) return;
    this.dia.set(d);
    this.pagina.set(1);
  }

  protected abrir(id: number): void {
    this.router.navigate(['/ordenes', id]);
  }

  protected exportar(): void {
    this.exportando.set(true);
    this.errorExportar.set(null);
    const ordenes = this.pestana() === 'ordenes';
    const peticion = ordenes
      ? this.reportesApi.exportar('sales', { from: this.dia(), to: this.dia(), idLocation: this.sucursal.parametro() })
      : this.reportesApi.exportarHistorial(this.filtrosMovimientos());
    peticion.subscribe({
      next: (blob) => {
        descargar(blob, ordenes ? `ventas-${this.dia()}.csv` : `historial-${this.desde()}-a-${this.hasta()}.csv`);
        this.exportando.set(false);
      },
      error: (e) => {
        this.errorExportar.set(`No se pudo exportar: ${mensajeDeApi(e)}`);
        this.exportando.set(false);
      },
    });
  }
}
