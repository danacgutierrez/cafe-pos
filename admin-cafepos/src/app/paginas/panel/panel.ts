// ---------------------------------------------------------------------------
// <app-panel> — el marco de todas las pantallas: menú lateral + <router-outlet>.
//
// - Las opciones de Administración NO se le muestran al staff. (Ocultarlas
//   no las protege: lo que protege es el @Roles del servicio.)
// - Atajos de teclado Alt+1…Alt+9 para saltar entre módulos: el panel se usa
//   muchas horas al día.
// - Salir NAVEGA al login: el guardia solo se revisa al entrar a una ruta; si
//   solo se borra la sesión, la pantalla protegida se queda a la vista.
// ---------------------------------------------------------------------------

import { Component, computed, inject } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Icono } from '../../componentes/icono';
import { Sucursal } from '../../servicios/sucursal';
import { Sesion } from '../../sesion/sesion';
import { InicialesPipe } from '../../utilidades/formato';

interface Opcion {
  ruta: string;
  texto: string;
  icono: string;
}

const OPERACION: Opcion[] = [
  { ruta: '/dashboard', texto: 'Dashboard', icono: 'tablero' },
  { ruta: '/ordenes', texto: 'Órdenes', icono: 'recibo' },
  { ruta: '/nueva-venta', texto: 'Nueva venta', icono: 'mas-circulo' },
  { ruta: '/inventario', texto: 'Inventario', icono: 'caja' },
];

const ADMINISTRACION: Opcion[] = [
  { ruta: '/insumos', texto: 'Insumos', icono: 'matraz' },
  { ruta: '/productos', texto: 'Productos y recetas', icono: 'taza' },
  { ruta: '/personal', texto: 'Personal', icono: 'personas' },
  { ruta: '/historial', texto: 'Historial', icono: 'reloj' },
  { ruta: '/reportes', texto: 'Reportes', icono: 'grafica' },
];

@Component({
  selector: 'app-panel',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, Icono, InicialesPipe],
  template: `
    <div class="marco">
      <nav class="lateral" aria-label="Menú principal">
        <a class="marca" routerLink="/dashboard">mima.</a>

        <p class="lateral__grupo">OPERACIÓN</p>
        @for (o of operacion; track o.ruta; let i = $index) {
          <a class="nav" [routerLink]="o.ruta" routerLinkActive="nav--activo" [attr.title]="o.texto + ' (Alt+' + (i + 1) + ')'">
            <app-icono [nombre]="o.icono" /> <span>{{ o.texto }}</span>
            <small class="nav__atajo" aria-hidden="true">Alt {{ i + 1 }}</small>
          </a>
        }

        @if (sesion.esAdmin()) {
          <p class="lateral__grupo">ADMINISTRACIÓN</p>
          @for (o of administracion; track o.ruta; let i = $index) {
            <a class="nav" [routerLink]="o.ruta" routerLinkActive="nav--activo"
               [attr.title]="o.texto + ' (Alt+' + (i + 5) + ')'">
              <app-icono [nombre]="o.icono" /> <span>{{ o.texto }}</span>
              <small class="nav__atajo" aria-hidden="true">Alt {{ i + 5 }}</small>
            </a>
          }
        }

        <div class="lateral__espacio"></div>

        <div class="usuario">
          <span class="avatar">{{ sesion.usuario()?.nombre | iniciales }}</span>
          <div>
            <p class="usuario__nombre">{{ sesion.usuario()?.nombre }}</p>
            <p class="usuario__rol">{{ rol() }}</p>
          </div>
          <button type="button" class="usuario__salir" (click)="salir()" title="Cerrar sesión" aria-label="Cerrar sesión">
            <app-icono nombre="salir" [tam]="20" />
          </button>
        </div>
      </nav>

      <main class="principal" id="contenido">
        <router-outlet />
      </main>
    </div>
  `,
  host: { '(document:keydown)': 'atajo($event)' },
})
export class Panel {
  protected readonly sesion = inject(Sesion);
  private readonly sucursal = inject(Sucursal);
  private readonly router = inject(Router);

  protected readonly operacion = OPERACION;
  protected readonly administracion = ADMINISTRACION;

  protected readonly rol = computed(() =>
    this.sesion.esAdmin() ? 'Administrador' : `Staff · ${this.sesion.usuario()?.location?.name ?? ''}`,
  );

  private readonly atajos = computed(() =>
    this.sesion.esAdmin() ? [...OPERACION, ...ADMINISTRACION] : OPERACION,
  );

  protected atajo(evento: KeyboardEvent): void {
    if (!evento.altKey || evento.ctrlKey || evento.metaKey) return;
    // code y no key: en Mac, Alt+1 escribe "¡".
    const n = Number(evento.code.replace('Digit', ''));
    if (!Number.isInteger(n) || n < 1) return;
    const destino = this.atajos()[n - 1];
    if (!destino) return;
    evento.preventDefault();
    this.router.navigateByUrl(destino.ruta);
  }

  /**
   * Primero se navega y la sesión se borra cuando la navegación de verdad
   * ocurre (en el guardia del login). Así, si la pantalla tenía cambios sin
   * guardar y el usuario decide quedarse, no se queda viendo datos sin sesión.
   */
  protected salir(): void {
    this.sesion.pedirSalida();
    this.router.navigate(['/login']).then((salio) => {
      if (salio) this.sucursal.olvidar();
      else this.sesion.cancelarSalida();
    });
  }
}
