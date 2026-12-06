// compartido/componentes/Icono.tsx — íconos de línea del Figma (24×24,
// trazo 2 px, color = currentColor). Dibujados aquí para no depender de
// una librería.
const TRAZOS: Record<string, string> = {
  inicio: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z',
  taza: 'M4 8h13v6a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM17 9h1.5a2.5 2.5 0 0 1 0 5H17M8 2v3M12 2v3',
  regalo: 'M3 8h18v4H3zM5 12h14v9H5zM12 8v13M12 8S10.5 3 7.5 4.5 9 8 12 8zM12 8s1.5-5 4.5-3.5S15 8 12 8z',
  persona: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0',
  carrito: 'M3 4h2l2.4 11.2a1 1 0 0 0 1 .8h8.9a1 1 0 0 0 1-.8L20 8H6.2M9 20.5h.01M17 20.5h.01',
  campana: 'M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 21h4',
  atras: 'm15 6-6 6 6 6',
  adelante: 'm9 6 6 6-6 6',
  abajo: 'm6 9 6 6 6-6',
  arriba: 'm6 15 6-6 6 6',
  flecha: 'M5 12h14M13 6l6 6-6 6',
  mas: 'M12 5v14M5 12h14',
  menos: 'M5 12h14',
  palomita: 'm5 12.5 4.5 4.5L19 7.5',
  tache: 'M6 6l12 12M18 6 6 18',
  basura: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',
  lapiz: 'M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4',
  correo: 'M3 6h18v12H3zM3 7l9 6 9-6',
  candado: 'M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4',
  ojo: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  telefono: 'M5 3h4l2 5-2.5 1.5a11 11 0 0 0 6 6L16 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 5a2 2 0 0 1 2-2z',
  tienda: 'M4 10v10h16V10M2.5 5 4 2h16l1.5 3v2a3 3 0 0 1-5 2.2 3 3 0 0 1-4.5 0 3 3 0 0 1-4.5 0A3 3 0 0 1 2.5 7zM10 20v-5h4v5',
  camion: 'M2 6h11v10H2zM13 10h4l4 4v2h-8M6 18a2 2 0 1 0 0 .01M17 18a2 2 0 1 0 0 .01',
  carro: 'M5 17H3v-5l2-5h14l2 5v5h-2M3 12h18M7.5 17a2 2 0 1 0 0 .01M16.5 17a2 2 0 1 0 0 .01',
  reloj: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2',
  repetir: 'M20 11a8 8 0 0 0-14.9-3M4 4v4h4M4 13a8 8 0 0 0 14.9 3M20 20v-4h-4',
  tarjeta: 'M2 5h20v14H2zM2 10h20M6 15h4',
  efectivo: 'M2 6h20v12H2zM12 14.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
  banco: 'M3 10h18L12 4zM5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20h18',
  bolsa: 'M5 8h14l-1 13H6zM9 8V6a3 3 0 0 1 6 0v2',
  pin: 'M12 21s7-6.2 7-11.5a7 7 0 0 0-14 0C5 14.8 12 21 12 21zM12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
  estrella: 'm12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3 6.4 20.2l1.1-6.2L3 9.6l6.2-.9z',
  salir: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9',
  recibo: 'M6 2h12v20l-3-2-3 2-3-2-3 2zM9 7h6M9 11h6M9 15h4',
  advertencia: 'M12 3 2 20h20zM12 10v4M12 17v.01',
  buscar: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4',
  codigo: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 18h2v2h-2zM14 18h2v2h-2zM18 14h2v2h-2z',
  vaso: 'M6 4h12l-1.5 16h-9zM6.5 9h11',
  hoja: 'M5 19c0-8 5-14 15-15-1 10-7 15-15 15zM5 19l8-8',
  pastel: 'M4 21v-9h16v9zM4 16c2 1.5 4 1.5 6 0s4-1.5 6 0 2.5 1.5 4 0M12 12V8',
};

export function Icono({ nombre, tam = 22 }: { nombre: string; tam?: number }) {
  return (
    <svg
      width={tam}
      height={tam}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d={TRAZOS[nombre] ?? ''} />
    </svg>
  );
}
