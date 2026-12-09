// Cómo quiere recibir su pedido la persona (Figma 06 · Modalidad). Se elige
// en Inicio o en el carrito y el checkout la usa. Se guarda en localStorage.
import { create } from 'zustand';
import type { DeliveryMode } from '../../compartido/api/tipos.ts';

const CLAVE = 'mima-modalidad';

function leer(): DeliveryMode {
  return localStorage.getItem(CLAVE) === 'DELIVERY' ? 'DELIVERY' : 'PICKUP';
}

interface EstadoPreferencias {
  modalidad: DeliveryMode;
  elegirModalidad: (m: DeliveryMode) => void;
}

export const usePreferencias = create<EstadoPreferencias>()((set) => ({
  modalidad: leer(),
  elegirModalidad: (modalidad) => {
    localStorage.setItem(CLAVE, modalidad);
    set({ modalidad });
  },
}));

export const MODALIDADES: Record<DeliveryMode, { titulo: string; detalle: string; icono: string }> = {
  PICKUP: { titulo: 'Recoger en mostrador', detalle: 'Pasa a la sucursal por tu pedido', icono: 'tienda' },
  DELIVERY: { titulo: 'Entrega a domicilio', detalle: 'Te lo llevamos a una dirección', icono: 'camion' },
};
