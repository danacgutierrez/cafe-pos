// ---------------------------------------------------------------------------
// <app-restablecer> — la página a la que lleva el enlace del correo:
// /restablecer?token=… → POST /auth/password/reset.
// ---------------------------------------------------------------------------

import { Component, inject, input, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { mensajeDeApi } from '../../servicios/errores';
import { TableroApi } from '../../servicios/tablero-api';
import { iguales } from '../../utilidades/validadores';
import { MarcoAcceso } from './marco-acceso';

@Component({
  selector: 'app-restablecer',
  imports: [ReactiveFormsModule, RouterLink, MarcoAcceso],
  template: `
    <app-marco-acceso>
      @if (listo()) {
        <h1>Contraseña actualizada</h1>
        <p class="apagado">{{ listo() }}</p>
        <a routerLink="/login" class="boton boton--bloque">Iniciar sesión</a>
      } @else if (!token()) {
        <h1>Enlace incompleto</h1>
        <p class="apagado">Abre el enlace tal como llegó en el correo, o pide uno nuevo.</p>
        <a routerLink="/recuperar" class="boton boton--bloque">Pedir otro enlace</a>
      } @else {
        <h1>Nueva contraseña</h1>
        @if (error(); as e) { <div class="aviso aviso--error" role="alert">{{ e }}</div> }
        <form [formGroup]="form" (ngSubmit)="guardar()" novalidate style="display:grid;gap:14px">
          <div class="campo">
            <label for="nueva">Contraseña nueva</label>
            <input id="nueva" type="password" formControlName="password" autocomplete="new-password"
                   [class.invalido]="form.controls.password.touched && form.controls.password.invalid" />
            @if (form.controls.password.touched && form.controls.password.invalid) {
              <span class="error">Entre 8 y 72 caracteres.</span>
            }
          </div>
          <div class="campo">
            <label for="repetir">Repítela</label>
            <input id="repetir" type="password" formControlName="repetir" autocomplete="new-password"
                   [class.invalido]="form.controls.repetir.touched && form.hasError('distintas')" />
            @if (form.controls.repetir.touched && form.hasError('distintas')) {
              <span class="error">Las contraseñas no coinciden.</span>
            }
          </div>
          <button type="submit" class="boton boton--bloque" [disabled]="enviando()">
            {{ enviando() ? 'Guardando…' : 'Guardar contraseña' }}
          </button>
        </form>
      }
    </app-marco-acceso>
  `,
})
export class Restablecer {
  private readonly api = inject(TableroApi);

  /** Llega del query param ?token= (withComponentInputBinding). */
  readonly token = input<string>();

  protected readonly enviando = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly listo = signal<string | null>(null);

  protected readonly form = inject(FormBuilder).nonNullable.group(
    {
      password: ['', [Validators.required, Validators.minLength(8), Validators.maxLength(72)]],
      repetir: ['', Validators.required],
    },
    { validators: iguales('password', 'repetir') },
  );

  protected guardar(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.enviando.set(true);
    this.error.set(null);
    this.api.restablecer(this.token()!, this.form.getRawValue().password).subscribe({
      next: (r) => this.listo.set(r.mensaje),
      error: (e) => {
        this.error.set(mensajeDeApi(e));
        this.enviando.set(false);
      },
    });
  }
}
