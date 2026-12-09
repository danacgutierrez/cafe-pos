// Figma 05 · Home: saludo, modalidad, pedido frecuente, temporada,
// monedero y "Los favoritos de mima".
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useSesion } from '../sesion/contexto/SesionContext.tsx';
import { useCatalogo } from '../catalogo/hooks/useCatalogo.ts';
import { usePedidos } from '../pedidos/hooks/usePedidos.ts';
import { useRepetir } from '../pedidos/hooks/useRepetir.ts';
import { traerMisPuntos } from '../recompensas/servicios/recompensas.ts';
import { MODALIDADES, usePreferencias } from '../preferencias/preferencias.ts';
import { BotonCarrito } from '../../compartido/componentes/BarraSuperior.tsx';
import { HojaModalidad } from '../../compartido/componentes/HojaModalidad.tsx';
import { Icono } from '../../compartido/componentes/Icono.tsx';
import { Cargando } from '../../compartido/componentes/Cargando.tsx';
import { MensajeError } from '../../compartido/componentes/MensajeError.tsx';
import { FotoBebida } from '../catalogo/componentes/FotoBebida.tsx';
import { nombreDetalle } from '../../compartido/utilidades/nombres.ts';
import { dinero, etiquetaPersonalizacion, saludo } from '../../compartido/utilidades/formato.ts';

export default function PaginaInicio() {
  const navegar = useNavigate();
  const { usuario, perfil } = useSesion();
  const { catalogo, productos, cargando, error, cargar } = useCatalogo();
  const { lista } = usePedidos();
  const { repetir, repitiendo, error: errorRepetir } = useRepetir();
  const modalidad = usePreferencias((s) => s.modalidad);
  const [hoja, setHoja] = useState(false);
  const [monedero, setMonedero] = useState<number | null>(null);

  useEffect(() => {
    // El saldo anterior deja de ser visible al abandonar la sesión.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (!usuario?.idClient) { setMonedero(null); return; }
    traerMisPuntos(usuario.idClient).then((p) => setMonedero(p.balance)).catch(() => setMonedero(null));
  }, [usuario?.idClient]);

  if (cargando && !catalogo) return <Cargando />;
  if (!catalogo) return <MensajeError mensaje={error ?? 'No se pudo cargar el menú.'} onReintentar={() => void cargar()} />;

  const bebidas = catalogo.beverages.filter((b) => b.isActive);
  const temporada = bebidas[bebidas.length - 1];
  const frecuente = lista.find((p) => !['CANCELLED', 'REJECTED'].includes(p.status));
  const lineaFrecuente = frecuente?.orderDetails[0];
  const momento = saludo();
  const nombre = perfil?.firstName?.trim();

  async function repetirFrecuente() {
    if (frecuente && (await repetir(frecuente))) navegar('/carrito');
  }

  return (
    <div className="pantalla">
      <header className="barra-superior">
        <img src="/logo.svg" alt="mima" className="marca" />
        <div className="barra-superior__acciones"><BotonCarrito /></div>
      </header>

      <div className="titulo-grande">
        <h1>{momento === 'día' ? <>¡Buen <em>día</em>!</> : <>¡Buenas <em>{momento}s</em>!</>}</h1>
        <p>{nombre ? `${nombre}, ¿qué se te antoja hoy?` : '¿Qué se te antoja hoy?'}</p>
      </div>

      <section className="tarjeta tarjeta--lista">
        <button type="button" className="fila-opcion" onClick={() => setHoja(true)}>
          <span className="icono-caja fondo-azul"><Icono nombre={MODALIDADES[modalidad].icono} /></span>
          <span className="fila-opcion__texto">
            <strong>{MODALIDADES[modalidad].titulo}</strong>
            <small>{MODALIDADES[modalidad].detalle}</small>
          </span>
          <Icono nombre="adelante" />
        </button>
        {frecuente && lineaFrecuente && (
          <div className="fila-opcion">
            <FotoBebida idDrinkType={catalogo.beverages.find((b) => b.id === lineaFrecuente.idBeverage)?.idDrinkType} chica />
            <span className="fila-opcion__texto">
              <strong>Tu pedido frecuente</strong>
              <span>{nombreDetalle(lineaFrecuente, catalogo, productos)}</span>
              <small>{etiquetaPersonalizacion(lineaFrecuente.customization, catalogo) || `Pedido #${frecuente.id}`}</small>
            </span>
            <button type="button" className="pastilla pastilla--azul" disabled={repitiendo !== null} onClick={() => void repetirFrecuente()}>
              <Icono nombre="repetir" tam={16} /> {repitiendo ? '…' : 'Repetir'}
            </button>
          </div>
        )}
      </section>
      {errorRepetir && <p className="aviso aviso--error">{errorRepetir}</p>}

      {temporada && (
        <Link to={`/menu/${temporada.id}`} className="promo">
          <div className="promo__texto">
            <span className="sello">De temporada</span>
            <h2>{temporada.name}</h2>
            <span className="pastilla pastilla--marino">Pruébalo ahora <Icono nombre="adelante" tam={16} /></span>
          </div>
          <div className="promo__foto" aria-hidden="true"><Icono nombre="vaso" tam={64} /></div>
        </Link>
      )}

      <Link to="/recompensas" className="tarjeta-monedero">
        <span>
          <strong>mima rewards</strong>
          <small>{usuario ? `${dinero(monedero ?? 0, true)} en tu monedero` : 'Entra y gana 5 % en cada pedido'}</small>
        </span>
        <Icono nombre="adelante" />
      </Link>

      <div className="seccion-titulo">
        <h2>Los favoritos de mima</h2>
        <Link to="/menu" className="enlace">Ver todos <Icono nombre="flecha" tam={14} /></Link>
      </div>
      <div className="carrusel">
        {bebidas.slice(0, 8).map((b) => (
          <Link key={b.id} to={`/menu/${b.id}`} className="favorito">
            <FotoBebida idDrinkType={b.idDrinkType} imagen={b.imageUrl} />
            <strong>{b.name}</strong>
            <small>{dinero(b.basePrice)}</small>
            <span className="boton-mas" aria-hidden="true"><Icono nombre="mas" tam={16} /></span>
          </Link>
        ))}
      </div>

      {hoja && <HojaModalidad onCerrar={() => setHoja(false)} />}
    </div>
  );
}
