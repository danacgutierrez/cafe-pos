import { Link } from 'react-router';
import { Icono } from './Icono.tsx';

export function NoEncontrado() {
  return (
    <div className="estado-vista">
      <span className="estado-vista__icono"><Icono nombre="buscar" tam={32} /></span>
      <h2>Esta página se fue por un matcha</h2>
      <p>No encontramos lo que buscas. Vuelve al inicio y sigue pidiendo.</p>
      <Link to="/inicio" className="boton">Ir al inicio</Link>
    </div>
  );
}
