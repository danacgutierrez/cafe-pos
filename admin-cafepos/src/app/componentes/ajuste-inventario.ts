// ---------------------------------------------------------------------------
// <app-ajuste-inventario> — ventana "Registrar ajuste" (Figma 4 · pantalla
// 11). La misma para staff y admin, y la abren Inventario y el Dashboard.
//
// POST /inventory/adjustments { idIngredient, direction, quantity, reason }.
// "Merma" del Figma = salida con motivo WASTE. Si la salida es mayor a la
// existencia, el servicio responde 409 y aquí se muestra su motivo.
// ---------------------------------------------------------------------------

import { Component, computed, inject, input, output, signal, type OnInit } from '@angular/core';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { COLOR_STOCK, ESTADO_STOCK, MOTIVO_AJUSTE } from '../modelos/etiquetas';
import type { AdjustmentReason, InventoryItem, InventoryMovement } from '../modelos/panel';
import { mensajeDeApi } from '../servicios/errores';
import { InventarioApi } from '../servicios/inventario-api';
import { NumeroPipe } from '../utilidades/formato';
import { Icono } from './icono';
import { Ventana } from './ventana';

type Modo = 'IN' | 'OUT' | 'WASTE';

const MOTIVOS: Record<Modo, AdjustmentReason[]> = {
  IN: ['PURCHASE', 'RETURN', 'COUNT_CORRECTION', 'OTHER'],
  OUT: ['COUNT_CORRECTION', 'RETURN', 'OTHER'],
  WASTE: ['WASTE'],
};

@Component({
  selector: 'app-ajuste-inventario',
  imports: [Ventana, Icono, ReactiveFormsModule, NumeroPipe],
  template: `
    <app-ventana titulo="Registrar ajuste" [bloqueada]="enviando()" [sinCambios]="sinCambios" (cerrar)="cerrar.emit()">
      @if (elegido(); as i) {
        <div class="alerta" style="min-height:0">
          <div class="alerta__icono" style="background:var(--blanco)"><app-icono nombre="matraz" /></div>
          <div class="alerta__texto">
            <p class="alerta__titulo" style="font-size:18px">{{ i.name }}</p>
            <p class="alerta__detalle">
              Existencia actual: {{ i.stock | numero }} {{ i.unit }} · mínimo {{ i.minStock | numero }} {{ i.unit }}
            </p>
          </div>
          <span class="etiqueta etiqueta--punto" [class]="'etiqueta etiqueta--punto ' + colorStock[i.state]">{{ estadoStock[i.state] }}</span>
        </div>
      }

      @if (!fijo()) {
        <div class="campo">
          <label for="ajuste-insumo">Insumo</label>
          <select id="ajuste-insumo" [formControl]="insumo" [class.invalido]="intento() && insumo.invalid">
            <option [ngValue]="null" disabled>Elige un insumo…</option>
            @for (i of insumos(); track i.id) {
              <option [ngValue]="i.id">{{ i.name }} ({{ i.stock | numero }} {{ i.unit }})</option>
            }
          </select>
          @if (intento() && insumo.invalid) { <span class="error">Elige el insumo que vas a ajustar.</span> }
        </div>
      }

      <div class="segmentado" role="tablist" aria-label="Tipo de ajuste">
        <button type="button" role="tab" [class.activo]="modo() === 'IN'" [attr.aria-selected]="modo() === 'IN'" (click)="cambiarModo('IN')">Entrada</button>
        <button type="button" role="tab" [class.activo]="modo() === 'OUT'" [attr.aria-selected]="modo() === 'OUT'" (click)="cambiarModo('OUT')">Salida</button>
        <button type="button" role="tab" [class.activo]="modo() === 'WASTE'" [attr.aria-selected]="modo() === 'WASTE'" (click)="cambiarModo('WASTE')">Merma</button>
      </div>

      <div class="campo">
        <label for="ajuste-cantidad">Cantidad {{ elegido() ? '(' + elegido()!.unit + ')' : '' }}</label>
        <div class="paso-numero">
          <button type="button" class="boton-icono boton-icono--crema" (click)="sumar(-1)" aria-label="Restar 1"><app-icono nombre="menos" /></button>
          <input id="ajuste-cantidad" type="number" inputmode="decimal" min="0" step="any" [formControl]="cantidad"
                 style="text-align:center;font-family:var(--titulo);font-size:32px;font-weight:800;max-width:180px"
                 [class.invalido]="intento() && cantidad.invalid" />
          <button type="button" class="boton-icono boton-icono--azul" (click)="sumar(1)" aria-label="Sumar 1"><app-icono nombre="mas" /></button>
        </div>
        <div class="chips">
          @for (n of rapidos; track n) {
            <button type="button" class="chip chip--crema" (click)="sumar(n)">+{{ n }}</button>
          }
        </div>
        @if (intento() && cantidad.invalid) {
          <span class="error">Escribe una cantidad mayor a cero (máximo 3 decimales).</span>
        }
      </div>

      @if (elegido(); as i) {
        <div class="alerta" [class.alerta--urgente]="despues() < 0"
             [style.background]="despues() < 0 ? null : 'var(--verde-claro)'" style="min-height:64px">
          <strong class="alerta__texto">Existencia después del ajuste</strong>
          <span style="font-family:var(--titulo);font-weight:800;font-size:28px" class="num">
            {{ i.stock | numero }} {{ i.unit }} → {{ despues() | numero }} {{ i.unit }}
          </span>
        </div>
        @if (despues() < 0) {
          <span class="error">La salida es mayor a la existencia: el servicio la va a rechazar.</span>
        }
      }

      @if (motivos().length > 1) {
        <div class="campo">
          <span class="campo__etiqueta">Motivo</span>
          <div class="chips" role="radiogroup" aria-label="Motivo">
            @for (m of motivos(); track m) {
              <button type="button" class="chip chip--crema" role="radio" [attr.aria-checked]="motivo() === m"
                      [class.chip--activo]="motivo() === m" (click)="motivo.set(m)">{{ etiquetaMotivo[m] }}</button>
            }
          </div>
        </div>
      }

      <div class="campo">
        <label for="ajuste-nota">Nota (opcional)</label>
        <input id="ajuste-nota" [formControl]="nota" maxlength="300" placeholder="Ej. Llegó el pedido del proveedor" />
      </div>

      @if (error(); as e) {
        <div class="aviso aviso--error" role="alert"><strong>No se registró el ajuste</strong>{{ e }}</div>
      }

      <div class="acciones">
        <button type="button" class="boton boton--borde" [disabled]="enviando()" (click)="cerrar.emit()">Cancelar</button>
        <button type="button" class="boton crece" [disabled]="enviando()" (click)="confirmar()">
          <app-icono nombre="palomita" [tam]="20" /> {{ enviando() ? 'Guardando…' : 'Confirmar ajuste' }}
        </button>
      </div>
    </app-ventana>
  `,
})
export class AjusteInventario implements OnInit {
  private readonly api = inject(InventarioApi);

  readonly insumos = input.required<InventoryItem[]>();
  readonly idInsumo = input<number | null>(null);
  readonly idLocation = input<number | undefined>(undefined);
  readonly hecho = output<InventoryMovement>();
  readonly cerrar = output<void>();

  protected readonly rapidos = [1, 5, 10, 20];
  protected readonly etiquetaMotivo = MOTIVO_AJUSTE;
  protected readonly estadoStock = ESTADO_STOCK;
  protected readonly colorStock = COLOR_STOCK;

  protected readonly insumo = new FormControl<number | null>(null, Validators.required);
  protected readonly cantidad = new FormControl<number | null>(null, [
    Validators.required,
    Validators.min(0.001),
    Validators.pattern(/^\d+(\.\d{1,3})?$/),
  ]);
  protected readonly nota = new FormControl('', { nonNullable: true });

  protected readonly modo = signal<Modo>('IN');
  protected readonly motivo = signal<AdjustmentReason>('PURCHASE');
  protected readonly motivos = computed(() => MOTIVOS[this.modo()]);
  protected readonly intento = signal(false);
  protected readonly enviando = signal(false);
  protected readonly error = signal<string | null>(null);

  // Los FormControl no son signals: se reflejan en signals para los computed.
  private readonly idElegido = signal<number | null>(null);
  private readonly cantidadValor = signal(0);

  protected readonly fijo = computed(() => this.idInsumo() !== null);
  protected readonly elegido = computed(
    () => this.insumos().find((i) => i.id === this.idElegido()) ?? null,
  );
  protected readonly despues = computed(() => {
    const i = this.elegido();
    if (!i) return 0;
    const n = this.cantidadValor();
    const total = this.modo() === 'IN' ? i.stock + n : i.stock - n;
    return Math.round(total * 1000) / 1000;
  });

  protected readonly sinCambios = () => !this.cantidad.value && !this.nota.value.trim();

  ngOnInit(): void {
    this.insumo.valueChanges.subscribe((id) => this.idElegido.set(id));
    this.cantidad.valueChanges.subscribe((n) => this.cantidadValor.set(Number(n) || 0));
    const id = this.idInsumo();
    if (id !== null) this.insumo.setValue(id);
  }

  protected cambiarModo(modo: Modo): void {
    this.modo.set(modo);
    this.motivo.set(MOTIVOS[modo][0]!);
  }

  protected sumar(n: number): void {
    const actual = Number(this.cantidad.value) || 0;
    const nuevo = Math.max(0, Math.round((actual + n) * 1000) / 1000);
    this.cantidad.setValue(nuevo || null);
    this.cantidad.markAsDirty();
  }

  protected confirmar(): void {
    this.intento.set(true);
    if (this.insumo.invalid || this.cantidad.invalid) return;

    this.enviando.set(true);
    this.error.set(null);
    const modo = this.modo();
    this.api
      .ajustar({
        idIngredient: this.insumo.value!,
        direction: modo === 'IN' ? 'IN' : 'OUT',
        quantity: Number(this.cantidad.value),
        reason: modo === 'WASTE' ? 'WASTE' : this.motivo(),
        note: this.nota.value.trim() || undefined,
        idLocation: this.idLocation(),
      })
      .subscribe({
        next: (mov) => {
          this.enviando.set(false);
          this.hecho.emit(mov);
        },
        error: (e) => {
          this.error.set(mensajeDeApi(e));
          this.enviando.set(false);
        },
      });
  }
}
