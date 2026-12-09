import type { OrderStatus, Pedido } from '../../compartido/api/tipos.ts';

// Clasificación y etiquetas de PaginaPedidos/PaginaSeguimiento del portal.
export const ETIQUETAS_ESTADO: Record<OrderStatus, string> = {
  PENDING: 'Recibido',
  IN_PROGRESS: 'En preparación',
  READY: 'Listo',
  COMPLETED: 'Entregado',
  CANCELLED: 'Cancelado',
  REJECTED: 'Rechazado',
};
export const PASOS: { status: OrderStatus; texto: string; icono: string }[] = [
  { status: 'PENDING', texto: 'Recibido', icono: 'palomita' },
  { status: 'IN_PROGRESS', texto: 'Preparando', icono: 'taza' },
  { status: 'READY', texto: 'Listo', icono: 'bolsa' },
  { status: 'COMPLETED', texto: 'Entregado', icono: 'estrella' },
];

export function enCurso(pedido: Pedido): boolean {
  return ['PENDING', 'IN_PROGRESS', 'READY'].includes(pedido.status);
}

export function puedeAvisarLlegada(pedido: Pedido): boolean {
  return enCurso(pedido) && pedido.deliveryMode === 'PICKUP' && !pedido.arrivedAt;
}

export function pedidosPropios(lista: Pedido[], idClient: number): Pedido[] {
  return lista.filter((p) => p.idClient === idClient)
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt) || b.id - a.id);
}
