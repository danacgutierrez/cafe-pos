// Figma 09–10 · Ordenar: primero el tipo de bebida (mosaico de colores),
// después la lista de la categoría con filtros por sabor.
import { useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router';
import { Cargando } from '../../../compartido/componentes/Cargando.tsx';
import { MensajeError } from '../../../compartido/componentes/MensajeError.tsx';
import { BarraSuperior } from '../../../compartido/componentes/BarraSuperior.tsx';
import { HojaModalidad } from '../../../compartido/componentes/HojaModalidad.tsx';
import { Icono } from '../../../compartido/componentes/Icono.tsx';
import { Vacio } from '../../../compartido/componentes/Vacio.tsx';
import { FotoBebida } from '../componentes/FotoBebida.tsx';
import { itemDeProducto, subtotal, totalUnidades, useCarrito } from '../../carrito/estado/carrito.ts';
import { MODALIDADES, usePreferencias } from '../../preferencias/preferencias.ts';
import { useCatalogo } from '../hooks/useCatalogo.ts';
import { dinero, fondoDeTipo } from '../../../compartido/utilidades/formato.ts';

const POSTRES = 'postres';

export default function PaginaMenu() {
  const { catalogo, productos, cargando, error, cargar } = useCatalogo();
  const navegar = useNavigate();
  const [params, setParams] = useSearchParams();
  const { items, agregar } = useCarrito();
  const modalidad = usePreferencias((s) => s.modalidad);
  const [hoja, setHoja] = useState(false);
  const [sabor, setSabor] = useState<number | 'todos'>('todos');
  // Al volver de Personalizar llega el nombre de lo que se agregó.
  const agregado = (useLocation().state as { agregado?: string } | null)?.agregado;
  const [aviso, setAviso] = useState<string | null>(agregado ? `${agregado} agregado` : null);

  if (cargando && !catalogo) return <Cargando />;
  if (!catalogo) {
    return <MensajeError mensaje={error ?? 'No se pudo cargar el menú.'} onReintentar={() => void cargar()} />;
  }

  const tipoParam = params.get('tipo');
  const bebidasActivas = catalogo.beverages.filter((b) => b.isActive);
  const productosActivos = productos.filter((p) => p.isActive);
  const tipos = catalogo.drinkTypes.filter((t) => t.isActive);
  const unidades = totalUnidades(items);

  function abrir(tipo: number | typeof POSTRES | null) {
    setSabor('todos');
    setParams(tipo === null ? {} : { tipo: String(tipo) });
  }

  function agregarProducto(id: number) {
    const producto = productos.find((p) => p.id === id);
    if (!producto) return;
    agregar(itemDeProducto(producto));
    setAviso(`${producto.name} agregado`);
  }

  const barraCarrito = unidades > 0 && (
    <Link to="/carrito" className="barra-carrito">
      <Icono nombre="bolsa" tam={18} />
      <span>Ver carrito · {unidades} {unidades === 1 ? 'producto' : 'productos'}</span>
      <strong>{dinero(subtotal(items))}</strong>
    </Link>
  );

  /* ---------- Vista 1: tipos ---------- */
  if (!tipoParam) {
    return (
      <div className="pantalla">
        <BarraSuperior titulo="Ordenar" carrito />
        <button type="button" className="chip-modalidad" onClick={() => setHoja(true)}>
          <Icono nombre={MODALIDADES[modalidad].icono} tam={18} />
          <span>{MODALIDADES[modalidad].titulo}</span>
          <Icono nombre="adelante" tam={16} />
        </button>

        <h2 className="subtitulo">Ordena por tipo</h2>
        <div className="mosaico">
          {tipos.map((t) => {
            const total = bebidasActivas.filter((b) => b.idDrinkType === t.id).length;
            return (
              <button type="button" key={t.id} className={`mosaico__tile ${fondoDeTipo(t.id)}`} onClick={() => abrir(t.id)}>
                <strong>{t.name}</strong>
                <Icono nombre={t.name.toLowerCase().includes('té') ? 'hoja' : 'vaso'} tam={44} />
                <small>{total} {total === 1 ? 'bebida' : 'bebidas'}</small>
              </button>
            );
          })}
          {productosActivos.length > 0 && (
            <button type="button" className="mosaico__tile fondo-arena" onClick={() => abrir(POSTRES)}>
              <strong>Postres</strong>
              <Icono nombre="pastel" tam={44} />
              <small>{productosActivos.length} opciones</small>
            </button>
          )}
        </div>
        {tipos.length === 0 && productosActivos.length === 0 && (
          <Vacio icono="taza" titulo="El menú está vacío" texto="Todavía no hay bebidas activas. Vuelve en un rato." />
        )}
        {barraCarrito}
        {hoja && <HojaModalidad onCerrar={() => setHoja(false)} />}
      </div>
    );
  }

  /* ---------- Vista 2: lista de una categoría ---------- */
  const esPostres = tipoParam === POSTRES;
  const idTipo = Number(tipoParam);
  const tipo = tipos.find((t) => t.id === idTipo);
  const sabores = catalogo.flavors.filter((f) => f.isActive && f.idDrinkType === idTipo);
  const bebidas = bebidasActivas.filter((b) => b.idDrinkType === idTipo && (sabor === 'todos' || b.idFlavor === sabor));

  if (!esPostres && !tipo) {
    return (
      <div className="pantalla">
        <BarraSuperior titulo="Ordenar" atras="/menu" carrito />
        <Vacio icono="buscar" titulo="No encontramos esa categoría" texto="Puede que ya no esté disponible.">
          <button className="boton" onClick={() => abrir(null)}>Ver todas</button>
        </Vacio>
      </div>
    );
  }

  return (
    <div className="pantalla">
      <BarraSuperior titulo={esPostres ? 'Postres' : tipo!.name} atras="/menu" carrito />

      {!esPostres && sabores.length > 0 && (
        <div className="chips" role="group" aria-label="Filtrar por sabor">
          <button type="button" className={`chip ${sabor === 'todos' ? 'chip--activo' : ''}`} onClick={() => setSabor('todos')}>Todos</button>
          {sabores.map((f) => (
            <button type="button" key={f.id} className={`chip ${sabor === f.id ? 'chip--activo' : ''}`} onClick={() => setSabor(f.id)}>{f.name}</button>
          ))}
        </div>
      )}

      <ul className="lista-productos">
        {esPostres
          ? productosActivos.map((p) => (
              <li key={p.id} className="producto">
                <FotoBebida producto />
                <div className="producto__texto">
                  <strong>{p.name}</strong>
                  <small>{p.description}</small>
                  <span className="precio">{dinero(p.price)}</span>
                </div>
                <button type="button" className="boton-mas" aria-label={`Agregar ${p.name}`} onClick={() => agregarProducto(p.id)}>
                  <Icono nombre="mas" tam={18} />
                </button>
              </li>
            ))
          : bebidas.map((b) => {
              const nombreSabor = catalogo.flavors.find((f) => f.id === b.idFlavor)?.name;
              return (
                <li key={b.id}>
                  <button type="button" className="producto" onClick={() => navegar(`/menu/${b.id}`)}>
                    <FotoBebida idDrinkType={b.idDrinkType} imagen={b.imageUrl} />
                    <span className="producto__texto">
                      <strong>{b.name}</strong>
                      <small>{b.description || [tipo?.name, nombreSabor].filter(Boolean).join(' · ')}</small>
                      <span className="precio">{dinero(b.basePrice)}</span>
                    </span>
                    <span className="boton-mas" aria-hidden="true"><Icono nombre="mas" tam={18} /></span>
                  </button>
                </li>
              );
            })}
      </ul>
      {!esPostres && bebidas.length === 0 && (
        <Vacio icono="taza" titulo="Nada por aquí" texto="No hay bebidas activas con ese sabor." />
      )}

      {aviso && (
        <p className="brindis" role="status" onAnimationEnd={() => setAviso(null)}>
          <Icono nombre="palomita" tam={16} /> {aviso}
        </p>
      )}
      {barraCarrito}
    </div>
  );
}
