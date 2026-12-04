// ---------------------------------------------------------------------------
// <app-ventana> — el marco de todas las ventanas (modales) del Figma.
//
// - Esc o clic en el fondo la cierran.
// - Si el formulario de adentro está a medio llenar (sinCambios() = false),
//   pregunta antes de cerrar: requisito "aviso antes de salir de un
//   formulario a medio llenar".
// - Mientras guarda (bloqueada) no se puede cerrar.
// - Al abrir pone el foco en el primer campo; al cerrar lo regresa a donde
//   estaba. Se puede usar sin mouse.
// ---------------------------------------------------------------------------

import {
  Component,
  ElementRef,
  afterNextRender,
  inject,
  input,
  output,
  type OnDestroy,
} from '@angular/core';
import { Icono } from './icono';

@Component({
  selector: 'app-ventana',
  imports: [Icono],
  template: `
    <div class="velo" (mousedown)="alFondo($event)">
      <div
        class="ventana"
        [class.ventana--ancha]="ancha()"
        [class.ventana--centro]="centrada()"
        role="dialog"
        aria-modal="true"
        [attr.aria-label]="titulo() || null"
      >
        @if (titulo()) {
          <div class="ventana__cabeza">
            <div>
              <h2>{{ titulo() }}</h2>
              @if (subtitulo()) {
                <p class="apagado" style="margin-top: 4px">{{ subtitulo() }}</p>
              }
            </div>
            <button type="button" class="cerrar" (click)="intentarCerrar()" aria-label="Cerrar ventana">
              <app-icono nombre="tache" [tam]="20" />
            </button>
          </div>
        }
        <ng-content />
      </div>
    </div>
  `,
  host: { '(document:keydown.escape)': 'intentarCerrar()' },
})
export class Ventana implements OnDestroy {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly antes = document.activeElement as HTMLElement | null;

  readonly titulo = input('');
  readonly subtitulo = input('');
  readonly ancha = input(false);
  readonly centrada = input(false);
  readonly bloqueada = input(false);
  readonly sinCambios = input<() => boolean>(() => true);

  readonly cerrar = output<void>();

  constructor() {
    afterNextRender(() => {
      const caja = this.host.nativeElement.querySelector<HTMLElement>('.ventana');
      const primero = caja?.querySelector<HTMLElement>(
        '[autofocus], input:not([type=hidden]):not([disabled]), select, textarea, .ventana__cuerpo button',
      );
      (primero ?? caja?.querySelector<HTMLElement>('button'))?.focus();
    });
  }

  protected alFondo(evento: MouseEvent): void {
    if (evento.target === evento.currentTarget) this.intentarCerrar();
  }

  intentarCerrar(): void {
    if (this.bloqueada()) return;
    if (!this.sinCambios()() && !confirm('Hay cambios sin guardar. ¿Cerrar de todos modos?')) return;
    this.cerrar.emit();
  }

  ngOnDestroy(): void {
    this.antes?.focus?.();
  }
}
