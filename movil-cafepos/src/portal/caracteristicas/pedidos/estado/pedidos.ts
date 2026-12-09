// Historial del cliente: estado con carga, error y vaciado.
import { create } from 'zustand';
import { traerMisPedidos } from '../servicios/pedidos.ts';
import { mensajeDeError } from '../../../compartido/api/errores.ts';
import type { Pedido } from '../../../compartido/api/tipos.ts';

interface EstadoPedidos {
  lista: Pedido[];
  cargando: boolean;
  error: string | null;
  cargar: (idClient?: number) => Promise<void>;
  agregar: (pedido: Pedido) => void;
  vaciar: () => void;
}

let generacion = 0;
let clienteActual: number | undefined;

export const usePedidos = create<EstadoPedidos>()((set) => ({
  lista: [],
  cargando: true,
  error: null,

  cargar: async (idClient = clienteActual) => {
    if (!idClient) return;
    clienteActual = idClient;
    const turno = ++generacion;
    set({ cargando: true, error: null });
    try {
      const pedidos = await traerMisPedidos();
      if (turno === generacion) set({ lista: pedidos.filter((p) => p.idClient === idClient) });
    } catch (e) {
      if (turno === generacion) set({ error: mensajeDeError(e, 'No se pudo cargar tus pedidos.') });
    } finally {
      if (turno === generacion) set({ cargando: false });
    }
  },

  agregar: (pedido) => set((s) => ({ lista: [pedido, ...s.lista] })),
  vaciar: () => {
    generacion++;
    clienteActual = undefined;
    set({ lista: [], cargando: false, error: null });
  },
}));
