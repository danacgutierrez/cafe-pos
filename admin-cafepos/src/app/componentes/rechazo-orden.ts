// ---------------------------------------------------------------------------
// <app-rechazo-orden> — ventana "Rechazar orden #…" (Figma 2 · pantalla 05).
// POST /orders/:id/reject. Solo se puede en PENDING; si el servicio dice que
// no (409), el motivo se muestra dentro de la ventana.
// ---------------------------------------------------------------------------

import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, input, output, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { MOTIVO_RECHAZO, MOTIVOS_RECHAZO } from '../modelos/etiquetas';
import type { OrderDetail, RejectionReason } from '../modelos/panel';
import { mensajeDeApi } from '../servicios/errores';
import { OrdenesApi } from '../servicios/ordenes-api';
import { Icono } from './icono';
import { Ventana } from './ventana';

@Component({
  selector: 'app-rechazo-orden',
  imports: [Ventana, Icono, ReactiveFormsModule],
  template: `
    <app-ventana [titulo]="'Rechazar orden #' + idOrden()"
                 subtitulo="Elige el motivo. El cliente recibirá un aviso en la app."
                 [bloqueada]="enviando()" [sinCambios]="sinCambios" (cerrar)="cerrar.emit()">
      <div class="opciones" role="radiogroup" aria-label="Motivo del rechazo">
        @for (m of motivos; track m) {
          <button type="button" class="opcion" role="radio" [attr.aria-checked]="motivo() === m"
                  [class.opcion--activa]="motivo() === m" (click)="motivo.set(m)">
            {{ etiquetas[m] }}
          </button>
        }
      </div>
      @if (intento() && !motivo()) {
        <span class="error">Elige un motivo.</span>
      }

      <div class="campo">
        <label for="mensaje-rechazo">Mensaje para el cliente</label>
        <div class="control" [class.control--error]="intento() && mensaje.invalid">
          <app-icono nombre="lapiz" [tam]="18" />
          <input id="mensaje-rechazo" [formControl]="mensaje" maxlength="300"
                 placeholder="Ej. Se nos terminó la leche de avena, perdón." />
        </div>
        @if (intento() && mensaje.hasError('maxlength')) {
          <span class="error">Máximo 300 caracteres.</span>
        }
        <span class="ayuda">Si lo dejas vacío se le manda el motivo. Si ya pagó, el pago se reembolsa.</span>
      </div>

      @if (error(); as e) {
        <div class="aviso aviso--error" role="alert"><strong>No se pudo rechazar</strong>{{ e }}</div>
      }

      <div class="acciones">
        <button type="button" class="boton boton--borde" [disabled]="enviando()" (click)="cerrar.emit()">Volver</button>
        <button type="button" class="boton boton--peligro crece" [disabled]="enviando()" (click)="rechazar()">
          <app-icono nombre="tache" [tam]="20" /> {{ enviando() ? 'Rechazando…' : 'Rechazar orden' }}
        </button>
      </div>
    </app-ventana>
  `,
})
export class RechazoOrden {
  private readonly api = inject(OrdenesApi);

  readonly idOrden = input.required<number>();
  readonly hecho = output<OrderDetail>();
  readonly cerrar = output<void>();

  protected readonly motivos = MOTIVOS_RECHAZO;
  protected readonly etiquetas = MOTIVO_RECHAZO;
  protected readonly motivo = signal<RejectionReason | null>(null);
  protected readonly mensaje = new FormControl('', { nonNullable: true, validators: [Validators.maxLength(300)] });
  protected readonly intento = signal(false);
  protected readonly enviando = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly sinCambios = () => !this.motivo() && !this.mensaje.value.trim();

  protected rechazar(): void {
    this.intento.set(true);
    const motivo = this.motivo();
    if (!motivo || this.mensaje.invalid) return;

    const texto = this.mensaje.value.trim() || `Tu orden fue rechazada: ${MOTIVO_RECHAZO[motivo]}.`;
    this.enviando.set(true);
    this.error.set(null);
    this.api.rechazar(this.idOrden(), motivo, texto).subscribe({
      next: (orden) => {
        this.enviando.set(false);
        this.hecho.emit(orden);
      },
      error: (e: HttpErrorResponse) => {
        this.error.set(mensajeDeApi(e));
        this.enviando.set(false);
      },
    });
  }
}
