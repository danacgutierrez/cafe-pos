// Foto de la bebida, o un vaso sobre el color de su categoría cuando el
// admin todavía no subió imagen.
import { Icono } from '../../../compartido/componentes/Icono.tsx';
import { fondoDeTipo } from '../../../compartido/utilidades/formato.ts';

export function FotoBebida({
  idDrinkType,
  imagen,
  chica = false,
  producto = false,
}: {
  idDrinkType?: number;
  imagen?: string | null;
  chica?: boolean;
  producto?: boolean;
}) {
  const clase = `foto ${chica ? 'foto--chica' : ''} ${producto ? 'fondo-arena' : fondoDeTipo(idDrinkType)}`;
  return (
    <span className={clase} aria-hidden="true">
      {imagen ? <img src={imagen} alt="" loading="lazy" /> : <Icono nombre={producto ? 'pastel' : 'vaso'} tam={chica ? 22 : 34} />}
    </span>
  );
}
