// ---------------------------------------------------------------------------
// <app-ordenes> — Figma 2 · Órdenes (Tablero y Lista) y 8 · Staff · Órdenes.
//
// Tablero: tres columnas (Nuevas, Preparando, Listas) + Entregadas plegada.
//          Se actualiza solo cada 20 s. Cada tarjeta trae el botón del
//          siguiente paso: Aceptar → Marcar lista → (Cobrar) → Entregar.
// Lista:   la misma información en tabla, con filtros del servicio
//          (estado, canal, fecha, búsqueda) y paginación.
//
// Query params (los usan los contadores del dashboard):
//   ?vista=lista&estado=PENDING&fecha=hoy
// ---------------------------------------------------------------------------

import { Component, computed, inject, input, linkedSignal, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { EMPTY, type Observable, debounceTime, distinctUntilChanged, map } from 'rxjs';
import { CobroOrden } from '../../componentes/cobro-orden';
import { Encabezado } from '../../componentes/encabezado';
import { ESTADOS } from '../../componentes/estados';
import { Icono } from '../../componentes/icono';
import { Paginacion } from '../../componentes/paginacion';
import { RechazoOrden } from '../../componentes/rechazo-orden';
import { META_PREPARACION_MIN, REFRESCO_MS } from '../../config';
import {
  COLOR_ESTADO_ORDEN,
  ESTADO_ORDEN,
  ESTADO_PAGO,
  ICONO_ORIGEN,
  METODO_PAGO,
  ORIGEN,
  ORIGEN_CORTO,
  ORIGENES,
} from '../../modelos/etiquetas';
import type { OrderListItem, OrderOrigin, OrderStatus, Pagina } from '../../modelos/panel';
import { mensajeDeApi } from '../../servicios/errores';
import { type CambioEstado, OrdenesApi } from '../../servicios/ordenes-api';
import { Sucursal } from '../../servicios/sucursal';
import { consultar } from '../../utilidades/consulta';
import { HacePipe, HoraPipe, MonedaPipe, hace, isoDia, minutosDesde } from '../../utilidades/formato';

const ESTADOS_ORDEN: OrderStatus[] = ['PENDING', 'IN_PROGRESS', 'READY', 'COMPLETED', 'CANCELLED', 'REJECTED'];
const TAMANO_PAGINA = 20;

interface Columna {
  estado: OrderStatus;
  titulo: string;
  punto: string;
}

@Component({
  selector: 'app-ordenes',
  imports: [
    Encabezado, Icono, RouterLink, ReactiveFormsModule, Paginacion, RechazoOrden, CobroOrden,
    MonedaPipe, HacePipe, HoraPipe, ESTADOS,
  ],
  template: `
    <app-encabezado titulo="Órdenes" [subtitulo]="subtitulo()" [conSucursal]="false">
      <label class="buscador">
        <app-icono nombre="buscar" [tam]="18" />
        <span class="sr-only">Buscar orden</span>
        <input type="search" [formControl]="busqueda" placeholder="Buscar # de orden o cliente" autocomplete="off" />
      </label>
      <div class="segmentado segmentado--blanco" role="tablist" aria-label="Vista">
        <button type="button" role="tab" [class.activo]="vistaSel() === 'tablero'" [attr.aria-selected]="vistaSel() === 'tablero'"
                (click)="cambiarVista('tablero')"><app-icono nombre="columnas" [tam]="18" /> Tablero</button>
        <button type="button" role="tab" [class.activo]="vistaSel() === 'lista'" [attr.aria-selected]="vistaSel() === 'lista'"
                (click)="cambiarVista('lista')"><app-icono nombre="lista" [tam]="18" /> Lista</button>
      </div>
      <a routerLink="/nueva-venta" class="boton"><app-icono nombre="mas" /> Nueva venta</a>
    </app-encabezado>

    @if (aviso(); as a) {
      <div class="aviso" [class.aviso--error]="a.error" [class.aviso--exito]="!a.error" role="status">{{ a.texto }}</div>
    }

    <div class="chips" role="group" aria-label="Filtrar por canal">
      <button type="button" class="chip" [class.chip--activo]="origen() === null" (click)="elegirOrigen(null)">
        Todas <span class="chip__cuenta">{{ vistaSel() === 'tablero' ? abiertas().length : (lista.datos()?.total ?? '…') }}</span>
      </button>
      @for (o of origenes; track o) {
        <button type="button" class="chip" [class.chip--activo]="origen() === o" (click)="elegirOrigen(o)">
          <app-icono [nombre]="iconoOrigen[o]" [tam]="18" /> {{ origenCorto[o] }}
          @if (vistaSel() === 'tablero') { <span class="chip__cuenta">{{ cuentaOrigen()[o] }}</span> }
        </button>
      }
    </div>

    @if (vistaSel() === 'tablero') {
      <!-- ===================== TABLERO ===================== -->
      @if (tablero.cargando()) {
        <app-cargando [cuantas]="3" [rejilla]="true" [alto]="420" />
      } @else if (!tablero.datos()) {
        <app-error-consulta titulo="No pudimos cargar las órdenes" [mensaje]="tablero.error() ?? ''" (reintentar)="tablero.recargar()" />
      } @else {
        @if (tablero.error(); as e) { <app-aviso-desactualizado [mensaje]="e" (reintentar)="tablero.recargar()" /> }
        @if (!visibles().length && !entregadas().length) {
          <app-vacio titulo="Sin órdenes por ahora"
                     [texto]="texto() || origen() ? 'Nada coincide con los filtros. Prueba con Todas o borra la búsqueda.' : 'Cuando entre una orden de la app o registres una venta aparecerá aquí sola.'"
                     icono="recibo" />
        } @else {
          <div class="tablero" [class.tablero--abierto]="verEntregadas()">
            @for (c of columnas; track c.estado) {
              <section class="columna" [attr.aria-label]="c.titulo">
                <h2 class="columna__titulo"><span class="punto" [class]="'punto ' + c.punto"></span> {{ c.titulo }}
                  <span class="cuenta">{{ porEstado()[c.estado].length }}</span></h2>
                @for (o of porEstado()[c.estado]; track o.id) {
          <article class="orden" [class.orden--llego]="o.arrivedAt && o.status === 'READY'">
            <div class="orden__cabeza">
              <a class="orden__numero" [routerLink]="['/ordenes', o.id]">#{{ o.id }}</a>
              <span class="etiqueta etiqueta--chica" [class.etiqueta--coral-fuerte]="tarde(o)" [class.etiqueta--arena]="!tarde(o)">{{ o.createdAt | hace }}</span>
            </div>
            <div class="orden__canal">
              <app-icono [nombre]="iconoOrigen[o.origin]" [tam]="18" /> {{ origen_[o.origin] }}
              @if (o.paymentState === 'PENDING') { <span class="etiqueta etiqueta--arena etiqueta--chica" style="margin-left:auto">Pago pendiente</span> }
            </div>
            <div class="orden__cliente"><span>{{ o.clientName ?? 'Sin cuenta' }}</span><span class="orden__total">{{ o.total | moneda }}</span></div>
            <p class="orden__producto">{{ o.itemsSummary }}</p>
            @if (o.note) { <p class="orden__nota">Nota: {{ o.note }}</p> }
            @if (o.arrivedAt && o.status === 'READY') {
              <p class="orden__llego"><app-icono nombre="carro" [tam]="18" />
                Ya llegó{{ o.vehicle ? ' · ' + o.vehicle.model + ' ' + o.vehicle.color + ' · ' + o.vehicle.plate : '' }}</p>
            }
            <div class="acciones">
              @switch (o.status) {
                @case ('PENDING') {
                  <button type="button" class="boton crece" [disabled]="ocupada() === o.id" (click)="mover(o, 'IN_PROGRESS')">
                    <app-icono nombre="palomita" [tam]="20" /> Aceptar
                  </button>
                  <button type="button" class="boton-icono" (click)="rechazando.set(o.id)" [attr.aria-label]="'Rechazar orden #' + o.id">
                    <app-icono nombre="tache" [tam]="20" />
                  </button>
                }
                @case ('IN_PROGRESS') {
                  <button type="button" class="boton crece" [disabled]="ocupada() === o.id" (click)="mover(o, 'READY')">
                    <app-icono nombre="palomita" [tam]="20" /> Marcar lista
                  </button>
                }
                @case ('READY') {
                  @if (o.paymentState === 'PENDING') {
                    <button type="button" class="boton boton--borde crece" (click)="cobrando.set(o)">
                      <app-icono nombre="tarjeta" [tam]="20" /> Cobrar {{ o.total | moneda }}
                    </button>
                  } @else {
                    <button type="button" class="boton boton--verde crece" [disabled]="ocupada() === o.id" (click)="mover(o, 'COMPLETED')">
                      <app-icono [nombre]="o.origin === 'APP_DELIVERY' ? 'camion' : o.origin === 'APP_CURBSIDE' ? 'carro' : 'palomita'" [tam]="20" />
                      {{ o.origin === 'APP_DELIVERY' ? 'Entregar a repartidor' : o.origin === 'APP_CURBSIDE' ? 'Entregar en auto' : 'Entregar' }}
                    </button>
                  }
                }
              }
            </div>
          </article>
                } @empty {
                  <p class="apagado" style="padding:8px">Nada aquí.</p>
                }
              </section>
            }
            @if (verEntregadas()) {
              <section class="columna" aria-label="Entregadas">
                <h2 class="columna__titulo"><app-icono nombre="palomita" /> Entregadas
                  <button type="button" class="cerrar" style="margin-left:auto;width:32px;height:32px" (click)="verEntregadas.set(false)" aria-label="Plegar entregadas"><app-icono nombre="chevron-izq" [tam]="16" /></button>
                </h2>
                @for (o of entregadas(); track o.id) {
                  <a class="orden" [routerLink]="['/ordenes', o.id]">
                    <div class="orden__cabeza"><span class="orden__numero">#{{ o.id }}</span><span class="etiqueta etiqueta--verde etiqueta--chica">{{ o.createdAt | hora }}</span></div>
                    <div class="orden__cliente"><span>{{ o.clientName ?? 'Sin cuenta' }}</span><span class="orden__total">{{ o.total | moneda }}</span></div>
                  </a>
                } @empty { <p class="apagado" style="padding:8px">Aún no hay entregas hoy.</p> }
              </section>
            } @else {
              <button type="button" class="columna columna--cerrada" (click)="verEntregadas.set(true)"
                      [attr.aria-label]="'Ver ' + entregadas().length + ' entregadas hoy'">
                <span class="cerrar" style="background:var(--blanco)"><app-icono nombre="palomita" /></span>
                <span>{{ entregadas().length }}</span>
                <app-icono nombre="chevron-der" [tam]="18" />
              </button>
            }
          </div>
        }
      }
    } @else {
      <!-- ===================== LISTA ===================== -->
      <div class="barra-filtros">
        <div class="chips">
          <label class="sr-only" for="f-estado">Estado</label>
          <select id="f-estado" style="width:auto;background:var(--blanco)" [value]="estadoSel() ?? ''" (change)="elegirEstado($event)">
            <option value="">Todos los estados</option>
            @for (e of estadosOrden; track e) { <option [value]="e" [selected]="estadoSel() === e">{{ estadoOrden[e] }}</option> }
          </select>
          <label class="sr-only" for="f-fecha">Fecha</label>
          <input id="f-fecha" type="date" style="width:auto;background:var(--blanco)" [value]="fechaSel() ?? ''" (change)="elegirFecha($event)" />
          @if (fechaSel()) { <button type="button" class="enlace" (click)="fechaSel.set(null); pagina.set(1)">Todas las fechas</button> }
        </div>
        @if (lista.estado().cargando && lista.datos()) { <span class="apagado">Actualizando…</span> }
      </div>

      @if (lista.cargando()) {
        <app-cargando [cuantas]="8" />
      } @else if (!lista.datos()) {
        <app-error-consulta titulo="No pudimos cargar las órdenes" [mensaje]="lista.error() ?? ''" (reintentar)="lista.recargar()" />
      } @else {
        @let p = lista.datos()!;
        @if (lista.error(); as e) { <app-aviso-desactualizado [mensaje]="e" (reintentar)="lista.recargar()" /> }
        @if (!p.items.length) {
          <app-vacio titulo="No hay órdenes con estos filtros" texto="Cambia el estado, la fecha o la búsqueda." icono="recibo" />
        } @else {
          <div class="tabla-marco">
            <table class="tabla">
              <thead>
                <tr><th>Orden</th><th>Hora</th><th>Canal</th><th>Cliente</th><th>Productos</th><th class="der">Total</th><th>Pago</th><th>Estado</th></tr>
              </thead>
              <tbody>
                @for (o of p.items; track o.id) {
                  <tr class="clicable" tabindex="0" (click)="abrir(o.id)" (keydown.enter)="abrir(o.id)">
                    <td class="principal-celda">#{{ o.id }}</td>
                    <td class="num">{{ o.createdAt | hora }}<div class="sub">{{ o.createdAt | hace }}</div></td>
                    <td>{{ origenCorto[o.origin] }}</td>
                    <td>{{ o.clientName ?? 'Sin cuenta' }}</td>
                    <td>{{ o.itemsSummary }}</td>
                    <td class="der num" style="font-weight:700">{{ o.total | moneda }}</td>
                    <td>{{ o.paymentMethod ? metodoPago[o.paymentMethod] : '—' }}
                      <div class="sub" [class.peligro-texto]="o.paymentState === 'PENDING'">{{ estadoPago[o.paymentState] }}</div></td>
                    <td><span [class]="'etiqueta etiqueta--punto etiqueta--chica ' + colorEstado[o.status]">{{ o.statusLabel || estadoOrden[o.status] }}</span></td>
                  </tr>
                }
              </tbody>
            </table>
            <app-paginacion [pagina]="p.page" [tamano]="p.pageSize" [total]="p.total" (cambiar)="pagina.set($event)" />
          </div>
        }
      }
    }


    @if (rechazando(); as id) {
      <app-rechazo-orden [idOrden]="id" (cerrar)="rechazando.set(null)" (hecho)="alRechazar(id)" />
    }
    @if (cobrando(); as o) {
      <app-cobro-orden [idOrden]="o.id" [total]="o.total" (cerrar)="cobrando.set(null)" (hecho)="alCobrar(o.id)" />
    }
  `,
})
export class Ordenes {
  private readonly api = inject(OrdenesApi);
  private readonly sucursal = inject(Sucursal);
  private readonly router = inject(Router);

  /* ---------- query params (withComponentInputBinding) ---------- */
  readonly vista = input<string>();
  readonly estado = input<string>();
  readonly fecha = input<string>();

  protected readonly vistaSel = linkedSignal<'tablero' | 'lista'>(() => (this.vista() === 'lista' ? 'lista' : 'tablero'));
  protected readonly estadoSel = linkedSignal<OrderStatus | null>(() =>
    ESTADOS_ORDEN.includes(this.estado() as OrderStatus) ? (this.estado() as OrderStatus) : null,
  );
  protected readonly fechaSel = linkedSignal<string | null>(() => (this.fecha() === 'hoy' ? isoDia() : (this.fecha() ?? null)));

  /* ---------- tablas de etiquetas para la plantilla ---------- */
  protected readonly origenes = ORIGENES;
  protected readonly origen_ = ORIGEN;
  protected readonly origenCorto = ORIGEN_CORTO;
  protected readonly iconoOrigen = ICONO_ORIGEN;
  protected readonly estadoOrden = ESTADO_ORDEN;
  protected readonly colorEstado = COLOR_ESTADO_ORDEN;
  protected readonly estadosOrden = ESTADOS_ORDEN;
  protected readonly metodoPago = METODO_PAGO;
  protected readonly estadoPago = ESTADO_PAGO;
  protected readonly columnas: Columna[] = [
    { estado: 'PENDING', titulo: 'Nuevas', punto: '' },
    { estado: 'IN_PROGRESS', titulo: 'Preparando', punto: 'punto--azul' },
    { estado: 'READY', titulo: 'Listas', punto: 'punto--verde' },
  ];

  /* ---------- filtros ---------- */
  protected readonly origen = signal<OrderOrigin | null>(null);
  protected readonly texto = signal('');
  protected readonly pagina = signal(1);
  protected readonly busqueda = new FormControl('', { nonNullable: true });

  /* ---------- tablero: todo lo abierto, filtrado aquí ---------- */
  protected readonly tablero = consultar(
    () => ({ activa: this.vistaSel() === 'tablero', idLocation: this.sucursal.parametro() }),
    (f): Observable<Pagina<OrderListItem>> =>
      f.activa ? this.api.listar({ idLocation: f.idLocation, pageSize: 100 }) : EMPTY,
    { cadaMs: REFRESCO_MS },
  );

  private readonly todas = computed(() => this.tablero.datos()?.items ?? []);

  private readonly coincidenTexto = computed(() => {
    const t = this.texto().toLowerCase().replace('#', '');
    return t
      ? this.todas().filter((o) => String(o.id).includes(t) || (o.clientName ?? 'sin cuenta').toLowerCase().includes(t))
      : this.todas();
  });

  protected readonly abiertas = computed(() =>
    this.coincidenTexto().filter((o) => ['PENDING', 'IN_PROGRESS', 'READY'].includes(o.status)),
  );

  protected readonly cuentaOrigen = computed(() => {
    const cuenta: Record<OrderOrigin, number> = { APP_CURBSIDE: 0, APP_PICKUP: 0, APP_DELIVERY: 0, IN_STORE: 0 };
    for (const o of this.abiertas()) cuenta[o.origin]++;
    return cuenta;
  });

  protected readonly visibles = computed(() => {
    const origen = this.origen();
    return origen ? this.abiertas().filter((o) => o.origin === origen) : this.abiertas();
  });

  protected readonly porEstado = computed(() => {
    const grupos: Record<OrderStatus, OrderListItem[]> = {
      PENDING: [], IN_PROGRESS: [], READY: [], COMPLETED: [], CANCELLED: [], REJECTED: [],
    };
    // Las más viejas primero: son las que llevan más tiempo esperando.
    for (const o of [...this.visibles()].sort((a, b) => a.createdAt.localeCompare(b.createdAt))) grupos[o.status].push(o);
    return grupos;
  });

  protected readonly entregadas = computed(() => {
    const hoy = isoDia();
    const origen = this.origen();
    return this.coincidenTexto()
      .filter((o) => o.status === 'COMPLETED' && isoDia(new Date(o.createdAt)) === hoy && (!origen || o.origin === origen))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  });

  protected readonly verEntregadas = signal(false);

  /* ---------- lista: filtros del servicio ---------- */
  protected readonly lista = consultar(
    () => ({
      activa: this.vistaSel() === 'lista',
      idLocation: this.sucursal.parametro(),
      status: this.estadoSel() ?? undefined,
      origin: this.origen() ?? undefined,
      date: this.fechaSel() ?? undefined,
      q: this.texto() || undefined,
      page: this.pagina(),
      pageSize: TAMANO_PAGINA,
    }),
    ({ activa, ...f }): Observable<Pagina<OrderListItem>> => (activa ? this.api.listar(f) : EMPTY),
  );

  protected readonly subtitulo = computed(() => {
    const c = this.vistaSel() === 'tablero' ? this.tablero : this.lista;
    const en = c.estado().actualizadoEn;
    return this.vistaSel() === 'tablero'
      ? `Se actualiza sola · última: ${en ? hace(new Date(en).toISOString()) : '…'}`
      : 'Todas las órdenes de la sucursal';
  });

  /* ---------- acciones ---------- */
  protected readonly ocupada = signal<number | null>(null);
  protected readonly rechazando = signal<number | null>(null);
  protected readonly cobrando = signal<OrderListItem | null>(null);
  protected readonly aviso = signal<{ texto: string; error: boolean } | null>(null);
  private temporizador?: ReturnType<typeof setTimeout>;

  constructor() {
    this.busqueda.valueChanges
      .pipe(debounceTime(300), map((t) => t.trim()), distinctUntilChanged(), takeUntilDestroyed())
      .subscribe((t) => {
        this.texto.set(t);
        this.pagina.set(1);
      });
  }

  protected cambiarVista(v: 'tablero' | 'lista'): void {
    this.vistaSel.set(v);
    this.router.navigate([], { queryParams: { vista: v === 'lista' ? 'lista' : null }, queryParamsHandling: 'merge', replaceUrl: true });
  }

  protected elegirOrigen(o: OrderOrigin | null): void {
    this.origen.set(o);
    this.pagina.set(1);
  }

  protected elegirEstado(e: Event): void {
    const v = (e.target as HTMLSelectElement).value;
    this.estadoSel.set(v ? (v as OrderStatus) : null);
    this.pagina.set(1);
  }

  protected elegirFecha(e: Event): void {
    this.fechaSel.set((e.target as HTMLInputElement).value || null);
    this.pagina.set(1);
  }

  protected tarde(o: OrderListItem): boolean {
    return o.status !== 'COMPLETED' && minutosDesde(o.createdAt) > META_PREPARACION_MIN;
  }

  protected abrir(id: number): void {
    this.router.navigate(['/ordenes', id]);
  }

  protected mover(o: OrderListItem, estado: CambioEstado): void {
    this.ocupada.set(o.id);
    this.api.cambiarEstado(o.id, estado).subscribe({
      next: (d) => {
        this.ocupada.set(null);
        this.avisar(`Orden #${o.id}: ${d.statusLabel || ESTADO_ORDEN[d.status]}.`);
        this.tablero.recargar();
      },
      error: (e) => {
        this.ocupada.set(null);
        this.avisar(`Orden #${o.id}: ${mensajeDeApi(e)}`, true);
        this.tablero.recargar();
      },
    });
  }

  protected alRechazar(id: number): void {
    this.rechazando.set(null);
    this.avisar(`Orden #${id} rechazada. Se le avisó al cliente.`);
    this.tablero.recargar();
  }

  protected alCobrar(id: number): void {
    this.cobrando.set(null);
    this.avisar(`Pago de la orden #${id} registrado. Ya se puede entregar.`);
    this.tablero.recargar();
  }

  private avisar(texto: string, error = false): void {
    this.aviso.set({ texto, error });
    clearTimeout(this.temporizador);
    this.temporizador = setTimeout(() => this.aviso.set(null), 6000);
  }
}
