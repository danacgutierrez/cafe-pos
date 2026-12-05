// ---------------------------------------------------------------------------
// <app-productos> — Figma 5 · Productos y recetas (listado) y Desactivar
// producto. Solo admin. Endpoints REALES: lo que se active o desactive aquí
// se ve (o deja de verse) en el menú del portal del cliente.
//
//   GET   /menu/admin/products?idDrinkType&status&q
//   PATCH /menu/beverages/:id/active  (sin receta → 409 RN-03)
// ---------------------------------------------------------------------------

import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { debounceTime, distinctUntilChanged, map } from 'rxjs';
import { Confirmacion } from '../../componentes/confirmacion';
import { Encabezado } from '../../componentes/encabezado';
import { ESTADOS } from '../../componentes/estados';
import { Icono } from '../../componentes/icono';
import { COLOR_DISPONIBILIDAD, DISPONIBILIDAD } from '../../modelos/etiquetas';
import type { ProductAdminItem } from '../../modelos/panel';
import { CatalogoApi } from '../../servicios/catalogo-api';
import { mensajeDeApi } from '../../servicios/errores';
import { consultar } from '../../utilidades/consulta';
import { MonedaPipe } from '../../utilidades/formato';

@Component({
  selector: 'app-productos',
  imports: [Encabezado, Icono, RouterLink, ReactiveFormsModule, ESTADOS, MonedaPipe, Confirmacion],
  template: `
    <app-encabezado titulo="Productos y recetas" subtitulo="Lo que se ve en el menú de la app y en la caja" [conSucursal]="false">
      <a routerLink="/productos/nuevo" class="boton"><app-icono nombre="mas" /> Nuevo producto</a>
    </app-encabezado>

    @if (aviso(); as a) {
      <div class="aviso" [class.aviso--error]="a.error" [class.aviso--exito]="!a.error" role="status">
        @if (a.error) { <strong>No se pudo cambiar</strong> }{{ a.texto }}
      </div>
    }

    <div class="barra-filtros">
      <div class="chips" role="group" aria-label="Categoría">
        <button type="button" class="chip" [class.chip--activo]="tipo() === null" (click)="tipo.set(null)">Todas</button>
        @for (t of tipos(); track t.id) {
          <button type="button" class="chip" [class.chip--activo]="tipo() === t.id" (click)="tipo.set(t.id)">{{ t.name }}</button>
        }
      </div>
      <div class="chips">
        <div class="segmentado segmentado--blanco" role="tablist" aria-label="Estado">
          <button type="button" role="tab" [class.activo]="estado() === 'active'" (click)="estado.set('active')">Activos</button>
          <button type="button" role="tab" [class.activo]="estado() === 'inactive'" (click)="estado.set('inactive')">Inactivos</button>
          <button type="button" role="tab" [class.activo]="estado() === null" (click)="estado.set(null)">Todos</button>
        </div>
        <label class="buscador">
          <app-icono nombre="buscar" [tam]="18" />
          <span class="sr-only">Buscar producto</span>
          <input type="search" [formControl]="busqueda" placeholder="Buscar producto" autocomplete="off" />
        </label>
      </div>
    </div>

    @if (productos.cargando()) {
      <app-cargando [cuantas]="6" />
    } @else if (!productos.datos()) {
      <app-error-consulta titulo="No pudimos cargar el menú" [mensaje]="productos.error() ?? ''" (reintentar)="productos.recargar()" />
    } @else {
      @if (productos.error(); as e) { <app-aviso-desactualizado [mensaje]="e" (reintentar)="productos.recargar()" /> }
      @if (!productos.datos()!.length) {
        <app-vacio titulo="No hay productos con estos filtros" texto="Cambia la categoría o el estado, o crea uno nuevo." icono="taza">
          <a routerLink="/productos/nuevo" class="boton"><app-icono nombre="mas" /> Nuevo producto</a>
        </app-vacio>
      } @else {
        <div class="tabla-marco">
          <table class="tabla">
            <thead>
              <tr><th></th><th>Producto</th><th class="der">Precio base</th><th>Receta</th><th>Disponibilidad</th><th>{{ estado() === 'active' ? 'Desactivar' : estado() === 'inactive' ? 'Activar' : 'Activar / Desactivar' }}</th><th></th></tr>
            </thead>
            <tbody>
              @for (p of productos.datos() ?? []; track p.id) {
                <tr class="clicable" tabindex="0" (keydown.enter)="abrir(p)">
                  <td style="width:64px" (click)="abrir(p)">
                    @if (p.imageUrl) {
                      <img [src]="p.imageUrl" alt="" style="width:48px;height:48px;border-radius:12px;object-fit:cover" />
                    } @else {
                      <span [class]="'fondo-' + (p.idDrinkType % 4)" style="display:grid;place-items:center;width:48px;height:48px;border-radius:12px"><app-icono nombre="taza" /></span>
                    }
                  </td>
                  <td (click)="abrir(p)"><span class="principal-celda">{{ p.name }}</span><div class="sub">{{ p.typeName }} · {{ p.flavorName }}</div></td>
                  <td class="der num" style="font-weight:700" (click)="abrir(p)">{{ p.basePrice | moneda: true }}</td>
                  <td (click)="abrir(p)">
                    @if (p.recipeIngredients) { {{ p.recipeIngredients }} insumo(s) } @else { <span class="peligro-texto" style="font-weight:700">Sin receta</span> }
                  </td>
                  <td (click)="abrir(p)">
                    <span [class]="'etiqueta etiqueta--punto etiqueta--chica ' + colorDisp[p.availability]">{{ disp[p.availability] }}</span>
                    @if (p.availability === 'AVAILABLE') { <div class="sub">Alcanza para {{ p.canMake }}</div> }
                  </td>
                  <td>
                    <label class="interruptor">
                      <input type="checkbox" [checked]="p.isActive" [disabled]="cambiando() === p.id"
                             (click)="$event.preventDefault(); alternar(p)" [attr.aria-label]="(p.isActive ? 'Desactivar ' : 'Activar ') + p.name" />
                      <span></span>
                    </label>
                  </td>
                  <td class="der"><a class="boton boton--borde boton--chico" [routerLink]="['/productos', p.id]">Editar</a></td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }
    }

    @if (desactivando(); as p) {
      <app-confirmacion [titulo]="'¿Desactivar ' + p.name + '?'"
                        mensaje="Deja de verse en el menú de la app y en la caja. Las órdenes que ya lo tienen no cambian. Puedes reactivarlo cuando quieras."
                        textoConfirmar="Desactivar producto" [ocupado]="cambiando() === p.id" [error]="errorDesactivar()"
                        (cancelar)="desactivando.set(null)" (confirmar)="confirmarDesactivar(p)" />
    }
  `,
})
export class Productos {
  private readonly api = inject(CatalogoApi);
  private readonly router = inject(Router);

  protected readonly disp = DISPONIBILIDAD;
  protected readonly colorDisp = COLOR_DISPONIBILIDAD;

  protected readonly tipo = signal<number | null>(null);
  protected readonly estado = signal<'active' | 'inactive' | null>('active');
  protected readonly busqueda = new FormControl('', { nonNullable: true });
  private readonly texto = signal('');

  private readonly base = consultar(() => 0, () => this.api.catalogoBase());
  protected readonly tipos = computed(() => this.base.datos()?.drinkTypes ?? []);

  protected readonly productos = consultar(
    () => ({ idDrinkType: this.tipo() ?? undefined, status: this.estado() ?? undefined, q: this.texto() || undefined }),
    (f) => this.api.productos(f),
  );

  protected readonly desactivando = signal<ProductAdminItem | null>(null);
  protected readonly errorDesactivar = signal<string | null>(null);
  protected readonly cambiando = signal<number | null>(null);
  protected readonly aviso = signal<{ texto: string; error: boolean } | null>(null);
  private temporizador?: ReturnType<typeof setTimeout>;

  constructor() {
    this.busqueda.valueChanges
      .pipe(debounceTime(300), map((t) => t.trim()), distinctUntilChanged(), takeUntilDestroyed())
      .subscribe((t) => this.texto.set(t));
  }

  protected abrir(p: ProductAdminItem): void {
    this.router.navigate(['/productos', p.id]);
  }

  protected alternar(p: ProductAdminItem): void {
    if (p.isActive) {
      this.errorDesactivar.set(null);
      this.desactivando.set(p);
      return;
    }
    this.cambiando.set(p.id);
    this.api.activar(p.id, true).subscribe({
      next: () => {
        this.cambiando.set(null);
        this.avisar(`«${p.name}» ya se ve en el menú de la app.`);
        this.productos.recargar();
      },
      error: (e) => {
        this.cambiando.set(null);
        // RN-03: sin receta no se activa. El motivo del servicio se muestra tal cual.
        this.avisar(`«${p.name}»: ${mensajeDeApi(e)}`, true);
      },
    });
  }

  protected confirmarDesactivar(p: ProductAdminItem): void {
    this.cambiando.set(p.id);
    this.api.activar(p.id, false).subscribe({
      next: () => {
        this.cambiando.set(null);
        this.desactivando.set(null);
        this.avisar(`«${p.name}» ya no aparece en la app.`);
        this.productos.recargar();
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
