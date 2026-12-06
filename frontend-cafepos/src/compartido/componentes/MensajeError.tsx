import { Icono } from './Icono.tsx';

export function MensajeError({ mensaje, onReintentar }: { mensaje: string; onReintentar?: () => void }) {
  return (
    <div className="estado-vista estado-vista--error" role="alert">
      <span className="estado-vista__icono"><Icono nombre="advertencia" tam={32} /></span>
      <h2>Algo no salió bien</h2>
      <p>{mensaje}</p>
      {onReintentar && (
        <button className="boton boton--borde" onClick={onReintentar}>
          <Icono nombre="repetir" tam={18} /> Reintentar
        </button>
      )}
    </div>
  );
}
