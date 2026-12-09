// El botón azul del Figma con la flecha en círculo verde a la derecha.
import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Link } from 'react-router';
import { Icono } from './Icono.tsx';

type Props = ButtonHTMLAttributes<HTMLButtonElement> & { children: ReactNode; flecha?: boolean };

export function BotonPrincipal({ children, flecha = true, className = '', ...resto }: Props) {
  return (
    <button {...resto} className={`boton-principal ${className}`}>
      <span className="boton-principal__texto">{children}</span>
      {flecha && <span className="boton-principal__flecha"><Icono nombre="flecha" tam={20} /></span>}
    </button>
  );
}

export function EnlacePrincipal({ a, children, className = '' }: { a: string; children: ReactNode; className?: string }) {
  return (
    <Link to={a} className={`boton-principal ${className}`}>
      <span className="boton-principal__texto">{children}</span>
      <span className="boton-principal__flecha"><Icono nombre="flecha" tam={20} /></span>
    </Link>
  );
}
