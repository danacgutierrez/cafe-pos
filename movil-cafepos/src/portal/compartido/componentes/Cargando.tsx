export function Cargando({ texto = 'Preparando tu matcha…' }: { texto?: string }) {
  return (
    <div className="estado-vista" role="status" aria-live="polite">
      <div className="cargando__rueda" aria-hidden="true" />
      <p>{texto}</p>
    </div>
  );
}
