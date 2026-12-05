// Puerto de lectura: las reglas de reportes no conocen Prisma ni la base de datos.
export const REPORTES_REPOSITORY = Symbol('REPORTES_REPOSITORY');

export interface OrdenParaReporte {
    createdAt: Date;
    total: number;
    status: string;
    rejectionReason: string | null;
    payments: { method: string; amount: number; status: string }[];
    orderDetails: {
        idBeverage: number | null;
        quantity: number;
        beverage: { name: string } | null;
    }[];
}

export interface MovimientoParaReporte {
    idIngredient: number;
    movementType: string;
    reason: string | null;
    quantity: number;
    ingredient: { name: string; unit: string };
}

export interface ReportesRepository {
    cuentaDelUsuario(idUsuario: number): Promise<{ idLocation: number | null; rol: string; isActive: boolean } | null>;
    existeSucursal(idLocation: number): Promise<boolean>;
    ordenes(idLocation: number, desde: Date, hastaExclusiva: Date): Promise<OrdenParaReporte[]>;
    movimientos(idLocation: number, desde: Date, hastaExclusiva: Date): Promise<MovimientoParaReporte[]>;
    existencias(idLocation: number): Promise<{
        idIngredient: number; stock: number; minStock: number;
        ingredient: { name: string; unit: string; isActive: boolean };
    }[]>;
}
