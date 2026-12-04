// ---------------------------------------------------------------------------
// <app-nueva-venta> — Figma 3 · Nueva venta (staff y admin).
//
// Menú de la sucursal (GET /menu?idLocation) a la izquierda, la orden actual
// a la derecha. "+" abre Personalizar; "Cobrar" abre Resumen y cobro; al
// terminar, Venta registrada. Si hay productos en la orden y se intenta
// salir, se pregunta (canDeactivate + beforeunload).
// ---------------------------------------------------------------------------

import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { debounceTime, map } from 'rxjs';
import { Confirmacion } from '../../componentes/confirmacion';
import { Encabezado } from '../../componentes/encabezado';
import { ESTADOS } from '../../componentes/estados';
import { Icono } from '../../componentes/icono';
import { Ventana } from '../../componentes/ventana';
import type { ConCambiosPendientes } from '../../guardias/sin-cambios-pendientes';
import { DISPONIBILIDAD, METODO_PAGO } from '../../modelos/etiquetas';
import type { ClientSummary, MenuBeverage, SaleCreated } from '../../modelos/panel';
import { OrdenesApi } from '../../servicios/ordenes-api';
import { Sucursal } from '../../servicios/sucursal';
import { Sesion } from '../../sesion/sesion';
import { consultar } from '../../utilidades/consulta';
import { MonedaPipe } from '../../utilidades/formato';
import { type Renglon, aItems, describir } from './carrito';
import { CobroVenta } from './cobro-venta';
import { type Personalizada, Personalizar } from './personalizar';
import { VincularCliente } from './vincular-cliente';

const ICONOS_CATEGORIA = ['taza', 'vaso', 'hoja', 'pastel'];

@Component({
  selector: 'app-nueva-venta',
  imports: [
    Encabezado, Icono, ReactiveFormsModule, RouterLink, MonedaPipe, ESTADOS, Ventana, Confirmacion,
    Personalizar, VincularCliente, CobroVenta,
  ],
  template: `
    <div class="venta">
      <div style="display:flex;flex-direction:column;gap:16px;min-width:0">
        <app-encabezado titulo="Nueva venta" [subtitulo]="'Mostrador · Atiende: ' + (sesion.usuario()?.nombre ?? '')" />

        <label class="buscador">
          <app-icono nombre="buscar" [tam]="18" />
          <span class="sr-only">Buscar producto</span>
          <input type="search" [formControl]="busqueda" placeholder="Buscar producto" autocomplete="off" />
        </label>

        @if (menu.cargando()) {
          <app-cargando [cuantas]="4" [rejilla]="true" [alto]="80" />
          <app-cargando [cuantas]="6" [rejilla]="true" [alto]="220" />
        } @else if (!menu.datos()) {
          <app-error-consulta titulo="No pudimos cargar el menú de la sucursal" [mensaje]="menu.error() ?? ''" (reintentar)="menu.recargar()" />
        } @else {
          <div class="categorias" role="tablist" aria-label="Categorías">
            @for (t of tipos(); track t.id; let i = $index) {
              <button type="button" role="tab" class="categoria" [class]="'categoria fondo-' + (i % 4)"
                      [class.categoria--activa]="categoria() === t.id" [attr.aria-selected]="categoria() === t.id"
                      (click)="categoriaElegida.set(t.id)">
                <app-icono [nombre]="iconosCategoria[i % 4]" />
                {{ t.name }} <small>{{ cuentaPorTipo()[t.id] ?? 0 }} productos</small>
              </button>
            }
          </div>

          @if (!productos().length) {
            <app-vacio [titulo]="texto() ? 'Ningún producto coincide' : 'Esta categoría no tiene productos'"
                       [texto]="texto() ? 'Revisa cómo lo escribiste.' : 'Los productos se dan de alta en Productos y recetas.'" icono="taza" />
          } @else {
            <div class="productos">
              @for (b of productos(); track b.id; let i = $index) {
                <article class="producto" [class.producto--agotado]="b.availability !== 'AVAILABLE'">
                  @if (b.imageUrl) {
                    <img class="producto__foto" [src]="b.imageUrl" [alt]="b.name" loading="lazy" />
                  } @else {
                    <div class="producto__foto" [class]="'producto__foto fondo-' + (b.idDrinkType % 4)">SIN FOTO</div>
                  }
                  <p class="producto__nombre">{{ b.name }}</p>
                  <div class="producto__pie">
                    <span class="num">{{ b.basePrice | moneda }}</span>
                    @if (b.availability === 'AVAILABLE') {
                      <button type="button" class="boton-icono boton-icono--azul boton-icono--chico" (click)="abrirPersonalizar(b)"
                              [attr.aria-label]="'Agregar ' + b.name">
                        <app-icono nombre="mas" [tam]="20" />
                      </button>
                    } @else {
                      <span class="etiqueta etiqueta--coral etiqueta--chica">{{ disponibilidad[b.availability] }}</span>
                    }
                  </div>
                </article>
              }
            </div>
          }
        }
      </div>

      <!-- Orden actual -->
      <aside class="orden-actual" aria-labelledby="orden-actual">
        <div class="tarjeta__titulo">
          <h3 id="orden-actual">Orden actual</h3>
          <span class="etiqueta etiqueta--azul etiqueta--chica">{{ piezas() }} {{ piezas() === 1 ? 'producto' : 'productos' }}</span>
        </div>
        <div class="segmentado" role="radiogroup" aria-label="Para dónde">
          <button type="button" role="radio" [attr.aria-checked]="!paraLlevar()" [class.activo]="!paraLlevar()" (click)="paraLlevar.set(false)">Mostrador</button>
          <button type="button" role="radio" [attr.aria-checked]="paraLlevar()" [class.activo]="paraLlevar()" (click)="paraLlevar.set(true)">Para llevar</button>
        </div>

        <div class="orden-actual__lineas">
          @for (r of renglones(); track r.clave) {
            <div class="renglon">
              <div class="renglon__cabeza"><span>{{ r.bebida.name }}</span><span class="num">{{ r.precioUnitario * r.cantidad | moneda }}</span></div>
              @if (r.etiqueta) { <p class="apagado" style="font-size:13px">{{ r.etiqueta }}</p> }
              @if (r.personalizacion.note) { <span class="orden__nota" style="align-self:flex-start;font-size:13px">Nota: {{ r.personalizacion.note }}</span> }
              <div style="display:flex;justify-content:space-between;align-items:center">
                <div class="contador-cantidad" role="group" [attr.aria-label]="'Cantidad de ' + r.bebida.name">
                  <button type="button" (click)="cambiarCantidad(r, -1)" [attr.aria-label]="r.cantidad === 1 ? 'Quitar' : 'Menos'">
                    <app-icono [nombre]="r.cantidad === 1 ? 'tache' : 'menos'" [tam]="16" />
                  </button>
                  <span class="num">{{ r.cantidad }}</span>
                  <button type="button" (click)="cambiarCantidad(r, 1)" [disabled]="r.cantidad >= 20" aria-label="Más"><app-icono nombre="mas" [tam]="16" /></button>
                </div>
                <button type="button" class="enlace" (click)="editar(r)">Editar</button>
              </div>
            </div>
          } @empty {
            <p class="apagado" style="margin:auto;text-align:center">Toca <strong>+</strong> en un producto para empezar.</p>
          }
        </div>

        @if (cliente(); as c) {
          <div class="cliente-vinculo" style="background:var(--verde-claro)">
            <span class="avatar" style="background:var(--blanco)"><app-icono nombre="persona" [tam]="18" /></span>
            <div>
              <strong>{{ c.name }}</strong>
              <p class="apagado" style="font-size:13px">Monedero {{ c.walletBalance | moneda: true }}</p>
            </div>
            <button type="button" class="enlace" (click)="cliente.set(null)">Quitar</button>
          </div>
        } @else {
          <div class="cliente-vinculo">
            <span class="avatar" style="background:var(--blanco)"><app-icono nombre="persona" [tam]="18" /></span>
            <div>
              <strong>Sin cliente vinculado</strong>
              <p class="apagado" style="font-size:13px">Acumula y canjea monedero</p>
            </div>
            <button type="button" class="enlace" (click)="vinculando.set(true)">Vincular</button>
          </div>
        }

        <p class="dato"><span>Subtotal ({{ piezas() }} {{ piezas() === 1 ? 'producto' : 'productos' }})</span><strong class="num">{{ subtotal() | moneda: true }}</strong></p>
        <div class="total" style="border:0;padding:0"><span>Total estimado</span><span class="total__valor num">{{ subtotal() | moneda: true }}</span></div>
        <button type="button" class="boton boton--grande boton--bloque" [disabled]="!renglones().length" (click)="cobrando.set(true)">
          <app-icono nombre="palomita" /> Cobrar {{ subtotal() | moneda: true }}
        </button>
        @if (renglones().length) {
          <button type="button" class="enlace peligro-texto" style="align-self:center" (click)="cancelando.set(true)">Cancelar venta</button>
        }
      </aside>
    </div>

    @if (personalizando(); as p) {
      <app-personalizar [bebida]="p.bebida" [opciones]="opciones()" [inicial]="p.inicial"
                        (cerrar)="personalizando.set(null)" (listo)="alPersonalizar($event)" />
    }
    @if (vinculando()) {
      <app-vincular-cliente (cerrar)="vinculando.set(false)" (elegido)="cliente.set($event); vinculando.set(false)" />
    }
    @if (cobrando()) {
      <app-cobro-venta [items]="items()" [cliente]="cliente()" [notasIniciales]="paraLlevar() ? 'Para llevar' : ''"
                       (cerrar)="cobrando.set(false)" (registrada)="alRegistrar($event)" />
    }
    @if (cancelando()) {
      <app-confirmacion titulo="¿Cancelar esta venta?" mensaje="Se quitan todos los productos de la orden actual. No se cobra nada."
                        textoConfirmar="Cancelar venta" (cancelar)="cancelando.set(false)" (confirmar)="limpiar(); cancelando.set(false)" />
    }
    @if (registrada(); as v) {
      <app-ventana [centrada]="true" (cerrar)="nuevaVenta()">
        <div class="estado__icono" style="background:var(--verde-claro);color:var(--verde)"><app-icono nombre="palomita" [tam]="40" /></div>
        <h2>Venta registrada</h2>
        <p class="apagado">Orden <strong>#{{ v.order.id }}</strong> · {{ metodoPago[v.order.paymentMethod ?? 'CASH'] }} · pasa a preparación.</p>
        <p style="font-family:var(--titulo);font-weight:800;font-size:44px" class="num">{{ v.order.total | moneda: true }}</p>
        @if (v.change !== null && v.change > 0) {
          <div class="aviso aviso--exito" style="width:100%"><strong>Cambio a entregar</strong><span class="num" style="font-size:24px;font-weight:800">{{ v.change | moneda: true }}</span></div>
        }
        <div class="acciones">
          <a class="boton boton--borde" [routerLink]="['/ordenes', v.order.id]" (click)="limpiar()">Ver orden</a>
          <button type="button" class="boton" (click)="nuevaVenta()" autofocus>Nueva venta</button>
        </div>
      </app-ventana>
    }
  `,
  host: { '(window:beforeunload)': 'antesDeCerrar($event)' },
})
export class NuevaVenta implements ConCambiosPendientes {
  private readonly api = inject(OrdenesApi);
  private readonly sucursal = inject(Sucursal);
  protected readonly sesion = inject(Sesion);

  protected readonly disponibilidad = DISPONIBILIDAD;
  protected readonly metodoPago = METODO_PAGO;
  protected readonly iconosCategoria = ICONOS_CATEGORIA;

  protected readonly menu = consultar(
    () => this.sucursal.id(),
    (id) => this.api.menu(id),
  );

  protected readonly tipos = computed(() => (this.menu.datos()?.drinkTypes ?? []).filter((t) => t.isActive));
  protected readonly opciones = computed(() => (this.menu.datos()?.options ?? []).filter((o) => o.isActive));
  private readonly bebidas = computed(() => (this.menu.datos()?.beverages ?? []).filter((b) => b.isActive));

  protected readonly cuentaPorTipo = computed(() => {
    const cuenta: Record<number, number> = {};
    for (const b of this.bebidas()) cuenta[b.idDrinkType] = (cuenta[b.idDrinkType] ?? 0) + 1;
    return cuenta;
  });

  protected readonly categoriaElegida = signal<number | null>(null);
  /** La elegida o, si no hay, la primera. */
  protected readonly categoria = computed(() => this.categoriaElegida() ?? this.tipos()[0]?.id ?? null);

  protected readonly busqueda = new FormControl('', { nonNullable: true });
  protected readonly texto = signal('');

  /** Con búsqueda se busca en todo el menú; sin ella, en la categoría. */
  protected readonly productos = computed(() => {
    const t = this.texto().toLowerCase();
    if (t) return this.bebidas().filter((b) => b.name.toLowerCase().includes(t));
    return this.bebidas().filter((b) => b.idDrinkType === this.categoria());
  });

  /* ---------- la orden actual ---------- */
  protected readonly renglones = signal<Renglon[]>([]);
  protected readonly cliente = signal<ClientSummary | null>(null);
  protected readonly paraLlevar = signal(false);
  private siguienteClave = 1;

  protected readonly piezas = computed(() => this.renglones().reduce((s, r) => s + r.cantidad, 0));
  protected readonly subtotal = computed(() =>
    Math.round(this.renglones().reduce((s, r) => s + r.precioUnitario * r.cantidad, 0) * 100) / 100,
  );
  protected readonly items = computed(() => aItems(this.renglones()));

  /* ---------- ventanas ---------- */
  protected readonly personalizando = signal<{ bebida: MenuBeverage; inicial: Personalizada | null; clave: number | null } | null>(null);
  protected readonly vinculando = signal(false);
  protected readonly cobrando = signal(false);
  protected readonly cancelando = signal(false);
  protected readonly registrada = signal<SaleCreated | null>(null);

  constructor() {
    this.busqueda.valueChanges
      .pipe(debounceTime(150), map((t) => t.trim()), takeUntilDestroyed())
      .subscribe((t) => this.texto.set(t));
  }

  puedeSalir(): boolean {
    return this.renglones().length === 0 || this.registrada() !== null;
  }

  protected antesDeCerrar(evento: BeforeUnloadEvent): void {
    if (!this.puedeSalir()) evento.preventDefault();
  }

  protected abrirPersonalizar(bebida: MenuBeverage): void {
    this.personalizando.set({ bebida, inicial: null, clave: null });
  }

  protected editar(r: Renglon): void {
    this.personalizando.set({
      bebida: r.bebida,
      inicial: { personalizacion: r.personalizacion, cantidad: r.cantidad },
      clave: r.clave,
    });
  }

  protected alPersonalizar(p: Personalizada): void {
    const abierta = this.personalizando();
    if (!abierta) return;
    const { etiqueta, precio } = describir(abierta.bebida, p.personalizacion, this.opciones());
    const renglon: Renglon = {
      clave: abierta.clave ?? this.siguienteClave++,
      bebida: abierta.bebida,
      cantidad: p.cantidad,
      personalizacion: p.personalizacion,
      etiqueta,
      precioUnitario: precio,
    };
    this.renglones.update((l) =>
      abierta.clave === null ? [...l, renglon] : l.map((x) => (x.clave === abierta.clave ? renglon : x)),
    );
    this.personalizando.set(null);
  }

  protected cambiarCantidad(r: Renglon, delta: number): void {
    const n = r.cantidad + delta;
    this.renglones.update((l) =>
      n <= 0 ? l.filter((x) => x.clave !== r.clave) : l.map((x) => (x.clave === r.clave ? { ...x, cantidad: Math.min(20, n) } : x)),
    );
  }

  protected alRegistrar(venta: SaleCreated): void {
    this.cobrando.set(false);
    this.registrada.set(venta);
    // Lo vendido descuenta inventario: el menú puede cambiar de disponibilidad.
    this.menu.recargar();
  }

  protected limpiar(): void {
    this.renglones.set([]);
    this.cliente.set(null);
    this.paraLlevar.set(false);
  }

  protected nuevaVenta(): void {
    this.limpiar();
    this.registrada.set(null);
  }
}
