// ---------------------------------------------------------------------------
// <app-dashboard> — Figma 2 · Dashboard (admin) y 8 · Staff · Dashboard.
// El tablero de resumen: lo que de verdad se consulta para decidir.
//
//   GET /dashboard/summary  cada 20 s (se actualiza solo)
//   Requieren atención → Entregar (PATCH status COMPLETED),
//                        Cobrar (POST /payments), Aceptar (PATCH IN_PROGRESS)
// ---------------------------------------------------------------------------

import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AjusteInventario } from '../../componentes/ajuste-inventario';
import { CobroOrden } from '../../componentes/cobro-orden';
import { Encabezado } from '../../componentes/encabezado';
import { ESTADOS } from '../../componentes/estados';
import { Icono } from '../../componentes/icono';
import { META_PREPARACION_MIN, REFRESCO_MS } from '../../config';
import { COLOR_STOCK, ESTADO_STOCK } from '../../modelos/etiquetas';
import type { AttentionItem, InventoryItem, OrderStatus } from '../../modelos/panel';
import { mensajeDeApi } from '../../servicios/errores';
import { InventarioApi } from '../../servicios/inventario-api';
import { OrdenesApi } from '../../servicios/ordenes-api';
import { Sucursal } from '../../servicios/sucursal';
import { TableroApi } from '../../servicios/tablero-api';
import { Sesion } from '../../sesion/sesion';
import { consultar } from '../../utilidades/consulta';
import { HacePipe, MonedaPipe, NumeroPipe, fechaLarga, hace, minutosDesde } from '../../utilidades/formato';

@Component({
  selector: 'app-dashboard',
  imports: [Encabezado, Icono, RouterLink, MonedaPipe, NumeroPipe, HacePipe, AjusteInventario, CobroOrden, ESTADOS],
  template: `
    <app-encabezado titulo="Resumen del día" [subtitulo]="subtitulo()" />

    @if (aviso(); as a) {
      <div class="aviso" [class.aviso--error]="a.error" [class.aviso--exito]="!a.error" role="status">{{ a.texto }}</div>
    }

    @if (resumen.cargando()) {
      <app-cargando [cuantas]="4" [rejilla]="true" [alto]="130" />
      <app-cargando [cuantas]="4" [alto]="88" />
    } @else if (!resumen.datos()) {
      <app-error-consulta titulo="No pudimos cargar el resumen del día" [mensaje]="resumen.error() ?? ''" (reintentar)="resumen.recargar()" />
    } @else {
      @let r = resumen.datos()!;
      @if (resumen.error(); as e) {
        <app-aviso-desactualizado [mensaje]="e" (reintentar)="resumen.recargar()" />
      }

      <section class="contadores" aria-label="Órdenes por estado">
        <a class="contador contador--coral" routerLink="/ordenes" [queryParams]="{ vista: 'lista', estado: 'PENDING' }">
          <span class="contador__titulo">Nuevas <app-icono nombre="chevron-der" /></span>
          <span class="contador__numero num">{{ dos(r.counts.pending) }}</span>
        </a>
        <a class="contador contador--azul" routerLink="/ordenes" [queryParams]="{ vista: 'lista', estado: 'IN_PROGRESS' }">
          <span class="contador__titulo">En preparación <app-icono nombre="chevron-der" /></span>
          <span class="contador__numero num">{{ dos(r.counts.inProgress) }}</span>
        </a>
        <a class="contador contador--verde" routerLink="/ordenes" [queryParams]="{ vista: 'lista', estado: 'READY' }">
          <span class="contador__titulo">Listas <app-icono nombre="chevron-der" /></span>
          <span class="contador__numero num">{{ dos(r.counts.ready) }}</span>
        </a>
        <a class="contador" routerLink="/ordenes" [queryParams]="{ vista: 'lista', estado: 'COMPLETED', fecha: 'hoy' }">
          <span class="contador__titulo">Entregadas hoy <app-icono nombre="chevron-der" /></span>
          <span class="contador__numero num">{{ dos(r.counts.completedToday) }}</span>
        </a>
      </section>

      <div class="rejilla-2">
        <section class="tarjeta" aria-labelledby="atencion">
          <div class="tarjeta__titulo">
            <h2 id="atencion">Requieren atención</h2>
            <a routerLink="/ordenes" class="enlace">Ver tablero ›</a>
          </div>

          @for (a of r.attention; track a.idOrder + a.reason) {
            <div class="alerta" [class.alerta--urgente]="a.reason === 'CLIENT_ARRIVED'">
              <div class="alerta__icono" [style.background]="a.reason === 'NEW_ORDER' ? 'var(--azul-claro)' : null">
                <app-icono [nombre]="icono(a)" [tam]="26" />
              </div>
              <a class="alerta__texto" [routerLink]="['/ordenes', a.idOrder]" style="text-decoration:none;color:inherit">
                <p class="alerta__titulo">#{{ a.idOrder }} · {{ a.clientName ?? 'Sin cuenta' }}</p>
                <p class="alerta__detalle">{{ a.detail }}</p>
              </a>
              <span class="etiqueta" [class.etiqueta--coral-fuerte]="urgente(a)" [class.etiqueta--arena]="!urgente(a)">
                {{ a.reason === 'CLIENT_ARRIVED' && minutos(a) < 1 ? 'Ahora' : (a.since | hace) }}
              </span>
              <button type="button" class="boton" [class.boton--borde]="a.action !== 'DELIVER'"
                      [disabled]="ocupada() === a.idOrder" (click)="actuar(a)">
                {{ ocupada() === a.idOrder ? '…' : textoAccion[a.action] }}
              </button>
            </div>
          } @empty {
            <app-vacio titulo="Todo en orden" texto="No hay órdenes esperando. Las que lleguen aparecerán aquí solas." icono="palomita" />
          }

          @if (r.salesToday; as ventas) {
          <div class="metricas" style="margin-top:auto">
            <div class="metrica">
              <p class="apagado">Ventas hoy</p>
              <p class="metrica__valor num">{{ ventas.total | moneda }}</p>
            </div>
            <div class="metrica">
              <p class="apagado">Ticket promedio</p>
              <p class="metrica__valor num">{{ ventas.averageTicket | moneda }}</p>
            </div>
            <div class="metrica">
              <p class="apagado">Órdenes</p>
              <p class="metrica__valor num">{{ ventas.orders }}</p>
            </div>
          </div>
          }
        </section>

        <div style="display:flex;flex-direction:column;gap:16px">
          <section class="tarjeta" aria-labelledby="alertas-inv">
            <h3 id="alertas-inv">Alertas de inventario</h3>
            <div class="lista-simple">
              @for (i of r.inventoryAlerts; track i.idIngredient) {
                <div class="lista-simple__fila">
                  <div>
                    <p style="font-weight:700;font-size:17px">{{ i.name }}</p>
                    <p class="apagado" style="font-size:15px">Existencia: {{ i.stock | numero }} {{ i.unit }} · mín. {{ i.minStock | numero }}</p>
                  </div>
                  <span class="etiqueta etiqueta--punto" [class]="'etiqueta etiqueta--punto ' + colorStock[i.state]">{{ estadoStock[i.state] }}</span>
                </div>
              } @empty {
                <p class="apagado">Ningún insumo por debajo del mínimo.</p>
              }
            </div>
            @if (r.inventoryAlerts.length) {
              <a routerLink="/inventario" class="enlace">Ver inventario ›</a>
            }
          </section>

          <section class="tarjeta" aria-labelledby="rapidas">
            <h3 id="rapidas">Acciones rápidas</h3>
            <a routerLink="/nueva-venta" class="boton boton--grande boton--bloque"><app-icono nombre="mas" /> Nueva venta</a>
            <button type="button" class="boton boton--borde boton--grande boton--bloque" (click)="abrirAjuste()" [disabled]="cargandoInsumos()">
              <app-icono nombre="caja" /> {{ cargandoInsumos() ? 'Cargando…' : 'Registrar ajuste' }}
            </button>
          </section>
        </div>
      </div>
    }

    @if (cobrando(); as id) {
      <app-cobro-orden [idOrden]="id" (cerrar)="cobrando.set(null)" (hecho)="alCobrar(id)" />
    }
    @if (insumosAjuste(); as lista) {
      <app-ajuste-inventario [insumos]="lista" [idLocation]="sucursal.parametro()"
                             (cerrar)="insumosAjuste.set(null)" (hecho)="alAjustar()" />
    }
  `,
})
export class Dashboard {
  private readonly api = inject(TableroApi);
  private readonly ordenes = inject(OrdenesApi);
  private readonly inventario = inject(InventarioApi);
  protected readonly sucursal = inject(Sucursal);
  protected readonly sesion = inject(Sesion);

  protected readonly estadoStock = ESTADO_STOCK;
  protected readonly colorStock = COLOR_STOCK;
  protected readonly textoAccion: Record<AttentionItem['action'], string> = {
    DELIVER: 'Entregar',
    CHARGE: 'Cobrar',
    ACCEPT: 'Aceptar',
  };

  protected readonly resumen = consultar(
    () => this.sucursal.parametro(),
    (id) => this.api.resumen(id),
    { cadaMs: REFRESCO_MS },
  );

  protected readonly subtitulo = computed(() => {
    const en = this.resumen.estado().actualizadoEn;
    const cuando = en ? ` · Actualizado ${hace(new Date(en).toISOString())}` : '';
    return `${fechaLarga()} · ${this.sucursal.nombre()}${cuando}`;
  });

  protected readonly ocupada = signal<number | null>(null);
  protected readonly cobrando = signal<number | null>(null);
  protected readonly insumosAjuste = signal<InventoryItem[] | null>(null);
  protected readonly cargandoInsumos = signal(false);
  protected readonly aviso = signal<{ texto: string; error: boolean } | null>(null);
  private temporizador?: ReturnType<typeof setTimeout>;

  protected dos(n: number): string {
    return String(n).padStart(2, '0');
  }

  protected minutos(a: AttentionItem): number {
    return minutosDesde(a.since);
  }

  protected urgente(a: AttentionItem): boolean {
    return a.reason === 'CLIENT_ARRIVED' || minutosDesde(a.since) > META_PREPARACION_MIN;
  }

  protected icono(a: AttentionItem): string {
    return a.reason === 'CLIENT_ARRIVED' ? 'carro' : a.reason === 'PAYMENT_PENDING' ? 'tarjeta' : 'reloj';
  }

  protected actuar(a: AttentionItem): void {
    if (a.action === 'CHARGE') {
      this.cobrando.set(a.idOrder);
      return;
    }
    const estado: OrderStatus = a.action === 'DELIVER' ? 'COMPLETED' : 'IN_PROGRESS';
    this.ocupada.set(a.idOrder);
    this.ordenes.cambiarEstado(a.idOrder, estado as 'COMPLETED' | 'IN_PROGRESS').subscribe({
      next: () => {
        this.ocupada.set(null);
        this.avisar(a.action === 'DELIVER' ? `Orden #${a.idOrder} entregada.` : `Orden #${a.idOrder} aceptada: a preparar.`);
        this.resumen.recargar();
      },
      error: (e) => {
        this.ocupada.set(null);
        this.avisar(`#${a.idOrder}: ${mensajeDeApi(e)}`, true);
      },
    });
  }

  protected alCobrar(id: number): void {
    this.cobrando.set(null);
    this.avisar(`Pago de la orden #${id} registrado.`);
    this.resumen.recargar();
  }

  protected abrirAjuste(): void {
    this.cargandoInsumos.set(true);
    this.inventario.existencias({ idLocation: this.sucursal.parametro() }).subscribe({
      next: (lista) => {
        this.cargandoInsumos.set(false);
        this.insumosAjuste.set(lista);
      },
      error: (e) => {
        this.cargandoInsumos.set(false);
        this.avisar(mensajeDeApi(e), true);
      },
    });
  }

  protected alAjustar(): void {
    this.insumosAjuste.set(null);
    this.avisar('Ajuste de inventario registrado.');
    this.resumen.recargar();
  }

  private avisar(texto: string, error = false): void {
    this.aviso.set({ texto, error });
    clearTimeout(this.temporizador);
    this.temporizador = setTimeout(() => this.aviso.set(null), 6000);
  }
}
