// ---------------------------------------------------------------------------
// <app-formulario-staff> — Figma 6 · Alta de staff y Editar staff (ventanas)
// y 10 · Alta con error de validación.
//   POST  /staff       { name, email, phone, temporaryPassword, isActive }
//   PATCH /staff/:id   { name, email, phone }
// Rol y sucursal no se mandan: son "staff" y la sucursal del admin.
// Correo repetido: 409 → se muestra junto al campo de correo.
// ---------------------------------------------------------------------------

import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, input, output, signal, type OnInit } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Icono } from '../../componentes/icono';
import { Ventana } from '../../componentes/ventana';
import type { StaffMember } from '../../modelos/panel';
import { mensajeDeApi, mensajesDelCuerpo } from '../../servicios/errores';
import { PersonalApi } from '../../servicios/personal-api';
import { Sesion } from '../../sesion/sesion';
import { noVacio } from '../../utilidades/validadores';

@Component({
  selector: 'app-formulario-staff',
  imports: [Ventana, Icono, ReactiveFormsModule],
  template: `
    <app-ventana [titulo]="persona() ? 'Editar staff' : 'Invitar staff'"
                 [subtitulo]="persona() ? 'Cambia sus datos de contacto. El acceso se activa o desactiva desde su tarjeta.' : 'Entra con la contraseña temporal y la cambia en su primer acceso.'"
                 [bloqueada]="guardando()" [sinCambios]="sinCambios" (cerrar)="cerrar.emit()">
      @if (errorGeneral(); as e) {
        <div class="aviso aviso--error" role="alert"><strong>No se pudo guardar</strong>{{ e }}</div>
      }
      <form [formGroup]="form" (ngSubmit)="guardar()" novalidate style="display:grid;gap:14px">
        <div class="campo">
          <label for="s-nombre">Nombre completo</label>
          <div class="control" [class.control--error]="f.name.touched && f.name.invalid">
            <app-icono nombre="persona" [tam]="18" />
            <input id="s-nombre" formControlName="name" maxlength="120" autocomplete="off" />
          </div>
          @if (f.name.touched && f.name.invalid) { <span class="error">Escribe su nombre.</span> }
        </div>

        <div class="campo">
          <label for="s-correo">Correo</label>
          <div class="control" [class.control--error]="(f.email.touched && f.email.invalid) || errorCorreo()">
            <app-icono nombre="tarjeta" [tam]="18" />
            <input id="s-correo" type="email" formControlName="email" autocomplete="off" (input)="errorCorreo.set(null)" />
          </div>
          @if (f.email.touched && f.email.hasError('required')) { <span class="error">Escribe su correo.</span> }
          @if (f.email.touched && f.email.hasError('email')) { <span class="error">Escribe un correo válido, por ejemplo nombre&#64;mima.mx</span> }
          @if (errorCorreo(); as e) { <span class="error">{{ e }}</span> }
        </div>

        <div class="campo">
          <label for="s-tel">Teléfono</label>
          <input id="s-tel" type="tel" formControlName="phone" maxlength="20" inputmode="tel"
                 [class.invalido]="f.phone.touched && f.phone.invalid" />
          @if (f.phone.touched && f.phone.invalid) { <span class="error">Entre 7 y 20 dígitos.</span> }
        </div>

        @if (!persona()) {
          <div class="campo">
            <label for="s-pass">Contraseña temporal</label>
            <div class="control" [class.control--error]="f.temporaryPassword.touched && f.temporaryPassword.invalid">
              <app-icono nombre="candado" [tam]="18" />
              <input id="s-pass" formControlName="temporaryPassword" maxlength="72" autocomplete="new-password" />
              <button type="button" class="enlace" (click)="generar()">Generar</button>
            </div>
            @if (f.temporaryPassword.touched && f.temporaryPassword.invalid) { <span class="error">Entre 8 y 72 caracteres.</span> }
            <span class="ayuda">Compártela en persona. Se le pedirá cambiarla al entrar.</span>
          </div>
          <label class="dato" style="align-items:center;color:var(--tinta);font-weight:700">
            <span>Activar el acceso desde ahora</span>
            <span class="interruptor"><input type="checkbox" formControlName="isActive" /><span></span></span>
          </label>
        }

        <div class="aviso" style="font-size:14px">
          <strong>Rol: Staff · {{ sesion.usuario()?.location?.name ?? 'tu sucursal' }}</strong>
          Staff ve órdenes, ventas e inventario. Administración (insumos, productos, personal y reportes) es solo para administradores.
        </div>

        <div class="acciones">
          <button type="button" class="boton boton--borde" [disabled]="guardando()" (click)="cerrar.emit()">Cancelar</button>
          <button type="submit" class="boton crece" [disabled]="guardando()">
            <app-icono nombre="palomita" [tam]="20" />
            {{ guardando() ? 'Guardando…' : persona() ? 'Guardar cambios' : 'Dar de alta' }}
          </button>
        </div>
      </form>
    </app-ventana>
  `,
})
export class FormularioStaff implements OnInit {
  private readonly api = inject(PersonalApi);
  protected readonly sesion = inject(Sesion);

  readonly persona = input<StaffMember | null>(null);
  readonly guardado = output<StaffMember>();
  readonly cerrar = output<void>();

  protected readonly guardando = signal(false);
  protected readonly errorGeneral = signal<string | null>(null);
  protected readonly errorCorreo = signal<string | null>(null);

  protected readonly form = inject(FormBuilder).nonNullable.group({
    name: ['', [Validators.required, noVacio, Validators.maxLength(120)]],
    email: ['', [Validators.required, Validators.email]],
    phone: ['', [Validators.required, Validators.pattern(/^[\d\s+()-]{7,20}$/)]],
    temporaryPassword: ['', [Validators.required, Validators.minLength(8), Validators.maxLength(72)]],
    isActive: [true],
  });

  protected get f() {
    return this.form.controls;
  }

  protected readonly sinCambios = () => !this.form.dirty;

  ngOnInit(): void {
    const p = this.persona();
    if (p) {
      this.form.controls.temporaryPassword.disable();
      this.form.controls.isActive.disable();
      this.form.reset({ name: p.name, email: p.email, phone: p.phone });
    }
  }

  protected generar(): void {
    const letras = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const azar = crypto.getRandomValues(new Uint32Array(10));
    const clave = Array.from(azar, (n) => letras[n % letras.length]).join('');
    this.f.temporaryPassword.setValue(clave);
    this.f.temporaryPassword.markAsDirty();
    this.f.temporaryPassword.markAsTouched();
  }

  protected guardar(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const v = this.form.getRawValue();
    const datos = { name: v.name.trim(), email: v.email.trim().toLowerCase(), phone: v.phone.trim() };
    const p = this.persona();

    this.guardando.set(true);
    this.errorGeneral.set(null);
    this.errorCorreo.set(null);
    (p
      ? this.api.editar(p.id, datos)
      : this.api.crear({ ...datos, temporaryPassword: v.temporaryPassword, isActive: v.isActive })
    ).subscribe({
      next: (r) => this.guardado.emit(r),
      error: (e: HttpErrorResponse) => {
        const mensaje = e.status === 400 ? mensajesDelCuerpo(e.error).join('. ') : mensajeDeApi(e);
        // 409 de correo repetido: se pinta junto al campo que lo provocó.
        if (e.status === 409 && /correo|email/i.test(mensaje)) this.errorCorreo.set(mensaje);
        else this.errorGeneral.set(mensaje || mensajeDeApi(e));
        this.guardando.set(false);
      },
    });
  }
}
