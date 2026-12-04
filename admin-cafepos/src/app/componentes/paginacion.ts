import { Component, computed, input, output } from '@angular/core';
import { Icono } from './icono';

/** Pie de una tabla paginada: "1–20 de 57" y anterior / siguiente. */
@Component({
  selector: 'app-paginacion',
  imports: [Icono],
  template: `
    <div class="paginacion">
      <span class="apagado num">{{ desde() }}–{{ hasta() }} de {{ total() }}</span>
      <div class="acciones">
        <button type="button" class="boton boton--borde boton--chico" [disabled]="pagina() <= 1"
                (click)="cambiar.emit(pagina() - 1)" aria-label="Página anterior">
          <app-icono nombre="chevron-izq" [tam]="18" /> Anterior
        </button>
        <span class="num">Página {{ pagina() }} de {{ paginas() }}</span>
        <button type="button" class="boton boton--borde boton--chico" [disabled]="pagina() >= paginas()"
                (click)="cambiar.emit(pagina() + 1)" aria-label="Página siguiente">
          Siguiente <app-icono nombre="chevron-der" [tam]="18" />
        </button>
      </div>
    </div>
  `,
})
export class Paginacion {
  readonly pagina = input.required<number>();
  readonly tamano = input.required<number>();
  readonly total = input.required<number>();
  readonly cambiar = output<number>();

  protected readonly paginas = computed(() => Math.max(1, Math.ceil(this.total() / this.tamano())));
  protected readonly desde = computed(() => (this.total() === 0 ? 0 : (this.pagina() - 1) * this.tamano() + 1));
  protected readonly hasta = computed(() => Math.min(this.total(), this.pagina() * this.tamano()));
}
