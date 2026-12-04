// Historial y reportes (admin).
import { Service, inject } from '@angular/core';
import type { AuditEntry, AuditModule, InventoryReport, Pagina, SalesReport } from '../modelos/panel';
import { Api } from './api';

export interface FiltrosHistorial {
  module?: AuditModule;
  from?: string;
  to?: string;
  idUser?: number;
  q?: string;
  idLocation?: number;
  page?: number;
  pageSize?: number;
}

export interface Rango {
  from?: string;
  to?: string;
  idLocation?: number;
}

@Service()
export class ReportesApi {
  private readonly api = inject(Api);

  historial(f: FiltrosHistorial) {
    return this.api.get<Pagina<AuditEntry>>('/audit-log', { ...f });
  }

  exportarHistorial(f: FiltrosHistorial) {
    return this.api.archivo('/audit-log/export', { ...f, page: undefined, pageSize: undefined });
  }

  ventas(r: Rango) {
    return this.api.get<SalesReport>('/reports/sales', { ...r });
  }

  inventario(r: Rango) {
    return this.api.get<InventoryReport>('/reports/inventory', { ...r });
  }

  exportar(type: 'sales' | 'inventory', r: Rango) {
    return this.api.archivo('/reports/export', { type, ...r });
  }
}
