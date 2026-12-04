// ---------------------------------------------------------------------------
// sesion/sesion.ts — la sesión del personal (staff o admin).
//
// Igual que en gimnasio-admin: un @Service() con signals que guarda el token
// y quién entró. La diferencia es que el login de la cafetería solo regresa
// el token; nombre, rol y sucursal se leen de GET /auth/yo (contrato).
//
// SOBRE localStorage: cualquier script de la página puede leerlo. Lo serio es
// una cookie HttpOnly que pone el backend; queda dicho.
// ---------------------------------------------------------------------------

import { HttpClient } from '@angular/common/http';
import { Service, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { API_URL } from '../config';
import type { SesionPanel, Sobre, TokenLogin } from '../modelos/panel';

const LLAVE = 'mima-admin.sesion';

interface DatosSesion {
  token: string;
  usuario: SesionPanel;
}

@Service()
export class Sesion {
  private readonly http = inject(HttpClient);

  private readonly datos = signal<DatosSesion | null>(leerGuardada());

  readonly token = computed(() => this.datos()?.token ?? null);
  readonly usuario = computed(() => this.datos()?.usuario ?? null);
  readonly rol = computed(() => this.usuario()?.rol ?? null);
  readonly esAdmin = computed(() => this.rol() === 'admin');
  /** Staff o admin: los dos usan el panel; el cliente no. */
  readonly esPersonal = computed(() => this.rol() === 'admin' || this.rol() === 'staff');
  readonly debeCambiarPassword = computed(() => this.usuario()?.mustChangePassword ?? false);

  /**
   * Entra y SOLO deja pasar a staff y admin. Un cliente tiene un token
   * válido, pero el servicio le respondería 403 en cada pantalla.
   */
  async entrar(correo: string, password: string): Promise<void> {
    const login = await firstValueFrom(
      this.http.post<Sobre<TokenLogin>>(`${API_URL}/auth/login`, { correo, password }),
    );
    const token = login.data.access_token;

    // Todavía no hay sesión guardada, así que el interceptor no pone el
    // token: se manda a mano en esta única petición.
    const yo = await firstValueFrom(
      this.http.get<Sobre<SesionPanel>>(`${API_URL}/auth/yo`, {
        headers: { Authorization: `Bearer ${token}` },
      }),
    );

    if (yo.data.rol !== 'admin' && yo.data.rol !== 'staff') {
      throw new Error('Esta cuenta es de cliente. El panel es solo para el personal de la cafetería.');
    }

    this.guardar({ token, usuario: yo.data });
  }

  /** Vuelve a leer GET /auth/yo (por ejemplo, tras cambiar la contraseña). */
  async refrescar(): Promise<void> {
    const actual = this.datos();
    if (!actual) return;
    const yo = await firstValueFrom(this.http.get<Sobre<SesionPanel>>(`${API_URL}/auth/yo`));
    this.guardar({ token: actual.token, usuario: yo.data });
  }

  /** El stub de PATCH /auth/password apaga la bandera; aquí se refleja sin esperar. */
  marcarPasswordCambiada(): void {
    const actual = this.datos();
    if (!actual) return;
    this.guardar({ ...actual, usuario: { ...actual.usuario, mustChangePassword: false } });
  }

  /** Bandera para el guardia del login: "esta navegación es un cierre de sesión". */
  private saliendo = false;

  pedirSalida(): void {
    this.saliendo = true;
  }

  cancelarSalida(): void {
    this.saliendo = false;
  }

  /** Si había una salida pedida, la completa. Lo llama el guardia del login. */
  completarSalida(): boolean {
    if (!this.saliendo) return false;
    this.saliendo = false;
    this.salir();
    return true;
  }

  salir(): void {
    localStorage.removeItem(LLAVE);
    this.datos.set(null);
  }

  private guardar(datos: DatosSesion): void {
    localStorage.setItem(LLAVE, JSON.stringify(datos));
    this.datos.set(datos);
  }
}

function leerGuardada(): DatosSesion | null {
  try {
    const crudo = localStorage.getItem(LLAVE);
    return crudo ? (JSON.parse(crudo) as DatosSesion) : null;
  } catch {
    return null;
  }
}
