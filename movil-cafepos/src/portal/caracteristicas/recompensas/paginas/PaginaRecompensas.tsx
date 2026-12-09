// Figma 19–21 · mima rewards: tarjeta del monedero (se voltea para mostrar
// tu código de caja), cómo funciona y el historial con filtros.
import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useSesion } from '../../sesion/contexto/SesionContext.tsx';
import { usePedidos } from '../../pedidos/hooks/usePedidos.ts';
import { Cargando } from '../../../compartido/componentes/Cargando.tsx';
import { MensajeError } from '../../../compartido/componentes/MensajeError.tsx';
import { BarraSuperior } from '../../../compartido/componentes/BarraSuperior.tsx';
import { Icono } from '../../../compartido/componentes/Icono.tsx';
import { Vacio } from '../../../compartido/componentes/Vacio.tsx';
import { planDeCanje, traerMisPuntos, traerMovimientos } from '../servicios/recompensas.ts';
import { mensajeDeError } from '../../../compartido/api/errores.ts';
import { dinero, fechaCorta } from '../../../compartido/utilidades/formato.ts';
import type { MisPuntos, Movimiento, PlanRecompensa } from '../../../compartido/api/tipos.ts';

const TEXTO_MOVIMIENTO: Record<Movimiento['transactionType'], string> = {
  EARN: 'Compra',
  REDEEM: 'Uso',
  REVERSE: 'Reverso',
  ADJUST: 'Ajuste',
};

const PASOS_MONEDERO = [
  { icono: 'bolsa', titulo: 'Compra', texto: 'En la app o en sucursal' },
  { icono: 'estrella', titulo: 'Recibe monedero', texto: 'Se abona al entregarte tu pedido' },
  { icono: 'regalo', titulo: 'Úsalo como pago', texto: 'Actívalo en el checkout o en caja' },
];

type Filtro = 'todo' | 'abonos' | 'usos';

export default function PaginaRecompensas() {
  const { usuario, perfil } = useSesion();
  const pedidos = usePedidos().lista;
  const idClient = usuario?.idClient;
  const [params, setParams] = useSearchParams();
  const historial = params.get('vista') === 'historial';

  const [puntos, setPuntos] = useState<MisPuntos | null>(null);
  const [movimientos, setMovimientos] = useState<Movimiento[]>([]);
  const [cargando, setCargando] = useState(true);
  const [errorCarga, setErrorCarga] = useState<string | null>(null);
  const [volteada, setVolteada] = useState(false);
  const [filtro, setFiltro] = useState<Filtro>('todo');
  const [idPedido, setIdPedido] = useState('');
  const [plan, setPlan] = useState<PlanRecompensa | null>(null);
  const [errorPlan, setErrorPlan] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    if (!idClient) { setCargando(false); return; }
    setCargando(true);
    setErrorCarga(null);
    try {
      const [p, m] = await Promise.all([traerMisPuntos(idClient), traerMovimientos(idClient)]);
      setPuntos(p);
      setMovimientos(m);
    } catch (e) {
      setErrorCarga(mensajeDeError(e, 'No se pudo cargar tu monedero.'));
    } finally {
      setCargando(false);
    }
  }, [idClient]);

  // Reinicia la consulta cuando cambia el cliente.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void cargar(); }, [cargar]);

  async function verPlan() {
    if (!idPedido) return;
    setErrorPlan(null);
    setPlan(null);
    try {
      setPlan(await planDeCanje(Number(idPedido)));
    } catch (e) {
      setErrorPlan(mensajeDeError(e, 'No se pudo calcular el canje.'));
    }
  }

  if (!idClient) {
    return (
      <div className="pantalla">
        <Vacio icono="regalo" titulo="Inicia sesión para ver tu monedero" texto="Gana monedero en cada pedido y úsalo como pago.">
          <Link to="/entrar" className="boton">Iniciar sesión</Link>
        </Vacio>
      </div>
    );
  }
  if (cargando) return <Cargando texto="Contando tu monedero…" />;
  if (errorCarga) return <div className="pantalla"><MensajeError mensaje={errorCarga} onReintentar={() => void cargar()} /></div>;

  const saldo = puntos?.balance ?? 0;

  /* ---------- Historial del monedero ---------- */
  if (historial) {
    const visibles = movimientos.filter((m) =>
      filtro === 'todo' ? true : filtro === 'abonos' ? m.pointsEarned > 0 : m.pointsEarned < 0);
    return (
      <div className="pantalla">
        <BarraSuperior titulo="Historial del monedero" atras="/recompensas" />
        <div className="saldo-azul">
          <small>Saldo disponible</small>
          <strong>{dinero(saldo, true)}</strong>
        </div>
        <div className="chips" role="group" aria-label="Filtrar movimientos">
          {(['todo', 'abonos', 'usos'] as Filtro[]).map((f) => (
            <button key={f} type="button" className={`chip ${filtro === f ? 'chip--activo' : ''}`} onClick={() => setFiltro(f)}>
              {f === 'todo' ? 'Todo' : f === 'abonos' ? 'Abonos' : 'Usos'}
            </button>
          ))}
        </div>
        {visibles.length === 0 ? (
          <Vacio icono="reloj" titulo="Sin movimientos" texto={filtro === 'todo' ? 'Haz un pedido para empezar a juntar monedero.' : 'No hay movimientos de este tipo.'} />
        ) : (
          <ul className="lista-tarjetas">
            {visibles.map((m) => (
              <li key={m.id} className="movimiento">
                <span className="icono-circulo"><Icono nombre={m.pointsEarned >= 0 ? 'mas' : 'regalo'} tam={18} /></span>
                <span className="movimiento__texto">
                  <strong>{TEXTO_MOVIMIENTO[m.transactionType]}{m.idOrder ? ` · pedido #${m.idOrder}` : ''}</strong>
                  <small>{m.reason ? `${m.reason} · ` : ''}{fechaCorta(m.createdAt)}</small>
                </span>
                <strong className={m.pointsEarned >= 0 ? 'texto-azul' : 'texto-rojo'}>
                  {m.pointsEarned >= 0 ? '+' : '−'}{dinero(Math.abs(m.pointsEarned), true)}
                </strong>
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  }

  /* ---------- Rewards ---------- */
  const progreso = puntos && puntos.pointsPerReward > 0 ? Math.min(100, Math.round((saldo / puntos.pointsPerReward) * 100)) : 0;
  const codigo = perfil?.phoneNumber?.replace(/\D/g, '') || String(idClient).padStart(8, '0');

  return (
    <div className="pantalla">
      <BarraSuperior titulo="mima rewards">
        <button type="button" className="boton-redondo" aria-label="Historial del monedero" onClick={() => setParams({ vista: 'historial' })}>
          <Icono nombre="reloj" />
        </button>
      </BarraSuperior>

      <button type="button" className={`monedero ${volteada ? 'monedero--volteada' : ''}`} onClick={() => setVolteada(!volteada)}
        aria-label={volteada ? 'Ver saldo del monedero' : 'Ver mi código para caja'}>
        {volteada ? (
          <span className="monedero__reverso">
            <span className="monedero__codigo-icono" aria-hidden="true"><Icono nombre="codigo" tam={56} /></span>
            <span>
              <small>TU CÓDIGO</small>
              <strong>{codigo.replace(/(\d{4})(?=\d)/g, '$1 ')}</strong>
              <span>Dilo en caja para acumular o usar tu monedero.</span>
              <em><Icono nombre="repetir" tam={14} /> Voltear tarjeta</em>
            </span>
          </span>
        ) : (
          <span className="monedero__frente">
            <span className="monedero__marca">mima</span>
            <small>TU MONEDERO</small>
            <strong>{dinero(saldo, true)}</strong>
            {puntos && puntos.pointsPerReward > 0 && (
              <span className="monedero__barra" aria-hidden="true"><span style={{ width: `${progreso}%` }} /></span>
            )}
            <span className="monedero__pie">
              <span>{puntos?.canRedeem ? '¡Ya puedes canjear!' : puntos ? `Te faltan ${dinero(puntos.missing)} para canjear` : 'Sin programa activo'}</span>
              <em><Icono nombre="codigo" tam={14} /> Ver código</em>
            </span>
          </span>
        )}
      </button>
      <p className="texto-ayuda texto-centro">Toca la tarjeta para {volteada ? 'volver al frente' : 'ver tu código'}</p>

      <div className="tarjeta-azul">
        <strong>Ganas monedero en cada pedido</strong>
        <small>Se abona cuando la sucursal marca tu pedido como entregado.</small>
      </div>

      <h2 className="subtitulo">Cómo funciona tu monedero</h2>
      <ul className="lista-tarjetas">
        {PASOS_MONEDERO.map((p) => (
          <li key={p.titulo} className="paso-monedero">
            <span className="icono-caja fondo-arena"><Icono nombre={p.icono} /></span>
            <span><strong>{p.titulo}</strong><small>{p.texto}</small></span>
          </li>
        ))}
      </ul>

      {pedidos.length > 0 && (
        <details className="tarjeta tarjeta--relleno plegable">
          <summary>¿Cuánto se descuenta en un pedido?</summary>
          <div className="fila-busqueda">
            <select className="entrada-select" value={idPedido} onChange={(e) => { setIdPedido(e.target.value); setPlan(null); }} aria-label="Pedido">
              <option value="">Elige un pedido…</option>
              {pedidos.map((p) => <option value={p.id} key={p.id}>Pedido #{p.id} · {dinero(p.total)}</option>)}
            </select>
            <button type="button" className="boton" onClick={() => void verPlan()} disabled={!idPedido}>Calcular</button>
          </div>
          {errorPlan && <p className="aviso aviso--error">{errorPlan}</p>}
          {plan && <p className="aviso aviso--exito">Se descontarían {dinero(plan.puntosADescontar)}. Saldo nuevo: {dinero(plan.saldoNuevo)}.</p>}
        </details>
      )}
    </div>
  );
}
