// Figma 13 · Tu pedido: modalidad arriba, tarjetas con cantidad y total fijo abajo.
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useSesion } from '../../sesion/contexto/SesionContext.tsx';
import { useCatalogo } from '../../catalogo/hooks/useCatalogo.ts';
import { MODALIDADES, usePreferencias } from '../../preferencias/preferencias.ts';
import { subtotal, totalUnidades, useCarrito } from '../estado/carrito.ts';
import { BarraSuperior } from '../../../compartido/componentes/BarraSuperior.tsx';
import { BotonPrincipal } from '../../../compartido/componentes/BotonPrincipal.tsx';
import { HojaModalidad } from '../../../compartido/componentes/HojaModalidad.tsx';
import { Icono } from '../../../compartido/componentes/Icono.tsx';
import { Vacio } from '../../../compartido/componentes/Vacio.tsx';
import { FotoBebida } from '../../catalogo/componentes/FotoBebida.tsx';
import { dinero, etiquetaPersonalizacion } from '../../../compartido/utilidades/formato.ts';

export default function PaginaCarrito() {
  const navegar = useNavigate();
  const { usuario } = useSesion();
  const { catalogo } = useCatalogo();
  const { items, cambiarCantidad, quitar, vaciar } = useCarrito();
  const modalidad = usePreferencias((s) => s.modalidad);
  const [hoja, setHoja] = useState(false);
  const total = subtotal(items);
  const unidades = totalUnidades(items);

  if (items.length === 0) {
    return (
      <div className="pantalla">
        <BarraSuperior titulo="Tu pedido" atras="/menu" />
        <Vacio icono="bolsa" titulo="Tu carrito está vacío" texto="Agrega algo rico desde el menú para empezar.">
          <Link to="/menu" className="boton">Explorar el menú</Link>
        </Vacio>
      </div>
    );
  }

  return (
    <div className="pantalla pantalla--con-pie">
      <BarraSuperior titulo="Tu pedido" atras="/menu">
        <button type="button" className="enlace enlace--peligro" onClick={vaciar}>Vaciar</button>
      </BarraSuperior>

      <button type="button" className="banda-modalidad" onClick={() => setHoja(true)}>
        <Icono nombre={MODALIDADES[modalidad].icono} />
        <span><strong>{MODALIDADES[modalidad].titulo}</strong><small>{MODALIDADES[modalidad].detalle}</small></span>
        <em>Cambiar</em>
      </button>

      <ul className="lista-carrito">
        {items.map((item) => {
          const bebida = item.tipo === 'bebida' ? catalogo?.beverages.find((b) => b.id === item.id) : undefined;
          const detalle = item.personalizacion
            ? [etiquetaPersonalizacion(item.personalizacion, catalogo), item.personalizacion.note && `Nota: ${item.personalizacion.note}`].filter(Boolean).join(' · ')
            : item.descripcion;
          return (
            <li className="item-carrito" key={item.clave}>
              <FotoBebida idDrinkType={bebida?.idDrinkType} imagen={bebida?.imageUrl} producto={item.tipo === 'producto'} />
              <div className="item-carrito__cuerpo">
                <div className="item-carrito__fila">
                  <strong>{item.nombre}</strong>
                  <strong>{dinero(item.cantidad * item.precioUnitario)}</strong>
                </div>
                {detalle && <small>{detalle}</small>}
                <div className="item-carrito__fila">
                  <div className="contador contador--chico">
                    <button type="button" aria-label="Restar" onClick={() => cambiarCantidad(item.clave, item.cantidad - 1)}><Icono nombre="menos" tam={14} /></button>
                    <span>{item.cantidad}</span>
                    <button type="button" aria-label="Sumar" onClick={() => cambiarCantidad(item.clave, item.cantidad + 1)}><Icono nombre="mas" tam={14} /></button>
                  </div>
                  <span className="item-carrito__acciones">
                    {item.tipo === 'bebida' && (
                      <button type="button" className="icono-boton" aria-label={`Cambiar ${item.nombre}`} onClick={() => navegar(`/menu/${item.id}`, { state: { editar: item.clave } })}>
                        <Icono nombre="lapiz" tam={18} />
                      </button>
                    )}
                    <button type="button" className="icono-boton" aria-label={`Quitar ${item.nombre}`} onClick={() => quitar(item.clave)}>
                      <Icono nombre="basura" tam={18} />
                    </button>
                  </span>
                </div>
              </div>
            </li>
          );
        })}
      </ul>

      <Link to="/menu" className="pastilla pastilla--blanca"><Icono nombre="mas" tam={16} /> Agregar más productos</Link>
      <div className="fila-total"><span>Subtotal ({unidades} {unidades === 1 ? 'producto' : 'productos'})</span><strong>{dinero(total)}</strong></div>

      <div className="pie-fijo">
        <div className="fila-total fila-total--grande"><span>Total</span><strong>{dinero(total)}</strong></div>
        {usuario ? (
          <BotonPrincipal onClick={() => navegar('/checkout')}>Ir a pagar</BotonPrincipal>
        ) : (
          <BotonPrincipal onClick={() => navegar('/entrar', { state: { desde: { pathname: '/checkout' } } })}>Inicia sesión para pagar</BotonPrincipal>
        )}
      </div>

      {hoja && <HojaModalidad onCerrar={() => setHoja(false)} />}
    </div>
  );
}
