import { useEffect, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { URL_API } from '../../compartido/api/api.ts';
import type { Pedido } from '../../compartido/api/tipos.ts';
import { comprobarAvisos, crearDetectorPreparacion, crearDetectorReady, crearDetectorEntregas, notificarPreparacion, notificarListo, notificarEntrega, type EstadoAvisos } from './servicio.ts';

const mensajes: Record<EstadoAvisos, string> = {
  disponible: 'Avisos locales habilitados. Consultamos cambios cada 15 segundos mientras la app está activa.',
  pendiente: 'Activa los avisos de pedido aceptado y en preparación, listo y entrega confirmada.',
  denegado: 'Permiso de notificaciones denegado. Puedes habilitarlo en Ajustes de Android.',
  'no-disponible': 'Las notificaciones nativas no están disponibles en este dispositivo o navegador.',
  error: 'No pudimos comprobar o emitir el aviso nativo. El seguimiento sigue disponible.',
};

export function AvisosPedidos({ lista, idClient, pedidosCargados = true, onAbrirPedido }: { lista: Pedido[]; idClient: number; pedidosCargados?: boolean; onAbrirPedido?: (id: number) => void }) {
  const [estado, setEstado] = useState<EstadoAvisos>('pendiente');
  const [ocupado, setOcupado] = useState(false);
  const vigente = useRef(false);
  const detector = useRef<ReturnType<typeof crearDetectorReady> | null>(null);
  const preparacion = useRef<ReturnType<typeof crearDetectorPreparacion> | null>(null);
  const entregas = useRef<ReturnType<typeof crearDetectorEntregas> | null>(null);
  useEffect(() => {
    vigente.current = true;
    // Incluye servicio y cliente; no almacena JWT ni detalles de pedidos.
    preparacion.current = crearDetectorPreparacion(`cafepos:preparacion:${encodeURIComponent(URL_API)}:${idClient}`, {
      getItem: (clave) => localStorage.getItem(clave),
      setItem: (clave, valor) => localStorage.setItem(clave, valor),
    }, notificarPreparacion);
    detector.current = crearDetectorReady(`cafepos:ready:${encodeURIComponent(URL_API)}:${idClient}`, {
      getItem: (clave) => localStorage.getItem(clave),
      setItem: (clave, valor) => localStorage.setItem(clave, valor),
    }, notificarListo);
    entregas.current = crearDetectorEntregas(`cafepos:entregado:${encodeURIComponent(URL_API)}:${idClient}`, {
      getItem: (clave) => localStorage.getItem(clave),
      setItem: (clave, valor) => localStorage.setItem(clave, valor),
    }, notificarEntrega);
    void comprobarAvisos().then((valor) => { if (vigente.current) setEstado(valor); });
    return () => { vigente.current = false; };
  }, [idClient]);

  useEffect(() => {
    if (!pedidosCargados || estado !== 'disponible' || document.hidden) return;
    let activo = true;
    void Promise.all([
      preparacion.current?.(lista, idClient, () => activo && vigente.current),
      detector.current?.(lista, idClient, () => activo && vigente.current),
      entregas.current?.(lista, idClient, () => activo && vigente.current),
    ]).catch(() => {
      if (activo && vigente.current) setEstado('error');
    });
    return () => { activo = false; };
  }, [lista, idClient, estado, pedidosCargados]);

  useEffect(() => {
    if (!Capacitor.isNativePlatform() || !onAbrirPedido) return;
    let activo = true;
    let quitar: (() => void) | undefined;
    void LocalNotifications.addListener('localNotificationActionPerformed', ({ notification }) => {
      const extra = notification.extra;
      if (activo && extra?.idClient === idClient && extra?.servicio === URL_API
        && Number.isSafeInteger(extra?.pedidoId) && extra.pedidoId > 0) onAbrirPedido(extra.pedidoId);
    }).then((listener) => {
      if (!activo) void listener.remove();
      else quitar = () => { void listener.remove(); };
    }).catch(() => { if (activo) setEstado('error'); });
    return () => { activo = false; quitar?.(); };
  }, [idClient, onAbrirPedido]);

  async function activar() {
    if (ocupado) return;
    setOcupado(true);
    const resultado = await comprobarAvisos(true);
    if (vigente.current) {
      setEstado(resultado);
      setOcupado(false);
    }
  }

  return <section className="tarjeta" aria-label="Avisos de pedidos">
    <h2>Notificaciones de pedidos y entrega</h2>
    <p role={estado === 'error' || estado === 'denegado' ? 'alert' : 'status'}>{mensajes[estado]}</p>
    {estado !== 'disponible' && <p>Puedes consultar el estado en Seguimiento o Historial y pulsar Actualizar pedidos, sin activar notificaciones.</p>}
    <p className="nota">Te avisamos cuando la cafetería acepte tu pedido y comience a prepararlo,
      cuando esté listo y cuando confirme la entrega.
      No repetimos avisos de entregas anteriores al abrir la app.
      No son avisos push: no se detectan cambios con la app cerrada o en segundo plano.</p>
    {estado !== 'disponible' && estado !== 'no-disponible' &&
      <button className="boton secundario" disabled={ocupado} onClick={() => void activar()}>
        {ocupado ? 'Comprobando…' : 'Activar / comprobar avisos'}
      </button>}
  </section>;
}
