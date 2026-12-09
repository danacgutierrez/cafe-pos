// Reutilizado de frontend-cafepos.
import type { Catalogo, Producto } from '../api/tipos.ts';

export function nombreDetalle(referencia: { idBeverage?: number; idProduct?: number }, catalogo: Catalogo | null, productos: Producto[]): string {
  if (referencia.idBeverage) {
    return catalogo?.beverages.find((b) => b.id === referencia.idBeverage)?.name
      ?? `Bebida #${referencia.idBeverage}`;
  }
  return productos.find((p) => p.id === referencia.idProduct)?.name
    ?? `Producto #${referencia.idProduct}`;
}
