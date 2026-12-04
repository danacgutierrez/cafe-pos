// ---------------------------------------------------------------------------
// <app-detalle-orden> — Figma 2 · Detalle de orden y 8 · Staff · Detalle.
// GET /orders/:id (cada 20 s). Una orden que no existe → pantalla de
// "no encontrado"; una de otra sucursal (403) → el motivo del servicio.
// ---------------------------------------------------------------------------

import { Component, computed, inject, input, signal } from '@angular/core';
import { CobroOrden } from '../../componentes/cobro-orden';
import { Encabezado } from '../../componentes/encabezado';
import { ESTADOS } from '../../componentes/estados';
import { Icono } from '../../componentes/icono';
import { RechazoOrden } from '../../componentes/rechazo-orden';
import { REFRESCO_MS } from '../../config';
import { COLOR_ESTADO_ORDEN, ESTADO_ORDEN, ESTADO_PAGO, ORIGEN, METODO_PAGO } from '../../modelos/etiquetas';
import type { OrderDetail, StatusStep } from '../../modelos/panel';
import { mensajeDeApi } from '../../servicios/errores';
import { type CambioEstado, OrdenesApi } from '../../servicios/ordenes-api';
import { consultar } from '../../utilidades/consulta';
import { FechaHoraPipe, HacePipe, HoraPipe, InicialesPipe, MonedaPipe, minutosDesde } from '../../utilidades/formato';
import { NoEncontrado } from '../sistema/no-encontrado';

interface Siguiente {
  texto: string;
  icono: string;
  estado: CambioEstado | 'COBRAR';
  clase: string;
}

@Component({
  selector: 'app-detalle-orden',
  imports: [
    Encabezado, Icono, RechazoOrden, CobroOrden, NoEncontrado, ESTADOS,
    MonedaPipe, HacePipe, HoraPipe, FechaHoraPipe, InicialesPipe,
  ],
  template: `
    @if (!idValido() || orden.noEncontrado()) {
      <app-no-encontrado titulo="Esta orden no existe" [texto]="'No encontramos la orden #' + id() + '. Revisa el número.'"
                         volverA="/ordenes" volverTexto="Volver a Órdenes" />
    } @else if (orden.cargando()) {
      <app-cargando [cuantas]="1" [alto]="90" />
      <app-cargando [cuantas]="2" [rejilla]="true" [alto]="260" />
    } @else if (!orden.datos()) {
      <app-error-consulta titulo="No pudimos abrir la orden" [mensaje]="orden.error() ?? ''" (reintentar)="orden.recargar()" />
    } @else {
      @let o = orden.datos()!;
      <app-encabezado [titulo]="'Orden #' + o.id" volverA="/ordenes" volverTexto="Órdenes">
        <span etiquetas [class]="'etiqueta etiqueta--punto ' + colorEstado[o.status]">{{ o.statusLabel || estadoOrden[o.status] }}</span>
        <div debajo class="chips" style="margin-top:8px">
          <span class="etiqueta etiqueta--azul etiqueta--chica">{{ origen[o.origin] }}</span>
          <span class="etiqueta etiqueta--chica">{{ o.createdAt | hace }}</span>
          @if (o.createdBy) { <span class="etiqueta etiqueta--chica">Registró: {{ o.createdBy }}</span> }
          @if (o.scheduleTime) { <span class="etiqueta etiqueta--arena etiqueta--chica">Programada {{ o.scheduleTime | hora }}</span> }
        </div>
      </app-encabezado>

      @if (orden.error(); as e) { <app-aviso-desactualizado [mensaje]="e" (reintentar)="orden.recargar()" /> }
      @if (aviso(); as a) {
        <div class="aviso" [class.aviso--error]="a.error" [class.aviso--exito]="!a.error" role="status">{{ a.texto }}</div>
      }

      <ol class="pasos" aria-label="Avance de la orden" style="list-style:none;margin:0">
        @for (p of o.history; track p.status; let ultimo = $last) {
          <li class="paso" [class.paso--hecho]="p.at && !esMalo(p)" [class.paso--malo]="esMalo(p)" [class.paso--actual]="p === pasoActual()">
            <span class="paso__circulo">
              @if (esMalo(p)) {
                <app-icono nombre="tache" />
              } @else if (p.at) {
                <app-icono nombre="palomita" />
              } @else {
                <span>{{ $index + 1 }}</span>
              }
            </span>
            <span>
              <span class="paso__nombre" style="display:block">{{ p.label }}</span>
              <span class="paso__cuando">{{ p.at ? (p.at | hora) + (p.by ? ' · ' + p.by : '') : (p === pasoActual() ? 'Siguiente paso' : 'Pendiente') }}</span>
            </span>
          </li>
          @if (!ultimo) { <li class="paso-linea" [class.paso-linea--hecha]="!!p.at" aria-hidden="true"></li> }
        }
      </ol>

      <div class="rejilla-2">
        <div style="display:flex;flex-direction:column;gap:16px">
          <section class="tarjeta">
            <h2>Productos</h2>
            @for (l of o.lines; track $index) {
              <div class="linea-producto">
                <span class="linea-producto__cantidad">{{ l.quantity }}×</span>
                <div class="linea-producto__cuerpo">
                  <p class="linea-producto__nombre"><span>{{ l.name }}</span><span class="num">{{ l.lineTotal | moneda }}</span></p>
                  @if (l.customizationLabel) {
                    <div class="chips">
                      @for (parte of partes(l.customizationLabel); track $index) {
                        <span class="etiqueta">{{ parte }}</span>
                      }
                    </div>
                  }
                  @if (l.note) { <p class="orden__nota"><app-icono nombre="lapiz" [tam]="16" /> Nota del cliente: {{ l.note }}</p> }
                  <p class="apagado" style="font-size:14px">{{ l.unitPrice | moneda }} c/u</p>
                </div>
              </div>
            }
            @if (o.note) { <p class="orden__nota">Nota de la orden: {{ o.note }}</p> }
          </section>

          <section class="tarjeta">
            <h2>Cliente</h2>
            @if (o.client; as c) {
              <div style="display:flex;gap:16px;align-items:center">
                <span class="avatar avatar--grande" style="width:64px;height:64px;font-size:20px">{{ c.name | iniciales }}</span>
                <div style="flex:1">
                  <p style="font-family:var(--titulo);font-weight:800;font-size:24px">{{ c.name }}</p>
                  <p class="apagado">{{ c.phone }}{{ c.email ? ' · ' + c.email : '' }}</p>
                </div>
                <span class="etiqueta etiqueta--verde">Monedero {{ c.walletBalance | moneda: true }}</span>
              </div>
            } @else {
              <p class="apagado">Venta sin cuenta de cliente.</p>
            }
            @if (o.vehicle; as v) {
              <div class="alerta" [class.alerta--urgente]="!!o.arrivedAt" [style.background]="o.arrivedAt ? null : 'var(--azul-claro)'">
                <div class="alerta__icono" style="background:var(--blanco)"><app-icono nombre="carro" /></div>
                <div class="alerta__texto">
                  <p class="alerta__titulo" style="font-size:18px">{{ v.model }} {{ v.color }} · Placas {{ v.plate }}</p>
                  <p class="alerta__detalle">{{ o.arrivedAt ? 'Ya llegó · ' + (o.arrivedAt | hace) : 'Avisará con "Ya llegué" desde la app' }}</p>
                </div>
              </div>
            }
            @if (o.deliveryNotes) { <p><strong>Indicaciones de entrega:</strong> {{ o.deliveryNotes }}</p> }
          </section>
        </div>

        <div style="display:flex;flex-direction:column;gap:16px">
          <section class="tarjeta">
            <div class="tarjeta__titulo">
              <h2>Pago</h2>
              <span class="etiqueta etiqueta--punto" [class.etiqueta--verde]="o.paymentState === 'PAID'"
                    [class.etiqueta--arena]="o.paymentState === 'PENDING'" [class.etiqueta--azul]="o.paymentState === 'REFUNDED'">{{ estadoPago[o.paymentState] }}</span>
            </div>
            @if (o.payment; as p) {
              <p class="dato"><span>Método</span><strong>{{ metodoPago[p.method] }}{{ p.cardLast4 ? ' •••• ' + p.cardLast4 : '' }}</strong></p>
              @if (p.providerPaymentId) { <p class="dato"><span>Referencia</span><strong>{{ p.providerPaymentId }}</strong></p> }
              <p class="dato"><span>Subtotal</span><strong class="num">{{ p.subtotal | moneda: true }}</strong></p>
              <p class="dato"><span>Monedero</span><strong class="num">-{{ p.walletApplied | moneda: true }}</strong></p>
            }
            <div class="total"><span>Total</span><span class="total__valor num">{{ o.total | moneda: true }}</span></div>
          </section>

          @if (o.rejection; as r) {
            <section class="aviso aviso--error">
              <strong>Rechazada · {{ r.reasonLabel }}</strong>
              {{ r.message }}<br /><small>{{ r.at | fechaHora }} · {{ r.by }}</small>
            </section>
          }
          @if (o.status === 'PENDING' && minutos(o) >= 2) {
            <section class="aviso aviso--error">
              <strong>Falta aceptar</strong>La orden lleva {{ minutos(o) }} min sin aceptar. Meta: menos de 2 min.
            </section>
          }
        </div>
      </div>

      <div class="barra-acciones">
        @if (o.status === 'PENDING') {
          <button type="button" class="boton boton--peligro-borde" (click)="rechazando.set(true)">
            <app-icono nombre="tache" [tam]="20" /> Rechazar orden
          </button>
        }
        <span class="crece"></span>
        <button type="button" class="boton boton--borde" (click)="imprimir()"><app-icono nombre="imprimir" [tam]="20" /> Imprimir ticket</button>
        @if (siguiente(); as s) {
          <button type="button" class="boton" [class]="'boton ' + s.clase" [disabled]="ocupada()" (click)="avanzar(o, s)">
            <app-icono [nombre]="s.icono" [tam]="20" /> {{ ocupada() ? 'Guardando…' : s.texto }}
          </button>
        }
      </div>

      @if (rechazando()) {
        <app-rechazo-orden [idOrden]="o.id" (cerrar)="rechazando.set(false)" (hecho)="alCambiar('Orden rechazada. Se le avisó al cliente.')" />
      }
      @if (cobrando()) {
        <app-cobro-orden [idOrden]="o.id" [total]="o.total" (cerrar)="cobrando.set(false)" (hecho)="alCambiar('Pago registrado. Ya se puede entregar.')" />
      }
    }
  `,
})
export class DetalleOrden {
  private readonly api = inject(OrdenesApi);

  /** :id de la ruta. */
  readonly id = input<string>();

  protected readonly idValido = computed(() => /^\d+$/.test(this.id() ?? ''));

  protected readonly orden = consultar(
    () => Number(this.id()),
    (id) => this.api.obtener(id),
    { cadaMs: REFRESCO_MS },
  );

  protected readonly origen = ORIGEN;
  protected readonly estadoOrden = ESTADO_ORDEN;
  protected readonly colorEstado = COLOR_ESTADO_ORDEN;
  protected readonly estadoPago = ESTADO_PAGO;
  protected readonly metodoPago = METODO_PAGO;

  protected readonly rechazando = signal(false);
  protected readonly cobrando = signal(false);
  protected readonly ocupada = signal(false);
  protected readonly aviso = signal<{ texto: string; error: boolean } | null>(null);

  protected readonly pasoActual = computed(() => this.orden.datos()?.history.find((p) => !p.at) ?? null);

  protected readonly siguiente = computed<Siguiente | null>(() => {
    const o = this.orden.datos();
    if (!o) return null;
    switch (o.status) {
      case 'PENDING':
        return { texto: 'Aceptar y preparar', icono: 'palomita', estado: 'IN_PROGRESS', clase: '' };
      case 'IN_PROGRESS':
        return { texto: 'Marcar lista', icono: 'palomita', estado: 'READY', clase: '' };
      case 'READY':
        return o.paymentState === 'PENDING'
          ? { texto: `Cobrar`, icono: 'tarjeta', estado: 'COBRAR', clase: '' }
          : { texto: 'Entregar', icono: 'palomita', estado: 'COMPLETED', clase: 'boton--verde' };
      default:
        return null;
    }
  });

  protected esMalo(p: StatusStep): boolean {
    return p.status === 'REJECTED' || p.status === 'CANCELLED';
  }

  protected partes(etiqueta: string): string[] {
    return etiqueta.split(' · ').filter(Boolean);
  }

  protected minutos(o: OrderDetail): number {
    return minutosDesde(o.createdAt);
  }

  protected imprimir(): void {
    window.print();
  }

  protected avanzar(o: OrderDetail, s: Siguiente): void {
    if (s.estado === 'COBRAR') {
      this.cobrando.set(true);
      return;
    }
    this.ocupada.set(true);
    this.api.cambiarEstado(o.id, s.estado).subscribe({
      next: (d) => this.alCambiar(`Orden #${d.id}: ${d.statusLabel || ESTADO_ORDEN[d.status]}.`),
      error: (e) => {
        this.ocupada.set(false);
        this.aviso.set({ texto: mensajeDeApi(e), error: true });
      },
    });
  }

  protected alCambiar(texto: string): void {
    this.rechazando.set(false);
    this.cobrando.set(false);
    this.ocupada.set(false);
    this.aviso.set({ texto, error: false });
    this.orden.recargar();
  }
}
