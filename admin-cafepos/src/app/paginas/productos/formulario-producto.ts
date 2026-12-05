// ---------------------------------------------------------------------------
// <app-formulario-producto> — Figma 5 · Crear producto con receta y Editar
// producto. Solo admin. Endpoints REALES (se ve en el portal del cliente):
//
//   Nuevo:  POST  /menu/beverages            (con receta e isActive)
//   Editar: PATCH /menu/beverages/:id        (datos)
//           PUT   /menu/beverages/:id/recipe (si cambió la receta)
//           PATCH /menu/beverages/:id/active (si cambió "Visible en la app")
//
// Receta por tamaño: cada línea puede ser "Base" (todos los tamaños) o de un
// tamaño (idSize). Si un tamaño no tiene líneas propias, el servicio usa la base.
//
// Reglas del servicio que se muestran tal cual si rechaza: activar sin receta
// (RN-03), sabor de otra categoría (RN-01), insumo que no existe.
// ---------------------------------------------------------------------------

import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  type FormArray,
  FormBuilder,
  type FormControl,
  type FormGroup,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { Router } from '@angular/router';
import { type Observable, concat, forkJoin, of } from 'rxjs';
import { Encabezado } from '../../componentes/encabezado';
import { ESTADOS } from '../../componentes/estados';
import { Icono } from '../../componentes/icono';
import type { ConCambiosPendientes } from '../../guardias/sin-cambios-pendientes';
import { COLOR_DISPONIBILIDAD, DISPONIBILIDAD } from '../../modelos/etiquetas';
import type { BeverageBody, ProductDetail, RecipeLineBody } from '../../modelos/panel';
import { CatalogoApi } from '../../servicios/catalogo-api';
import { mensajeDeApi, mensajesDelCuerpo } from '../../servicios/errores';
import { consultar } from '../../utilidades/consulta';
import { NumeroPipe } from '../../utilidades/formato';
import { maxDecimales, noVacio } from '../../utilidades/validadores';
import { NoEncontrado } from '../sistema/no-encontrado';

type Linea = FormGroup<{
  idIngredient: FormControl<number | null>;
  baseQuantity: FormControl<number | null>;
  /** null = receta base (todos los tamaños); valor = id de la opción SIZE. */
  idSize: FormControl<number | null>;
}>;

@Component({
  selector: 'app-formulario-producto',
  imports: [Encabezado, Icono, ReactiveFormsModule, ESTADOS, NumeroPipe, NoEncontrado],
  template: `
    @if (idInvalido() || datos.noEncontrado()) {
      <app-no-encontrado titulo="Este producto no existe" texto="Puede que lo hayan borrado o que el enlace esté mal."
                         volverA="/productos" volverTexto="Volver a Productos" />
    } @else if (datos.cargando()) {
      <app-cargando [cuantas]="2" [rejilla]="true" [alto]="480" />
    } @else if (!datos.datos()) {
      <app-error-consulta titulo="No pudimos abrir el formulario" [mensaje]="datos.error() ?? ''" (reintentar)="datos.recargar()" />
    } @else {
      <app-encabezado [titulo]="esNuevo() ? 'Nuevo producto' : 'Editar producto'" volverA="/productos" volverTexto="Productos y recetas" [conSucursal]="false">
        @if (original(); as p) {
          <span etiquetas [class]="'etiqueta etiqueta--punto ' + colorDisp[p.availability]">{{ disp[p.availability] }}</span>
        }
      </app-encabezado>

      @if (errores().length) {
        <div class="aviso aviso--error" role="alert">
          <strong>{{ parcial() ? 'Se guardó solo una parte' : 'No se pudo guardar' }}</strong>
          @for (m of errores(); track m) { <div>{{ m }}</div> }
        </div>
      }

      <form [formGroup]="form" (ngSubmit)="guardar()" novalidate class="rejilla-2" style="grid-template-columns:1fr 1.15fr">
        <!-- Producto -->
        <section class="tarjeta" aria-labelledby="t-producto">
          <h2 id="t-producto">Producto</h2>

          <div class="campo">
            @if (f.imageUrl.value) {
              <img class="producto__foto" [src]="f.imageUrl.value" alt="Vista previa" style="aspect-ratio:16/9" />
            } @else {
              <div class="producto__foto fondo-1" style="aspect-ratio:16/9;border:2px dashed var(--coral)">IMAGEN · FOTO 1080×1080</div>
            }
            <div class="acciones">
              <label class="boton boton--borde boton--chico" style="position:relative">
                <app-icono nombre="foto" [tam]="18" /> {{ subiendo() ? 'Subiendo…' : 'Subir foto' }}
                <input type="file" accept="image/png,image/jpeg,image/webp" (change)="subir($event)" [disabled]="subiendo()"
                       style="position:absolute;inset:0;opacity:0;cursor:pointer;min-height:0" aria-label="Subir foto (PNG, JPG o WEBP, máx. 2 MB)" />
              </label>
              @if (f.imageUrl.value) { <button type="button" class="enlace peligro-texto" (click)="quitarFoto()">Quitar foto</button> }
            </div>
            <label for="p-imagen" class="ayuda">…o pega la URL de la imagen</label>
            <input id="p-imagen" formControlName="imageUrl" placeholder="https://…" [class.invalido]="f.imageUrl.invalid" />
            @if (f.imageUrl.invalid) { <span class="error">Escribe una URL que empiece con http:// o https://</span> }
            @if (errorFoto(); as e) { <span class="error">{{ e }}</span> }
          </div>

          <div class="campo">
            <label for="p-nombre">Nombre</label>
            <div class="control" [class.control--error]="f.name.touched && f.name.invalid">
              <app-icono nombre="lapiz" [tam]="18" />
              <input id="p-nombre" formControlName="name" maxlength="100" placeholder="Ej. Strawberry Matcha" />
            </div>
            @if (f.name.touched && f.name.hasError('required')) { <span class="error">El nombre es obligatorio.</span> }
          </div>

          <div class="campo">
            <span class="campo__etiqueta" id="p-cat">Categoría</span>
            <div class="chips" role="radiogroup" aria-labelledby="p-cat">
              @for (t of tipos(); track t.id) {
                <button type="button" role="radio" class="chip chip--crema" [attr.aria-checked]="tipoSel() === t.id"
                        [class.chip--activo]="tipoSel() === t.id" (click)="elegirTipo(t.id)">{{ t.name }}</button>
              }
            </div>
            @if (f.idDrinkType.touched && f.idDrinkType.invalid) { <span class="error">Elige una categoría.</span> }
          </div>

          <div class="fila-campos">
            <div class="campo">
              <label for="p-sabor">Sabor</label>
              <select id="p-sabor" formControlName="idFlavor" [class.invalido]="f.idFlavor.touched && f.idFlavor.invalid">
                <option [ngValue]="null" disabled>{{ tipoSel() ? 'Elige un sabor…' : 'Primero la categoría' }}</option>
                @for (s of sabores(); track s.id) { <option [ngValue]="s.id">{{ s.name }}</option> }
              </select>
              @if (f.idFlavor.touched && f.idFlavor.invalid) { <span class="error">Elige el sabor.</span> }
              @if (tipoSel() && !sabores().length) { <span class="ayuda">Esta categoría no tiene sabores activos.</span> }
            </div>
            <div class="campo">
              <label for="p-precio">Precio base</label>
              <div class="control" [class.control--error]="f.basePrice.touched && f.basePrice.invalid">
                <app-icono nombre="tarjeta" [tam]="18" />
                <input id="p-precio" type="number" inputmode="decimal" min="0" step="0.5" formControlName="basePrice" placeholder="0.00" />
              </div>
              @if (f.basePrice.touched && f.basePrice.hasError('required')) { <span class="error">Escribe el precio.</span> }
              @if (f.basePrice.touched && f.basePrice.hasError('min')) { <span class="error">No puede ser negativo.</span> }
              @if (f.basePrice.hasError('maxDecimales')) { <span class="error">Máximo 2 decimales.</span> }
            </div>
          </div>

          <div class="campo">
            <label for="p-desc">Descripción</label>
            <textarea id="p-desc" formControlName="description" maxlength="500" rows="3" placeholder="Lo que verá el cliente en la app"></textarea>
            <span class="ayuda" style="justify-self:end">{{ f.description.value?.length ?? 0 }} / 500</span>
          </div>

          <label class="dato" style="align-items:center;color:var(--tinta);font-weight:700">
            <span>Admite leche (el cliente elige cuál)</span>
            <span class="interruptor"><input type="checkbox" formControlName="allowsMilk" /><span></span></span>
          </label>
          <label class="dato" style="align-items:center;color:var(--tinta);font-weight:700">
            <span>{{ f.isActive.value ? 'Desactivar' : 'Activar' }}</span>
            <span class="interruptor"><input type="checkbox" formControlName="isActive" /><span></span></span>
          </label>
          @if (f.isActive.value && !lineas.length) {
            <span class="ayuda peligro-texto">Para que se vea en la app necesita al menos un insumo en la receta (RN-03).</span>
          }
        </section>

        <!-- Receta -->
        <section class="tarjeta" aria-labelledby="t-receta">
          <div class="tarjeta__titulo">
            <div>
              <h2 id="t-receta">Receta</h2>
              <p class="apagado" style="font-size:14px">Lo que se descuenta del inventario por cada bebida. Las líneas «Base» aplican a todos los tamaños; si un tamaño tiene líneas propias, se usan esas. La leche se descuenta aparte, según la que elija el cliente.</p>
            </div>
            @if (!lineas.length) { <span class="etiqueta etiqueta--arena etiqueta--punto">Falta agregar insumos</span> }
          </div>

          <div formArrayName="recipe" class="lista-simple">
            @for (l of lineas.controls; track l; let i = $index) {
              <div class="alerta" style="min-height:72px" [formGroupName]="i">
                <div class="alerta__texto" style="display:grid;gap:4px">
                  <label class="sr-only" [attr.for]="'ins-' + i">Insumo {{ i + 1 }}</label>
                  <select [id]="'ins-' + i" formControlName="idIngredient" style="background:var(--blanco);font-weight:700"
                          [class.invalido]="l.controls.idIngredient.touched && l.controls.idIngredient.invalid">
                    <option [ngValue]="null" disabled>Elige un insumo…</option>
                    @for (o of insumos(); track o.id) {
                      <option [ngValue]="o.id">{{ o.name }}</option>
                    }
                  </select>
                  <label class="sr-only" [attr.for]="'tam-' + i">Tamaño de la línea {{ i + 1 }}</label>
                  <select [id]="'tam-' + i" formControlName="idSize" style="background:var(--blanco);min-height:36px;font-size:14px">
                    <option [ngValue]="null">Base · todos los tamaños</option>
                    @for (t of tamanos(); track t.id) { <option [ngValue]="t.id">Solo {{ t.name }}</option> }
                  </select>
                  @if (existencia(l.controls.idIngredient.value); as ex) {
                    <span class="apagado" style="font-size:13px" [class.peligro-texto]="ex.stock <= 0">
                      Existencia {{ ex.stock | numero }}{{ ex.stock <= 0 ? ' · agotado' : '' }}
                    </span>
                  }
                </div>
                <div class="paso-numero">
                  <button type="button" class="boton-icono boton-icono--chico" style="border:0;background:var(--blanco);color:var(--tinta)" (click)="sumar(l, -1)" aria-label="Menos"><app-icono nombre="menos" [tam]="18" /></button>
                  <label class="sr-only" [attr.for]="'cant-' + i">Cantidad</label>
                  <input [id]="'cant-' + i" type="number" inputmode="decimal" min="0" step="any" formControlName="baseQuantity"
                         style="width:96px;text-align:center;background:var(--blanco);font-weight:800"
                         [class.invalido]="l.controls.baseQuantity.touched && l.controls.baseQuantity.invalid" />
                  <button type="button" class="boton-icono boton-icono--chico" style="border:0;background:var(--blanco);color:var(--tinta)" (click)="sumar(l, 1)" aria-label="Más"><app-icono nombre="mas" [tam]="18" /></button>
                  <button type="button" class="boton-icono boton-icono--chico" (click)="quitar(i)" [attr.aria-label]="'Quitar insumo ' + (i + 1)"><app-icono nombre="tache" [tam]="18" /></button>
                </div>
              </div>
              @if ((l.controls.baseQuantity.touched && l.controls.baseQuantity.invalid) || (l.controls.idIngredient.touched && l.controls.idIngredient.invalid)) {
                <span class="error">Elige el insumo y una cantidad mayor a 0 (máx. 2 decimales).</span>
              }
              @if (repetida(i)) {
                <span class="error">Este insumo ya está en la receta para el mismo tamaño.</span>
              }
            }
          </div>

          <button type="button" class="boton boton--borde boton--bloque" (click)="agregar()">
            <app-icono nombre="mas" /> Agregar insumo
          </button>
          @if (intento() && recetaVaciaEnEdicion()) {
            <span class="error">La receta necesita al menos un insumo. Para quitarla del menú, mejor desactiva el producto.</span>
          }
        </section>

        <div class="barra-acciones" style="grid-column:1 / -1">
          <button type="button" class="boton boton--borde" (click)="cancelar()">Cancelar</button>
          <span class="crece"></span>
          <button type="submit" class="boton boton--grande" [disabled]="guardando()">
            <app-icono nombre="palomita" /> {{ guardando() ? 'Guardando…' : 'Guardar producto' }}
          </button>
        </div>
      </form>
    }
  `,
  host: { '(window:beforeunload)': 'antesDeCerrar($event)' },
})
export class FormularioProducto implements ConCambiosPendientes {
  private readonly api = inject(CatalogoApi);
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder);

  /** :id de la ruta (ausente en /productos/nuevo). */
  readonly id = input<string>();

  protected readonly esNuevo = computed(() => !this.id());
  protected readonly idInvalido = computed(() => !!this.id() && !/^\d+$/.test(this.id()!));
  protected readonly disp = DISPONIBILIDAD;
  protected readonly colorDisp = COLOR_DISPONIBILIDAD;

  protected readonly datos = consultar(
    () => (this.idInvalido() ? null : (this.id() ?? null)),
    (id) =>
      forkJoin({
        base: this.api.catalogoBase(),
        insumos: this.api.insumosParaReceta(),
        producto: id ? this.api.obtener(Number(id)) : of(null as ProductDetail | null),
      }),
  );

  protected readonly tipos = computed(() => this.datos.datos()?.base.drinkTypes ?? []);
  protected readonly insumos = computed(() => this.datos.datos()?.insumos ?? []);
  protected readonly original = computed(() => this.datos.datos()?.producto ?? null);
  protected readonly tamanos = computed(() =>
    (this.datos.datos()?.base.options ?? []).filter((o) => o.kind === 'SIZE' && o.isActive),
  );

  protected readonly form = this.fb.group({
    name: ['', [Validators.required, noVacio, Validators.maxLength(100)]],
    idDrinkType: [null as number | null, Validators.required],
    idFlavor: [null as number | null, Validators.required],
    basePrice: [null as number | null, [Validators.required, Validators.min(0), maxDecimales(2)]],
    description: ['', Validators.maxLength(500)],
    imageUrl: ['', Validators.pattern(/^https?:\/\/\S+$/)],
    allowsMilk: [true],
    isActive: [true],
    recipe: this.fb.array<Linea>([]),
  });

  protected get f() {
    return this.form.controls;
  }

  protected get lineas(): FormArray<Linea> {
    return this.form.controls.recipe;
  }

  protected readonly tipoSel = toSignal(this.form.controls.idDrinkType.valueChanges, { initialValue: null });
  protected readonly sabores = computed(() =>
    (this.datos.datos()?.base.flavors ?? []).filter((s) => s.idDrinkType === this.tipoSel() && s.isActive !== false),
  );

  protected readonly guardando = signal(false);
  protected readonly subiendo = signal(false);
  protected readonly errorFoto = signal<string | null>(null);
  protected readonly errores = signal<string[]>([]);
  protected readonly parcial = signal(false);
  protected readonly intento = signal(false);
  private guardado = false;

  constructor() {
    // Cuando llegan los datos, se llena el formulario (una vez por producto).
    effect(() => {
      const d = this.datos.datos();
      if (!d) return;
      untracked(() => this.llenar(d.producto));
    });
  }

  puedeSalir(): boolean {
    return this.guardado || !this.form.dirty;
  }

  protected antesDeCerrar(evento: BeforeUnloadEvent): void {
    if (!this.puedeSalir()) evento.preventDefault();
  }

  private llenadoPara: string | null | undefined = undefined;

  private llenar(p: ProductDetail | null): void {
    const clave = p ? String(p.id) : null;
    if (this.llenadoPara === clave) return;
    this.llenadoPara = clave;

    this.lineas.clear();
    if (p) {
      for (const r of p.recipe) this.lineas.push(this.linea(r.idIngredient, r.baseQuantity, r.idSize ?? null));
      this.form.reset({
        name: p.name,
        idDrinkType: p.idDrinkType,
        idFlavor: p.idFlavor,
        basePrice: p.basePrice,
        description: p.description ?? '',
        imageUrl: p.imageUrl ?? '',
        allowsMilk: p.allowsMilk,
        isActive: p.isActive,
        // reset() también reinicia el arreglo: sin esto las líneas quedarían en null.
        recipe: p.recipe.map((r) => ({ idIngredient: r.idIngredient, baseQuantity: r.baseQuantity, idSize: r.idSize ?? null })),
      });
    } else {
      this.form.reset({ allowsMilk: true, isActive: true, name: '', description: '', imageUrl: '' });
    }
  }

  private linea(
    idIngredient: number | null = null,
    baseQuantity: number | null = null,
    idSize: number | null = null,
  ): Linea {
    return this.fb.group({
      idIngredient: this.fb.control<number | null>(idIngredient, Validators.required),
      baseQuantity: this.fb.control<number | null>(baseQuantity, [Validators.required, Validators.min(0.01), maxDecimales(2)]),
      idSize: this.fb.control<number | null>(idSize),
    });
  }

  protected elegirTipo(id: number): void {
    if (this.f.idDrinkType.value === id) return;
    this.f.idDrinkType.setValue(id);
    this.f.idDrinkType.markAsDirty();
    // RN-01: el sabor tiene que ser de la categoría.
    this.f.idFlavor.setValue(null);
  }

  protected existencia(id: number | null) {
    return id === null ? null : (this.insumos().find((o) => o.id === id) ?? null);
  }

  /** El mismo insumo dos veces para el mismo tamaño (o dos veces en la base). */
  protected repetida(indice: number): boolean {
    const l = this.lineas.controls[indice];
    if (!l || l.controls.idIngredient.value === null) return false;
    return this.lineas.controls.some(
      (otra, i) =>
        i < indice &&
        otra.controls.idIngredient.value === l.controls.idIngredient.value &&
        otra.controls.idSize.value === l.controls.idSize.value,
    );
  }

  private hayRepetidas(): boolean {
    return this.lineas.controls.some((_, i) => this.repetida(i));
  }

  protected agregar(): void {
    this.lineas.push(this.linea());
    this.lineas.markAsDirty();
  }

  protected quitar(i: number): void {
    this.lineas.removeAt(i);
    this.lineas.markAsDirty();
  }

  protected sumar(l: Linea, delta: number): void {
    const v = Math.max(0, Math.round(((Number(l.controls.baseQuantity.value) || 0) + delta) * 100) / 100);
    l.controls.baseQuantity.setValue(v || null);
    l.controls.baseQuantity.markAsDirty();
    l.controls.baseQuantity.markAsTouched();
  }

  protected recetaVaciaEnEdicion(): boolean {
    return !this.esNuevo() && this.lineas.length === 0;
  }

  protected quitarFoto(): void {
    this.f.imageUrl.setValue('');
    this.f.imageUrl.markAsDirty();
  }

  protected subir(evento: Event): void {
    const entrada = evento.target as HTMLInputElement;
    const archivo = entrada.files?.[0];
    entrada.value = '';
    if (!archivo) return;
    this.errorFoto.set(null);
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(archivo.type)) {
      this.errorFoto.set('Solo PNG, JPG o WEBP.');
      return;
    }
    if (archivo.size > 2 * 1024 * 1024) {
      this.errorFoto.set('La imagen pesa más de 2 MB.');
      return;
    }
    this.subiendo.set(true);
    this.api.subirImagen(archivo).subscribe({
      next: (r) => {
        this.f.imageUrl.setValue(r.url);
        this.f.imageUrl.markAsDirty();
        this.subiendo.set(false);
      },
      error: (e) => {
        this.errorFoto.set(mensajeDeApi(e));
        this.subiendo.set(false);
      },
    });
  }

  protected cancelar(): void {
    this.router.navigate(['/productos']);
  }

  protected guardar(): void {
    this.intento.set(true);
    if (this.form.invalid || this.recetaVaciaEnEdicion() || this.hayRepetidas()) {
      this.form.markAllAsTouched();
      return;
    }
    const v = this.form.getRawValue();
    const receta: RecipeLineBody[] = v.recipe.map((l) => ({
      idIngredient: l.idIngredient!,
      baseQuantity: Number(l.baseQuantity),
      ...(l.idSize !== null ? { idSize: l.idSize } : {}),
    }));
    const datos = {
      name: v.name!.trim(),
      idDrinkType: v.idDrinkType!,
      idFlavor: v.idFlavor!,
      basePrice: Number(v.basePrice),
      description: v.description?.trim() ?? '',
      allowsMilk: !!v.allowsMilk,
    };

    this.guardando.set(true);
    this.errores.set([]);
    this.parcial.set(false);

    const original = this.original();
    let peticion: Observable<unknown>;
    if (!original) {
      const cuerpo: BeverageBody = {
        ...datos,
        imageUrl: v.imageUrl?.trim() || undefined,
        isActive: !!v.isActive,
        recipe: receta.length ? receta : undefined,
      };
      peticion = this.api.crear(cuerpo);
    } else {
      // Se manda en orden: datos → receta → visibilidad. Si una falla, las
      // anteriores ya quedaron (se avisa como guardado parcial).
      const pasos: Observable<unknown>[] = [
        this.api.editar(original.id, { ...datos, imageUrl: v.imageUrl?.trim() || null }),
      ];
      if (this.lineas.dirty) pasos.push(this.api.guardarReceta(original.id, receta));
      if (!!v.isActive !== original.isActive) pasos.push(this.api.activar(original.id, !!v.isActive));
      peticion = concat(...pasos);
    }

    let completados = 0;
    peticion.subscribe({
      next: () => completados++,
      error: (e: HttpErrorResponse) => {
        const lista = e.status === 400 ? mensajesDelCuerpo(e.error) : [];
        this.errores.set(lista.length ? lista : [mensajeDeApi(e)]);
        this.parcial.set(!!original && completados > 0);
        this.guardando.set(false);
        if (original && completados > 0) this.datos.recargar();
      },
      complete: () => {
        this.guardado = true;
        this.router.navigate(['/productos']);
      },
    });
  }

}
