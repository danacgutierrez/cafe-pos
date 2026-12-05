// ---------------------------------------------------------------------------
// <app-login> — Figma 1 · Login. Entra con correo y contraseña.
// Si el servicio corta la sesión (401) se llega aquí con ?motivo=vencio.
// ---------------------------------------------------------------------------

import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Icono } from '../../componentes/icono';
import { mensajeDeApi } from '../../servicios/errores';
import { Sesion } from '../../sesion/sesion';
import { MarcoAcceso } from './marco-acceso';

@Component({
  selector: 'app-login',
  imports: [ReactiveFormsModule, RouterLink, Icono, MarcoAcceso],
  template: `
    <app-marco-acceso>
      <h1>Inicia sesión</h1>
      <p class="apagado">Entra con tu correo de trabajo.</p>

      @if (motivo === 'vencio') {
        <div class="aviso aviso--atencion" role="status">Tu sesión venció o ya no es válida. Vuelve a entrar.</div>
      }
      @if (motivo === 'sin-sesion') {
        <div class="aviso aviso--atencion" role="alert">
          <strong>Acceso restringido.</strong> Debes iniciar sesión para acceder al panel administrativo.
        </div>
      }
      @if (problema(); as p) {
        <div class="aviso aviso--error" role="alert">{{ p }}</div>
      }

      <form [formGroup]="form" (ngSubmit)="enviar()" novalidate style="display:grid;gap:14px">
        <div class="campo">
          <label for="correo" class="sr-only">Correo electrónico</label>
          <div class="control" [class.control--error]="f.correo.touched && f.correo.invalid">
            <app-icono nombre="persona" [tam]="18" />
            <input id="correo" type="email" formControlName="correo" autocomplete="username" placeholder="Correo electrónico" />
          </div>
          @if (f.correo.touched && f.correo.hasError('required')) { <span class="error">Escribe tu correo.</span> }
          @if (f.correo.touched && f.correo.hasError('email')) { <span class="error">Escribe un correo válido, por ejemplo nombre&#64;mima.mx</span> }
        </div>
        <div class="campo">
          <label for="password" class="sr-only">Contraseña</label>
          <div class="control" [class.control--error]="f.password.touched && f.password.invalid">
            <app-icono nombre="candado" [tam]="18" />
            <input id="password" [type]="ver() ? 'text' : 'password'" formControlName="password"
                   autocomplete="current-password" placeholder="Contraseña" />
            <button type="button" class="enlace" (click)="ver.set(!ver())" [attr.aria-label]="ver() ? 'Ocultar contraseña' : 'Mostrar contraseña'">
              {{ ver() ? 'Ocultar' : 'Ver' }}
            </button>
          </div>
          @if (f.password.touched && f.password.hasError('required')) { <span class="error">Escribe tu contraseña.</span> }
        </div>
        <a routerLink="/recuperar" class="enlace" style="justify-self:end;font-size:15px">¿Olvidaste tu contraseña?</a>
        <button class="boton boton--bloque" type="submit" [disabled]="enviando()">
          {{ enviando() ? 'Entrando…' : 'Entrar' }}
        </button>
      </form>
      <p class="ayuda">Solo personal autorizado. Si no tienes acceso, pide una invitación a un administrador.</p>
      <p class="ayuda">Cuentas de prueba: <code>admin&#64;itson.mx</code> o <code>barista&#64;itson.mx</code> / <code>cafeteria2026</code></p>
    </app-marco-acceso>
  `,
})
export class Login {
  private readonly sesion = inject(Sesion);
  private readonly router = inject(Router);

  protected readonly motivo = inject(ActivatedRoute).snapshot.queryParamMap.get('motivo');
  protected readonly enviando = signal(false);
  protected readonly problema = signal<string | null>(null);
  protected readonly ver = signal(false);

  protected readonly form = inject(FormBuilder).nonNullable.group({
    correo: ['', [Validators.required, Validators.email]],
    password: ['', Validators.required],
  });

  protected get f() {
    return this.form.controls;
  }

  protected async enviar(): Promise<void> {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.enviando.set(true);
    this.problema.set(null);
    try {
      const { correo, password } = this.form.getRawValue();
      await this.sesion.entrar(correo.trim(), password);
      this.router.navigate([this.sesion.debeCambiarPassword() ? '/cambiar-password' : '/dashboard']);
    } catch (error) {
      this.problema.set(error instanceof HttpErrorResponse ? mensajeDeApi(error) : (error as Error).message);
    } finally {
      this.enviando.set(false);
    }
  }
}
