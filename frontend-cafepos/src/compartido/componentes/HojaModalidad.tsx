// Figma 06 · "¿Cómo quieres recibirlo?" (bottom sheet).
import { useEffect } from 'react';
import { MODALIDADES, usePreferencias } from '../../caracteristicas/preferencias/preferencias.ts';
import type { DeliveryMode } from '../api/tipos.ts';
import { Icono } from './Icono.tsx';

export function HojaModalidad({ onCerrar }: { onCerrar: () => void }) {
  const { modalidad, elegirModalidad } = usePreferencias();

  useEffect(() => {
    const alTeclado = (e: KeyboardEvent) => { if (e.key === 'Escape') onCerrar(); };
    window.addEventListener('keydown', alTeclado);
    return () => window.removeEventListener('keydown', alTeclado);
  }, [onCerrar]);

  function elegir(m: DeliveryMode) {
    elegirModalidad(m);
    onCerrar();
  }

  return (
    <div className="velo" onClick={onCerrar}>
      <div className="hoja" role="dialog" aria-modal="true" aria-label="¿Cómo quieres recibirlo?" onClick={(e) => e.stopPropagation()}>
        <span className="hoja__asa" aria-hidden="true" />
        <h2>¿Cómo quieres recibirlo?</h2>
        {(Object.keys(MODALIDADES) as DeliveryMode[]).map((m) => (
          <button key={m} type="button" className={`fila-opcion ${modalidad === m ? 'fila-opcion--activa' : ''}`} onClick={() => elegir(m)} autoFocus={modalidad === m}>
            <span className={`icono-caja ${m === 'PICKUP' ? 'fondo-verde' : 'fondo-azul'}`}><Icono nombre={MODALIDADES[m].icono} /></span>
            <span className="fila-opcion__texto">
              <strong>{MODALIDADES[m].titulo}</strong>
              <small>{MODALIDADES[m].detalle}</small>
            </span>
            {modalidad === m ? <Icono nombre="palomita" /> : <Icono nombre="adelante" />}
          </button>
        ))}
      </div>
    </div>
  );
}
