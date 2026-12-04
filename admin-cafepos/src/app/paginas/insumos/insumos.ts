// ---------------------------------------------------------------------------
// <app-insumos> — Figma 4 · Insumos (listado), Crear/editar y Desactivar.
// Solo admin. GET /ingredients (activos e inactivos) y búsqueda.
// Desactivar: primero GET /ingredients/:id/usage para avisar qué productos
// se quedan "Sin insumos"; luego PATCH /ingredients/:id/active.
// ---------------------------------------------------------------------------

import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { debounceTime, distinctUntilChanged, map } from 'rxjs';
import { Confirmacion } from '../../componentes/confirmacion';
import { Encabezado } from '../../componentes/encabezado';
import { ESTADOS } from '../../componentes/estados';
import { Icono } from '../../componentes/icono';
import { COLOR_STOCK, ESTADO_STOCK } from '../../modelos/etiquetas';
import type { IngredientAdmin, IngredientUsage, StockState } from '../../modelos/panel';
import { mensajeDeApi } from '../../servicios/errores';
import { InventarioApi } from '../../servicios/inventario-api';
import { Sucursal } from '../../servicios/sucursal';
import { consultar } from '../../utilidades/consulta';
import { NumeroPipe } from '../../utilidades/formato';
import { FormularioInsumo } from './formulario-insumo';

@Component({
  selector: 'app-insumos',
  imports: [Encabezado, Icono, ReactiveFormsModule, ESTADOS, NumeroPipe, FormularioInsumo, Confirmacion],
  template: `
    <app-encabezado titulo="Insumos" [subtitulo]="'Catálogo de materias primas · ' + activos().length + ' activos'">
      <button type="button" class="boton" (click)="editando.set({ insumo: null })"><app-icono nombre="mas" /> Nuevo insumo</button>
    </app-encabezado>

    @if (aviso(); as a) {
      <div class="aviso" [class.aviso--error]="a.error" [class.aviso--exito]="!a.error" role="status">{{ a.texto }}</div>
    }

    <div class="barra-filtros">
      <div class="chips" role="tablist">
        <button type="button" role="tab" class="chip" [class.chip--activo]="pestana() === 'active'" (click)="pestana.set('active')">
          Activos <span class="chip__cuenta">{{ activos().length }}</span>
        </button>
        <button type="button" role="tab" class="chip" [class.chip--activo]="pestana() === 'inactive'" (click)="pestana.set('inactive')">
          Inactivos <span class="chip__cuenta">{{ inactivos().length }}</span>
        </button>
      </div>
      <label class="buscador">
        <app-icono nombre="buscar" [tam]="18" />
        <span class="sr-only">Buscar insumo</span>
        <input type="search" [formControl]="busqueda" placeholder="Buscar insumo" autocomplete="off" />
      </label>
    </div>

    @if (insumos.cargando()) {
      <app-cargando [cuantas]="7" />
    } @else if (!insumos.datos()) {
      <app-error-consulta titulo="No pudimos cargar el catálogo de materias primas" [mensaje]="insumos.error() ?? ''" (reintentar)="insumos.recargar()" />
    } @else {
      @if (insumos.error(); as e) { <app-aviso-desactualizado [mensaje]="e" (reintentar)="insumos.recargar()" /> }
      @if (!visibles().length) {
        <app-vacio [titulo]="texto() ? 'Ningún insumo coincide' : (pestana() === 'active' ? 'Aún no hay insumos activos' : 'No hay insumos desactivados')"
                   [texto]="texto() ? 'Revisa cómo lo escribiste.' : (pestana() === 'active' ? 'Da de alta el primero con «Nuevo insumo».' : '')" icono="matraz">
          @if (!texto() && pestana() === 'active') {
            <button type="button" class="boton" (click)="editando.set({ insumo: null })"><app-icono nombre="mas" /> Nuevo insumo</button>
          }
        </app-vacio>
      } @else {
        <div class="tabla-marco">
          <table class="tabla">
            <thead>
              <tr><th>Insumo</th><th>Unidad</th><th class="der">Mínimo</th><th class="der">Existencia</th><th>Estado</th><th class="der">En recetas</th><th>Activo</th><th></th></tr>
            </thead>
            <tbody>
              @for (i of visibles(); track i.id) {
                <tr>
                  <td class="principal-celda">{{ i.name }}</td>
                  <td>{{ i.unit }}</td>
                  <td class="der num">{{ i.minStock | numero }} {{ i.unit }}</td>
                  <td class="der num" style="font-weight:700">{{ i.stock | numero }} {{ i.unit }}</td>
                  <td><span [class]="'etiqueta etiqueta--punto etiqueta--chica ' + colorStock[estadoDe(i)]">{{ estadoStock[estadoDe(i)] }}</span></td>
                  <td class="der num">{{ i.usedInRecipes }}</td>
                  <td>
                    <label class="interruptor">
                      <input type="checkbox" [checked]="i.isActive" [disabled]="cambiando() === i.id"
                             (click)="$event.preventDefault(); alternar(i)" [attr.aria-label]="(i.isActive ? 'Desactivar ' : 'Activar ') + i.name" />
                      <span></span>
                    </label>
                  </td>
                  <td class="der"><button type="button" class="boton boton--borde boton--chico" (click)="editando.set({ insumo: i })">Editar</button></td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }
    }

    @if (editando(); as e) {
      <app-formulario-insumo [insumo]="e.insumo" [idLocation]="sucursal.parametro()"
                             (cerrar)="editando.set(null)" (guardado)="alGuardar($event, !e.insumo)" />
    }
    @if (desactivando(); as d) {
      <app-confirmacion [titulo]="'¿Desactivar ' + d.insumo.name + '?'"
                        [mensaje]="d.uso.products.length
                          ? 'Se usa en ' + d.uso.products.length + ' producto(s). Si lo desactivas, se ocultarán en la app hasta que lo reactives:'
                          : 'No se usa en ningún producto activo. Ya no se podrá ajustar ni agregar a recetas.'"
                        textoConfirmar="Desactivar insumo" [ocupado]="cambiando() === d.insumo.id" [error]="errorDesactivar()"
                        (cancelar)="desactivando.set(null)" (confirmar)="confirmarDesactivar()">
        @if (d.uso.products.length) {
          <div class="chips" style="justify-content:center">
            @for (p of d.uso.products; track p.id) { <span class="etiqueta etiqueta--arena">{{ p.name }}</span> }
          </div>
        }
      </app-confirmacion>
    }
  `,
})
export class Insumos {
  private readonly api = inject(InventarioApi);
  protected readonly sucursal = inject(Sucursal);

  protected readonly estadoStock = ESTADO_STOCK;
  protected readonly colorStock = COLOR_STOCK;

  protected readonly pestana = signal<'active' | 'inactive'>('active');
  protected readonly busqueda = new FormControl('', { nonNullable: true });
  protected readonly texto = signal('');

  protected readonly insumos = consultar(
    () => ({ idLocation: this.sucursal.parametro(), q: this.texto() || undefined }),
    (f) => this.api.insumos(f),
  );

  protected readonly activos = computed(() => (this.insumos.datos() ?? []).filter((i) => i.isActive));
  protected readonly inactivos = computed(() => (this.insumos.datos() ?? []).filter((i) => !i.isActive));
  protected readonly visibles = computed(() =>
    [...(this.pestana() === 'active' ? this.activos() : this.inactivos())].sort((a, b) => a.name.localeCompare(b.name)),
  );

  protected readonly editando = signal<{ insumo: IngredientAdmin | null } | null>(null);
  protected readonly desactivando = signal<{ insumo: IngredientAdmin; uso: IngredientUsage } | null>(null);
  protected readonly errorDesactivar = signal<string | null>(null);
  protected readonly cambiando = signal<number | null>(null);
  protected readonly aviso = signal<{ texto: string; error: boolean } | null>(null);
  private temporizador?: ReturnType<typeof setTimeout>;

  constructor() {
    this.busqueda.valueChanges
      .pipe(debounceTime(300), map((t) => t.trim()), distinctUntilChanged(), takeUntilDestroyed())
      .subscribe((t) => this.texto.set(t));
  }

  protected estadoDe(i: IngredientAdmin): StockState {
    return i.stock <= 0 ? 'OUT' : i.stock <= i.minStock ? 'LOW' : 'AVAILABLE';
  }

  protected alGuardar(i: IngredientAdmin, nuevo: boolean): void {
    this.editando.set(null);
    this.avisar(nuevo ? `Insumo «${i.name}» creado.` : `Insumo «${i.name}» actualizado.`);
    this.insumos.recargar();
  }

  protected alternar(i: IngredientAdmin): void {
    this.cambiando.set(i.id);
    if (!i.isActive) {
      this.api.activarInsumo(i.id, true).subscribe({
        next: (r) => {
          this.cambiando.set(null);
          this.avisar(`«${r.ingredient.name}» está activo otra vez.`);
          this.insumos.recargar();
        },
        error: (e) => {
          this.cambiando.set(null);
          this.avisar(mensajeDeApi(e), true);
        },
      });
      return;
    }
    // Antes de desactivar se consulta en qué productos se usa.
    this.api.usoDeInsumo(i.id).subscribe({
      next: (uso) => {
        this.cambiando.set(null);
        this.errorDesactivar.set(null);
        this.desactivando.set({ insumo: i, uso });
      },
      error: (e) => {
        this.cambiando.set(null);
        this.avisar(mensajeDeApi(e), true);
      },
    });
  }

  protected confirmarDesactivar(): void {
    const d = this.desactivando();
    if (!d) return;
    this.cambiando.set(d.insumo.id);
    this.errorDesactivar.set(null);
    this.api.activarInsumo(d.insumo.id, false).subscribe({
      next: (r) => {
        this.cambiando.set(null);
        this.desactivando.set(null);
        const afectados = r.affectedProducts.map((p) => p.name).join(', ');
        this.avisar(`«${r.ingredient.name}» desactivado.${afectados ? ' Quedan sin insumos: ' + afectados + '.' : ''}`);
        this.insumos.recargar();
      },
      error: (e) => {
        this.cambiando.set(null);
        this.errorDesactivar.set(mensajeDeApi(e));
      },
    });
  }

  private avisar(texto: string, error = false): void {
    this.aviso.set({ texto, error });
    clearTimeout(this.temporizador);
    this.temporizador = setTimeout(() => this.aviso.set(null), 7000);
  }
}
