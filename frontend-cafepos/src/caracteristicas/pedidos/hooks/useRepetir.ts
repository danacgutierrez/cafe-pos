// "Repetir" un pedido (HU del cliente): pide al servidor los precios de hoy
// y mete las líneas al carrito. Lo usan Inicio, Mis pedidos y Seguimiento.
import { useState } from 'react';
import { claveBebida, useCarrito } from '../../carrito/estado/carrito.ts';
import { useCatalogo } from '../../catalogo/hooks/useCatalogo.ts';
import { nombreDetalle } from '../../../compartido/utilidades/nombres.ts';
import { mensajeDeError } from '../../../compartido/api/errores.ts';
import { repetirPedido } from '../servicios/pedidos.ts';
import type { Pedido, RepeticionPedido } from '../../../compartido/api/tipos.ts';

export function useRepetir() {
  const { catalogo, productos } = useCatalogo();
  const agregar = useCarrito((s) => s.agregar);
  const [repitiendo, setRepitiendo] = useState<number | null>(null);
  const [resultado, setResultado] = useState<RepeticionPedido | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function repetir(pedido: Pick<Pedido, 'id' | 'orderDetails'>): Promise<boolean> {
    setRepitiendo(pedido.id);
    setError(null);
    setResultado(null);
    try {
      const r = await repetirPedido(pedido.id);
      for (const detalle of r.details) {
        if (!detalle.isActive) continue;
        const original = pedido.orderDetails.find((d) =>
          detalle.idBeverage ? d.idBeverage === detalle.idBeverage : d.idProduct === detalle.idProduct,
        );
        if (detalle.idBeverage) {
          agregar({
            clave: claveBebida(detalle.idBeverage, original?.customization),
            tipo: 'bebida',
            id: detalle.idBeverage,
            nombre: nombreDetalle(detalle, catalogo, productos),
            cantidad: detalle.quantity,
            precioUnitario: Number(detalle.currentPrice),
            personalizacion: original?.customization,
          });
        } else if (detalle.idProduct) {
          agregar({
            clave: `p-${detalle.idProduct}`,
            tipo: 'producto',
            id: detalle.idProduct,
            nombre: nombreDetalle(detalle, catalogo, productos),
            cantidad: detalle.quantity,
            precioUnitario: Number(detalle.currentPrice),
          });
        }
      }
      setResultado(r);
      return true;
    } catch (e) {
      setError(mensajeDeError(e, 'No se pudo repetir el pedido.'));
      return false;
    } finally {
      setRepitiendo(null);
    }
  }

  return { repetir, repitiendo, resultado, error };
}
