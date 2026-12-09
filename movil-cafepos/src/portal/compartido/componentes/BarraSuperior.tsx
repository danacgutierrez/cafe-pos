// Encabezado de cada pantalla (Figma): regresar, título y accesos a la derecha.
import type { ReactNode } from 'react';
import { Link, useNavigate } from 'react-router';
import { totalUnidades, useCarrito } from '../../caracteristicas/carrito/estado/carrito.ts';
import { Icono } from './Icono.tsx';

export function BarraSuperior({
  titulo,
  atras,
  carrito = false,
  children,
}: {
  titulo?: ReactNode;
  /** Ruta a la que regresa; `true` = página anterior. */
  atras?: string | true;
  carrito?: boolean;
  children?: ReactNode;
}) {
  const navegar = useNavigate();
  return (
    <header className="barra-superior">
      {atras && (
        <button
          type="button"
          className="boton-redondo"
          aria-label="Regresar"
          onClick={() => (atras === true ? navegar(-1) : navegar(atras))}
        >
          <Icono nombre="atras" />
        </button>
      )}
      {titulo && <h1 className="barra-superior__titulo">{titulo}</h1>}
      <div className="barra-superior__acciones">
        {children}
        {carrito && <BotonCarrito />}
      </div>
    </header>
  );
}

export function BotonCarrito() {
  const unidades = useCarrito((s) => totalUnidades(s.items));
  return (
    <Link to="/carrito" className="boton-redondo" aria-label={`Carrito, ${unidades} productos`}>
      <Icono nombre="carrito" />
      {unidades > 0 && <span className="punto-contador">{unidades}</span>}
    </Link>
  );
}
