// ---------------------------------------------------------------------------
// <app-confirmacion> — confirmación explícita antes de una operación que no
// se puede deshacer (rechazar, desactivar, cobrar…). Si el servicio la
// rechaza por una regla de negocio, el motivo se muestra aquí mismo.
// ---------------------------------------------------------------------------

import { Component, input, output } from '@angular/core';
import { Icono } from './icono';
import { Ventana } from './ventana';

@Component({
  selector: 'app-confirmacion',
  imports: [Ventana, Icono],
  template: `
    <app-ventana [centrada]="true" [bloqueada]="ocupado()" (cerrar)="cancelar.emit()">
      <div class="estado__icono" [style.background]="peligro() ? 'var(--coral-claro)' : 'var(--azul-claro)'"
           [style.color]="peligro() ? 'var(--rojo)' : 'var(--azul)'" style="width:72px;height:72px">
        <app-icono [nombre]="icono()" [tam]="32" />
      </div>
      <h2>{{ titulo() }}</h2>
      @if (mensaje()) {
        <p class="apagado">{{ mensaje() }}</p>
      }
      <ng-content />
      @if (error(); as e) {
        <div class="aviso aviso--error" role="alert" style="width:100%;text-align:left">
          <strong>No se pudo completar</strong>{{ e }}
        </div>
      }
      <div class="acciones">
        <button type="button" class="boton boton--borde" [disabled]="ocupado()" (click)="cancelar.emit()">
          Cancelar
        </button>
        <button
          type="button"
          class="boton"
          [class.boton--peligro]="peligro()"
          [disabled]="ocupado()"
          (click)="confirmar.emit()"
          autofocus
        >
          {{ ocupado() ? 'Procesando…' : textoConfirmar() }}
        </button>
      </div>
    </app-ventana>
  `,
})
export class Confirmacion {
  readonly titulo = input.required<string>();
  readonly mensaje = input('');
  readonly textoConfirmar = input('Confirmar');
  readonly peligro = input(true);
  readonly icono = input('advertencia');
  readonly ocupado = input(false);
  readonly error = input<string | null>(null);

  readonly confirmar = output<void>();
  readonly cancelar = output<void>();
}
