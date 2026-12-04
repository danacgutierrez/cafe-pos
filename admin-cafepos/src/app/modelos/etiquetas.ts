// ---------------------------------------------------------------------------
// modelos/etiquetas.ts — los valores cerrados del contrato, en español.
// Una sola tabla por tipo para no repetir textos en las plantillas.
// ---------------------------------------------------------------------------

import type {
  AdjustmentReason,
  AuditModule,
  IngredientUnit,
  MovementType,
  OrderOrigin,
  OrderPaymentState,
  OrderStatus,
  PaymentMethod,
  ProductAvailability,
  RejectionReason,
  StockState,
} from './panel';

export const ESTADO_ORDEN: Record<OrderStatus, string> = {
  PENDING: 'Nueva',
  IN_PROGRESS: 'Preparando',
  READY: 'Lista',
  COMPLETED: 'Entregada',
  CANCELLED: 'Cancelada',
  REJECTED: 'Rechazada',
};

/** Clase de .etiqueta para cada estado de orden. */
export const COLOR_ESTADO_ORDEN: Record<OrderStatus, string> = {
  PENDING: 'etiqueta--coral',
  IN_PROGRESS: 'etiqueta--azul',
  READY: 'etiqueta--verde',
  COMPLETED: 'etiqueta--verde',
  CANCELLED: 'etiqueta--gris',
  REJECTED: 'etiqueta--coral',
};

export const ORIGEN: Record<OrderOrigin, string> = {
  APP_CURBSIDE: 'App · Recoger en auto',
  APP_PICKUP: 'App · Mostrador',
  APP_DELIVERY: 'App · Domicilio',
  IN_STORE: 'Sucursal',
};

/** Texto corto para los chips de filtro. */
export const ORIGEN_CORTO: Record<OrderOrigin, string> = {
  APP_CURBSIDE: 'App · Auto',
  APP_PICKUP: 'App · Mostrador',
  APP_DELIVERY: 'App · Domicilio',
  IN_STORE: 'Sucursal',
};

export const ICONO_ORIGEN: Record<OrderOrigin, string> = {
  APP_CURBSIDE: 'carro',
  APP_PICKUP: 'tienda',
  APP_DELIVERY: 'camion',
  IN_STORE: 'persona',
};

export const ORIGENES: OrderOrigin[] = ['APP_CURBSIDE', 'APP_PICKUP', 'APP_DELIVERY', 'IN_STORE'];

export const METODO_PAGO: Record<PaymentMethod, string> = {
  CASH: 'Efectivo',
  CARD: 'Tarjeta',
  TRANSFER: 'Transferencia',
};

export const ESTADO_PAGO: Record<OrderPaymentState, string> = {
  PENDING: 'Pago pendiente',
  PAID: 'Pagado',
  REFUNDED: 'Reembolsado',
};

export const MOTIVO_RECHAZO: Record<RejectionReason, string> = {
  NO_STOCK: 'Sin insumos',
  PRODUCT_UNAVAILABLE: 'Producto agotado',
  OUT_OF_HOURS: 'Fuera de horario',
  PAYMENT_PROBLEM: 'Problema con el pago',
  OTHER: 'Otro motivo',
};

export const MOTIVOS_RECHAZO = Object.keys(MOTIVO_RECHAZO) as RejectionReason[];

export const ESTADO_STOCK: Record<StockState, string> = {
  AVAILABLE: 'Disponible',
  LOW: 'Stock bajo',
  OUT: 'Agotado',
};

export const COLOR_STOCK: Record<StockState, string> = {
  AVAILABLE: 'etiqueta--verde',
  LOW: 'etiqueta--arena',
  OUT: 'etiqueta--coral',
};

export const DISPONIBILIDAD: Record<ProductAvailability, string> = {
  AVAILABLE: 'Disponible',
  INACTIVE_INGREDIENT: 'Sin insumos',
  OUT_OF_STOCK: 'Agotado',
};

export const COLOR_DISPONIBILIDAD: Record<ProductAvailability, string> = {
  AVAILABLE: 'etiqueta--verde',
  INACTIVE_INGREDIENT: 'etiqueta--arena',
  OUT_OF_STOCK: 'etiqueta--coral',
};

export const MOTIVO_AJUSTE: Record<AdjustmentReason, string> = {
  PURCHASE: 'Compra',
  RETURN: 'Devolución',
  WASTE: 'Merma',
  COUNT_CORRECTION: 'Conteo',
  OTHER: 'Otro',
};

export const TIPO_MOVIMIENTO: Record<MovementType, string> = {
  ENTRY: 'Entrada',
  SALE: 'Venta',
  WASTE: 'Merma',
  ADJUSTMENT: 'Ajuste',
  RETURN: 'Devolución',
};

export const MODULO: Record<AuditModule, string> = {
  ORDERS: 'Órdenes',
  INVENTORY: 'Inventario',
  CATALOG: 'Catálogo',
  STAFF: 'Personal',
};

export const UNIDADES: IngredientUnit[] = ['g', 'kg', 'ml', 'L', 'pz'];

export const UNIDAD: Record<IngredientUnit, string> = {
  g: 'Gramos (g)',
  kg: 'Kilogramos (kg)',
  ml: 'Mililitros (ml)',
  L: 'Litros (L)',
  pz: 'Piezas (pz)',
};
