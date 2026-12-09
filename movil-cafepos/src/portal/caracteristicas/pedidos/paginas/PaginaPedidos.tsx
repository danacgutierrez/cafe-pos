// Figma 22 · Mis pedidos: "En curso" (tarjeta azul con Seguir pedido) e
// "Historial" (tarjetas con Repetir).
import { Link, useNavigate } from 'react-router';
import { Cargando } from '../../../compartido/componentes/Cargando.tsx';
import { MensajeError } from '../../../compartido/componentes/MensajeError.tsx';
import { BarraSuperior } from '../../../compartido/componentes/BarraSuperior.tsx';
import { Icono } from '../../../compartido/componentes/Icono.tsx';
import { Vacio } from '../../../compartido/componentes/Vacio.tsx';
import { FotoBebida } from '../../catalogo/componentes/FotoBebida.tsx';
import { useSeguimiento } from '../../../SeguimientoNativo.tsx';
import { useRepetir } from '../hooks/useRepetir.ts';
import { useCatalogo } from '../../catalogo/hooks/useCatalogo.ts';
import { ETIQUETAS_ESTADO, claseEstado } from '../../../compartido/componentes/estados.ts';
import { nombreDetalle } from '../../../compartido/utilidades/nombres.ts';
import { dinero, fechaCorta } from '../../../compartido/utilidades/formato.ts';
import type { Pedido } from '../../../compartido/api/tipos.ts';

const EN_CURSO = ['PENDING', 'IN_PROGRESS', 'READY'];

export default function PaginaPedidos({ vista = 'curso' }: { vista?: 'curso' | 'historial' }) {
  const navegar = useNavigate();
  const { lista, cargando, error, actualizar, actualizado, enviando } = useSeguimiento();
  const { catalogo, productos } = useCatalogo();
  const { repetir, repitiendo, error: errorRepetir } = useRepetir();
  const enCurso = lista.filter((p) => EN_CURSO.includes(p.status));
  const anteriores = lista.filter((p) => !EN_CURSO.includes(p.status));

  const nombres = (p: Pedido) => p.orderDetails.map((d) => nombreDetalle(d, catalogo, productos)).join(', ');

  async function repetirYIr(p: Pedido) {
    if (await repetir(p)) navegar('/carrito');
  }

  if (cargando && !actualizado) return <Cargando texto="Buscando tus pedidos…" />;

  return (
    <div className="pantalla">
      <BarraSuperior titulo={vista === 'curso' ? 'Seguimiento' : 'Historial de pedidos'} atras="/perfil" />
      <div className="segmentado segmentado--grande">
        <Link to="/seguimiento" className={vista === 'curso' ? 'activo' : ''} aria-current={vista === 'curso' ? 'page' : undefined}>En curso ({enCurso.length})</Link>
        <Link to="/historial" className={vista === 'historial' ? 'activo' : ''} aria-current={vista === 'historial' ? 'page' : undefined}>Historial</Link>
      </div>
      <button className="boton boton--borde" disabled={cargando || enviando !== null} onClick={actualizar}>
        {cargando ? 'Actualizando…' : 'Actualizar pedidos'}
      </button>
      <p className="texto-ayuda" role="status">
        {actualizado ? `Última actualización: ${actualizado.toLocaleTimeString('es-MX')}. ` : ''}
        Consulta automática cada 15 segundos mientras la app está activa.
      </p>
      {error && <MensajeError mensaje={error} onReintentar={actualizar} />}
      {error && actualizado && <p className="aviso">Mostramos la última consulta exitosa; los datos pueden haber cambiado.</p>}

      {lista.length === 0 && !error ? (
        <Vacio icono="recibo" titulo="Aún no tienes pedidos" texto="Cuando hagas tu primer pedido podrás seguirlo desde aquí.">
          <Link to="/menu" className="boton">Hacer mi primer pedido</Link>
        </Vacio>
      ) : (
        <>
          {errorRepetir && <p className="aviso aviso--error">{errorRepetir}</p>}

          {vista === 'curso' && (
            enCurso.length === 0 ? (
              <Vacio icono="taza" titulo="Nada en preparación" texto="Cuando pidas algo, aquí verás cómo va.">
                <Link to="/menu" className="boton">Ordenar</Link>
              </Vacio>
            ) : enCurso.map((p) => (
              <article key={p.id} className="pedido-curso">
                <div className="pedido-curso__fila">
                  <span className={`estado ${claseEstado(p.status)}`}>{ETIQUETAS_ESTADO[p.status]}</span>
                  <small>{fechaCorta(p.createdAt)}</small>
                </div>
                <p>{nombres(p)} · {p.deliveryMode === 'DELIVERY' ? 'A domicilio' : 'Recoger en mostrador'}</p>
                <div className="pedido-curso__fila">
                  <strong className="precio-grande">{dinero(p.total)}</strong>
                  <Link to={`/pedidos/${p.id}`} state={{ origen: '/seguimiento' }} className="boton">Seguir pedido #{p.id}</Link>
                </div>
              </article>
            ))
          )}

          {vista === 'historial' && (
            anteriores.length === 0 ? (
              <Vacio icono="recibo" titulo="Sin pedidos anteriores" texto="Los pedidos entregados, cancelados o rechazados aparecen aquí." />
            ) : (
              <ul className="lista-pedidos">
                {anteriores.map((p) => {
                  const primera = catalogo?.beverages.find((b) => b.id === p.orderDetails[0]?.idBeverage);
                  return (
                    <li key={p.id} className="pedido-fila">
                      <Link to={`/pedidos/${p.id}`} state={{ origen: '/historial' }} className="pedido-fila__enlace" aria-label={`Ver detalle del pedido #${p.id}`}>
                        <FotoBebida idDrinkType={primera?.idDrinkType} imagen={primera?.imageUrl} producto={!primera} chica />
                        <span>
                          <strong>{fechaCorta(p.createdAt)}</strong>
                          <small>{nombres(p)}</small>
                          <em className={p.status === 'CANCELLED' ? 'texto-rojo' : ''}>{dinero(p.total)} · {p.status === 'COMPLETED' ? 'Entregado' : ETIQUETAS_ESTADO[p.status]}</em>
                        </span>
                      </Link>
                      <button type="button" className="pastilla pastilla--azul" disabled={repitiendo !== null} onClick={() => void repetirYIr(p)}>
                        <Icono nombre="repetir" tam={16} /> {repitiendo === p.id ? '…' : 'Repetir'}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )
          )}
        </>
      )}
    </div>
  );
}
