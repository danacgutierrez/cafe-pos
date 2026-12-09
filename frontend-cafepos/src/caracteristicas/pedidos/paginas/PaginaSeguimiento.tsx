// Figma 16 · Confirmación (al venir del checkout) y 17 · Seguimiento:
// pantalla azul con anillo de avance, pasos, "Ya llegué" y acciones.
import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import { Cargando } from '../../../compartido/componentes/Cargando.tsx';
import { MensajeError } from '../../../compartido/componentes/MensajeError.tsx';
import { Vacio } from '../../../compartido/componentes/Vacio.tsx';
import { Icono } from '../../../compartido/componentes/Icono.tsx';
import { BotonPrincipal } from '../../../compartido/componentes/BotonPrincipal.tsx';
import { usePedidos as usePedidosStore } from '../estado/pedidos.ts';
import { usePedidos } from '../hooks/usePedidos.ts';
import { useRepetir } from '../hooks/useRepetir.ts';
import { useCatalogo } from '../../catalogo/hooks/useCatalogo.ts';
import { nombreDetalle } from '../../../compartido/utilidades/nombres.ts';
import { dinero } from '../../../compartido/utilidades/formato.ts';
import { mensajeDeError } from '../../../compartido/api/errores.ts';
import { avisarLlegada, cancelarPedido, traerEstado } from '../servicios/pedidos.ts';
import { traerResumen } from '../../pagos/servicios/pagos.ts';
import type { EstadoPedido, OrderStatus, ResumenPago } from '../../../compartido/api/tipos.ts';

const PASOS: { status: OrderStatus; texto: string; icono: string }[] = [
  { status: 'PENDING', texto: 'Recibido', icono: 'palomita' },
  { status: 'IN_PROGRESS', texto: 'Preparando', icono: 'taza' },
  { status: 'READY', texto: 'Listo', icono: 'bolsa' },
  { status: 'COMPLETED', texto: 'Entregado', icono: 'estrella' },
];

const TITULOS: Record<OrderStatus, [string, string]> = {
  PENDING: ['Recibimos tu pedido', 'La sucursal lo confirmará en un momento'],
  IN_PROGRESS: ['Preparando tu matcha', 'Te avisamos en cuanto esté listo'],
  READY: ['¡Tu pedido está listo!', 'Pasa por él a la sucursal'],
  COMPLETED: ['¡Que lo disfrutes!', 'Tu pedido fue entregado'],
  CANCELLED: ['Pedido cancelado', 'Si pagaste, el reembolso lo gestiona la sucursal'],
};

const REFRESCO_MS = 15000;

export default function PaginaSeguimiento() {
  const { id } = useParams();
  const idPedido = Number(id);
  const navegar = useNavigate();
  const ubicacion = useLocation();
  const estadoNavegacion = ubicacion.state as { recienCreado?: boolean; estadoPago?: string } | null;
  const [confirmacion, setConfirmacion] = useState(Boolean(estadoNavegacion?.recienCreado));
  const idValido = Number.isInteger(idPedido) && idPedido > 0;

  // React Router conserva location.state al recargar. Consumimos la marca
  // sin cerrar la confirmación actual para no volver a mostrarla después.
  useEffect(() => {
    if (!estadoNavegacion?.recienCreado) return;
    navegar(
      { pathname: ubicacion.pathname, search: ubicacion.search, hash: ubicacion.hash },
      { replace: true, state: { ...estadoNavegacion, recienCreado: false } },
    );
  }, [estadoNavegacion, navegar, ubicacion.pathname, ubicacion.search, ubicacion.hash]);

  const [estado, setEstado] = useState<EstadoPedido | null>(null);
  const [resumen, setResumen] = useState<ResumenPago | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [procesando, setProcesando] = useState(false);
  const [llegue, setLlegue] = useState(false);

  usePedidos(); // asegura que el historial esté cargado al entrar directo
  const { catalogo, productos } = useCatalogo();
  const pedido = usePedidosStore((s) => s.lista.find((p) => p.id === idPedido));
  const recargarPedidos = usePedidosStore((s) => s.cargar);
  const { repetir, repitiendo, resultado, error: errorRepetir } = useRepetir();

  const cargar = useCallback(async (silencioso = false) => {
    if (!idValido) return;
    if (!silencioso) { setError(null); setEstado(null); setResumen(null); }
    try {
      const [e, r] = await Promise.all([traerEstado(idPedido), traerResumen(idPedido)]);
      setEstado(e);
      setResumen(r);
    } catch (e) {
      if (!silencioso) setError(mensajeDeError(e, 'No se pudo consultar el pedido.'));
    }
  }, [idPedido, idValido]);

  useEffect(() => { void cargar(); }, [cargar]);

  // El estado lo cambia el staff desde el panel: se vuelve a preguntar
  // mientras el pedido siga en curso.
  const enCurso = estado && !['COMPLETED', 'CANCELLED'].includes(estado.status);
  useEffect(() => {
    if (!enCurso) return;
    const t = setInterval(() => void cargar(true), REFRESCO_MS);
    return () => clearInterval(t);
  }, [enCurso, cargar]);

  async function cancelar() {
    setProcesando(true);
    setError(null);
    try {
      await cancelarPedido(idPedido);
      setEstado(await traerEstado(idPedido));
      void recargarPedidos();
    } catch (e) {
      setError(mensajeDeError(e, 'No se pudo cancelar el pedido.'));
    } finally {
      setProcesando(false);
    }
  }

  async function yaLlegue() {
    setProcesando(true);
    setError(null);
    try {
      await avisarLlegada(idPedido);
      setLlegue(true);
    } catch (e) {
      setError(mensajeDeError(e, 'No pudimos avisar a la sucursal.'));
    } finally {
      setProcesando(false);
    }
  }

  if (!idValido) {
    return (
      <div className="pantalla">
        <Vacio icono="buscar" titulo="No encontramos ese pedido" texto="Revisa el número o vuelve a tu historial.">
          <Link to="/pedidos" className="boton">Mis pedidos</Link>
        </Vacio>
      </div>
    );
  }
  if (error && !estado) return <div className="pantalla"><MensajeError mensaje={error} onReintentar={() => void cargar()} /></div>;
  if (!estado) return <Cargando texto="Buscando tu pedido…" />;

  const nombres = pedido?.orderDetails.map((d) => nombreDetalle(d, catalogo, productos)).join(' y ');
  const pagado = resumen?.paid ?? estadoNavegacion?.estadoPago === 'APPROVED';

  /* ---------- Confirmación ---------- */
  if (confirmacion) {
    return (
      <div className="pantalla pantalla--centrada">
        <div className="ilustracion fondo-verde" aria-hidden="true"><Icono nombre="vaso" tam={72} /></div>
        <h1 className="titulo-centro">¡Pedido <em>registrado!</em></h1>
        <p className="texto-ayuda texto-centro">Tu pedido fue enviado a la sucursal. Sigue su preparación y entrega desde el seguimiento.</p>
        <p className="texto-rojo">Tu número de pedido: {estado.id}</p>
        <section className="tarjeta tarjeta--relleno">
          {nombres && <p className="tarjeta__titulo">{nombres}</p>}
          <dl className="datos">
            {pedido && <div><dt>Modalidad</dt><dd>{pedido.deliveryMode === 'DELIVERY' ? 'A domicilio' : 'Recoger en mostrador'}</dd></div>}
            {pedido && <div><dt>Horario</dt><dd>{pedido.fulfillmentType === 'SCHEDULED' && pedido.scheduleTime
              ? new Date(pedido.scheduleTime).toLocaleTimeString('es-MX', { hour: 'numeric', minute: '2-digit' })
              : 'Lo antes posible'}</dd></div>}
            <div><dt>Pago</dt><dd>{pagado ? 'Aprobado' : 'Pendiente'}</dd></div>
            <div className="datos__total"><dt>Total</dt><dd>{dinero(estado.total, true)}</dd></div>
          </dl>
        </section>
        <p className="sello sello--verde"><Icono nombre="estrella" tam={14} /> Sumarás monedero cuando se entregue</p>
        <BotonPrincipal onClick={() => setConfirmacion(false)}>Ver seguimiento</BotonPrincipal>
        <button type="button" className="boton boton--borde boton--ancho" onClick={() => navegar('/inicio')}>Volver al inicio</button>
      </div>
    );
  }

  /* ---------- Seguimiento ---------- */
  const cancelado = estado.status === 'CANCELLED';
  const indice = PASOS.findIndex((p) => p.status === estado.status);
  const avance = cancelado ? 0 : (indice + 1) / PASOS.length;
  const [titulo, bajada] = TITULOS[estado.status];
  const recoger = pedido?.deliveryMode !== 'DELIVERY';

  return (
    <div className="pantalla pantalla--azul">
      <header className="barra-superior barra-superior--clara">
        <button type="button" className="boton-redondo" aria-label="Regresar" onClick={() => navegar('/pedidos')}>
          <Icono nombre="atras" />
        </button>
        <h1 className="barra-superior__titulo">Seguimiento</h1>
        <span className="barra-superior__acciones"><span className="etiqueta-clara">#{estado.id}</span></span>
      </header>

      <div className="anillo" style={{ ['--avance' as string]: avance }} role="progressbar" aria-valuemin={0} aria-valuemax={4} aria-valuenow={cancelado ? 0 : indice + 1} aria-label="Avance del pedido">
        <div className="anillo__centro">
          <Icono nombre={cancelado ? 'tache' : PASOS[Math.max(indice, 0)].icono} tam={64} />
        </div>
        {estado.status === 'READY' && <span className="anillo__listo"><Icono nombre="palomita" tam={22} /></span>}
      </div>
      <h2 className="titulo-claro">{titulo}</h2>
      <p className="texto-claro">{bajada}</p>

      <section className="panel-blanco">
        {!cancelado && (
          <ol className="pasos">
            {PASOS.map((p, i) => (
              <li key={p.status} className={`pasos__paso ${i < indice ? 'pasos__paso--hecho' : ''} ${i === indice ? 'pasos__paso--actual' : ''}`}>
                <span className="pasos__punto"><Icono nombre={i < indice || (i === indice && p.status === 'COMPLETED') ? 'palomita' : p.icono} tam={16} /></span>
                <span>{p.texto}</span>
              </li>
            ))}
          </ol>
        )}

        <div className="fila-opcion fila-opcion--arena">
          <span className="icono-caja fondo-verde"><Icono nombre={recoger ? 'tienda' : 'camion'} /></span>
          <span className="fila-opcion__texto">
            <strong>{recoger ? 'Recoger en mostrador' : 'Entrega a domicilio'}</strong>
            <small>
              {nombres ?? `Pedido #${estado.id}`} · {dinero(estado.total)} · {pagado ? 'Pagado' : 'Pago pendiente'}
            </small>
          </span>
        </div>

        {error && <p className="aviso aviso--error" role="alert">{error}</p>}

        {recoger && enCurso && (
          llegue ? (
            <p className="aviso aviso--exito"><Icono nombre="palomita" tam={16} /> Avisamos a la sucursal que ya llegaste.</p>
          ) : (
            <>
              <BotonPrincipal flecha={false} onClick={() => void yaLlegue()} disabled={procesando}>
                <Icono nombre="pin" tam={18} /> Ya llegué
              </BotonPrincipal>
              <p className="texto-ayuda texto-centro">Avísanos al llegar y lo dejamos listo justo a tiempo.</p>
            </>
          )
        )}

        {estado.status === 'PENDING' && (
          <button type="button" className="boton boton--borde-rojo boton--ancho" onClick={() => void cancelar()} disabled={procesando}>
            Cancelar pedido
          </button>
        )}

        {!enCurso && pedido && (
          <button type="button" className="boton boton--borde boton--ancho" disabled={repitiendo !== null} onClick={() => void repetir(pedido)}>
            <Icono nombre="repetir" tam={18} /> Repetir este pedido
          </button>
        )}
        {errorRepetir && <p className="aviso aviso--error">{errorRepetir}</p>}
        {resultado && (
          <div className="aviso aviso--info">
            <p>Agregado al carrito. Total estimado: {dinero(resultado.total)}</p>
            {resultado.warnings.map((w) => <p key={w}>{w}</p>)}
            <Link to="/carrito" className="enlace">Ver carrito →</Link>
          </div>
        )}
      </section>
    </div>
  );
}
