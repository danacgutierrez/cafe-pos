// ---------------------------------------------------------------------------
// <app-cobro-venta> — Figma 3 · Resumen y cobro (ventana) y 10 · Cobro
// procesando / pago rechazado.
//
// 1. POST /orders/preview → el total que vale (con monedero si se usa).
// 2. POST /orders/in-store → registra la venta ya pagada.
// El botón se bloquea mientras se procesa: la venta se registra UNA vez
// aunque se toque dos veces. Efectivo menor al total: 409 del servicio.
// ---------------------------------------------------------------------------

import { Component, computed, inject, input, output, signal, type OnInit } from '@angular/core';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { Icono } from '../../componentes/icono';
import { Ventana } from '../../componentes/ventana';
import { METODO_PAGO } from '../../modelos/etiquetas';
import type { ClientSummary, PaymentMethod, SaleCreated, SaleItem, SalePreview } from '../../modelos/panel';
import { mensajeDeApi } from '../../servicios/errores';
import { OrdenesApi } from '../../servicios/ordenes-api';
import { MonedaPipe } from '../../utilidades/formato';

@Component({
  selector: 'app-cobro-venta',
  imports: [Ventana, Icono, ReactiveFormsModule, MonedaPipe],
  template: `
    <app-ventana [ancha]="true" [bloqueada]="enviando()" (cerrar)="cerrar.emit()">
      <div class="dos-paneles">
        <!-- Resumen -->
        <section class="tarjeta tarjeta--crema" aria-labelledby="resumen-cobro">
          <h2 id="resumen-cobro">Resumen</h2>
          @if (vista(); as v) {
            @for (l of v.lines; track $index) {
              <div>
                <p class="dato" style="color:var(--tinta);font-weight:700"><span>{{ l.quantity }} × {{ l.name }}</span><span class="num">{{ l.lineTotal | moneda }}</span></p>
                <p class="apagado" style="font-size:13px">{{ l.customizationLabel }}{{ l.note ? ' · ' + l.note : '' }}</p>
              </div>
            }
            @for (w of v.warnings; track $index) { <div class="aviso aviso--atencion">{{ w }}</div> }

            @if (cliente(); as c) {
              <div class="cliente-vinculo" style="background:var(--blanco)">
                <app-icono nombre="persona" />
                <div>
                  <strong>{{ c.name }}</strong>
                  <p class="apagado" style="font-size:13px">Monedero {{ v.walletAvailable | moneda: true }} · usar</p>
                </div>
                <label class="interruptor">
                  <input type="checkbox" [checked]="usarMonedero()" (change)="alternarMonedero()" [disabled]="cargando() || v.walletAvailable <= 0" aria-label="Usar monedero" />
                  <span></span>
                </label>
              </div>
            }

            <div style="margin-top:auto;display:grid;gap:8px">
              <p class="dato"><span>Subtotal</span><strong class="num">{{ v.subtotal | moneda: true }}</strong></p>
              <p class="dato"><span>Monedero</span><strong class="num">-{{ v.walletApplied | moneda: true }}</strong></p>
              <div class="total"><span>Total</span><span class="total__valor num">{{ v.total | moneda: true }}</span></div>
            </div>
          } @else if (errorVista(); as e) {
            <div class="aviso aviso--error" role="alert"><strong>No se puede cobrar esta orden</strong>{{ e }}</div>
            <button type="button" class="boton boton--borde" (click)="previsualizar()">Reintentar</button>
          } @else {
            <div class="esqueleto" style="min-height:200px"></div>
          }
        </section>

        <!-- Método de pago -->
        <section style="display:flex;flex-direction:column;gap:14px" aria-labelledby="metodo-cobro">
          <div class="ventana__cabeza">
            <h2 id="metodo-cobro">Método de pago</h2>
            <button type="button" class="cerrar" (click)="cerrar.emit()" [disabled]="enviando()" aria-label="Cerrar"><app-icono nombre="tache" [tam]="20" /></button>
          </div>
          <div class="opciones" role="radiogroup" aria-label="Método de pago">
            @for (m of metodos; track m.valor) {
              <button type="button" class="opcion" role="radio" [attr.aria-checked]="metodo() === m.valor"
                      [class.opcion--activa]="metodo() === m.valor" (click)="metodo.set(m.valor)" [disabled]="enviando()">
                <app-icono [nombre]="m.icono" /> {{ m.texto }}
              </button>
            }
          </div>

          @if (metodo() === 'CASH') {
            <div class="campo">
              <label for="recibido">Recibido</label>
              <div class="control" [class.control--error]="intento() && (recibido.invalid || falta() > 0)">
                <span>$</span>
                <input id="recibido" type="number" inputmode="decimal" min="0" step="0.5" [formControl]="recibido"
                       style="font-family:var(--titulo);font-weight:800;font-size:28px;text-align:right" />
              </div>
              <div class="chips">
                @for (b of billetes(); track b) {
                  <button type="button" class="chip chip--crema" [class.chip--activo]="recibidoValor() === b" (click)="recibido.setValue(b)">
                    {{ b === total() ? 'Exacto ' : '' }}{{ b | moneda }}
                  </button>
                }
              </div>
              @if (falta() > 0 && recibidoValor() > 0) {
                <span class="error">Faltan {{ falta() | moneda: true }} para cubrir el total.</span>
              }
            </div>
            <div class="alerta" style="background:var(--verde-claro);min-height:64px">
              <strong class="alerta__texto">Cambio a entregar</strong>
              <span class="num" style="font-family:var(--titulo);font-weight:800;font-size:36px;color:var(--verde)">{{ cambio() | moneda: true }}</span>
            </div>
          } @else if (metodo() === 'CARD') {
            <div class="aviso">Cobra en la terminal y confirma. (Tarjeta simulada: se aprueba al registrar.)</div>
          } @else {
            <div class="aviso">Confirma cuando veas la transferencia reflejada.</div>
          }

          <div class="campo">
            <label for="notas-venta">Notas (opcional)</label>
            <input id="notas-venta" [formControl]="notas" maxlength="300" />
          </div>

          @if (error(); as e) {
            <div class="aviso aviso--error" role="alert"><strong>Pago rechazado</strong>{{ e }} Puedes intentar con otro método.</div>
          }

          <div class="acciones">
            <button type="button" class="boton boton--borde" [disabled]="enviando()" (click)="cerrar.emit()">Volver</button>
            <button type="button" class="boton crece" [disabled]="enviando() || !vista() || cargando()" (click)="confirmar()">
              @if (enviando()) { Procesando pago… } @else { <app-icono nombre="palomita" [tam]="20" /> Confirmar venta · {{ total() | moneda: true }} }
            </button>
          </div>
          <p class="ayuda" style="text-align:center">La venta se registra una sola vez aunque se toque dos veces el botón.</p>
        </section>
      </div>
    </app-ventana>
  `,
})
export class CobroVenta implements OnInit {
  private readonly api = inject(OrdenesApi);

  readonly items = input.required<SaleItem[]>();
  readonly cliente = input<ClientSummary | null>(null);
  readonly notasIniciales = input('');

  readonly registrada = output<SaleCreated>();
  readonly cerrar = output<void>();

  protected readonly metodos: { valor: PaymentMethod; texto: string; icono: string }[] = [
    { valor: 'CASH', texto: METODO_PAGO.CASH, icono: 'efectivo' },
    { valor: 'CARD', texto: METODO_PAGO.CARD, icono: 'tarjeta' },
    { valor: 'TRANSFER', texto: METODO_PAGO.TRANSFER, icono: 'banco' },
  ];

  protected readonly metodo = signal<PaymentMethod>('CASH');
  protected readonly usarMonedero = signal(false);
  protected readonly vista = signal<SalePreview | null>(null);
  protected readonly errorVista = signal<string | null>(null);
  protected readonly cargando = signal(false);
  protected readonly enviando = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly intento = signal(false);

  protected readonly recibido = new FormControl<number | null>(null, [Validators.min(0)]);
  protected readonly notas = new FormControl('', { nonNullable: true, validators: [Validators.maxLength(300)] });
  protected readonly recibidoValor = signal(0);

  protected readonly total = computed(() => this.vista()?.total ?? 0);
  protected readonly falta = computed(() => Math.max(0, Math.round((this.total() - this.recibidoValor()) * 100) / 100));
  protected readonly cambio = computed(() => Math.max(0, Math.round((this.recibidoValor() - this.total()) * 100) / 100));

  /** Exacto y los billetes redondos que siguen. */
  protected readonly billetes = computed(() => {
    const t = this.total();
    if (!t) return [];
    const redondos = [50, 100, 200, 500, 1000].map((b) => Math.ceil(t / b) * b);
    return [...new Set([t, ...redondos])].filter((b) => b >= t).slice(0, 4);
  });

  ngOnInit(): void {
    this.notas.setValue(this.notasIniciales());
    this.recibido.valueChanges.subscribe((v) => this.recibidoValor.set(Number(v) || 0));
    this.previsualizar();
  }

  protected alternarMonedero(): void {
    this.usarMonedero.update((u) => !u);
    this.previsualizar();
  }

  protected previsualizar(): void {
    this.cargando.set(true);
    this.errorVista.set(null);
    this.api
      .previsualizar({ items: this.items(), idClient: this.cliente()?.id, useWallet: this.usarMonedero() || undefined })
      .subscribe({
        next: (v) => {
          this.vista.set(v);
          this.cargando.set(false);
          if (this.metodo() === 'CASH' && !this.recibido.dirty) this.recibido.setValue(v.total);
        },
        error: (e) => {
          this.vista.set(null);
          this.errorVista.set(mensajeDeApi(e));
          this.cargando.set(false);
        },
      });
  }

  protected confirmar(): void {
    if (this.enviando()) return; // doble toque
    this.intento.set(true);
    const efectivo = this.metodo() === 'CASH';
    if (efectivo && this.recibido.invalid) return;

    this.enviando.set(true);
    this.error.set(null);
    this.api
      .registrarVenta({
        items: this.items(),
        idClient: this.cliente()?.id,
        useWallet: this.usarMonedero() || undefined,
        paymentMethod: this.metodo(),
        cashReceived: efectivo ? this.recibidoValor() : undefined,
        notes: this.notas.value.trim() || undefined,
      })
      .subscribe({
        next: (venta) => this.registrada.emit(venta),
        error: (e) => {
          this.error.set(mensajeDeApi(e));
          this.enviando.set(false);
        },
      });
  }
}
