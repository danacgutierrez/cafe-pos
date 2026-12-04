// ---------------------------------------------------------------------------
// <app-personal> — Figma 6 · Personal (listado) y Desactivar staff.
// Solo admin. GET /staff · PATCH /staff/:id/active.
// Desactivar tu propia cuenta: 409 del servicio, se muestra el motivo.
// ---------------------------------------------------------------------------

import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { debounceTime, distinctUntilChanged, map } from 'rxjs';
import { Confirmacion } from '../../componentes/confirmacion';
import { Encabezado } from '../../componentes/encabezado';
import { ESTADOS } from '../../componentes/estados';
import { Icono } from '../../componentes/icono';
import type { StaffMember } from '../../modelos/panel';
import { mensajeDeApi } from '../../servicios/errores';
import { PersonalApi } from '../../servicios/personal-api';
import { Sucursal } from '../../servicios/sucursal';
import { Sesion } from '../../sesion/sesion';
import { consultar } from '../../utilidades/consulta';
import { HacePipe, InicialesPipe } from '../../utilidades/formato';
import { FormularioStaff } from './formulario-staff';

type Filtro = 'todos' | 'admin' | 'staff' | 'inactivos';

@Component({
  selector: 'app-personal',
  imports: [Encabezado, Icono, ReactiveFormsModule, ESTADOS, HacePipe, InicialesPipe, FormularioStaff, Confirmacion],
  template: `
    <app-encabezado titulo="Personal" [subtitulo]="subtitulo()">
      <button type="button" class="boton" (click)="editando.set({ persona: null })"><app-icono nombre="mas" /> Invitar staff</button>
    </app-encabezado>

    @if (aviso(); as a) {
      <div class="aviso" [class.aviso--error]="a.error" [class.aviso--exito]="!a.error" role="status">{{ a.texto }}</div>
    }

    <div class="barra-filtros">
      <div class="chips" role="group" aria-label="Filtrar">
        @for (o of filtros; track o.valor) {
          <button type="button" class="chip" [class.chip--activo]="filtro() === o.valor" (click)="filtro.set(o.valor)">
            {{ o.texto }} <span class="chip__cuenta">{{ cuenta()[o.valor] }}</span>
          </button>
        }
      </div>
      <label class="buscador">
        <app-icono nombre="buscar" [tam]="18" />
        <span class="sr-only">Buscar persona</span>
        <input type="search" [formControl]="busqueda" placeholder="Buscar persona" autocomplete="off" />
      </label>
    </div>

    @if (equipo.cargando()) {
      <app-cargando [cuantas]="8" [rejilla]="true" [alto]="230" />
    } @else if (!equipo.datos()) {
      <app-error-consulta titulo="No pudimos cargar el equipo de la sucursal" [mensaje]="equipo.error() ?? ''" (reintentar)="equipo.recargar()" />
    } @else {
      @if (equipo.error(); as e) { <app-aviso-desactualizado [mensaje]="e" (reintentar)="equipo.recargar()" /> }
      @if (!visibles().length) {
        <app-vacio [titulo]="texto() ? 'Nadie coincide con la búsqueda' : 'Nadie en este grupo'"
                   [texto]="texto() ? 'Revisa cómo lo escribiste.' : 'Invita a alguien con «Invitar staff».'" icono="personas" />
      } @else {
        <div class="rejilla-tarjetas">
          @for (p of visibles(); track p.id) {
            <article class="persona" [class.persona--inactiva]="!p.isActive">
              <span class="avatar avatar--grande">{{ p.name | iniciales }}</span>
              <p class="persona__nombre">{{ p.name }}{{ p.id === miId() ? ' (tú)' : '' }}</p>
              <span class="etiqueta etiqueta--chica" [class.etiqueta--arena]="p.role === 'admin'" [class.etiqueta--azul]="p.role === 'staff'">
                {{ p.role === 'admin' ? 'Administrador' : 'Staff' }}
              </span>
              @if (!p.isActive) {
                <span class="etiqueta etiqueta--gris etiqueta--punto etiqueta--chica">Sin acceso</span>
              } @else if (p.mustChangePassword) {
                <span class="etiqueta etiqueta--arena etiqueta--punto etiqueta--chica">Pendiente de primer acceso</span>
              } @else {
                <span class="etiqueta etiqueta--verde etiqueta--punto etiqueta--chica">Activo</span>
              }
              <p class="apagado" style="font-size:14px">{{ p.email }} · {{ p.phone }}</p>
              <p class="apagado" style="font-size:14px">Último acceso: {{ p.lastLoginAt ? (p.lastLoginAt | hace) : 'nunca' }}</p>
              <div class="acciones" style="width:100%">
                <button type="button" class="boton boton--borde boton--chico crece" (click)="editando.set({ persona: p })">Editar</button>
                @if (p.role === 'staff') {
                  <button type="button" class="boton boton--chico" [class.boton--peligro-borde]="p.isActive" [class.boton--borde]="!p.isActive"
                          [disabled]="cambiando() === p.id" (click)="alternar(p)">
                    {{ p.isActive ? 'Desactivar' : 'Reactivar' }}
                  </button>
                }
              </div>
            </article>
          }
        </div>
      }
    }

    @if (editando(); as e) {
      <app-formulario-staff [persona]="e.persona" (cerrar)="editando.set(null)" (guardado)="alGuardar($event, !e.persona)" />
    }
    @if (desactivando(); as p) {
      <app-confirmacion [titulo]="'¿Desactivar a ' + p.name + '?'"
                        mensaje="Pierde el acceso al panel de inmediato y su sesión abierta se cierra. Su historial se conserva y puedes reactivarla cuando quieras."
                        textoConfirmar="Desactivar acceso" [ocupado]="cambiando() === p.id" [error]="errorDesactivar()"
                        (cancelar)="desactivando.set(null)" (confirmar)="confirmarDesactivar(p)" />
    }
  `,
})
export class Personal {
  private readonly api = inject(PersonalApi);
  private readonly sucursal = inject(Sucursal);
  private readonly sesion = inject(Sesion);

  protected readonly filtros: { valor: Filtro; texto: string }[] = [
    { valor: 'todos', texto: 'Todos' },
    { valor: 'admin', texto: 'Administradores' },
    { valor: 'staff', texto: 'Staff' },
    { valor: 'inactivos', texto: 'Inactivos' },
  ];
  protected readonly filtro = signal<Filtro>('todos');
  protected readonly busqueda = new FormControl('', { nonNullable: true });
  protected readonly texto = signal('');
  protected readonly miId = computed(() => this.sesion.usuario()?.sub ?? null);

  protected readonly equipo = consultar(
    () => ({ idLocation: this.sucursal.parametro(), q: this.texto() || undefined }),
    (f) => this.api.listar(f),
  );

  private readonly todos = computed(() => this.equipo.datos() ?? []);
  protected readonly cuenta = computed(() => {
    const t = this.todos();
    return {
      todos: t.length,
      admin: t.filter((p) => p.role === 'admin' && p.isActive).length,
      staff: t.filter((p) => p.role === 'staff' && p.isActive).length,
      inactivos: t.filter((p) => !p.isActive).length,
    } satisfies Record<Filtro, number>;
  });
  protected readonly visibles = computed(() => {
    const f = this.filtro();
    return this.todos()
      .filter((p) =>
        f === 'todos' ? true : f === 'inactivos' ? !p.isActive : p.role === f && p.isActive,
      )
      .sort((a, b) => Number(b.isActive) - Number(a.isActive) || a.name.localeCompare(b.name));
  });
  protected readonly subtitulo = computed(() => {
    const t = this.todos();
    return `${t.length} personas · ${t.filter((p) => p.isActive).length} con acceso · ${this.sucursal.nombre()}`;
  });

  protected readonly editando = signal<{ persona: StaffMember | null } | null>(null);
  protected readonly desactivando = signal<StaffMember | null>(null);
  protected readonly errorDesactivar = signal<string | null>(null);
  protected readonly cambiando = signal<number | null>(null);
  protected readonly aviso = signal<{ texto: string; error: boolean } | null>(null);
  private temporizador?: ReturnType<typeof setTimeout>;

  constructor() {
    this.busqueda.valueChanges
      .pipe(debounceTime(300), map((t) => t.trim()), distinctUntilChanged(), takeUntilDestroyed())
      .subscribe((t) => this.texto.set(t));
  }

  protected alGuardar(p: StaffMember, nuevo: boolean): void {
    this.editando.set(null);
    this.avisar(nuevo ? `${p.name} ya puede entrar con su contraseña temporal.` : `Datos de ${p.name} actualizados.`);
    this.equipo.recargar();
  }

  protected alternar(p: StaffMember): void {
    if (p.isActive) {
      this.errorDesactivar.set(null);
      this.desactivando.set(p);
      return;
    }
    this.cambiando.set(p.id);
    this.api.activar(p.id, true).subscribe({
      next: (r) => {
        this.cambiando.set(null);
        this.avisar(`${r.name} tiene acceso otra vez.`);
        this.equipo.recargar();
      },
      error: (e) => {
        this.cambiando.set(null);
        this.avisar(mensajeDeApi(e), true);
      },
    });
  }

  protected confirmarDesactivar(p: StaffMember): void {
    this.cambiando.set(p.id);
    this.errorDesactivar.set(null);
    this.api.activar(p.id, false).subscribe({
      next: (r) => {
        this.cambiando.set(null);
        this.desactivando.set(null);
        this.avisar(`${r.name} ya no tiene acceso al panel.`);
        this.equipo.recargar();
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
