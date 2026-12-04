import { Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Icono } from '../../componentes/icono';

/**
 * Pantalla de "no encontrado": para rutas que no existen y para un
 * identificador que no existe (orden o producto con 404). Nunca una pantalla rota.
 */
@Component({
  selector: 'app-no-encontrado',
  imports: [RouterLink, Icono],
  template: `
    <div class="estado" style="background:transparent;min-height:70vh">
      <div class="estado__icono"><app-icono nombre="buscar" [tam]="40" /></div>
      <h1>{{ t() }}</h1>
      <p class="estado__texto">{{ x() }}</p>
      <a [routerLink]="a()" class="boton">{{ at() }}</a>
    </div>
  `,
})
export class NoEncontrado {
  // Opcionales con valor por omisión calculado: como pantalla de ruta, el
  // router puede poner estos inputs en undefined.
  readonly titulo = input<string>();
  readonly texto = input<string>();
  readonly volverA = input<string>();
  readonly volverTexto = input<string>();

  protected readonly t = computed(() => this.titulo() ?? 'No encontramos esta página');
  protected readonly x = computed(
    () => this.texto() ?? 'Puede que el enlace esté mal escrito o que lo que buscas ya no exista.',
  );
  protected readonly a = computed(() => this.volverA() ?? '/dashboard');
  protected readonly at = computed(() => this.volverTexto() ?? 'Ir al dashboard');
}
