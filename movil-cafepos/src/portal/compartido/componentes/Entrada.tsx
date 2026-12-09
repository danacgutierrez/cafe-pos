// Campo del Figma: píldora blanca con ícono al inicio y el error debajo.
// La etiqueta queda para lectores de pantalla; el placeholder la muestra.
import type { ReactNode } from 'react';
import { Icono } from './Icono.tsx';

export function Entrada({
  icono,
  etiqueta,
  error,
  children,
  extra,
}: {
  icono: string;
  etiqueta: string;
  error?: string;
  children: ReactNode;
  /** Algo al final de la píldora, como el ojo de la contraseña. */
  extra?: ReactNode;
}) {
  return (
    <div className="bloque">
      <label className={`entrada ${error ? 'entrada--invalida' : ''}`}>
        <Icono nombre={icono} tam={18} />
        <span className="sr-solo">{etiqueta}</span>
        {children}
        {extra}
      </label>
      {error && <p className="campo__error" role="alert">{error}</p>}
    </div>
  );
}
