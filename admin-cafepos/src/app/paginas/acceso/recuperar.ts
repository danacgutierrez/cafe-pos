// ---------------------------------------------------------------------------
// <app-recuperar> — Figma 1 · Recuperar acceso y Enlace enviado.
// POST /auth/password/forgot responde igual exista o no el correo, para no
// revelar qué cuentas hay.
// ---------------------------------------------------------------------------

import { Component, inject, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Icono } from '../../componentes/icono';
import { mensajeDeApi } from '../../servicios/errores';
import { TableroApi } from '../../servicios/tablero-api';
import { MarcoAcceso } from './marco-acceso';

@Component({
  selector: 'app-recuperar',
  imports: [ReactiveFormsModule, RouterLink, Icono, MarcoAcceso],
  template: `
    <app-marco-acceso>
      <a routerLink="/login" class="volver"><app-icono nombre="chevron-izq" [tam]="18" /> Iniciar sesión</a>
      @if (enviadoA(); as correo) {
        <div class="estado__icono" style="background:var(--verde-claro);color:var(--verde)"><app-icono nombre="palomita" [tam]="40" /></div>
        <h1>Revisa tu correo</h1>
        <p>{{ mensaje() }}</p>
        <p class="apagado">Lo mandamos a <strong>{{ correo }}</strong>. El enlace vence en 1 hora. Si no llega, revisa la carpeta de spam.</p>
        <div class="acciones">
          <a routerLink="/login" class="boton crece">Volver a iniciar sesión</a>
          <button type="button" class="boton boton--borde" (click)="enviadoA.set(null)">Usar otro correo</button>
        </div>
      } @else {
        <h1>Recuperar acceso</h1>
        <p class="apagado">Escribe el correo de tu cuenta y te mandaremos un enlace para crear una contraseña nueva.</p>
        @if (error(); as e) { <div class="aviso aviso--error" role="alert">{{ e }}</div> }
        <form (ngSubmit)="enviar()" novalidate style="display:grid;gap:14px">
          <div class="campo">
            <label for="correo-recuperar">Correo electrónico</label>
            <div class="control" [class.control--error]="intento() && correo.invalid">
              <app-icono nombre="persona" [tam]="18" />
              <input id="correo-recuperar" type="email" [formControl]="correo" autocomplete="username" />
            </div>
            @if (intento() && correo.invalid) { <span class="error">Escribe un correo válido.</span> }
          </div>
          <button class="boton boton--bloque" type="submit" [disabled]="enviando()">
            {{ enviando() ? 'Enviando…' : 'Enviar enlace' }}
          </button>
        </form>
      }
    </app-marco-acceso>
  `,
})
export class Recuperar {
  private readonly api = inject(TableroApi);

  protected readonly correo = new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.email] });
  protected readonly intento = signal(false);
  protected readonly enviando = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly enviadoA = signal<string | null>(null);
  protected readonly mensaje = signal('');

  protected enviar(): void {
    this.intento.set(true);
    if (this.correo.invalid) return;
    this.enviando.set(true);
    this.error.set(null);
    const correo = this.correo.value.trim();
    this.api.olvideMiPassword(correo).subscribe({
      next: (r) => {
        this.mensaje.set(r.mensaje);
        this.enviadoA.set(correo);
        this.enviando.set(false);
      },
      error: (e) => {
        this.error.set(mensajeDeApi(e));
        this.enviando.set(false);
      },
    });
  }
}
