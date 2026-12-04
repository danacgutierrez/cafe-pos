// ---------------------------------------------------------------------------
// <app-cobro-orden> — cobrar una orden de la app que quedó con pago
// pendiente (botón "Cobrar" del dashboard y del tablero). POST /payments.
// La tarjeta es simulada: se aprueba al registrar (decisión del equipo).
// ---------------------------------------------------------------------------

import { Component, inject, input, output, signal } from '@angular/core';
import { METODO_PAGO } from '../modelos/etiquetas';
import type { PaymentMethod, PaymentResult } from '../modelos/panel';
import { mensajeDeApi } from '../servicios/errores';
import { OrdenesApi } from '../servicios/ordenes-api';
import { MonedaPipe } from '../utilidades/formato';
import { Icono } from './icono';
import { Ventana } from './ventana';

@Component({
  selector: 'app-cobro-orden',
  imports: [Ventana, Icono, MonedaPipe],
  template: `
    <app-ventana [titulo]="'Cobrar orden #' + idOrden()" [bloqueada]="enviando()" (cerrar)="cerrar.emit()">
      @if (total() !== null) {
        <div class="total" style="border:0;padding:0">
          <span>Total a cobrar</span>
          <span class="total__valor">{{ total() | moneda: true }}</span>
        </div>
      }
      <div class="opciones" role="radiogroup" aria-label="Método de pago">
        @for (m of metodos; track m.valor) {
          <button type="button" class="opcion" role="radio" [attr.aria-checked]="metodo() === m.valor"
                  [class.opcion--activa]="metodo() === m.valor" (click)="metodo.set(m.valor)">
            <app-icono [nombre]="m.icono" /> {{ m.texto }}
          </button>
        }
      </div>
      @if (error(); as e) {
        <div class="aviso aviso--error" role="alert"><strong>Pago rechazado</strong>{{ e }} Prueba con otro método.</div>
      }
      <div class="acciones">
        <button type="button" class="boton boton--borde" [disabled]="enviando()" (click)="cerrar.emit()">Volver</button>
        <button type="button" class="boton crece" [disabled]="enviando()" (click)="cobrar()">
          <app-icono nombre="palomita" [tam]="20" />
          {{ enviando() ? 'Procesando pago…' : 'Registrar pago' }}
        </button>
      </div>
    </app-ventana>
  `,
})
export class CobroOrden {
  private readonly api = inject(OrdenesApi);

  readonly idOrden = input.required<number>();
  readonly total = input<number | null>(null);
  readonly hecho = output<PaymentResult>();
  readonly cerrar = output<void>();

  protected readonly metodos: { valor: PaymentMethod; texto: string; icono: string }[] = [
    { valor: 'CASH', texto: METODO_PAGO.CASH, icono: 'efectivo' },
    { valor: 'CARD', texto: METODO_PAGO.CARD, icono: 'tarjeta' },
    { valor: 'TRANSFER', texto: METODO_PAGO.TRANSFER, icono: 'banco' },
  ];
  protected readonly metodo = signal<PaymentMethod>('CASH');
  protected readonly enviando = signal(false);
  protected readonly error = signal<string | null>(null);

  protected cobrar(): void {
    this.enviando.set(true);
    this.error.set(null);
    this.api.cobrar(this.idOrden(), this.metodo()).subscribe({
      next: (pago) => {
        this.enviando.set(false);
        if (pago.status === 'REJECTED') {
          this.error.set('El método fue rechazado.');
          return;
        }
        this.hecho.emit(pago);
      },
      error: (e) => {
        this.error.set(mensajeDeApi(e));
        this.enviando.set(false);
      },
    });
  }
}
