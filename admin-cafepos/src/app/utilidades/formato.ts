// ---------------------------------------------------------------------------
// utilidades/formato.ts — números, dinero y fechas en español de México, y
// los pipes que los usan desde las plantillas.
// ---------------------------------------------------------------------------

import { Pipe, type PipeTransform } from '@angular/core';

const PESOS = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', minimumFractionDigits: 0, maximumFractionDigits: 2 });
const PESOS_EXACTO = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', minimumFractionDigits: 2, maximumFractionDigits: 2 });
const NUMERO = new Intl.NumberFormat('es-MX', { maximumFractionDigits: 3 });
const ZONA_NEGOCIO = 'America/Hermosillo';

export function dinero(n: number | null | undefined, exacto = false): string {
  if (n === null || n === undefined || Number.isNaN(n)) return '—';
  return (exacto ? PESOS_EXACTO : PESOS).format(n);
}

export function numero(n: number | null | undefined): string {
  if (n === null || n === undefined || Number.isNaN(n)) return '—';
  return NUMERO.format(n);
}

/** "hace 4 min", "hace 2 h", "ahora". */
export function hace(iso: string | null | undefined, ahora = Date.now()): string {
  if (!iso) return '—';
  const min = Math.max(0, Math.round((ahora - new Date(iso).getTime()) / 60_000));
  if (min < 1) return 'ahora';
  if (min < 60) return `hace ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `hace ${h} h`;
  const d = Math.floor(h / 24);
  return d === 1 ? 'ayer' : `hace ${d} días`;
}

export function minutosDesde(iso: string | null | undefined, ahora = Date.now()): number {
  if (!iso) return 0;
  return Math.max(0, Math.round((ahora - new Date(iso).getTime()) / 60_000));
}

export function hora(iso: string | null | undefined): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleTimeString('es-MX', { timeZone: ZONA_NEGOCIO, hour: '2-digit', minute: '2-digit', hour12: false });
}

export function fechaHora(iso: string | null | undefined): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('es-MX', { timeZone: ZONA_NEGOCIO, day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false });
}

/** "Jueves 26 de noviembre" */
export function fechaLarga(d: Date | string = new Date()): string {
  const fecha = typeof d === 'string' ? new Date(`${d}T12:00:00-07:00`) : d;
  const texto = fecha.toLocaleDateString('es-MX', { timeZone: ZONA_NEGOCIO, weekday: 'long', day: 'numeric', month: 'long' });
  return texto.charAt(0).toUpperCase() + texto.slice(1).replace(',', '');
}

/** YYYY-MM-DD del negocio, aunque el operador esté en otra zona horaria. */
export function isoDia(d: Date = new Date()): string {
  return new Date(d.getTime() - 7 * 3_600_000).toISOString().slice(0, 10);
}

export function sumarDias(d: Date, dias: number): Date {
  // Sonora no cambia de horario; sumar días no depende del DST del navegador.
  return new Date(d.getTime() + dias * 86_400_000);
}

export function iniciales(nombre: string | null | undefined): string {
  if (!nombre) return '?';
  return nombre
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join('');
}

/* ---------- pipes ---------- */

@Pipe({ name: 'moneda' })
export class MonedaPipe implements PipeTransform {
  transform(n: number | null | undefined, exacto = false): string {
    return dinero(n, exacto);
  }
}

@Pipe({ name: 'numero' })
export class NumeroPipe implements PipeTransform {
  transform(n: number | null | undefined): string {
    return numero(n);
  }
}

/** Impuro a propósito: "hace 3 min" tiene que avanzar con cada refresco. */
@Pipe({ name: 'hace', pure: false })
export class HacePipe implements PipeTransform {
  transform(iso: string | null | undefined): string {
    return hace(iso);
  }
}

@Pipe({ name: 'hora' })
export class HoraPipe implements PipeTransform {
  transform(iso: string | null | undefined): string {
    return hora(iso);
  }
}

@Pipe({ name: 'fechaHora' })
export class FechaHoraPipe implements PipeTransform {
  transform(iso: string | null | undefined): string {
    return fechaHora(iso);
  }
}

@Pipe({ name: 'iniciales' })
export class InicialesPipe implements PipeTransform {
  transform(nombre: string | null | undefined): string {
    return iniciales(nombre);
  }
}

export const PIPES = [MonedaPipe, NumeroPipe, HacePipe, HoraPipe, FechaHoraPipe, InicialesPipe] as const;
