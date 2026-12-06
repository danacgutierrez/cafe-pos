import type { ReactNode } from 'react';
import { Icono } from './Icono.tsx';

/** Estado vacío: por qué no hay nada y qué hacer. */
export function Vacio({ icono, titulo, texto, children }: { icono: string; titulo: string; texto?: string; children?: ReactNode }) {
  return (
    <div className="estado-vista">
      <span className="estado-vista__icono"><Icono nombre={icono} tam={32} /></span>
      <h2>{titulo}</h2>
      {texto && <p>{texto}</p>}
      {children}
    </div>
  );
}
