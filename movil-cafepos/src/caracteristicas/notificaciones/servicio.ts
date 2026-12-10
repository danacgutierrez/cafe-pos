import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import type { Pedido } from '../../compartido/api/tipos.ts';
import { URL_API } from '../../compartido/api/api.ts';

export type EstadoAvisos = 'disponible' | 'pendiente' | 'denegado' | 'no-disponible' | 'error';

const capacidadNativa = {
  disponible: () => Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('LocalNotifications'),
  comprobar: () => LocalNotifications.checkPermissions(),
  solicitar: () => LocalNotifications.requestPermissions(),
};

export async function comprobarAvisos(solicitar = false, capacidad = capacidadNativa): Promise<EstadoAvisos> {
  try {
    if (!capacidad.disponible()) return 'no-disponible';
    let permiso = await capacidad.comprobar();
    if (solicitar && permiso.display !== 'granted') permiso = await capacidad.solicitar();
    if (permiso.display === 'granted') return 'disponible';
    return permiso.display === 'denied' ? 'denegado' : 'pendiente';
  } catch {
    return 'error';
  }
}

export async function notificarPreparacion(pedido: Pedido) {
  if (await comprobarAvisos() !== 'disponible') throw new Error('Notificaciones no autorizadas o no disponibles');
  await LocalNotifications.schedule({ notifications: [{
    id: pedido.id,
    title: `Pedido #${pedido.id} aceptado`,
    body: 'La cafetería aceptó tu pedido y ya lo está preparando. Puedes consultar el seguimiento.',
    extra: { pedidoId: pedido.id, idClient: pedido.idClient, servicio: URL_API },
  }] });
}

export async function notificarListo(pedido: Pedido) {
  if (await comprobarAvisos() !== 'disponible') throw new Error('Notificaciones no autorizadas o no disponibles');
  // Sin alarmas exactas: aviso inmediato al detectar READY en primer plano.
  await LocalNotifications.schedule({ notifications: [{
    id: pedido.id,
    title: `Pedido #${pedido.id} listo`,
    body: pedido.deliveryMode === 'PICKUP' ? 'Tu pedido está listo. Consulta el detalle y avisa tu llegada.' : 'Tu pedido está listo. Consulta el seguimiento.',
    extra: { pedidoId: pedido.id, idClient: pedido.idClient, servicio: URL_API },
  }] });
}

export async function notificarEntrega(pedido: Pedido) {
  if (await comprobarAvisos() !== 'disponible') throw new Error('Notificaciones no autorizadas o no disponibles');
  await LocalNotifications.schedule({ notifications: [{
    id: pedido.id,
    title: `Pedido #${pedido.id} entregado`,
    body: 'La cafetería confirmó la entrega de tu pedido. Puedes consultar el detalle en tu historial.',
    extra: { pedidoId: pedido.id, idClient: pedido.idClient, servicio: URL_API },
  }] });
}

// La primera consulta es una referencia: no notifica todo el historial entregado.
// A partir de ella, cada COMPLETED nuevo tiene una reserva persistente independiente.
export function crearDetectorEntregas(
  clave: string,
  guardar: Pick<Storage, 'getItem' | 'setItem'>,
  notificar: (pedido: Pedido) => Promise<void>,
) {
  let primeraConsulta = true;
  return async (pedidos: Pedido[], idClient: number, vigente = () => true) => {
    const inicial = primeraConsulta;
    primeraConsulta = false;
    for (const pedido of pedidos) {
      if (!vigente()) return;
      if (pedido.idClient !== idClient || pedido.status !== 'COMPLETED') continue;
      const marca = `${clave}:${pedido.id}`;
      if (guardar.getItem(marca)) continue;
      guardar.setItem(marca, inicial ? 'existente' : 'intentado');
      if (!inicial) await notificar(pedido);
    }
  };
}

// Reserva síncrona ANTES de llamar al plugin: evita carreras entre consultas,
// remontajes, StrictMode y reinicios. A lo sumo un intento por pedido/cuenta/API.
export function crearDetectorReady(
  clave: string,
  guardar: Pick<Storage, 'getItem' | 'setItem'>,
  notificar: (pedido: Pedido) => Promise<void>,
) {
  return crearDetectorActivo(clave, guardar, notificar, 'READY');
}

export function crearDetectorPreparacion(
  clave: string,
  guardar: Pick<Storage, 'getItem' | 'setItem'>,
  notificar: (pedido: Pedido) => Promise<void>,
) {
  return crearDetectorActivo(clave, guardar, notificar, 'IN_PROGRESS');
}

function crearDetectorActivo(
  clave: string,
  guardar: Pick<Storage, 'getItem' | 'setItem'>,
  notificar: (pedido: Pedido) => Promise<void>,
  estado: 'READY' | 'IN_PROGRESS',
) {
  const enCurso = new Set<number>();
  return async (pedidos: Pedido[], idClient: number, vigente = () => true) => {
    for (const pedido of pedidos) {
      if (!vigente()) return;
      if (pedido.idClient !== idClient || pedido.status !== estado || enCurso.has(pedido.id)) continue;
      const marca = `${clave}:${pedido.id}`;
      if (guardar.getItem(marca)) continue;
      enCurso.add(pedido.id);
      // Si no puede persistir, no emitir: no se puede garantizar deduplicación.
      guardar.setItem(marca, 'intentado');
      await notificar(pedido);
    }
  };
}
