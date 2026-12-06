// Figma 22 · Mis pedidos: "En curso" (tarjeta azul con Seguir pedido) e
// "Historial" (tarjetas con Repetir).
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { Cargando } from '../../../compartido/componentes/Cargando.tsx';
import { MensajeError } from '../../../compartido/componentes/MensajeError.tsx';
import { BarraSuperior } from '../../../compartido/componentes/BarraSuperior.tsx';
import { Icono } from '../../../compartido/componentes/Icono.tsx';
import { Vacio } from '../../../compartido/componentes/Vacio.tsx';
import { FotoBebida } from '../../catalogo/componentes/FotoBebida.tsx';
import { usePedidos } from '../hooks/usePedidos.ts';
import { useRepetir } from '../hooks/useRepetir.ts';
import { useCatalogo } from '../../catalogo/hooks/useCatalogo.ts';
import { ETIQUETAS_ESTADO, claseEstado } from '../../../compartido/componentes/estados.ts';
import { nombreDetalle } from '../../../compartido/utilidades/nombres.ts';
import { dinero, fechaCorta } from '../../../compartido/utilidades/formato.ts';
import type { Pedido } from '../../../compartido/api/tipos.ts';

const EN_CURSO = ['PENDING', 'IN_PROGRESS', 'READY'];

export default function PaginaPedidos() {
  const navegar = useNavigate();
  const { lista, cargando, error, cargar } = usePedidos();
  const { catalogo, productos } = useCatalogo();
  const { repetir, repitiendo, error: errorRepetir } = useRepetir();
  const enCurso = lista.filter((p) => EN_CURSO.includes(p.status));
  const anteriores = lista.filter((p) => !EN_CURSO.includes(p.status));
  // Sin elección explícita se abre "En curso" sólo si hay algo en curso.
  const [elegida, setVista] = useState<'curso' | 'historial' | null>(null);
  const vista = elegida ?? (enCurso.length > 0 ? 'curso' : 'historial');

  const nombres = (p: Pedido) => p.orderDetails.map((d) => nombreDetalle(d, catalogo, productos)).join(', ');

  async function repetirYIr(p: Pedido) {
    if (await repetir(p)) navegar('/carrito');
  }

  if (cargando) return <Cargando texto="Buscando tus pedidos…" />;
  if (error) return <div className="pantalla"><MensajeError mensaje={error} onReintentar={() => void cargar()} /></div>;

  return (
    <div className="pantalla">
      <BarraSuperior titulo="Mis pedidos" atras="/perfil" />

      {lista.length === 0 ? (
        <Vacio icono="recibo" titulo="Aún no tienes pedidos" texto="Cuando hagas tu primer pedido podrás seguirlo desde aquí.">
          <Link to="/menu" className="boton">Hacer mi primer pedido</Link>
        </Vacio>
      ) : (
        <>
          <div className="segmentado segmentado--grande" role="tablist">
            <button type="button" role="tab" aria-selected={vista === 'curso'} className={vista === 'curso' ? 'activo' : ''} onClick={() => setVista('curso')}>
              En curso{enCurso.length > 0 ? ` (${enCurso.length})` : ''}
            </button>
            <button type="button" role="tab" aria-selected={vista === 'historial'} className={vista === 'historial' ? 'activo' : ''} onClick={() => setVista('historial')}>
              Historial
            </button>
          </div>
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
                  <Link to={`/pedidos/${p.id}`} className="boton">Seguir pedido</Link>
                </div>
              </article>
            ))
          )}

          {vista === 'historial' && (
            anteriores.length === 0 ? (
              <Vacio icono="recibo" titulo="Sin pedidos anteriores" texto="Los pedidos entregados o cancelados aparecen aquí." />
            ) : (
              <ul className="lista-pedidos">
                {anteriores.map((p) => {
                  const primera = catalogo?.beverages.find((b) => b.id === p.orderDetails[0]?.idBeverage);
                  return (
                    <li key={p.id} className="pedido-fila">
                      <Link to={`/pedidos/${p.id}`} className="pedido-fila__enlace">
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
