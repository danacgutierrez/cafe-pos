// Adaptación de frontend-cafepos/PaginaPedidos.tsx: activos e historial compacto.
import { useEffect, useState } from 'react';
import { Cargando } from '../../compartido/componentes/Cargando.tsx';
import { MensajeError } from '../../compartido/componentes/MensajeError.tsx';
import { Vacio } from '../../compartido/componentes/Vacio.tsx';
import { dinero, fechaCorta } from '../../compartido/utilidades/formato.ts';
import { nombreDetalle } from '../../compartido/utilidades/nombres.ts';
import { ETIQUETAS_ESTADO, enCurso } from './modelo.ts';
import { usePedidos } from './usePedidos.ts';
import { PaginaSeguimiento } from './PaginaSeguimiento.tsx';
import './pedidos.css';

function leerPedido(): string | null {
  return new URLSearchParams(window.location.hash.split('?')[1] ?? '').get('pedido');
}

export function PaginaPedidos({ datos, historial }: { datos: ReturnType<typeof usePedidos>; historial: boolean }) {
  const [seleccion, setSeleccion] = useState(leerPedido);
  useEffect(() => {
    const cambiar = () => setSeleccion(leerPedido());
    window.addEventListener('hashchange', cambiar);
    return () => window.removeEventListener('hashchange', cambiar);
  }, []);
  const ruta = historial ? '#/historial' : '#/inicio';
  const pedido = datos.lista.find((p) => String(p.id) === seleccion);
  const lista = datos.lista.filter((p) => historial ? !enCurso(p) : enCurso(p));
  return (
    <section className="pedidos" aria-label={historial ? 'Historial de pedidos' : 'Pedidos activos'}>
      <div className="barra-pedidos">
        {seleccion !== null ? <a className="boton secundario" href={ruta}>Volver a {historial ? 'historial' : 'activos'}</a>
          : <h2>{historial ? 'Pedidos anteriores' : 'Pedidos activos'}</h2>}
        <button className="boton secundario" disabled={datos.cargando || datos.enviando !== null} onClick={datos.actualizar}>
          {datos.cargando ? 'Actualizando…' : 'Actualizar'}
        </button>
      </div>
      <p className="nota" role="status">
        {datos.actualizado ? `Última actualización: ${datos.actualizado.toLocaleTimeString('es-MX')}` : 'Consultando a la cafetería.'}
        {' '}Consulta automática cada 15 segundos con la app activa. También puedes usar Actualizar.
      </p>
      {datos.error && <MensajeError mensaje={datos.error} onReintentar={datos.enviando === null ? datos.actualizar : undefined} />}
      {datos.error && datos.actualizado && <p className="aviso">Los datos visibles son de la última consulta exitosa y pueden haber cambiado.</p>}
      {datos.avisoCatalogo && <p className="aviso">{datos.avisoCatalogo}</p>}
      {datos.cargando && <Cargando texto="Buscando tus pedidos…" />}
      {!datos.cargando && !datos.error && seleccion !== null && !pedido && (
        <Vacio icono="buscar" titulo="Pedido no disponible" texto="No encontramos este pedido entre los de tu cuenta. Vuelve a la lista o actualiza." />
      )}
      {pedido && <PaginaSeguimiento key={pedido.id} pedido={pedido} catalogo={datos.catalogo} productos={datos.productos}
        deshabilitado={Boolean(datos.error) || datos.cargando}
        enviando={datos.enviando !== null} errorLlegada={datos.idLlegada === pedido.id ? datos.errorLlegada : ''}
        onLlegada={() => { if (!datos.error && !datos.cargando) void datos.yaLlegue(pedido.id); }} />}
      {seleccion === null && !datos.cargando && !datos.error && lista.length === 0 && (
        <Vacio icono={historial ? 'recibo' : 'taza'} titulo={historial ? 'Sin pedidos anteriores' : 'No tienes pedidos activos'}
          texto={historial ? 'Los pedidos entregados, cancelados o rechazados aparecerán aquí.' : 'Haz tu pedido desde el portal y consulta aquí cómo va.'}>
          <a className="boton secundario" href={historial ? '#/inicio' : '#/historial'}>{historial ? 'Ver activos' : 'Ver historial'}</a>
        </Vacio>
      )}
      {seleccion === null && lista.length > 0 && (
        <ul className="lista-pedidos">
          {lista.map((p) => (
            <li key={p.id}>
              <article className={`tarjeta ${historial ? 'pedido-historial' : 'pedido-activo'}`}>
                <div className="pedido-cabecera">
                  <h3>Pedido #{p.id}</h3>
                  <span className={`insignia estado-${p.status.toLowerCase()}`}>{ETIQUETAS_ESTADO[p.status] ?? p.status}</span>
                </div>
                <p className="nota">{fechaCorta(p.createdAt)} · {p.deliveryMode === 'PICKUP' ? 'Recoger' : 'A domicilio'}</p>
                <p>{p.orderDetails.map((d) => `${d.quantity} × ${nombreDetalle(d, datos.catalogo, datos.productos)}`).join(', ')}</p>
                <div className="pedido-cabecera">
                  <strong>{dinero(p.total, true)}</strong>
                  <a className="boton principal" href={`${ruta}?pedido=${p.id}`} aria-label={`${historial ? 'Ver detalle' : 'Seguir pedido'} #${p.id}`}>
                    {historial ? 'Ver detalle' : 'Seguir pedido'}
                  </a>
                </div>
              </article>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
