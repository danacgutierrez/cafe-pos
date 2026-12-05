import { BadRequestException } from '@nestjs/common';

// La cafetería opera en Ciudad Obregón: UTC-07 todo el año (sin horario de verano).
// No usar new Date('YYYY-MM-DD').setHours(): interpreta primero UTC y puede
// terminar consultando el día anterior dependiendo del TZ del servidor.
export const DIA_MS = 86400000;
const DESFASE = 7 * 3600000;

export function fechaDelNegocio(instante = new Date()): string {
    return new Date(instante.getTime() - DESFASE).toISOString().slice(0, 10);
}

export function inicioDiaNegocio(fecha: string): Date {
    const n = Date.parse(`${fecha}T00:00:00Z`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha) || !Number.isFinite(n) ||
        new Date(n).toISOString().slice(0, 10) !== fecha) {
        throw new BadRequestException('La fecha debe ser válida y tener formato YYYY-MM-DD.');
    }
    return new Date(n + DESFASE);
}

export function siguienteDiaNegocio(fecha: string): Date {
    return new Date(inicioDiaNegocio(fecha).getTime() + DIA_MS);
}
