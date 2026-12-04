// Dashboard, notificaciones y contraseña.
import { Service, inject } from '@angular/core';
import type { DashboardSummary, Mensaje, PanelNotification } from '../modelos/panel';
import { Api } from './api';

@Service()
export class TableroApi {
  private readonly api = inject(Api);

  resumen(idLocation?: number) {
    return this.api.get<DashboardSummary>('/dashboard/summary', { idLocation });
  }

  notificaciones(idLocation?: number) {
    return this.api.get<PanelNotification[]>('/notifications', { idLocation });
  }

  marcarLeida(id: number) {
    return this.api.patch<Mensaje>(`/notifications/${id}/read`);
  }

  olvideMiPassword(correo: string) {
    return this.api.post<Mensaje>('/auth/password/forgot', { correo });
  }

  restablecer(token: string, password: string) {
    return this.api.post<Mensaje>('/auth/password/reset', { token, password });
  }

  cambiarPassword(passwordActual: string, passwordNueva: string) {
    return this.api.patch<Mensaje>('/auth/password', { passwordActual, passwordNueva });
  }
}
