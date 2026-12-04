// ---------------------------------------------------------------------------
// <app-personalizar> — Figma 3 · Personalizar bebida (ventana).
// Tamaño, leche (si la bebida la admite, RN-06), endulzante y dulzor, extras,
// nota y cantidad. Las opciones salen de GET /menu?idLocation.
// ---------------------------------------------------------------------------

import { Component, computed, input, output, signal, type OnInit } from '@angular/core';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { Icono } from '../../componentes/icono';
import { Ventana } from '../../componentes/ventana';
import type { Customization, MenuBeverage, MenuOption } from '../../modelos/panel';
import { MonedaPipe } from '../../utilidades/formato';
import { DULZOR, describir } from './carrito';

export interface Personalizada {
  personalizacion: Customization;
  cantidad: number;
}

@Component({
  selector: 'app-personalizar',
  imports: [Ventana, Icono, ReactiveFormsModule, MonedaPipe],
  template: `
    <app-ventana [ancha]="true" [sinCambios]="sinCambios" (cerrar)="cerrar.emit()">
      <div class="dos-paneles">
        <div style="display:flex;flex-direction:column;gap:12px">
          @if (bebida().imageUrl) {
            <img class="producto__foto" [src]="bebida().imageUrl" [alt]="bebida().name" style="aspect-ratio:1" />
          } @else {
            <div class="producto__foto fondo-1" style="aspect-ratio:1">SIN FOTO</div>
          }
          <h2>{{ bebida().name }}</h2>
          @if (bebida().description) { <p class="apagado">{{ bebida().description }}</p> }
          <p style="font-family:var(--titulo);font-weight:800;font-size:32px">{{ bebida().basePrice | moneda }}</p>
        </div>

        <div style="display:flex;flex-direction:column;gap:14px">
          <div class="ventana__cabeza">
            <p class="apagado" style="font-weight:600">Personaliza la bebida</p>
            <button type="button" class="cerrar" (click)="cerrar.emit()" aria-label="Cerrar"><app-icono nombre="tache" [tam]="20" /></button>
          </div>

          @if (tamanos().length) {
            <fieldset class="campo" style="border:0;padding:0;margin:0">
              <legend class="campo__etiqueta">Tamaño</legend>
              <div class="opciones">
                @for (o of tamanos(); track o.id) {
                  <button type="button" class="opcion" [class.opcion--activa]="tamano() === o.id" [attr.aria-pressed]="tamano() === o.id" (click)="tamano.set(o.id)">
                    <app-icono nombre="taza" /> {{ o.name }}
                    <small>{{ o.surcharge ? '+' + (o.surcharge | moneda) : 'Incluido' }}</small>
                  </button>
                }
              </div>
            </fieldset>
          }

          @if (bebida().allowsMilk && leches().length) {
            <fieldset class="campo" style="border:0;padding:0;margin:0">
              <legend class="campo__etiqueta">Tipo de leche</legend>
              <div class="chips">
                @for (o of leches(); track o.id) {
                  <button type="button" class="chip chip--crema" [class.chip--activo]="leche() === o.id" [attr.aria-pressed]="leche() === o.id" (click)="leche.set(o.id)">
                    {{ o.name }}{{ o.surcharge ? ' +' + (o.surcharge | moneda) : '' }}
                  </button>
                }
              </div>
            </fieldset>
          }

          @if (endulzantes().length) {
            <fieldset class="campo" style="border:0;padding:0;margin:0">
              <legend class="campo__etiqueta">Endulzante</legend>
              <div class="chips">
                <button type="button" class="chip chip--crema" [class.chip--activo]="endulzante() === null" (click)="endulzante.set(null)">Sin endulzante</button>
                @for (o of endulzantes(); track o.id) {
                  <button type="button" class="chip chip--crema" [class.chip--activo]="endulzante() === o.id" (click)="endulzante.set(o.id)">{{ o.name }}</button>
                }
              </div>
              @if (endulzante() !== null) {
                <div class="segmentado" role="radiogroup" aria-label="Dulzor">
                  @for (d of dulzores; track d.valor) {
                    <button type="button" role="radio" [attr.aria-checked]="dulzor() === d.valor" [class.activo]="dulzor() === d.valor" (click)="dulzor.set(d.valor)">{{ d.texto }}</button>
                  }
                </div>
              }
            </fieldset>
          }

          @if (extras().length) {
            <fieldset class="campo" style="border:0;padding:0;margin:0">
              <legend class="campo__etiqueta">Extras (puedes elegir varios)</legend>
              <div class="chips">
                @for (o of extras(); track o.id) {
                  <button type="button" class="chip chip--crema" [class.chip--activo]="tieneExtra(o.id)" [attr.aria-pressed]="tieneExtra(o.id)" (click)="alternarExtra(o.id)">
                    @if (tieneExtra(o.id)) { <app-icono nombre="palomita" [tam]="16" /> }
                    {{ o.name }}{{ o.surcharge ? ' +' + (o.surcharge | moneda) : '' }}
                  </button>
                }
              </div>
            </fieldset>
          }

          <div class="campo">
            <label for="nota-bebida">Nota para la bebida</label>
            <div class="control" [class.control--error]="nota.invalid">
              <app-icono nombre="lapiz" [tam]="18" />
              <input id="nota-bebida" [formControl]="nota" maxlength="200" placeholder="Ej. poco hielo" />
            </div>
            @if (nota.invalid) { <span class="error">Máximo 200 caracteres.</span> }
          </div>

          <div class="acciones">
            <div class="contador-cantidad" role="group" aria-label="Cantidad">
              <button type="button" (click)="cantidad.set(cantidad() - 1)" [disabled]="cantidad() <= 1" aria-label="Menos"><app-icono nombre="menos" [tam]="18" /></button>
              <span class="num" aria-live="polite">{{ cantidad() }}</span>
              <button type="button" (click)="cantidad.set(cantidad() + 1)" [disabled]="cantidad() >= 20" aria-label="Más"><app-icono nombre="mas" [tam]="18" /></button>
            </div>
            <button type="button" class="boton boton--borde" (click)="cerrar.emit()">Cancelar</button>
            <button type="button" class="boton crece" [disabled]="nota.invalid" (click)="aceptar()">
              {{ inicial() ? 'Guardar cambios' : 'Agregar a la orden' }} · {{ total() | moneda }}
            </button>
          </div>
        </div>
      </div>
    </app-ventana>
  `,
})
export class Personalizar implements OnInit {
  readonly bebida = input.required<MenuBeverage>();
  readonly opciones = input.required<MenuOption[]>();
  /** Si se edita un renglón, lo que ya traía. */
  readonly inicial = input<Personalizada | null>(null);

  readonly listo = output<Personalizada>();
  readonly cerrar = output<void>();

  protected readonly dulzores = DULZOR;
  protected readonly tamanos = computed(() => this.opciones().filter((o) => o.kind === 'SIZE'));
  protected readonly leches = computed(() => this.opciones().filter((o) => o.kind === 'MILK'));
  protected readonly endulzantes = computed(() => this.opciones().filter((o) => o.kind === 'SWEETENER'));
  protected readonly extras = computed(() => this.opciones().filter((o) => o.kind === 'EXTRA'));

  protected readonly tamano = signal<number | null>(null);
  protected readonly leche = signal<number | null>(null);
  protected readonly endulzante = signal<number | null>(null);
  protected readonly dulzor = signal(50);
  protected readonly elegidos = signal<number[]>([]);
  protected readonly cantidad = signal(1);
  protected readonly nota = new FormControl('', { nonNullable: true, validators: [Validators.maxLength(200)] });

  private punto = '';

  protected readonly personalizacion = computed<Customization>(() => ({
    sizeId: this.tamano() ?? undefined,
    milkId: this.bebida().allowsMilk ? (this.leche() ?? undefined) : undefined,
    sweetenerId: this.endulzante() ?? undefined,
    sweetness: this.endulzante() !== null ? this.dulzor() : undefined,
    extraIds: this.elegidos(),
  }));

  protected readonly total = computed(
    () => describir(this.bebida(), this.personalizacion(), this.opciones()).precio * this.cantidad(),
  );

  protected readonly sinCambios = () => this.foto() === this.punto;

  ngOnInit(): void {
    const ini = this.inicial();
    if (ini) {
      const p = ini.personalizacion;
      this.tamano.set(p.sizeId ?? null);
      this.leche.set(p.milkId ?? null);
      this.endulzante.set(p.sweetenerId ?? null);
      this.dulzor.set(p.sweetness ?? 50);
      this.elegidos.set(p.extraIds ?? []);
      this.nota.setValue(p.note ?? '');
      this.cantidad.set(ini.cantidad);
    } else {
      // Por omisión: Mediano (o el primero) y la primera leche.
      const t = this.tamanos();
      this.tamano.set((t.find((o) => /median/i.test(o.name)) ?? t[0])?.id ?? null);
      this.leche.set(this.leches()[0]?.id ?? null);
    }
    this.punto = this.foto();
  }

  protected tieneExtra(id: number): boolean {
    return this.elegidos().includes(id);
  }

  protected alternarExtra(id: number): void {
    this.elegidos.update((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]));
  }

  protected aceptar(): void {
    if (this.nota.invalid) return;
    const nota = this.nota.value.trim();
    this.listo.emit({
      personalizacion: { ...this.personalizacion(), note: nota || undefined },
      cantidad: this.cantidad(),
    });
  }

  private foto(): string {
    return JSON.stringify([this.personalizacion(), this.cantidad(), this.nota.value]);
  }
}
