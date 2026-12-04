// ---------------------------------------------------------------------------
// config.ts — dónde vive la API (el servicio del avance 2).
//
// Para apuntar a otro backend se cambia esta constante. Aquí NUNCA va una
// clave secreta: todo lo que viaja al navegador es público.
// ---------------------------------------------------------------------------

export const API_URL = 'http://localhost:3000';

/** Cada cuánto se actualizan solas las pantallas en vivo (dashboard, órdenes). */
export const REFRESCO_MS = 20_000;

/** Meta de preparación en minutos (avisos de "lleva X min"). */
export const META_PREPARACION_MIN = 7;
