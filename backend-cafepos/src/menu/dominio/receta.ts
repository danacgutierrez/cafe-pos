// Resolución de recetas por tamaño (RN-25).
//
// La receta base son las líneas con idSize = null. Un tamaño puede tener sus
// propias cantidades; si no las tiene, se usa la receta base como respaldo.
export function seleccionarLineasPorTamano<T extends { idSize?: number | null }>(
    filas: T[],
    idSize?: number | null,
): T[] {
    // Sin idSize: todas las líneas (formulario del panel).
    if (idSize === undefined) {
        return filas;
    }

    const delTamano = filas.filter((fila) => (fila.idSize ?? null) === idSize);
    const base = filas.filter((fila) => (fila.idSize ?? null) === null);

    if (delTamano.length > 0) {
        return delTamano;
    }
    if (base.length > 0) {
        return base;
    }
    if (idSize === null) {
        // No hay receta base: la disponibilidad general usa las de tamaño.
        return filas;
    }
    return [];
}
