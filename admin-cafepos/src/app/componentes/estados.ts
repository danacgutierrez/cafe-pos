// ---------------------------------------------------------------------------
// Las tres situaciones de toda pantalla que pide datos, además de "con
// información": cargando, vacía y con error (Figma, sección 9).
// ---------------------------------------------------------------------------

import { Component, input, output } from '@angular/core';
import { Icono } from './icono';

/** Cargando = esqueletos con la forma de lo que va a llegar. */
@Component({
  selector: 'app-cargando',
  template: `
    <div [class]="rejilla() ? 'rejilla-tarjetas' : 'lista-simple'" aria-busy="true" aria-live="polite">
      <span class="sr-only">Cargando…</span>
      @for (i of filas(); track $index) {
        <div class="esqueleto" [class.esqueleto--fila]="!rejilla()" [style.min-height.px]="alto()"></div>
      }
    </div>
  `,
})
export class Cargando {
  readonly cuantas = input(4);
  readonly rejilla = input(false);
  readonly alto = input<number | null>(null);
  protected filas = () => Array.from({ length: this.cuantas() });
}

/** Error = qué pasó y un botón para reintentar. */
@Component({
  selector: 'app-error-consulta',
  imports: [Icono],
  template: `
    <div class="estado estado--error" role="alert">
      <div class="estado__icono"><app-icono nombre="advertencia" [tam]="36" /></div>
      <p class="estado__titulo">{{ titulo() }}</p>
      <p class="estado__texto">{{ mensaje() }}</p>
      <button type="button" class="boton" (click)="reintentar.emit()">
        <app-icono nombre="refrescar" [tam]="20" /> Reintentar
      </button>
    </div>
  `,
})
export class ErrorConsulta {
  readonly titulo = input('No pudimos cargar la información');
  readonly mensaje = input.required<string>();
  readonly reintentar = output<void>();
}

/** Vacío = por qué no hay nada y qué hacer. */
@Component({
  selector: 'app-vacio',
  imports: [Icono],
  template: `
    <div class="estado">
      <div class="estado__icono"><app-icono [nombre]="icono()" [tam]="36" /></div>
      <p class="estado__titulo">{{ titulo() }}</p>
      @if (texto()) {
        <p class="estado__texto">{{ texto() }}</p>
      }
      <ng-content />
    </div>
  `,
})
export class Vacio {
  readonly titulo = input.required<string>();
  readonly texto = input('');
  readonly icono = input('buscar');
}

/** Aviso chico cuando falla una actualización pero ya hay datos en pantalla. */
@Component({
  selector: 'app-aviso-desactualizado',
  template: `
    <div class="aviso aviso--atencion" role="status">
      No se pudo actualizar: {{ mensaje() }} Se muestran los últimos datos.
      <button type="button" class="enlace" (click)="reintentar.emit()">Reintentar</button>
    </div>
  `,
})
export class AvisoDesactualizado {
  readonly mensaje = input.required<string>();
  readonly reintentar = output<void>();
}

export const ESTADOS = [Cargando, ErrorConsulta, Vacio, AvisoDesactualizado] as const;
