// Las ventas en caja sin cliente vinculado se guardan con este cliente
// genérico (orders.idClient es obligatorio). El panel lo muestra como
// "Sin cuenta" y no acumula puntos.
export const TELEFONO_MOSTRADOR = 'MOSTRADOR';

export function esClienteMostrador(cliente: { phoneNumber?: string | null } | null | undefined): boolean {
    return cliente?.phoneNumber === TELEFONO_MOSTRADOR;
}

// El canal de una orden de la app según cómo se entrega.
export function origenDeApp(deliveryMode: string | undefined): 'APP_DELIVERY' | 'APP_PICKUP' {
    return deliveryMode === 'DELIVERY' ? 'APP_DELIVERY' : 'APP_PICKUP';
}
