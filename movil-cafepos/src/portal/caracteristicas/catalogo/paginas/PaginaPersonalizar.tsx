// Figma 11 · Personalizar: tamaño en tarjetas, leche / endulzante / extras /
// nota en filas que se abren, cantidad y "Agregar · $X". El precio lo
// calcula el servidor (POST /menu/quote) en cada cambio.
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import { claveBebida, useCarrito } from '../../carrito/estado/carrito.ts';
import { useCatalogo } from '../hooks/useCatalogo.ts';
import { cotizar } from '../servicios/menu.ts';
import { erroresDelServicio, mensajeDeError } from '../../../compartido/api/errores.ts';
import { Cargando } from '../../../compartido/componentes/Cargando.tsx';
import { MensajeError } from '../../../compartido/componentes/MensajeError.tsx';
import { Vacio } from '../../../compartido/componentes/Vacio.tsx';
import { Icono } from '../../../compartido/componentes/Icono.tsx';
import { BotonPrincipal } from '../../../compartido/componentes/BotonPrincipal.tsx';
import { FotoBebida } from '../componentes/FotoBebida.tsx';
import { dinero } from '../../../compartido/utilidades/formato.ts';
import type { Beverage, Catalogo, Cotizacion, MenuOption, OptionKind, Personalizacion } from '../../../compartido/api/tipos.ts';

const NIVELES = [
  { valor: 25, texto: 'Poco' },
  { valor: 50, texto: 'Normal' },
  { valor: 100, texto: 'Extra' },
];
const NOTAS_RAPIDAS = ['Poco hielo', 'Sin hielo', 'Extra frío'];

function inicial(bebida: Beverage, catalogo: Catalogo): Personalizacion {
  const primero = (kind: OptionKind) => catalogo.options.find((o) => o.kind === kind && o.isActive);
  // Mediano si existe (como en el Figma); si no, el primer tamaño.
  const tamanos = catalogo.options.filter((o) => o.kind === 'SIZE' && o.isActive);
  const size = tamanos.find((t) => /median/i.test(t.name)) ?? tamanos[0];
  const sweetener = primero('SWEETENER');
  return {
    sizeId: size?.id,
    milkId: bebida.allowsMilk ? primero('MILK')?.id : undefined,
    sweetenerId: sweetener?.id,
    sweetness: sweetener ? 50 : undefined,
    extraIds: [],
    // El backend valida @Length(1,200) en `note`: vacío se manda undefined.
  };
}

export default function PaginaPersonalizar() {
  const { catalogo, cargando, error, cargar } = useCatalogo();
  const { idBebida } = useParams();

  if (cargando && !catalogo) return <Cargando />;
  if (!catalogo) return <MensajeError mensaje={error ?? 'No se pudo cargar el menú.'} onReintentar={() => void cargar()} />;

  const bebida = catalogo.beverages.find((b) => b.id === Number(idBebida) && b.isActive);
  if (!bebida) {
    return (
      <div className="pantalla">
        <Vacio icono="buscar" titulo="No encontramos esa bebida" texto="Puede que ya no esté en el menú.">
          <Link className="boton" to="/menu">Ver el menú</Link>
        </Vacio>
      </div>
    );
  }
  return <Personalizador key={bebida.id} bebida={bebida} catalogo={catalogo} />;
}

function Personalizador({ bebida, catalogo }: { bebida: Beverage; catalogo: Catalogo }) {
  const navegar = useNavigate();
  const { agregar, quitar } = useCarrito();
  // Desde el carrito (lápiz) llega la línea a editar: se precarga y se reemplaza.
  const claveEditar = (useLocation().state as { editar?: string } | null)?.editar;
  const enCarrito = useCarrito((s) => s.items.find((i) => i.clave === claveEditar && i.id === bebida.id));
  const [p, setP] = useState<Personalizacion>(() => enCarrito?.personalizacion ?? inicial(bebida, catalogo));
  const [cantidad, setCantidad] = useState(enCarrito?.cantidad ?? 1);
  const [abierta, setAbierta] = useState<OptionKind | 'NOTA' | null>(null);
  const [cotizacion, setCotizacion] = useState<Cotizacion | null>(null);
  const [cotizando, setCotizando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [errorNota, setErrorNota] = useState<string | undefined>();

  const opciones = useMemo(() => {
    const grupos: Record<OptionKind, MenuOption[]> = { SIZE: [], MILK: [], SWEETENER: [], EXTRA: [] };
    for (const o of catalogo.options) {
      if (!o.isActive || (o.kind === 'MILK' && !bebida.allowsMilk)) continue;
      grupos[o.kind].push(o);
    }
    return grupos;
  }, [catalogo, bebida]);

  useEffect(() => {
    let activo = true;
    // Marca como pendiente la cotización antes del debounce para impedir compras con precio anterior.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCotizando(true);
    setError(null);
    setErrorNota(undefined);
    const t = setTimeout(() => {
      cotizar(bebida.id, p)
        .then((c) => { if (activo) setCotizacion(c); })
        .catch((e) => {
          if (!activo) return;
          setCotizacion(null);
          const campo = erroresDelServicio(e, ['note']);
          if (campo.note) { setErrorNota(campo.note); setAbierta('NOTA'); }
          else setError(mensajeDeError(e, 'No se pudo calcular el precio.'));
        })
        .finally(() => { if (activo) setCotizando(false); });
    }, 250);
    return () => { activo = false; clearTimeout(t); };
  }, [bebida.id, p]);

  const nombreDe = (id?: number) => catalogo.options.find((o) => o.id === id)?.name;
  const extras = p.extraIds ?? [];
  const sabor = catalogo.flavors.find((f) => f.id === bebida.idFlavor)?.name;
  const tipo = catalogo.drinkTypes.find((t) => t.id === bebida.idDrinkType)?.name;

  function alternar(kind: OptionKind | 'NOTA') {
    setAbierta((a) => (a === kind ? null : kind));
  }

  function alternarExtra(id: number) {
    setP({ ...p, extraIds: extras.includes(id) ? extras.filter((x) => x !== id) : [...extras, id] });
  }

  function cambiarNota(texto: string) {
    setErrorNota(undefined);
    setP({ ...p, note: texto.trim() ? texto : undefined });
  }

  function agregarAlCarrito() {
    if (!cotizacion) return;
    if (enCarrito) quitar(enCarrito.clave);
    agregar({
      clave: claveBebida(bebida.id, p),
      tipo: 'bebida',
      id: bebida.id,
      nombre: bebida.name,
      cantidad,
      precioUnitario: cotizacion.total,
      personalizacion: p,
    });
    if (enCarrito) navegar('/carrito', { replace: true });
    else navegar(`/menu?tipo=${bebida.idDrinkType}`, { state: { agregado: bebida.name } });
  }

  return (
    <div className="pantalla pantalla--personalizar">
      <div className={`heroe-producto ${bebida.imageUrl ? '' : 'fondo-coral'}`}>
        <button type="button" className="boton-redondo" aria-label="Regresar" onClick={() => navegar(-1)}>
          <Icono nombre="atras" />
        </button>
        <FotoBebida idDrinkType={bebida.idDrinkType} imagen={bebida.imageUrl} />
      </div>

      <div className="hoja-producto">
        <div className="hoja-producto__titulo">
          <h1>{bebida.name}</h1>
          <span className="precio-pastilla">{cotizacion ? dinero(cotizacion.total) : dinero(bebida.basePrice)}</span>
        </div>
        <p className="texto-suave">{bebida.description || [tipo, sabor].filter(Boolean).join(' · ')}</p>

        {opciones.SIZE.length > 0 && (
          <div className="tamanos" role="radiogroup" aria-label="Tamaño">
            {opciones.SIZE.map((o, i) => (
              <button
                key={o.id}
                type="button"
                role="radio"
                aria-checked={p.sizeId === o.id}
                className={`tamano ${p.sizeId === o.id ? 'tamano--activo' : ''}`}
                onClick={() => setP({ ...p, sizeId: o.id })}
              >
                <Icono nombre="vaso" tam={16 + i * 4} />
                <strong>{o.name}</strong>
                <small>{o.surcharge > 0 ? `+${dinero(o.surcharge)}` : '+$0'}</small>
              </button>
            ))}
          </div>
        )}

        {opciones.MILK.length > 0 && (
          <Acordeon titulo="Tipo de leche" valor={nombreDe(p.milkId) ?? 'Elige'} abierta={abierta === 'MILK'} onAlternar={() => alternar('MILK')}>
            {opciones.MILK.map((o) => (
              <label key={o.id} className={`radio ${p.milkId === o.id ? 'radio--activo' : ''}`}>
                <input type="radio" name="leche" checked={p.milkId === o.id} onChange={() => setP({ ...p, milkId: o.id })} />
                <span>{o.name}</span>
                <small>{o.surcharge > 0 ? `+${dinero(o.surcharge)}` : 'Incluida'}</small>
              </label>
            ))}
          </Acordeon>
        )}

        {opciones.SWEETENER.length > 0 && (
          <Acordeon
            titulo="Endulzante"
            valor={p.sweetenerId ? `${nombreDe(p.sweetenerId)} · ${NIVELES.find((n) => n.valor === p.sweetness)?.texto ?? 'Normal'}` : 'Sin endulzar'}
            abierta={abierta === 'SWEETENER'}
            onAlternar={() => alternar('SWEETENER')}
          >
            <div className="segmentado" role="radiogroup" aria-label="Nivel de dulzor">
              <button type="button" role="radio" aria-checked={!p.sweetenerId}
                className={!p.sweetenerId ? 'activo' : ''}
                onClick={() => setP({ ...p, sweetenerId: undefined, sweetness: undefined })}>Sin</button>
              {NIVELES.map((n) => (
                <button key={n.valor} type="button" role="radio" aria-checked={Boolean(p.sweetenerId) && p.sweetness === n.valor}
                  className={p.sweetenerId && p.sweetness === n.valor ? 'activo' : ''}
                  onClick={() => setP({ ...p, sweetenerId: p.sweetenerId ?? opciones.SWEETENER[0].id, sweetness: n.valor })}>
                  {n.texto}
                </button>
              ))}
            </div>
            {p.sweetenerId && opciones.SWEETENER.length > 1 && opciones.SWEETENER.map((o) => (
              <label key={o.id} className={`radio ${p.sweetenerId === o.id ? 'radio--activo' : ''}`}>
                <input type="radio" name="endulzante" checked={p.sweetenerId === o.id} onChange={() => setP({ ...p, sweetenerId: o.id })} />
                <span>{o.name}</span>
                <small>{o.surcharge > 0 ? `+${dinero(o.surcharge)}` : 'Incluido'}</small>
              </label>
            ))}
            <p className="texto-ayuda">Normal es la receta de la casa.</p>
          </Acordeon>
        )}

        {opciones.EXTRA.length > 0 && (
          <Acordeon
            titulo="Extras"
            valor={extras.length === 0 ? 'Ninguno' : extras.length === 1 ? nombreDe(extras[0]) ?? '1 seleccionado' : `${extras.length} seleccionados`}
            abierta={abierta === 'EXTRA'}
            onAlternar={() => alternar('EXTRA')}
          >
            {opciones.EXTRA.map((o) => (
              <label key={o.id} className="casilla">
                <span>{o.name} <small>+{dinero(o.surcharge)}</small></span>
                <input type="checkbox" checked={extras.includes(o.id)} onChange={() => alternarExtra(o.id)} />
              </label>
            ))}
          </Acordeon>
        )}

        <Acordeon titulo="Nota" valor={p.note ? 'Escrita' : 'Opcional'} abierta={abierta === 'NOTA'} onAlternar={() => alternar('NOTA')} error={Boolean(errorNota)}>
          <label className="entrada entrada--suave">
            <Icono nombre="lapiz" tam={18} />
            <input placeholder="Ej. poco hielo" maxLength={200} aria-invalid={Boolean(errorNota)} aria-label="Nota especial"
              value={p.note ?? ''} onChange={(e) => cambiarNota(e.target.value)} />
          </label>
          {errorNota && <p className="campo__error" role="alert">{errorNota}</p>}
          <div className="chips chips--chicos">
            {NOTAS_RAPIDAS.map((n) => (
              <button key={n} type="button" className="chip" onClick={() => cambiarNota(p.note ? `${p.note}, ${n.toLowerCase()}` : n)}>{n}</button>
            ))}
          </div>
        </Acordeon>

        {error && <p className="aviso aviso--error">{error}</p>}
        {cotizacion?.warnings.map((w) => <p className="aviso aviso--info" key={w}>{w}</p>)}
      </div>

      <div className="pie-fijo pie-fijo--fila">
        <div className="contador" aria-label="Cantidad">
          <button type="button" aria-label="Restar" disabled={cantidad <= 1} onClick={() => setCantidad(cantidad - 1)}><Icono nombre="menos" tam={16} /></button>
          <span>{cantidad}</span>
          <button type="button" aria-label="Sumar" disabled={cantidad >= 20} onClick={() => setCantidad(cantidad + 1)}><Icono nombre="mas" tam={16} /></button>
        </div>
        <BotonPrincipal disabled={cotizando || !cotizacion} onClick={agregarAlCarrito}>
          {cotizando ? 'Calculando…' : cotizacion ? `${enCarrito ? 'Guardar' : 'Agregar'} · ${dinero(cotizacion.total * cantidad)}` : 'Agregar'}
        </BotonPrincipal>
      </div>
    </div>
  );
}

function Acordeon({
  titulo, valor, abierta, onAlternar, error = false, children,
}: { titulo: string; valor: string; abierta: boolean; onAlternar: () => void; error?: boolean; children: ReactNode }) {
  return (
    <section className={`acordeon ${abierta ? 'acordeon--abierto' : ''} ${error ? 'acordeon--error' : ''}`}>
      <button type="button" className="acordeon__cabeza" aria-expanded={abierta} onClick={onAlternar}>
        <strong>{titulo}</strong>
        <span>{valor}</span>
        <Icono nombre={abierta ? 'arriba' : 'abajo'} tam={16} />
      </button>
      {abierta && <div className="acordeon__cuerpo">{children}</div>}
    </section>
  );
}
