// Accesos directos a los flujos móviles de pedidos.
import { NavLink } from 'react-router';
import { Icono } from './Icono.tsx';

const PESTANAS = [
  { ruta: '/inicio', texto: 'Inicio', icono: 'inicio' },
  { ruta: '/menu', texto: 'Ordenar', icono: 'taza' },
  { ruta: '/seguimiento', texto: 'Seguimiento', icono: 'bolsa' },
  { ruta: '/historial', texto: 'Historial', icono: 'reloj' },
  { ruta: '/perfil', texto: 'Perfil', icono: 'persona' },
];

export function BarraNavegacion() {
  return (
    <nav className="navegacion" aria-label="Navegación principal">
      {PESTANAS.map((p) => (
        <NavLink
          key={p.ruta}
          to={p.ruta}
          className={({ isActive }) => `navegacion__pestana ${isActive ? 'navegacion__pestana--activa' : ''}`}
        >
          <Icono nombre={p.icono} />
          <span>{p.texto}</span>
        </NavLink>
      ))}
    </nav>
  );
}
