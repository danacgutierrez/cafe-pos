// ---------------------------------------------------------------------------
// <app-formulario-insumo> — Figma 4 · Crear o editar insumo (ventana).
// POST /ingredients · PATCH /ingredients/:id. Nombre repetido: 409.
// La existencia NO se edita aquí: solo cambia con un ajuste de inventario.
// ---------------------------------------------------------------------------

import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, input, output, signal, type OnInit } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Ventana } from '../../componentes/ventana';
import { UNIDAD, UNIDADES } from '../../modelos/etiquetas';
import type { IngredientAdmin, IngredientUnit } from '../../modelos/panel';
import { mensajeDeApi, mensajesDelCuerpo } from '../../servicios/errores';
import { InventarioApi } from '../../servicios/inventario-api';
import { maxDecimales, noVacio } from '../../utilidades/validadores';

@Component({
  selector: 'app-formulario-insumo',
  imports: [Ventana, ReactiveFormsModule],
  template: `
    <app-ventana [titulo]="insumo() ? 'Editar insumo' : 'Nuevo insumo'"
                 subtitulo="Nombre, unidad y mínimo de la sucursal. La existencia cambia con ajustes."
                 [bloqueada]="guardando()" [sinCambios]="sinCambios" (cerrar)="cerrar.emit()">
      @if (errores().length) {
        <div class="aviso aviso--error" role="alert">
          <strong>No se pudo guardar</strong>
          @for (m of errores(); track m) { <div>{{ m }}</div> }
        </div>
      }
      <form [formGroup]="form" (ngSubmit)="guardar()" novalidate style="display:grid;gap:14px">
        <div class="campo">
          <label for="insumo-nombre">Nombre</label>
          <input id="insumo-nombre" formControlName="name" maxlength="100" placeholder="Ej. Leche de avena"
                 [class.invalido]="f.name.touched && f.name.invalid" />
          @if (f.name.touched && f.name.hasError('required')) { <span class="error">El nombre es obligatorio.</span> }
          @if (f.name.hasError('maxlength')) { <span class="error">Máximo 100 caracteres.</span> }
        </div>
        <div class="fila-campos">
          <div class="campo">
            <label for="insumo-unidad">Unidad</label>
            <select id="insumo-unidad" formControlName="unit">
              @for (u of unidades; track u) { <option [value]="u">{{ unidad[u] }}</option> }
            </select>
            @if (insumo() && f.unit.dirty) { <span class="ayuda">Cambiar la unidad no convierte la existencia actual.</span> }
          </div>
          <div class="campo">
            <label for="insumo-minimo">Mínimo en la sucursal ({{ f.unit.value }})</label>
            <input id="insumo-minimo" type="number" inputmode="decimal" min="0" step="any" formControlName="minStock"
                   [class.invalido]="f.minStock.touched && f.minStock.invalid" />
            @if (f.minStock.touched && f.minStock.hasError('required')) { <span class="error">Escribe el mínimo (puede ser 0).</span> }
            @if (f.minStock.touched && f.minStock.hasError('min')) { <span class="error">No puede ser negativo.</span> }
            @if (f.minStock.hasError('maxDecimales')) { <span class="error">Máximo 3 decimales.</span> }
          </div>
        </div>
        @if (insumo(); as i) {
          <p class="ayuda">Existencia actual: <strong>{{ i.stock }} {{ i.unit }}</strong> · se usa en {{ i.usedInRecipes }} producto(s).</p>
        }
        <div class="acciones">
          <button type="button" class="boton boton--borde" [disabled]="guardando()" (click)="cerrar.emit()">Cancelar</button>
          <button type="submit" class="boton crece" [disabled]="guardando()">{{ guardando() ? 'Guardando…' : 'Guardar insumo' }}</button>
        </div>
      </form>
    </app-ventana>
  `,
})
export class FormularioInsumo implements OnInit {
  private readonly api = inject(InventarioApi);

  readonly insumo = input<IngredientAdmin | null>(null);
  readonly idLocation = input<number | undefined>(undefined);
  readonly guardado = output<IngredientAdmin>();
  readonly cerrar = output<void>();

  protected readonly unidades = UNIDADES;
  protected readonly unidad = UNIDAD;
  protected readonly guardando = signal(false);
  protected readonly errores = signal<string[]>([]);

  protected readonly form = inject(FormBuilder).group({
    name: ['', [Validators.required, noVacio, Validators.maxLength(100)]],
    unit: ['g' as IngredientUnit, Validators.required],
    minStock: [0 as number | null, [Validators.required, Validators.min(0), maxDecimales(3)]],
  });

  protected get f() {
    return this.form.controls;
  }

  protected readonly sinCambios = () => !this.form.dirty;

  ngOnInit(): void {
    const i = this.insumo();
    if (i) this.form.reset({ name: i.name, unit: i.unit, minStock: i.minStock });
  }

  protected guardar(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const v = this.form.getRawValue();
    const cuerpo = {
      name: v.name!.trim(),
      unit: v.unit!,
      minStock: Number(v.minStock),
      idLocation: this.idLocation(),
    };
    const i = this.insumo();
    this.guardando.set(true);
    this.errores.set([]);
    (i ? this.api.editarInsumo(i.id, cuerpo) : this.api.crearInsumo(cuerpo)).subscribe({
      next: (r) => this.guardado.emit(r),
      error: (e: HttpErrorResponse) => {
        const lista = e.status === 400 ? mensajesDelCuerpo(e.error) : [];
        this.errores.set(lista.length ? lista : [mensajeDeApi(e)]);
        this.guardando.set(false);
      },
    });
  }
}
