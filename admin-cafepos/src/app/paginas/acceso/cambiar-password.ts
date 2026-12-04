// ---------------------------------------------------------------------------
// <app-cambiar-password> — obligatorio tras un alta con contraseña temporal
// (mustChangePassword). PATCH /auth/password.
// ---------------------------------------------------------------------------

import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { mensajeDeApi } from '../../servicios/errores';
import { TableroApi } from '../../servicios/tablero-api';
import { Sesion } from '../../sesion/sesion';
import { iguales } from '../../utilidades/validadores';
import { MarcoAcceso } from './marco-acceso';

@Component({
  selector: 'app-cambiar-password',
  imports: [ReactiveFormsModule, MarcoAcceso],
  template: `
    <app-marco-acceso>
      <h1>Crea tu contraseña</h1>
      <p class="apagado">Hola, {{ sesion.usuario()?.nombre }}. Entraste con una contraseña temporal: cámbiala para continuar.</p>
      @if (error(); as e) { <div class="aviso aviso--error" role="alert">{{ e }}</div> }
      <form [formGroup]="form" (ngSubmit)="guardar()" novalidate style="display:grid;gap:14px">
        <div class="campo">
          <label for="actual">Contraseña temporal</label>
          <input id="actual" type="password" formControlName="actual" autocomplete="current-password"
                 [class.invalido]="form.controls.actual.touched && form.controls.actual.invalid" />
          @if (form.controls.actual.touched && form.controls.actual.invalid) { <span class="error">Escribe la contraseña con la que entraste.</span> }
        </div>
        <div class="campo">
          <label for="nueva">Contraseña nueva</label>
          <input id="nueva" type="password" formControlName="nueva" autocomplete="new-password"
                 [class.invalido]="form.controls.nueva.touched && form.controls.nueva.invalid" />
          @if (form.controls.nueva.touched && form.controls.nueva.invalid) { <span class="error">Entre 8 y 72 caracteres.</span> }
        </div>
        <div class="campo">
          <label for="repetir">Repítela</label>
          <input id="repetir" type="password" formControlName="repetir" autocomplete="new-password"
                 [class.invalido]="form.controls.repetir.touched && form.hasError('distintas')" />
          @if (form.controls.repetir.touched && form.hasError('distintas')) { <span class="error">Las contraseñas no coinciden.</span> }
        </div>
        <div class="acciones">
          <button type="button" class="boton boton--borde" (click)="salir()">Salir</button>
          <button type="submit" class="boton crece" [disabled]="enviando()">{{ enviando() ? 'Guardando…' : 'Guardar y continuar' }}</button>
        </div>
      </form>
    </app-marco-acceso>
  `,
})
export class CambiarPassword {
  protected readonly sesion = inject(Sesion);
  private readonly api = inject(TableroApi);
  private readonly router = inject(Router);

  protected readonly enviando = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly form = inject(FormBuilder).nonNullable.group(
    {
      actual: ['', Validators.required],
      nueva: ['', [Validators.required, Validators.minLength(8), Validators.maxLength(72)]],
      repetir: ['', Validators.required],
    },
    { validators: iguales('nueva', 'repetir') },
  );

  protected guardar(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const { actual, nueva } = this.form.getRawValue();
    this.enviando.set(true);
    this.error.set(null);
    this.api.cambiarPassword(actual, nueva).subscribe({
      next: () => {
        this.sesion.marcarPasswordCambiada();
        this.router.navigate(['/dashboard']);
      },
      error: (e) => {
        this.error.set(mensajeDeApi(e));
        this.enviando.set(false);
      },
    });
  }

  protected salir(): void {
    this.sesion.pedirSalida();
    this.router.navigate(['/login']);
  }
}
