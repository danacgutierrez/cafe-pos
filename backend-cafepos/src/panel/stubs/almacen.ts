// Datos de ejemplo EN MEMORIA para los stubs del panel.
//
// No toca la base de datos: todo vive en este archivo y se reinicia cada
// vez que arranca el servidor. Sirve para que el frontend trabaje contra
// el contrato mientras el backend real se implementa. Cuando un endpoint
// real esté listo, su stub se borra (ver CONTRATO-PANEL.md).
import {
    BadRequestException,
    ConflictException,
    ForbiddenException,
    NotFoundException,
} from '@nestjs/common';
import type { PayloadJwt } from '../../auth/dominio/usuario';
import type {
    AdjustmentDirection,
    AuditEntry,
    AuditModule,
    ClientSummary,
    Customization,
    IngredientAdmin,
    IngredientUnit,
    InventoryItem,
    InventoryMovement,
    Location,
    MenuBeverage,
    MenuDrinkType,
    MenuFlavor,
    MenuOption,
    MovementType,
    OrderDetail,
    OrderLine,
    OrderListItem,
    OrderOrigin,
    OrderPaymentState,
    OrderStatus,
    Pagina,
    PaymentMethod,
    ProductAvailability,
    RejectionReason,
    SesionPanel,
    StaffMember,
    StatusStep,
    StockState,
    Vehicle,
} from '../contrato/respuestas';

/* ---------- registros internos ---------- */

interface StaffRec {
    id: number;
    name: string;
    email: string;
    phone: string;
    role: 'staff' | 'admin';
    isActive: boolean;
    idLocation: number;
    lastLoginAt: string | null;
    mustChangePassword: boolean;
}

interface ClienteRec {
    id: number;
    name: string;
    phone: string;
    email: string | null;
    ordersCount: number;
    walletBalance: number;
    verified: boolean;
}

interface RecetaRec {
    sizeId: number;
    items: { idIngredient: number; quantity: number }[];
}

interface BebidaRec {
    id: number;
    name: string;
    idDrinkType: number;
    idFlavor: number;
    basePrice: number;
    isActive: boolean;
    allowsMilk: boolean;
    description: string;
    imageUrl: string | null;
    recipes: RecetaRec[];
    updatedAt: string;
    updatedBy: string;
}

interface InsumoRec {
    id: number;
    name: string;
    unit: IngredientUnit;
    isActive: boolean;
}

interface ExistenciaRec {
    stock: number;
    minStock: number;
}

interface OrdenRec {
    id: number;
    idLocation: number;
    origin: OrderOrigin;
    deliveryMode: 'PICKUP' | 'DELIVERY';
    status: OrderStatus;
    idClient: number | null;
    lines: OrderLine[];
    subtotal: number;
    walletApplied: number;
    total: number;
    payment: {
        method: PaymentMethod;
        state: OrderPaymentState;
        cardLast4: string | null;
        providerPaymentId: string | null;
    } | null;
    createdAt: string;
    note: string | null;
    arrivedAt: string | null;
    vehicle: Vehicle | null;
    history: { status: OrderStatus; at: string; by: string }[];
    rejection: { reason: RejectionReason; message: string; at: string; by: string } | null;
    deliveryNotes: string | null;
    scheduleTime: string | null;
    createdBy: string | null;
}

/* ---------- utilidades ---------- */

const AHORA = Date.now();
const hace = (minutos: number) => new Date(AHORA - minutos * 60_000).toISOString();
const redondear = (n: number) => Math.round(n * 100) / 100;
const hoy = () => new Date().toISOString().slice(0, 10);

export const ETIQUETAS_ESTADO: Record<OrderStatus, string> = {
    PENDING: 'Recibido',
    IN_PROGRESS: 'En preparación',
    READY: 'Listo',
    COMPLETED: 'Entregado',
    CANCELLED: 'Cancelado',
    REJECTED: 'Rechazado',
};

export const ETIQUETAS_RECHAZO: Record<RejectionReason, string> = {
    NO_STOCK: 'Sin insumos suficientes',
    PRODUCT_UNAVAILABLE: 'Producto no disponible',
    OUT_OF_HOURS: 'Fuera de horario',
    PAYMENT_PROBLEM: 'Problema con el pago',
    OTHER: 'Otro',
};

const ETIQUETAS_MOTIVO_AJUSTE: Record<string, string> = {
    PURCHASE: 'Compra a proveedor',
    RETURN: 'Devolución',
    WASTE: 'Merma',
    COUNT_CORRECTION: 'Corrección de conteo',
    OTHER: 'Otro',
};

// Mismas transiciones que estados/dominio/entidades.ts (RN-12, RN-14).
const TRANSICIONES: Record<OrderStatus, OrderStatus[]> = {
    PENDING: ['IN_PROGRESS', 'CANCELLED', 'REJECTED'],
    IN_PROGRESS: ['READY'],
    READY: ['COMPLETED'],
    COMPLETED: [],
    CANCELLED: [],
    REJECTED: [],
};

// La receta usa la unidad chica: g para kg, ml para L.
const factor = (u: IngredientUnit) => (u === 'kg' || u === 'L' ? 1000 : 1);

export function paginar<T>(items: T[], page?: string, pageSize?: string): Pagina<T> {
    const p = Math.max(1, Number(page ?? 1) || 1);
    const s = Math.min(100, Math.max(1, Number(pageSize ?? 20) || 20));
    return { items: items.slice((p - 1) * s, p * s), total: items.length, page: p, pageSize: s };
}

/* ---------- el almacén ---------- */

export class AlmacenPanel {
    locations: Location[] = [
        { id: 1, name: 'Sucursal Centro', address: 'Av. Miguel Alemán 500, Centro' },
        { id: 2, name: 'Sucursal Norte', address: 'Blvd. Rodolfo Elías Calles 1200' },
    ];

    // Los correos coinciden con las cuentas del seed para que el login real
    // funcione: admin@itson.mx y barista@itson.mx (contraseña cafeteria2026).
    staff: StaffRec[] = [
        { id: 1, name: 'Luis Pérez', email: 'admin@itson.mx', phone: '6441000001', role: 'admin', isActive: true, idLocation: 1, lastLoginAt: hace(5), mustChangePassword: false },
        { id: 2, name: 'Ana Torres', email: 'barista@itson.mx', phone: '6441000002', role: 'staff', isActive: true, idLocation: 1, lastLoginAt: hace(60), mustChangePassword: false },
        { id: 3, name: 'Diego Ramos', email: 'diego@mimamatcha.mx', phone: '6441000003', role: 'staff', isActive: true, idLocation: 1, lastLoginAt: hace(60 * 20), mustChangePassword: true },
        { id: 4, name: 'Paola Cruz', email: 'paola@mimamatcha.mx', phone: '6441000004', role: 'staff', isActive: false, idLocation: 1, lastLoginAt: hace(60 * 24 * 12), mustChangePassword: false },
        { id: 5, name: 'Mario Ruiz', email: 'mario@mimamatcha.mx', phone: '6441000005', role: 'staff', isActive: true, idLocation: 2, lastLoginAt: hace(90), mustChangePassword: false },
    ];

    clients: ClienteRec[] = [
        { id: 1, name: 'Karla Méndez', phone: '6441234567', email: 'karla@itson.mx', ordersCount: 12, walletBalance: 35, verified: true },
        { id: 2, name: 'María López', phone: '6447254553', email: 'maria@correo.mx', ordersCount: 23, walletBalance: 20, verified: true },
        { id: 3, name: 'Jorge Soto', phone: '6449876543', email: null, ordersCount: 4, walletBalance: 0, verified: false },
        { id: 4, name: 'Sofía Ramos', phone: '6445550101', email: 'sofia@correo.mx', ordersCount: 9, walletBalance: 12.5, verified: true },
        { id: 5, name: 'Pedro Gil', phone: '6445550202', email: 'pedro@correo.mx', ordersCount: 2, walletBalance: 0, verified: true },
    ];

    drinkTypes: MenuDrinkType[] = [
        { id: 1, name: 'Matchas', isActive: true },
        { id: 2, name: 'Frappés', isActive: true },
        { id: 3, name: 'Tés', isActive: true },
        { id: 4, name: 'Postres', isActive: true },
    ];

    flavors: MenuFlavor[] = [
        { id: 1, idDrinkType: 1, name: 'Natural', isActive: true },
        { id: 2, idDrinkType: 1, name: 'Fresa', isActive: true },
        { id: 3, idDrinkType: 1, name: 'Vainilla', isActive: true },
        { id: 4, idDrinkType: 1, name: 'Coco', isActive: true },
        { id: 5, idDrinkType: 2, name: 'Fresa', isActive: true },
        { id: 6, idDrinkType: 3, name: 'Chai', isActive: true },
        { id: 7, idDrinkType: 4, name: 'Clásico', isActive: true },
    ];

    options: MenuOption[] = [
        { id: 1, kind: 'SIZE', name: 'Chico', surcharge: 0, isActive: true },
        { id: 2, kind: 'SIZE', name: 'Mediano', surcharge: 10, isActive: true },
        { id: 3, kind: 'SIZE', name: 'Grande', surcharge: 20, isActive: true },
        { id: 4, kind: 'MILK', name: 'Entera', surcharge: 0, isActive: true },
        { id: 5, kind: 'MILK', name: 'Deslactosada', surcharge: 0, isActive: true },
        { id: 6, kind: 'MILK', name: 'Avena', surcharge: 10, isActive: true },
        { id: 7, kind: 'MILK', name: 'Almendra', surcharge: 10, isActive: true },
        { id: 8, kind: 'MILK', name: 'Coco', surcharge: 10, isActive: true },
        { id: 9, kind: 'SWEETENER', name: 'Azúcar', surcharge: 0, isActive: true },
        { id: 10, kind: 'SWEETENER', name: 'Miel de agave', surcharge: 0, isActive: true },
        { id: 11, kind: 'EXTRA', name: 'Shot extra de matcha', surcharge: 15, isActive: true },
        { id: 12, kind: 'EXTRA', name: 'Crema batida', surcharge: 10, isActive: true },
    ];

    ingredients: InsumoRec[] = [
        { id: 1, name: 'Matcha ceremonial', unit: 'g', isActive: true },
        { id: 2, name: 'Matcha culinario', unit: 'g', isActive: true },
        { id: 3, name: 'Leche entera', unit: 'L', isActive: true },
        { id: 4, name: 'Leche de avena', unit: 'L', isActive: true },
        { id: 5, name: 'Leche deslactosada', unit: 'L', isActive: true },
        { id: 6, name: 'Jarabe de fresa', unit: 'ml', isActive: true },
        { id: 7, name: 'Crema batida', unit: 'g', isActive: true },
        { id: 8, name: 'Vaso 16 oz con tapa', unit: 'pz', isActive: true },
        { id: 9, name: 'Jarabe de vainilla', unit: 'ml', isActive: false },
        { id: 10, name: 'Masa de mochi', unit: 'g', isActive: true },
    ];

    // Existencias por sucursal: clave `${idLocation}-${idIngredient}`.
    stocks = new Map<string, ExistenciaRec>([
        ['1-1', { stock: 340, minStock: 500 }],
        ['1-2', { stock: 1200, minStock: 400 }],
        ['1-3', { stock: 18, minStock: 8 }],
        ['1-4', { stock: 2, minStock: 6 }],
        ['1-5', { stock: 12, minStock: 4 }],
        ['1-6', { stock: 0, minStock: 800 }],
        ['1-7', { stock: 900, minStock: 300 }],
        ['1-8', { stock: 240, minStock: 100 }],
        ['1-9', { stock: 0, minStock: 0 }],
        ['1-10', { stock: 600, minStock: 200 }],
        ['2-1', { stock: 800, minStock: 500 }],
        ['2-2', { stock: 500, minStock: 400 }],
        ['2-3', { stock: 10, minStock: 8 }],
        ['2-4', { stock: 9, minStock: 6 }],
        ['2-5', { stock: 3, minStock: 4 }],
        ['2-6', { stock: 1500, minStock: 800 }],
        ['2-7', { stock: 200, minStock: 300 }],
        ['2-8', { stock: 400, minStock: 100 }],
        ['2-9', { stock: 0, minStock: 0 }],
        ['2-10', { stock: 0, minStock: 200 }],
    ]);

    beverages: BebidaRec[] = [
        this.bebida(1, 'Matcha Latte', 1, 1, 85, 'Matcha ceremonial con leche, suave y cremoso.', [[1, 3], [3, 180], [8, 1]], [[1, 4], [3, 240], [8, 1]], [[1, 5], [3, 300], [8, 1]]),
        this.bebida(2, 'Strawberry Matcha', 1, 2, 95, 'Fresa y leche con una capa de matcha ceremonial.', [[1, 3], [3, 160], [6, 20], [8, 1]], [[1, 5], [3, 200], [6, 25], [8, 1]], [[1, 6], [3, 260], [6, 30], [8, 1]]),
        this.bebida(3, 'Matcha Cloud', 1, 3, 98, 'Matcha con espuma de vainilla.', [[1, 3], [3, 180], [9, 15], [8, 1]], [[1, 4], [3, 220], [9, 20], [8, 1]], [[1, 5], [3, 280], [9, 25], [8, 1]]),
        this.bebida(4, 'Coco Matcha', 1, 4, 92, 'Matcha con leche de coco.', [[2, 4], [4, 200], [8, 1]], [[2, 5], [4, 240], [8, 1]], [[2, 6], [4, 300], [8, 1]]),
        this.bebida(5, 'Frappé de Fresa', 2, 5, 99, 'Frappé de fresa con crema batida.', [[6, 30], [3, 150], [7, 20], [8, 1]], [[6, 40], [3, 200], [7, 25], [8, 1]], [[6, 50], [3, 250], [7, 30], [8, 1]]),
        this.bebida(6, 'Té Chai', 3, 6, 78, 'Chai especiado con leche.', [[3, 180], [8, 1]], [[3, 240], [8, 1]], [[3, 300], [8, 1]]),
        { ...this.bebida(7, 'Mochi', 4, 7, 55, 'Mochi relleno, pieza individual.', [[10, 40]], [[10, 40]], [[10, 40]]), isActive: false },
    ];

    orders: OrdenRec[] = [];
    movements: InventoryMovement[] = [];
    audit: AuditEntry[] = [];
    readNotifications = new Set<number>();
    private siguientePago = 1;

    constructor() {
        this.sembrarOrdenes();
        this.sembrarMovimientos();
        this.sembrarAuditoria();
    }

    private bebida(
        id: number, name: string, idDrinkType: number, idFlavor: number, basePrice: number, description: string,
        chico: [number, number][], mediano: [number, number][], grande: [number, number][],
    ): BebidaRec {
        const receta = (sizeId: number, items: [number, number][]) => ({
            sizeId,
            items: items.map(([idIngredient, quantity]) => ({ idIngredient, quantity })),
        });
        return {
            id, name, idDrinkType, idFlavor, basePrice, description,
            isActive: true,
            allowsMilk: idDrinkType !== 4,
            imageUrl: null,
            recipes: [receta(1, chico), receta(2, mediano), receta(3, grande)],
            updatedAt: hace(60 * 24 * 3),
            updatedBy: 'Luis Pérez',
        };
    }

    /* ---------- sesión y sucursal ---------- */

    staffDe(usuario: PayloadJwt): StaffRec {
        const encontrado = this.staff.find((s) => s.email === usuario.correo);
        if (encontrado) return encontrado;
        // Cuenta de staff/admin que no está en los datos de ejemplo: se le
        // asigna la Sucursal Centro.
        return {
            id: 1000 + usuario.sub,
            name: usuario.correo.split('@')[0],
            email: usuario.correo,
            phone: '',
            role: usuario.rol === 'admin' ? 'admin' : 'staff',
            isActive: true,
            idLocation: 1,
            lastLoginAt: null,
            mustChangePassword: false,
        };
    }

    sesion(usuario: PayloadJwt): SesionPanel {
        if (usuario.rol === 'client') {
            const c = this.clients.find((x) => x.id === usuario.idClient);
            return { ...usuario, nombre: c?.name ?? usuario.correo, idLocation: null, location: null, mustChangePassword: false };
        }
        const s = this.staffDe(usuario);
        return {
            ...usuario,
            nombre: s.name,
            idLocation: s.idLocation,
            location: this.location(s.idLocation),
            mustChangePassword: s.mustChangePassword,
        };
    }

    location(id: number): Location {
        const l = this.locations.find((x) => x.id === id);
        if (!l) throw new NotFoundException('Sucursal no encontrada.');
        return l;
    }

    // El staff siempre trabaja en su sucursal; el admin puede elegir.
    sucursalDe(usuario: PayloadJwt, pedida?: string | number): number {
        const propia = this.staffDe(usuario).idLocation;
        if (pedida === undefined || pedida === '') return propia;
        const id = Number(pedida);
        if (usuario.rol !== 'admin' && id !== propia) {
            throw new ForbiddenException('Solo puedes consultar tu propia sucursal');
        }
        this.location(id);
        return id;
    }

    /* ---------- auditoría ---------- */

    registrar(usuario: PayloadJwt, module: AuditModule, action: string, reference: string, details: string, idLocation: number) {
        const s = this.staffDe(usuario);
        this.audit.unshift({
            id: this.audit.length + 1,
            at: new Date().toISOString(),
            user: { id: s.id, name: s.name, role: s.role },
            module, action, reference, details, idLocation,
        });
    }

    /* ---------- inventario ---------- */

    existencia(idLocation: number, idIngredient: number): ExistenciaRec {
        const clave = `${idLocation}-${idIngredient}`;
        let e = this.stocks.get(clave);
        if (!e) {
            e = { stock: 0, minStock: 0 };
            this.stocks.set(clave, e);
        }
        return e;
    }

    insumo(id: number): InsumoRec {
        const i = this.ingredients.find((x) => x.id === id);
        if (!i) throw new NotFoundException('Insumo no encontrado.');
        return i;
    }

    estadoStock(stock: number, minStock: number): StockState {
        if (stock <= 0) return 'OUT';
        return stock <= minStock ? 'LOW' : 'AVAILABLE';
    }

    aInventario(insumo: InsumoRec, idLocation: number): InventoryItem {
        const e = this.existencia(idLocation, insumo.id);
        const consumoDiario = this.consumoDiario(insumo.id, idLocation);
        const ultimo = this.movements.find((m) => m.idIngredient === insumo.id && m.idLocation === idLocation);
        return {
            id: insumo.id,
            name: insumo.name,
            unit: insumo.unit,
            stock: e.stock,
            minStock: e.minStock,
            isLow: e.stock <= e.minStock,
            daysOfCoverage: consumoDiario > 0 ? redondear(e.stock / consumoDiario) : null,
            suggestedReplenishment: Math.max(0, Math.ceil(14 * consumoDiario - e.stock)),
            state: this.estadoStock(e.stock, e.minStock),
            idLocation,
            lastMovement: ultimo
                ? { at: ultimo.createdAt, user: ultimo.responsible, quantity: ultimo.quantity, type: ultimo.movementType }
                : null,
        };
    }

    private consumoDiario(idIngredient: number, idLocation: number): number {
        const desde = AHORA - 7 * 864e5;
        const salidas = this.movements
            .filter((m) => m.idIngredient === idIngredient && m.idLocation === idLocation && m.movementType === 'SALE' && Date.parse(m.createdAt) >= desde)
            .reduce((suma, m) => suma - m.quantity, 0);
        return redondear(salidas / 7);
    }

    mover(
        usuario: PayloadJwt | null, idLocation: number, idIngredient: number, movementType: MovementType,
        cantidadConSigno: number, reason: string | null, note: string | null,
    ): InventoryMovement {
        const insumo = this.insumo(idIngredient);
        const e = this.existencia(idLocation, idIngredient);
        const nuevo = redondear(e.stock + cantidadConSigno);
        if (nuevo < 0) {
            throw new ConflictException(`No hay existencia suficiente de '${insumo.name}' (RN-28).`);
        }
        e.stock = nuevo;
        const mov: InventoryMovement = {
            id: this.movements.length + 1,
            idIngredient,
            ingredientName: insumo.name,
            unit: insumo.unit,
            idLocation,
            movementType,
            direction: cantidadConSigno >= 0 ? 'IN' : 'OUT',
            quantity: cantidadConSigno,
            balanceAfter: nuevo,
            reason,
            note,
            responsible: usuario ? this.staffDe(usuario).name : 'Sistema',
            createdAt: new Date().toISOString(),
        };
        this.movements.unshift(mov);
        return mov;
    }

    ajustar(usuario: PayloadJwt, idLocation: number, idIngredient: number, direction: AdjustmentDirection, quantity: number, reason: string, note?: string) {
        const insumo = this.insumo(idIngredient);
        if (!insumo.isActive) {
            throw new ConflictException('Solo se ajustan insumos activos.');
        }
        const antes = this.existencia(idLocation, idIngredient).stock;
        const tipo: MovementType = reason === 'WASTE' ? 'WASTE' : reason === 'PURCHASE' ? 'ENTRY' : reason === 'RETURN' ? 'RETURN' : 'ADJUSTMENT';
        const signo = direction === 'IN' ? 1 : -1;
        const mov = this.mover(usuario, idLocation, idIngredient, tipo, signo * quantity, ETIQUETAS_MOTIVO_AJUSTE[reason] ?? reason, note ?? null);
        this.registrar(
            usuario, 'INVENTORY', direction === 'IN' ? 'Aumentó inventario' : 'Disminuyó inventario', insumo.name,
            `Existencia ${antes} ${insumo.unit} → ${mov.balanceAfter} ${insumo.unit} · ${ETIQUETAS_MOTIVO_AJUSTE[reason] ?? reason}`,
            idLocation,
        );
        return mov;
    }

    aInsumoAdmin(insumo: InsumoRec, idLocation: number): IngredientAdmin {
        const e = this.existencia(idLocation, insumo.id);
        return {
            id: insumo.id,
            name: insumo.name,
            unit: insumo.unit,
            isActive: insumo.isActive,
            idLocation,
            stock: e.stock,
            minStock: e.minStock,
            usedInRecipes: this.productosQueUsan(insumo.id).filter((b) => b.isActive).length,
        };
    }

    productosQueUsan(idIngredient: number): BebidaRec[] {
        return this.beverages.filter((b) => b.recipes.some((r) => r.items.some((i) => i.idIngredient === idIngredient)));
    }

    /* ---------- menú y productos ---------- */

    bebida$(id: number): BebidaRec {
        const b = this.beverages.find((x) => x.id === id);
        if (!b) throw new NotFoundException('Producto no encontrado.');
        return b;
    }

    opcion(id: number): MenuOption {
        const o = this.options.find((x) => x.id === id);
        if (!o) throw new NotFoundException(`Opción ${id} no encontrada.`);
        return o;
    }

    disponibilidad(b: BebidaRec, idLocation: number): { availability: ProductAvailability; canMake: number } {
        const receta = b.recipes.find((r) => r.sizeId === 2) ?? b.recipes[0];
        if (!receta || receta.items.length === 0) return { availability: 'OUT_OF_STOCK', canMake: 0 };
        const usaInactivo = b.recipes.some((r) => r.items.some((i) => !this.insumo(i.idIngredient).isActive));
        if (usaInactivo) return { availability: 'INACTIVE_INGREDIENT', canMake: 0 };
        const alcanza = Math.min(
            ...receta.items.map((i) => {
                const insumo = this.insumo(i.idIngredient);
                return Math.floor((this.existencia(idLocation, i.idIngredient).stock * factor(insumo.unit)) / i.quantity);
            }),
        );
        return { availability: alcanza > 0 ? 'AVAILABLE' : 'OUT_OF_STOCK', canMake: alcanza };
    }

    aMenuBebida(b: BebidaRec, idLocation: number): MenuBeverage {
        const { availability, canMake } = this.disponibilidad(b, idLocation);
        return {
            id: b.id, name: b.name, idDrinkType: b.idDrinkType, idFlavor: b.idFlavor, basePrice: b.basePrice,
            isActive: b.isActive, allowsMilk: b.allowsMilk, description: b.description, imageUrl: b.imageUrl,
            availability, canMake,
        };
    }

    /* ---------- precios y líneas ---------- */

    linea(idBeverage: number, quantity: number, c: Customization = {}, idLocation?: number): OrderLine {
        const b = this.bebida$(idBeverage);
        if (!b.isActive) throw new ConflictException(`'${b.name}' está desactivado.`);
        if (idLocation !== undefined && this.disponibilidad(b, idLocation).availability !== 'AVAILABLE') {
            throw new ConflictException(`'${b.name}' no está disponible en esta sucursal.`);
        }
        const partes: string[] = [];
        let recargos = 0;
        const usar = (id: number | undefined, kind: MenuOption['kind']) => {
            if (id === undefined) return;
            const o = this.opcion(id);
            if (o.kind !== kind) throw new BadRequestException(`La opción ${id} no es de tipo ${kind}.`);
            if (!o.isActive) throw new ConflictException(`La opción '${o.name}' está desactivada (RN-02).`);
            recargos += o.surcharge;
            partes.push(kind === 'MILK' ? `Leche de ${o.name.toLowerCase()}` : o.name);
        };
        usar(c.sizeId, 'SIZE');
        if (c.milkId !== undefined && !b.allowsMilk) throw new ConflictException('Esa bebida no admite leche (RN-06).');
        usar(c.milkId, 'MILK');
        usar(c.sweetenerId, 'SWEETENER');
        if (c.sweetness !== undefined) {
            if (c.sweetenerId === undefined) throw new BadRequestException('El nivel de dulzor solo aplica si se eligió un endulzante (RN-06).');
            partes.push(`Dulzor ${c.sweetness} %`);
        }
        for (const id of c.extraIds ?? []) usar(id, 'EXTRA');
        const unitPrice = redondear(b.basePrice + recargos);
        return {
            idBeverage: b.id,
            name: b.name,
            quantity,
            unitPrice,
            lineTotal: redondear(unitPrice * quantity),
            customization: c,
            customizationLabel: partes.join(' · '),
            note: c.note ?? null,
        };
    }

    // Descuenta insumos de la receta del tamaño elegido (o la mediana).
    descontarReceta(usuario: PayloadJwt | null, idLocation: number, lineas: OrderLine[], idOrder: number) {
        for (const l of lineas) {
            const b = this.bebida$(l.idBeverage);
            const receta = b.recipes.find((r) => r.sizeId === (l.customization.sizeId ?? 2)) ?? b.recipes[0];
            for (const i of receta?.items ?? []) {
                const insumo = this.insumo(i.idIngredient);
                this.mover(usuario, idLocation, i.idIngredient, 'SALE', -(i.quantity * l.quantity) / factor(insumo.unit), `Orden #${idOrder}`, null);
            }
        }
    }

    /* ---------- órdenes ---------- */

    orden(id: number): OrdenRec {
        const o = this.orders.find((x) => x.id === id);
        if (!o) throw new NotFoundException('Orden no encontrada.');
        return o;
    }

    verificarSucursal(usuario: PayloadJwt, o: OrdenRec) {
        if (usuario.rol === 'staff' && this.staffDe(usuario).idLocation !== o.idLocation) {
            throw new ForbiddenException('La orden es de otra sucursal');
        }
    }

    aCliente(id: number | null): ClientSummary | null {
        if (id === null) return null;
        const c = this.clients.find((x) => x.id === id);
        return c ? { ...c } : null;
    }

    aListado(o: OrdenRec): OrderListItem {
        const cliente = this.aCliente(o.idClient);
        return {
            id: o.id,
            origin: o.origin,
            deliveryMode: o.deliveryMode,
            status: o.status,
            statusLabel: ETIQUETAS_ESTADO[o.status],
            idLocation: o.idLocation,
            idClient: o.idClient,
            clientName: cliente?.name ?? null,
            itemsSummary: o.lines.map((l) => `${l.quantity} × ${l.name}`).join(', '),
            itemsCount: o.lines.reduce((s, l) => s + l.quantity, 0),
            total: o.total,
            paymentState: o.payment?.state ?? 'PENDING',
            paymentMethod: o.payment?.method ?? null,
            createdAt: o.createdAt,
            minutesAgo: Math.max(0, Math.round((Date.now() - Date.parse(o.createdAt)) / 60_000)),
            note: o.note,
            arrivedAt: o.arrivedAt,
            vehicle: o.vehicle,
        };
    }

    aDetalle(o: OrdenRec): OrderDetail {
        const cadena: OrderStatus[] = ['PENDING', 'IN_PROGRESS', 'READY', 'COMPLETED'];
        const paso = (s: OrderStatus): StatusStep => {
            const h = o.history.find((x) => x.status === s);
            return { status: s, label: ETIQUETAS_ESTADO[s], at: h?.at ?? null, by: h?.by ?? null };
        };
        const history = cadena.map(paso);
        if (o.status === 'CANCELLED' || o.status === 'REJECTED') history.push(paso(o.status));
        return {
            ...this.aListado(o),
            label: ETIQUETAS_ESTADO[o.status],
            lines: o.lines,
            client: this.aCliente(o.idClient),
            history,
            payment: o.payment
                ? { ...o.payment, subtotal: o.subtotal, walletApplied: o.walletApplied, total: o.total }
                : null,
            rejection: o.rejection
                ? { ...o.rejection, reasonLabel: ETIQUETAS_RECHAZO[o.rejection.reason] }
                : null,
            deliveryNotes: o.deliveryNotes,
            scheduleTime: o.scheduleTime,
            createdBy: o.createdBy,
        };
    }

    cambiarEstado(usuario: PayloadJwt, o: OrdenRec, destino: OrderStatus) {
        if (TRANSICIONES[o.status].length === 0) {
            throw new ConflictException('El pedido ya está entregado, cancelado o rechazado y no se puede modificar (RN-15).');
        }
        if (!TRANSICIONES[o.status].includes(destino)) {
            throw new ConflictException(`No se puede avanzar de '${o.status}' a '${destino}' (RN-12).`);
        }
        if (destino === 'COMPLETED' && o.payment?.state !== 'PAID') {
            throw new ConflictException('Cobra el pedido antes de entregarlo.');
        }
        o.status = destino;
        o.history.push({ status: destino, at: new Date().toISOString(), by: this.staffDe(usuario).name });
    }

    nuevoIdOrden(): number {
        return Math.max(1000, ...this.orders.map((o) => o.id)) + 1;
    }

    nuevoIdPago(): number {
        return this.siguientePago++;
    }

    /* ---------- personal ---------- */

    aStaff(s: StaffRec): StaffMember {
        return { ...s, locationName: this.location(s.idLocation).name };
    }

    /* ---------- datos iniciales ---------- */

    private sembrarOrdenes() {
        const orden = (
            id: number, idLocation: number, origin: OrderOrigin, status: OrderStatus, idClient: number | null,
            minutos: number, items: [number, number, Customization?][],
            extra: Partial<OrdenRec> = {},
        ) => {
            const lines = items.map(([idBev, qty, c]) => this.linea(idBev, qty, c ?? { sizeId: 2 }));
            const subtotal = redondear(lines.reduce((s, l) => s + l.lineTotal, 0));
            const cadena: OrderStatus[] = ['PENDING', 'IN_PROGRESS', 'READY', 'COMPLETED'];
            const hasta = cadena.indexOf(status);
            const history = (hasta >= 0 ? cadena.slice(0, hasta + 1) : ['PENDING' as OrderStatus])
                .map((s, i) => ({ status: s, at: hace(minutos - i * 3), by: i === 0 ? 'App' : 'Ana Torres' }));
            const rec: OrdenRec = {
                id, idLocation, origin, status, idClient, lines, subtotal,
                walletApplied: 0,
                total: subtotal,
                payment: { method: 'CARD', state: 'PAID', cardLast4: '4242', providerPaymentId: `DEMO-${id}` },
                createdAt: hace(minutos),
                note: null,
                arrivedAt: null,
                vehicle: null,
                history,
                rejection: null,
                deliveryNotes: null,
                scheduleTime: null,
                createdBy: origin === 'IN_STORE' ? 'Ana Torres' : null,
                deliveryMode: origin === 'APP_DELIVERY' ? 'DELIVERY' : 'PICKUP',
                ...extra,
            };
            this.orders.push(rec);
        };

        orden(1053, 1, 'APP_DELIVERY', 'PENDING', 3, 4, [[6, 1]], {
            payment: { method: 'CASH', state: 'PENDING', cardLast4: null, providerPaymentId: null },
            deliveryNotes: 'Casa azul, tocar el timbre',
        });
        orden(1048, 1, 'APP_CURBSIDE', 'PENDING', 2, 3, [[1, 2, { sizeId: 2, milkId: 6, extraIds: [11], note: 'con poco hielo' }]], {
            walletApplied: 0,
            note: 'Nota: con poco hielo',
        });
        orden(1052, 1, 'IN_STORE', 'IN_PROGRESS', 5, 6, [[3, 2, { sizeId: 2, sweetenerId: 9, sweetness: 50 }]]);
        orden(1049, 1, 'IN_STORE', 'IN_PROGRESS', null, 9, [[2, 1, { sizeId: 1 }]], {
            payment: { method: 'CASH', state: 'PAID', cardLast4: null, providerPaymentId: null },
        });
        orden(1047, 1, 'APP_CURBSIDE', 'READY', 4, 14, [[2, 1, { sizeId: 3 }]], {
            arrivedAt: hace(1),
            vehicle: { model: 'Nissan Versa', color: 'gris', plate: 'ABC-123' },
        });
        orden(1050, 1, 'APP_PICKUP', 'READY', 1, 12, [[5, 2], [6, 1]]);
        orden(1046, 1, 'IN_STORE', 'COMPLETED', null, 16, [[1, 1]], {
            payment: { method: 'TRANSFER', state: 'PAID', cardLast4: null, providerPaymentId: null },
        });
        orden(1044, 1, 'APP_PICKUP', 'REJECTED', 2, 45, [[4, 1]], {
            payment: { method: 'CARD', state: 'REFUNDED', cardLast4: '4242', providerPaymentId: 'DEMO-1044' },
            rejection: { reason: 'NO_STOCK', message: 'Lamentamos el inconveniente, no tenemos leche de coco disponible.', at: hace(43), by: 'Ana Torres' },
        });
        orden(1043, 1, 'APP_PICKUP', 'COMPLETED', 2, 90, [[1, 1, { sizeId: 2, milkId: 6 }]]);
        orden(1051, 2, 'APP_PICKUP', 'PENDING', 4, 2, [[1, 1]]);
        orden(1045, 2, 'IN_STORE', 'COMPLETED', null, 30, [[5, 1]], {
            payment: { method: 'CASH', state: 'PAID', cardLast4: null, providerPaymentId: null },
        });
        // REJECTED: el historial muestra también el paso de rechazo.
        const rechazada = this.orders.find((o) => o.id === 1044);
        rechazada?.history.push({ status: 'REJECTED', at: hace(43), by: 'Ana Torres' });
        this.orders.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    }

    private sembrarMovimientos() {
        const mov = (minutos: number, idLocation: number, idIngredient: number, type: MovementType, quantity: number, reason: string, who: string) => {
            const insumo = this.insumo(idIngredient);
            this.movements.push({
                id: this.movements.length + 1,
                idIngredient,
                ingredientName: insumo.name,
                unit: insumo.unit,
                idLocation,
                movementType: type,
                direction: quantity >= 0 ? 'IN' : 'OUT',
                quantity,
                balanceAfter: this.existencia(idLocation, idIngredient).stock,
                reason,
                note: null,
                responsible: who,
                createdAt: hace(minutos),
            });
        };
        mov(30, 1, 1, 'SALE', -40, 'Ventas del día', 'Ana Torres');
        mov(60 * 5, 1, 2, 'ENTRY', 1000, 'Compra a proveedor', 'Luis Pérez');
        mov(60 * 2, 1, 3, 'SALE', -2, 'Ventas del día', 'Ana Torres');
        mov(60 * 3, 1, 4, 'WASTE', -1, 'Merma', 'Ana Torres');
        mov(60 * 4, 1, 5, 'SALE', -1, 'Ventas del día', 'Luis Pérez');
        mov(60 * 24, 1, 6, 'SALE', -300, 'Ventas del día', 'Ana Torres');
        mov(60 * 24, 1, 7, 'ENTRY', 500, 'Compra a proveedor', 'Luis Pérez');
        mov(60 * 26, 1, 8, 'SALE', -50, 'Ventas del día', 'Ana Torres');
        for (let dia = 1; dia <= 6; dia++) {
            mov(60 * 24 * dia + 60, 1, 1, 'SALE', -(35 + dia * 3), 'Ventas del día', 'Ana Torres');
            mov(60 * 24 * dia + 70, 1, 3, 'SALE', -(3 + (dia % 2)), 'Ventas del día', 'Ana Torres');
        }
        mov(60 * 8, 2, 1, 'ENTRY', 500, 'Compra a proveedor', 'Mario Ruiz');
        this.movements.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    }

    private sembrarAuditoria() {
        const e = (minutos: number, idUser: number, module: AuditModule, action: string, reference: string, details: string, idLocation = 1) => {
            const s = this.staff.find((x) => x.id === idUser)!;
            this.audit.push({
                id: this.audit.length + 1,
                at: hace(minutos),
                user: { id: s.id, name: s.name, role: s.role },
                module, action, reference, details, idLocation,
            });
        };
        e(20, 1, 'CATALOG', 'Desactivó insumo', 'Jarabe de vainilla', 'Estado Activo → Inactivo');
        e(65, 1, 'CATALOG', 'Modificó receta', 'Matcha Fresa', 'Jarabe de fresa 20 ml → 25 ml');
        e(140, 2, 'INVENTORY', 'Disminuyó inventario', 'Leche de avena', 'Existencia 3 L → 2 L · Merma');
        e(160, 2, 'ORDERS', 'Orden preparada', '#1048', 'Preparando → Listo');
        e(180, 2, 'ORDERS', 'Orden rechazada', '#1044', 'Motivo: Sin insumos suficientes');
        e(240, 2, 'ORDERS', 'Venta en sucursal', '#1049', 'Total $95 · Tarjeta · Sin cliente');
        e(60 * 24, 1, 'INVENTORY', 'Aumentó inventario', 'Matcha ceremonial', 'Existencia 250 g → 850 g · Compra a proveedor');
        e(60 * 24 * 2, 1, 'STAFF', 'Dio de alta staff', 'Diego Ramos', 'Rol Staff');
        e(60 * 30, 5, 'INVENTORY', 'Aumentó inventario', 'Matcha ceremonial', 'Existencia 300 g → 800 g · Compra a proveedor', 2);
        this.audit.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
        this.audit.forEach((x, i) => (x.id = this.audit.length - i));
    }
}

// Una sola instancia compartida por todos los controladores stub (los de
// "antes" y los de "después" viven en módulos distintos).
export const almacen = new AlmacenPanel();

export { hoy, redondear };
