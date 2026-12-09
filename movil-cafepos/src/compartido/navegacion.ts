export type Destino = 'inicio' | 'historial' | 'perfil';

export function leerDestino(hash: string): Destino {
  const ruta = hash.replace(/^#\/?/, '').split('?')[0];
  return ruta === 'historial' || ruta === 'perfil' ? ruta : 'inicio';
}
