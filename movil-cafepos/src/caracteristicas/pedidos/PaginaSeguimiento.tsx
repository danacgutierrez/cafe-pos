// Adaptado de frontend-cafepos/PaginaSeguimiento.tsx: pasos, detalle y llegada.
// No replica checkout, repetición, pagos ni cancelación opcional.
import type { Catalogo, Pedido, Producto } from '../../compartido/api/tipos.ts';
import { Icono } from '../../compartido/componentes/Icono.tsx';
import { dinero, etiquetaPersonalizacion, fechaCorta } from '../../compartido/utilidades/formato.ts';
import { nombreDetalle } from '../../compartido/utilidades/nombres.ts';
import { enCurso, ETIQUETAS_ESTADO, PASOS, puedeAvisarLlegada } from './modelo.ts';

interface Props {
  pedido: Pedido;
  catalogo: Catalogo | null;
  productos: Producto[];
  enviando: boolean;
  deshabilitado: boolean;
  errorLlegada: string;
  onLlegada: () => void;
}

export function PaginaSeguimiento({ pedido, catalogo, productos, enviando, deshabilitado, errorLlegada, onLlegada }: Props) {
  const indice = PASOS.findIndex((p) => p.status === pedido.status);
  const recoger = pedido.deliveryMode === 'PICKUP';
  return (
    <article className="tarjeta seguimiento">
      <div className="pedido-cabecera">
        <h2>Pedido #{pedido.id}</h2>
        <span className={`insignia estado-${pedido.status.toLowerCase()}`}>{ETIQUETAS_ESTADO[pedido.status] ?? pedido.status}</span>
      </div>
      <p>{fechaCorta(pedido.createdAt)}</p>
      {indice >= 0 && (
        <ol className="pasos" aria-label="Avance del pedido">
          {PASOS.map((paso, i) => (
            <li key={paso.status} className={i <= indice ? 'paso-hecho' : ''} aria-current={i === indice ? 'step' : undefined}>
              <Icono nombre={i < indice || (i === indice && paso.status === 'COMPLETED') ? 'palomita' : paso.icono} />
              <span>{paso.texto}</span>
            </li>
          ))}
        </ol>
      )}
      {pedido.status === 'READY' && <p className="aviso exito" role="status">
        {recoger ? '¡Tu pedido está listo! Pasa por él a la sucursal.' : '¡Tu pedido está listo para entrega a domicilio!'}
      </p>}
      {['CANCELLED', 'REJECTED'].includes(pedido.status) && <p className="aviso">
        Este pedido está {pedido.status === 'REJECTED' ? 'rechazado' : 'cancelado'}. Consulta con la sucursal cualquier duda sobre tu pago.
      </p>}
      <h3>Detalle de tu pedido</h3>
      <ul className="detalle-lineas">
        {pedido.orderDetails.map((d) => (
          <li key={d.id}>
            <div>
              <strong>{d.quantity} × {nombreDetalle(d, catalogo, productos)}</strong>
              {d.customization && <small>{etiquetaPersonalizacion(d.customization, catalogo)}</small>}
              {d.customization?.note && <small>Nota: {d.customization.note}</small>}
              <small>{dinero(d.price, true)} por unidad</small>
            </div>
            <span>{dinero(d.quantity * d.price, true)}</span>
          </li>
        ))}
      </ul>
      <dl className="datos-pedido">
        <div><dt>Modalidad</dt><dd>{recoger ? 'Recoger en mostrador' : 'A domicilio'}</dd></div>
        <div><dt>Horario</dt><dd>{pedido.fulfillmentType === 'SCHEDULED' && pedido.scheduleTime
          ? new Date(pedido.scheduleTime).toLocaleString('es-MX') : 'Lo antes posible'}</dd></div>
        {pedido.deliveryFee > 0 && <div><dt>Envío</dt><dd>{dinero(pedido.deliveryFee, true)}</dd></div>}
        <div className="total-pedido"><dt>Total</dt><dd>{dinero(pedido.total, true)}</dd></div>
      </dl>
      {pedido.notes && <p>Notas: {pedido.notes}</p>}
      {!recoger && pedido.deliveryNotes && <p>Indicaciones de entrega: {pedido.deliveryNotes}</p>}
      {errorLlegada && <p className="aviso error" role="alert">{errorLlegada}</p>}
      {recoger && pedido.arrivedAt && <p className="aviso exito" role="status">
        Avisamos a la sucursal que ya llegaste · {fechaCorta(pedido.arrivedAt)}.
      </p>}
      {puedeAvisarLlegada(pedido) && (
        <>
          <button className="boton principal" disabled={deshabilitado || enviando} onClick={onLlegada}>
            {enviando ? 'Avisando a la sucursal…' : 'Ya llegué'}
          </button>
          <p className="nota">Toca el botón solo cuando estés en la sucursal.</p>
        </>
      )}
      {!recoger && enCurso(pedido) && <p className="nota">La llegada solo aplica a pedidos para recoger.</p>}
    </article>
  );
}
