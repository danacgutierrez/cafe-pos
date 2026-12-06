// Dinero, fechas y la etiqueta legible de una personalización.
import type { Catalogo, Personalizacion } from '../api/tipos.ts';

const PESOS = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', minimumFractionDigits: 0, maximumFractionDigits: 2 });
const PESOS_EXACTO = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', minimumFractionDigits: 2 });

export function dinero(n: number | string | null | undefined, exacto = false): string {
  const v = Number(n ?? 0);
  return (exacto ? PESOS_EXACTO : PESOS).format(Number.isFinite(v) ? v : 0);
}

export function fechaCorta(iso: string): string {
  const d = new Date(iso);
  const hoy = new Date();
  const ayer = new Date();
  ayer.setDate(hoy.getDate() - 1);
  const hora = d.toLocaleTimeString('es-MX', { hour: 'numeric', minute: '2-digit' });
  if (d.toDateString() === hoy.toDateString()) return `Hoy · ${hora}`;
  if (d.toDateString() === ayer.toDateString()) return `Ayer · ${hora}`;
  return `${d.toLocaleDateString('es-MX', { day: 'numeric', month: 'short' })} · ${hora}`;
}

export function saludo(): string {
  const h = new Date().getHours();
  if (h < 12) return 'día';
  if (h < 19) return 'tarde';
  return 'noche';
}

const DULZOR: Record<number, string> = { 25: 'Poco dulce', 50: 'Normal', 100: 'Extra dulce' };

// "Mediano · Leche de avena · Normal · Shot extra"
export function etiquetaPersonalizacion(p: Personalizacion | undefined, catalogo: Catalogo | null): string {
  if (!p) return '';
  const nombre = (id?: number) => catalogo?.options.find((o) => o.id === id)?.name;
  const partes = [
    nombre(p.sizeId),
    nombre(p.milkId),
    p.sweetenerId ? (DULZOR[p.sweetness ?? 50] ?? `${p.sweetness}% dulzor`) : 'Sin endulzar',
    ...(p.extraIds ?? []).map((id) => nombre(id)),
  ];
  return partes.filter(Boolean).join(' · ');
}

// Color de fondo de la foto de cada categoría (como en el Figma).
export function fondoDeTipo(idDrinkType: number | undefined): string {
  const fondos = ['fondo-verde', 'fondo-coral', 'fondo-azul', 'fondo-arena'];
  return fondos[((idDrinkType ?? 1) - 1 + fondos.length) % fondos.length];
}
