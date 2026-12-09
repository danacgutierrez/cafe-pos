import { useCallback, useEffect, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';
import type { Catalogo, Pedido, Producto } from '../../compartido/api/tipos.ts';
import { mensajeDeError } from '../../compartido/api/errores.ts';
import { avisarLlegada, traerCatalogo, traerMisPedidos, traerProductos } from './servicio.ts';
import { pedidosPropios, puedeAvisarLlegada } from './modelo.ts';

// Una instancia por sesión. Sin almacenamiento persistente ni caché entre cuentas.
export function usePedidos(idClient: number) {
  const [lista, setLista] = useState<Pedido[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [errorLlegada, setErrorLlegada] = useState('');
  const [idLlegada, setIdLlegada] = useState<number | null>(null);
  const [enviando, setEnviando] = useState<number | null>(null);
  const [actualizado, setActualizado] = useState<Date | null>(null);
  const [catalogo, setCatalogo] = useState<Catalogo | null>(null);
  const [productos, setProductos] = useState<Producto[]>([]);
  const [avisoCatalogo, setAvisoCatalogo] = useState('');
  const consulta = useRef<AbortController | null>(null);
  const llegada = useRef<AbortController | null>(null);
  const activa = useRef(true);

  const consultar = useCallback((control: AbortController) => {
    return traerMisPedidos(control.signal).then((pedidos) => {
      if (control.signal.aborted) return;
      setLista(pedidosPropios(pedidos, idClient));
      setError('');
      setActualizado(new Date());
    }).catch((e: unknown) => {
      if (!control.signal.aborted) setError(mensajeDeError(e, 'No pudimos actualizar tus pedidos.'));
    }).finally(() => {
      if (!control.signal.aborted) setCargando(false);
      if (consulta.current === control) consulta.current = null;
    });
  }, [idClient]);

  const cargarCatalogo = useCallback((signal: AbortSignal) => {
    return Promise.allSettled([traerCatalogo(signal), traerProductos(signal)]).then(([c, p]) => {
      if (signal.aborted) return;
      if (c.status === 'fulfilled') setCatalogo(c.value);
      if (p.status === 'fulfilled') setProductos(p.value);
      setAvisoCatalogo(c.status === 'rejected' || p.status === 'rejected'
        ? 'No pudimos cargar todos los nombres. Mostramos las referencias de los productos; tus pedidos siguen disponibles.' : '');
    });
  }, []);

  useEffect(() => {
    const control = new AbortController();
    consulta.current = control;
    void consultar(control);
    void cargarCatalogo(control.signal);
    return () => {
      control.abort();
      consulta.current?.abort();
      llegada.current?.abort();
    };
  }, [consultar, cargarCatalogo]);

  useEffect(() => {
    let terminado = false;
    let quitar: (() => void) | undefined;
    const refrescar = () => {
      if (terminado || document.hidden || !activa.current || consulta.current || llegada.current) return;
      const control = new AbortController();
      consulta.current = control;
      void consultar(control);
    };
    const visibilidad = () => {
      if (document.hidden) consulta.current?.abort();
      else refrescar();
    };
    document.addEventListener('visibilitychange', visibilidad);
    const intervalo = window.setInterval(refrescar, 15_000);
    if (Capacitor.isNativePlatform()) {
      void App.addListener('appStateChange', ({ isActive }) => {
        activa.current = isActive;
        if (!isActive) consulta.current?.abort();
        else refrescar();
      }).then((listener) => {
        if (terminado) void listener.remove();
        else quitar = () => { void listener.remove(); };
      }).catch(() => {
        if (!terminado) {
          activa.current = false;
          setError('No pudimos activar el seguimiento automático. Usa Actualizar para consultar tus pedidos.');
        }
      });
      void App.getState().then(({ isActive }) => {
        if (!terminado) activa.current = isActive;
      }).catch(() => {
        if (!terminado) activa.current = false;
      });
    }
    return () => {
      terminado = true;
      window.clearInterval(intervalo);
      document.removeEventListener('visibilitychange', visibilidad);
      quitar?.();
    };
  }, [consultar]);

  async function yaLlegue(id: number) {
    const pedido = lista.find((p) => p.id === id && p.idClient === idClient);
    if (!pedido || !puedeAvisarLlegada(pedido) || llegada.current) return;
    const control = new AbortController();
    llegada.current = control;
    setIdLlegada(id);
    setEnviando(id);
    setErrorLlegada('');
    try {
      const resultado = await avisarLlegada(id, control.signal);
      if (control.signal.aborted) return;
      // Evita que una lectura iniciada antes del POST borre la confirmación.
      consulta.current?.abort();
      setCargando(false);
      setLista((previa) => previa.map((p) => p.id === id ? { ...p, arrivedAt: resultado.arrivedAt } : p));
    } catch (e) {
      if (!control.signal.aborted) setErrorLlegada(mensajeDeError(e, 'No pudimos avisar a la sucursal. Inténtalo de nuevo.'));
    } finally {
      if (!control.signal.aborted) {
        llegada.current = null;
        setEnviando(null);
      }
    }
  }

  function actualizar() {
    if (llegada.current) return;
    consulta.current?.abort();
    const control = new AbortController();
    consulta.current = control;
    setCargando(true);
    setError('');
    setErrorLlegada('');
    void consultar(control);
    void cargarCatalogo(control.signal);
  }

  return { lista, cargando, error, errorLlegada, idLlegada, enviando, actualizado, catalogo, productos, avisoCatalogo, actualizar, yaLlegue };
}
