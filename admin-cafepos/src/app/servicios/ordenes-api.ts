// Órdenes, venta en caja, pagos y clientes (zona Operación).
import { Service, inject } from '@angular/core';
import type {
  ClientSummary,
  InStoreSaleBody,
  MenuPanel,
  OrderDetail,
  OrderListItem,
  OrderOrigin,
  OrderStatus,
  Pagina,
  PaymentMethod,
  PaymentResult,
  PreviewSaleBody,
  RejectionReason,
  SaleCreated,
  SalePreview,
} from '../modelos/panel';
import { Api } from './api';

export interface FiltrosOrdenes {
  status?: OrderStatus;
  origin?: OrderOrigin;
  deliveryMode?: 'PICKUP' | 'DELIVERY';
  date?: string;
  q?: string;
  idLocation?: number;
  page?: number;
  pageSize?: number;
}

/** Estados a los que se puede mover una orden con PATCH /orders/:id/status. */
export type CambioEstado = 'IN_PROGRESS' | 'READY' | 'COMPLETED' | 'CANCELLED';

@Service()
export class OrdenesApi {
  private readonly api = inject(Api);

  listar(f: FiltrosOrdenes) {
    return this.api.get<Pagina<OrderListItem>>('/orders', { ...f });
  }

  obtener(id: number) {
    return this.api.get<OrderDetail>(`/orders/${id}`);
  }

  cambiarEstado(id: number, status: CambioEstado) {
    return this.api.patch<OrderDetail>(`/orders/${id}/status`, { status });
  }

  rechazar(id: number, reason: RejectionReason, message: string) {
    return this.api.post<OrderDetail>(`/orders/${id}/reject`, { reason, message });
  }

  cobrar(idOrder: number, method: PaymentMethod) {
    return this.api.post<PaymentResult>('/payments', { idOrder, method });
  }

  /* ---------- venta en caja ---------- */

  menu(idLocation: number | null | undefined) {
    return this.api.get<MenuPanel>('/menu', { idLocation: idLocation ?? 1 });
  }

  buscarClientes(q: string) {
    return this.api.get<ClientSummary[]>('/clients/search', { q });
  }

  previsualizar(cuerpo: PreviewSaleBody) {
    return this.api.post<SalePreview>('/orders/preview', cuerpo);
  }

  registrarVenta(cuerpo: InStoreSaleBody) {
    return this.api.post<SaleCreated>('/orders/in-store', cuerpo);
  }
}
