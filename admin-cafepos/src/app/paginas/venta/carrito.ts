// ---------------------------------------------------------------------------
// paginas/venta/carrito.ts — la orden que se está armando en caja.
//
// Vive en la pantalla (no en el servidor) hasta que se cobra. Los precios de
// aquí son una ESTIMACIÓN para que el cajero vea el total mientras arma la
// orden; el total que vale es el de POST /orders/preview.
// ---------------------------------------------------------------------------

import type { Customization, MenuBeverage, MenuOption, SaleItem } from '../../modelos/panel';

export interface Renglon {
  clave: number;
  bebida: MenuBeverage;
  cantidad: number;
  personalizacion: Customization;
  etiqueta: string;
  precioUnitario: number;
}

export const DULZOR: { valor: number; texto: string }[] = [
  { valor: 25, texto: 'Poco' },
  { valor: 50, texto: 'Normal' },
  { valor: 100, texto: 'Extra' },
];

/** "Mediano · Avena · Shot extra · Dulzor normal" y el precio unitario estimado. */
export function describir(
  bebida: MenuBeverage,
  p: Customization,
  opciones: MenuOption[],
): { etiqueta: string; precio: number } {
  const porId = new Map(opciones.map((o) => [o.id, o]));
  const elegidas = [p.sizeId, p.milkId, p.sweetenerId, ...(p.extraIds ?? [])]
    .filter((id): id is number => id !== undefined)
    .map((id) => porId.get(id))
    .filter((o): o is MenuOption => !!o);

  const partes = elegidas.map((o) => o.name);
  if (p.sweetenerId !== undefined && p.sweetness !== undefined) {
    const d = DULZOR.find((x) => x.valor === p.sweetness);
    partes.push(`Dulzor ${d ? d.texto.toLowerCase() : p.sweetness + ' %'}`);
  }
  const precio = bebida.basePrice + elegidas.reduce((s, o) => s + o.surcharge, 0);
  return { etiqueta: partes.join(' · '), precio: Math.round(precio * 100) / 100 };
}

/** Lo que espera el contrato en items[]. */
export function aItems(renglones: Renglon[]): SaleItem[] {
  return renglones.map((r) => ({
    idBeverage: r.bebida.id,
    quantity: r.cantidad,
    customization: limpiarPersonalizacion(r.personalizacion),
  }));
}

function limpiarPersonalizacion(p: Customization): Customization | undefined {
  const c: Customization = {};
  if (p.sizeId !== undefined) c.sizeId = p.sizeId;
  if (p.milkId !== undefined) c.milkId = p.milkId;
  if (p.sweetenerId !== undefined) {
    c.sweetenerId = p.sweetenerId;
    if (p.sweetness !== undefined) c.sweetness = p.sweetness;
  }
  if (p.extraIds?.length) c.extraIds = [...p.extraIds];
  if (p.note?.trim()) c.note = p.note.trim();
  return Object.keys(c).length ? c : undefined;
}
