// Figma 14–15 · Checkout: modalidad, resumen plegable, horario (ahora o
// programado con chips de hora), monedero, método de pago y total fijo.
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { useSesion } from '../../sesion/contexto/SesionContext.tsx';
import { subtotal, totalUnidades, useCarrito } from '../../carrito/estado/carrito.ts';
import { MODALIDADES, usePreferencias } from '../../preferencias/preferencias.ts';
import { usePedidos } from '../hooks/usePedidos.ts';
import { crearPedido } from '../servicios/pedidos.ts';
import { pagar } from '../../pagos/servicios/pagos.ts';
import { traerMisPuntos } from '../../recompensas/servicios/recompensas.ts';
import { erroresDelServicio, mensajeDeError } from '../../../compartido/api/errores.ts';
import type { ErroresCampo } from '../../../compartido/api/errores.ts';
import { BarraSuperior } from '../../../compartido/componentes/BarraSuperior.tsx';
import { BotonPrincipal } from '../../../compartido/componentes/BotonPrincipal.tsx';
import { HojaModalidad } from '../../../compartido/componentes/HojaModalidad.tsx';
import { Icono } from '../../../compartido/componentes/Icono.tsx';
import { Vacio } from '../../../compartido/componentes/Vacio.tsx';
import { dinero } from '../../../compartido/utilidades/formato.ts';
import type { CrearPedido, DetalleNuevo, FulfillmentType, MisPuntos, PaymentMethod } from '../../../compartido/api/tipos.ts';

const METODOS: { valor: PaymentMethod; titulo: string; detalle: string; icono: string }[] = [
  { valor: 'CARD', titulo: 'Tarjeta', detalle: 'Pago de prueba, se aprueba al momento', icono: 'tarjeta' },
  { valor: 'CASH', titulo: 'Efectivo', detalle: 'Pagas al recoger', icono: 'efectivo' },
  { valor: 'TRANSFER', titulo: 'Transferencia', detalle: 'Depósito bancario', icono: 'banco' },
];

// Horarios cada 15 min: hoy desde ahora + 20 min (mínimo del Figma) hasta las
// 21:00; mañana de 8:00 a 21:00.
function horarios(dia: 0 | 1): Date[] {
  const inicio = new Date();
  if (dia === 0) {
    inicio.setMinutes(inicio.getMinutes() + 20);
    inicio.setMinutes(Math.ceil(inicio.getMinutes() / 15) * 15, 0, 0);
  } else {
    inicio.setDate(inicio.getDate() + 1);
    inicio.setHours(8, 0, 0, 0);
  }
  const fin = new Date(inicio);
  fin.setHours(21, 0, 0, 0);
  const lista: Date[] = [];
  for (const h = new Date(inicio); h <= fin && lista.length < 12; h.setMinutes(h.getMinutes() + 15)) lista.push(new Date(h));
  return lista;
}

const hora = (d: Date) => d.toLocaleTimeString('es-MX', { hour: 'numeric', minute: '2-digit' });

export default function PaginaCheckout() {
  const { usuario } = useSesion();
  const navegar = useNavigate();
  const agregarPedido = usePedidos().agregar;
  const { items, vaciar } = useCarrito();
  const modalidad = usePreferencias((s) => s.modalidad);
  const total = subtotal(items);

  const [hoja, setHoja] = useState(false);
  const [resumenAbierto, setResumenAbierto] = useState(false);
  const [fulfillmentType, setFulfillmentType] = useState<FulfillmentType>('IMMEDIATE');
  const [dia, setDia] = useState<0 | 1>(0);
  const [horario, setHorario] = useState<string | null>(null);
  const [notes, setNotes] = useState('');
  const [deliveryNotes, setDeliveryNotes] = useState('');
  const [usePoints, setUsePoints] = useState(false);
  const [puntos, setPuntos] = useState<MisPuntos | null>(null);
  const [method, setMethod] = useState<PaymentMethod>('CARD');
  const [errores, setErrores] = useState<ErroresCampo>({});
  const [errorGeneral, setErrorGeneral] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  const opcionesHora = useMemo(() => horarios(dia), [dia]);

  useEffect(() => {
    if (!usuario?.idClient) return;
    traerMisPuntos(usuario.idClient).then(setPuntos).catch(() => setPuntos(null));
  }, [usuario?.idClient]);

  if (!usuario?.idClient) {
    return (
      <div className="pantalla">
        <Vacio icono="persona" titulo="Necesitas una cuenta" texto="Entra para confirmar tu pedido y ganar monedero.">
          <Link to="/entrar" className="boton">Iniciar sesión</Link>
        </Vacio>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="pantalla">
        <BarraSuperior titulo="Checkout" atras="/menu" />
        <Vacio icono="bolsa" titulo="No hay nada que pagar" texto="Tu carrito está vacío, así que no hay pedido que confirmar.">
          <Link to="/menu" className="boton">Ir al menú</Link>
        </Vacio>
      </div>
    );
  }

  const unidades = totalUnidades(items);
  const elegida = horario ? new Date(horario) : null;

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setErrorGeneral(null);
    const locales: ErroresCampo = {};
    if (fulfillmentType === 'SCHEDULED' && !horario) locales.scheduleTime = 'Elige la hora en que quieres tu pedido.';
    if (modalidad === 'DELIVERY' && !deliveryNotes.trim()) locales.deliveryNotes = 'Escribe la dirección de entrega.';
    setErrores(locales);
    if (Object.keys(locales).length > 0) return;

    setEnviando(true);
    try {
      const details: DetalleNuevo[] = items.map((item) =>
        item.tipo === 'bebida'
          ? { idBeverage: item.id, quantity: item.cantidad, customization: item.personalizacion }
          : { idProduct: item.id, quantity: item.cantidad },
      );
      const dto: CrearPedido = {
        idClient: usuario!.idClient!,
        details,
        deliveryMode: modalidad,
        fulfillmentType,
        notes: notes.trim() || undefined,
        deliveryNotes: deliveryNotes.trim() || undefined,
        usePoints,
        ...(fulfillmentType === 'SCHEDULED' && horario ? { scheduleTime: horario } : {}),
      };
      const pedido = await crearPedido(dto);
      const pago = await pagar({ idOrder: pedido.id, method });
      agregarPedido(pedido);
      vaciar();
      navegar(`/pedidos/${pedido.id}`, { replace: true, state: { recienCreado: true, estadoPago: pago.status } });
    } catch (e) {
      const delServicio = erroresDelServicio(e, ['scheduleTime', 'notes', 'deliveryNotes']);
      setErrores(delServicio);
      if (Object.keys(delServicio).length === 0) setErrorGeneral(mensajeDeError(e, 'No se pudo completar el pedido.'));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <form className="pantalla pantalla--con-pie" onSubmit={enviar} noValidate>
      <BarraSuperior titulo="Checkout" atras="/carrito" />

      <button type="button" className="tarjeta fila-opcion" onClick={() => setHoja(true)}>
        <span className="icono-caja fondo-azul"><Icono nombre={MODALIDADES[modalidad].icono} /></span>
        <span className="fila-opcion__texto"><strong>{MODALIDADES[modalidad].titulo}</strong><small>{MODALIDADES[modalidad].detalle}</small></span>
        <em className="enlace">Cambiar</em>
      </button>

      {modalidad === 'DELIVERY' && (
        <div className="bloque">
          <label className={`entrada ${errores.deliveryNotes ? 'entrada--invalida' : ''}`}>
            <Icono nombre="pin" tam={18} />
            <input placeholder="Calle, número, colonia y referencias" value={deliveryNotes} maxLength={200}
              aria-label="Dirección de entrega" aria-invalid={Boolean(errores.deliveryNotes)}
              onChange={(e) => { setDeliveryNotes(e.target.value); setErrores((a) => ({ ...a, deliveryNotes: undefined })); }} />
          </label>
          {errores.deliveryNotes && <p className="campo__error" role="alert">{errores.deliveryNotes}</p>}
        </div>
      )}

      <section className="tarjeta">
        <button type="button" className="fila-opcion" aria-expanded={resumenAbierto} onClick={() => setResumenAbierto(!resumenAbierto)}>
          <span className="icono-caja fondo-azul"><Icono nombre="bolsa" /></span>
          <span className="fila-opcion__texto">
            <strong>Resumen del pedido</strong>
            <small>{unidades} {unidades === 1 ? 'producto' : 'productos'} · Toca para ver el detalle</small>
          </span>
          <Icono nombre={resumenAbierto ? 'arriba' : 'abajo'} />
        </button>
        {resumenAbierto && (
          <ul className="resumen-lineas">
            {items.map((i) => (
              <li key={i.clave}><span>{i.cantidad}× {i.nombre}</span><span>{dinero(i.cantidad * i.precioUnitario)}</span></li>
            ))}
          </ul>
        )}
      </section>

      <h2 className="subtitulo">Horario</h2>
      <div className="segmentado segmentado--grande" role="radiogroup" aria-label="Horario">
        <button type="button" role="radio" aria-checked={fulfillmentType === 'IMMEDIATE'} className={fulfillmentType === 'IMMEDIATE' ? 'activo' : ''}
          onClick={() => { setFulfillmentType('IMMEDIATE'); setErrores((a) => ({ ...a, scheduleTime: undefined })); }}>Lo antes posible</button>
        <button type="button" role="radio" aria-checked={fulfillmentType === 'SCHEDULED'} className={fulfillmentType === 'SCHEDULED' ? 'activo' : ''}
          onClick={() => setFulfillmentType('SCHEDULED')}>Programar</button>
      </div>

      {fulfillmentType === 'SCHEDULED' && (
        <section className="tarjeta tarjeta--relleno">
          <p className="etiqueta-chica">Día</p>
          <div className="chips chips--chicos">
            {(['Hoy', 'Mañana'] as const).map((t, i) => (
              <button key={t} type="button" className={`chip ${dia === i ? 'chip--activo' : ''}`} onClick={() => { setDia(i as 0 | 1); setHorario(null); }}>{t}</button>
            ))}
          </div>
          <p className="etiqueta-chica">Hora de entrega</p>
          {opcionesHora.length === 0 ? (
            <p className="texto-ayuda">Ya no hay horarios para hoy. Elige mañana.</p>
          ) : (
            <div className="chips chips--chicos">
              {opcionesHora.map((h) => (
                <button key={h.toISOString()} type="button" className={`chip ${horario === h.toISOString() ? 'chip--activo' : ''}`}
                  onClick={() => { setHorario(h.toISOString()); setErrores((a) => ({ ...a, scheduleTime: undefined })); }}>
                  {hora(h)}
                </button>
              ))}
            </div>
          )}
          {errores.scheduleTime
            ? <p className="campo__error" role="alert">{errores.scheduleTime}</p>
            : <p className="texto-ayuda">Tendremos tu pedido listo a esa hora. Mínimo 20 min de anticipación.</p>}
        </section>
      )}

      <label className="tarjeta fila-opcion fila-opcion--interruptor">
        <span className="icono-caja fondo-verde"><Icono nombre="regalo" /></span>
        <span className="fila-opcion__texto">
          <strong>Usar mi monedero</strong>
          <small>
            {!puntos
              ? 'Consultando saldo…'
              : puntos.canRedeem
                ? `Saldo ${dinero(puntos.balance, true)} · canjea tu recompensa en este pedido`
                : `Saldo ${dinero(puntos.balance, true)} · te faltan ${dinero(puntos.missing)} para canjear`}
          </small>
        </span>
        <input type="checkbox" role="switch" className="interruptor" checked={usePoints} disabled={!puntos?.canRedeem}
          onChange={(e) => setUsePoints(e.target.checked)} />
      </label>

      <label className="entrada">
        <Icono nombre="lapiz" tam={18} />
        <input placeholder="Notas para el barista (opcional)" value={notes} maxLength={200} aria-label="Notas para el barista"
          aria-invalid={Boolean(errores.notes)} onChange={(e) => setNotes(e.target.value)} />
      </label>
      {errores.notes && <p className="campo__error" role="alert">{errores.notes}</p>}

      <h2 className="subtitulo">Método de pago</h2>
      <section className="tarjeta tarjeta--lista" role="radiogroup" aria-label="Método de pago">
        {METODOS.map((m) => (
          <label key={m.valor} className={`fila-opcion ${method === m.valor ? 'fila-opcion--activa' : ''}`}>
            <span className="icono-caja fondo-azul"><Icono nombre={m.icono} /></span>
            <span className="fila-opcion__texto"><strong>{m.titulo}</strong><small>{m.detalle}</small></span>
            <input type="radio" name="metodo" className="radio-circulo" checked={method === m.valor} onChange={() => setMethod(m.valor)} />
          </label>
        ))}
      </section>

      <div className="desglose">
        <div><span>Subtotal</span><span>{dinero(total)}</span></div>
        {usePoints && <div><span>Monedero</span><span>Se aplica al confirmar</span></div>}
      </div>
      {errorGeneral && <p className="aviso aviso--error" role="alert">{errorGeneral}</p>}

      <div className="pie-fijo">
        <div className="fila-total fila-total--grande"><span>Total</span><strong>{dinero(total)}</strong></div>
        <BotonPrincipal type="submit" disabled={enviando}>
          {enviando
            ? 'Procesando…'
            : fulfillmentType === 'SCHEDULED' && elegida
              ? `Programar para ${hora(elegida)}`
              : `Confirmar pedido · ${dinero(total)}`}
        </BotonPrincipal>
        <p className="texto-ayuda texto-centro">El total final lo confirma la sucursal al recibir tu pedido.</p>
      </div>

      {hoja && <HojaModalidad onCerrar={() => setHoja(false)} />}
    </form>
  );
}
