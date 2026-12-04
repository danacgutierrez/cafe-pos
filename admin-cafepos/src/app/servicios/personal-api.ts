// Personal (admin).
import { Service, inject } from '@angular/core';
import type { StaffBody, StaffMember, StaffUpdateBody } from '../modelos/panel';
import { Api } from './api';

@Service()
export class PersonalApi {
  private readonly api = inject(Api);

  listar(f: { status?: 'active' | 'inactive'; q?: string; idLocation?: number }) {
    return this.api.get<StaffMember[]>('/staff', { ...f });
  }

  crear(cuerpo: StaffBody) {
    return this.api.post<StaffMember>('/staff', cuerpo);
  }

  editar(id: number, cuerpo: StaffUpdateBody) {
    return this.api.patch<StaffMember>(`/staff/${id}`, cuerpo);
  }

  activar(id: number, isActive: boolean) {
    return this.api.patch<StaffMember>(`/staff/${id}/active`, { isActive });
  }
}
