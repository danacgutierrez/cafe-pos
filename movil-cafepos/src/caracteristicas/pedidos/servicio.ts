// Adaptación de los servicios del portal; usa el mismo cliente HTTP y JWT.
import { api } from '../../compartido/api/api.ts';
import type { Catalogo, Pedido, Producto } from '../../compartido/api/tipos.ts';

export async function traerMisPedidos(signal?: AbortSignal): Promise<Pedido[]> {
  const r = await api.get<Pedido[]>('/orders/mine', { signal });
  return r.data;
}

export async function avisarLlegada(id: number, signal?: AbortSignal): Promise<{ id: number; arrivedAt: string }> {
  const r = await api.post<{ id: number; arrivedAt: string }>(`/orders/${id}/arrived`, undefined, { signal });
  return r.data;
}

export async function traerCatalogo(signal?: AbortSignal): Promise<Catalogo> {
  return (await api.get<Catalogo>('/menu', { signal })).data;
}

export async function traerProductos(signal?: AbortSignal): Promise<Producto[]> {
  return (await api.get<Producto[]>('/products', { signal })).data;
}
