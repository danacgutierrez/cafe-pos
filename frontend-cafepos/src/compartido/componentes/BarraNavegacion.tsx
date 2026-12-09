// Barra inferior de la app (Figma): Inicio · Ordenar · Rewards · Perfil.
import { Link, NavLink } from 'react-router';
import { Icono } from './Icono.tsx';

const PESTANAS = [
  { ruta: '/inicio', texto: 'Inicio', icono: 'inicio' },
  { ruta: '/menu', texto: 'Ordenar', icono: 'taza' },
  { ruta: '/recompensas', texto: 'Rewards', icono: 'regalo' },
  { ruta: '/perfil', texto: 'Perfil', icono: 'persona' },
];

export function BarraNavegacion({ escritorio = false }: { escritorio?: boolean }) {
  const pestanas = escritorio
    ? [...PESTANAS.slice(0, 3), { ruta: '/pedidos', texto: 'Mis pedidos', icono: 'bolsa' }, PESTANAS[3]]
    : PESTANAS;

  return (
    <nav className={`navegacion${escritorio ? ' navegacion--escritorio' : ' navegacion--movil'}`} aria-label={escritorio ? 'Navegación de escritorio' : 'Navegación principal'}>
      {escritorio && <Link to="/inicio" className="navegacion__marca"><img src="/logo.svg" alt="mima · Inicio" className="marca" /></Link>}
      {pestanas.map((p) => (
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
