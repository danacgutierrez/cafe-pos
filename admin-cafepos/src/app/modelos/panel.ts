// ---------------------------------------------------------------------------
// modelos/panel.ts — COPIA del contrato del backend.
//
// La primera parte es backend-cafepos/src/panel/contrato/respuestas.ts tal
// cual: lo que responde cada endpoint (dentro de `data`). Si el back cambia
// algo allá, se cambia aquí también. Son los mismos tipos que usaría React:
// el contrato con la API no cambia porque cambie el framework.
//
// La segunda parte (al final) son los CUERPOS que manda el panel, sacados de
// los DTO de panel/contrato/*.dto.ts y menu/dto/menu.dto.ts.
// ---------------------------------------------------------------------------

/* ---------- valores cerrados ---------- */

export type Rol = 'client' | 'staff' | 'admin';

// REJECTED es nuevo: lo usa POST /orders/:id/reject.
export type OrderStatus = 'PENDING' | 'IN_PROGRESS' | 'READY' | 'COMPLETED' | 'CANCELLED' | 'REJECTED';

// Canal por el que entró el pedido (filtros del tablero de Figma).
export type OrderOrigin = 'APP_PICKUP' | 'APP_CURBSIDE' | 'APP_DELIVERY' | 'IN_STORE';

export type PaymentMethod = 'CARD' | 'CASH' | 'TRANSFER';

// Estado de cobro del pedido completo (no de un pago individual).
export type OrderPaymentState = 'PENDING' | 'PAID' | 'REFUNDED';

export type RejectionReason =
    | 'NO_STOCK'            // Sin insumos suficientes
    | 'PRODUCT_UNAVAILABLE' // Producto no disponible
    | 'OUT_OF_HOURS'        // Fuera de horario
    | 'PAYMENT_PROBLEM'     // Problema con el pago
    | 'OTHER';              // Otro

// Unidad en la que se muestra la existencia. Las recetas siempre usan la
// unidad chica equivalente: g para g/kg, ml para ml/L, pz para pz.
export type IngredientUnit = 'g' | 'kg' | 'ml' | 'L' | 'pz';

export type StockState = 'AVAILABLE' | 'LOW' | 'OUT';

// Disponible · Sin insumos (usa un insumo desactivado; llega cuando los
// insumos tengan isActive) · Agotado (sin receta o la existencia no alcanza).
export type ProductAvailability = 'AVAILABLE' | 'INACTIVE_INGREDIENT' | 'OUT_OF_STOCK';

export type AdjustmentDirection = 'IN' | 'OUT';

export type AdjustmentReason = 'PURCHASE' | 'RETURN' | 'WASTE' | 'COUNT_CORRECTION' | 'OTHER';

export type MovementType = 'ENTRY' | 'SALE' | 'WASTE' | 'ADJUSTMENT' | 'RETURN';

export type AuditModule = 'ORDERS' | 'INVENTORY' | 'CATALOG' | 'STAFF';

export type NotificationType = 'CLIENT_ARRIVED' | 'NEW_ORDER' | 'LOW_STOCK' | 'PAYMENT_PENDING';

/* ---------- comunes ---------- */

export interface Pagina<T> {
    items: T[];
    total: number;
    page: number;     // empieza en 1
    pageSize: number;
}

export interface Mensaje {
    mensaje: string;
}

export interface Location {
    id: number;
    name: string;
    address: string;
}

/* ---------- sesión ---------- */

// GET /auth/yo. Es el contenido del JWT de siempre más los datos del panel.
export interface SesionPanel {
    sub: number;
    correo: string;
    rol: Rol;
    idClient: number | null;
    nombre: string;
    idLocation: number | null;   // null para clientes
    location: Location | null;
    mustChangePassword: boolean; // true tras alta con contraseña temporal
}

/* ---------- dashboard ---------- */

export interface AttentionItem {
    idOrder: number;
    clientName: string | null;
    reason: 'CLIENT_ARRIVED' | 'PAYMENT_PENDING' | 'NEW_ORDER';
    detail: string;                         // "Ya llegó en su auto · Nissan gris ABC-123"
    since: string;                          // ISO
    action: 'DELIVER' | 'CHARGE' | 'ACCEPT';
}

export interface InventoryAlert {
    idIngredient: number;
    name: string;
    stock: number;
    unit: IngredientUnit;
    minStock: number;
    state: StockState;                      // solo LOW u OUT
}

export interface DashboardSummary {
    idLocation: number;
    date: string;                           // YYYY-MM-DD
    counts: { pending: number; inProgress: number; ready: number; completedToday: number };
    salesToday: { total: number; averageTicket: number; orders: number } | null; // null para staff (RN-47)
    attention: AttentionItem[];
    inventoryAlerts: InventoryAlert[];
}

/* ---------- órdenes ---------- */

export interface Customization {
    sizeId?: number;
    milkId?: number;
    sweetenerId?: number;
    sweetness?: number;  // 0 a 100
    extraIds?: number[];
    note?: string;
}

export interface OrderLine {
    idBeverage: number;
    name: string;
    quantity: number;
    unitPrice: number;          // precio congelado al vender
    lineTotal: number;
    customization: Customization;
    customizationLabel: string; // "Mediano · Leche de avena · Extra shot"
    note: string | null;
}

export interface Vehicle {
    model: string;
    color: string;
    plate: string;
}

export interface OrderListItem {
    id: number;
    origin: OrderOrigin;
    deliveryMode: 'PICKUP' | 'DELIVERY';
    status: OrderStatus;
    statusLabel: string;        // Recibido, En preparación, Listo, Entregado, Cancelado, Rechazado
    idLocation: number;
    idClient: number | null;    // null = venta "Sin cuenta"
    clientName: string | null;
    itemsSummary: string;       // "2 × Matcha Latte, 1 × Chai"
    itemsCount: number;
    total: number;
    paymentState: OrderPaymentState;
    paymentMethod: PaymentMethod | null;
    createdAt: string;
    minutesAgo: number;
    note: string | null;
    arrivedAt: string | null;   // el cliente avisó "Ya llegué"
    vehicle: Vehicle | null;
}

export interface ClientSummary {
    id: number;
    name: string;
    phone: string;
    email: string | null;
    ordersCount: number;
    walletBalance: number;      // monedero en pesos
    verified: boolean;
}

export interface StatusStep {
    status: OrderStatus;
    label: string;
    at: string | null;          // null = todavía no pasa
    by: string | null;          // nombre de quien lo movió
}

export interface OrderPayment {
    method: PaymentMethod;
    state: OrderPaymentState;
    cardLast4: string | null;
    providerPaymentId: string | null;
    subtotal: number;
    walletApplied: number;
    total: number;
}

export interface OrderRejection {
    reason: RejectionReason;
    reasonLabel: string;
    message: string;
    at: string;
    by: string;
}

// GET /orders/:id, PATCH /orders/:id/status, POST /orders/:id/reject.
// Incluye `label` para seguir siendo compatible con la respuesta anterior
// de PATCH /orders/:id/status.
export interface OrderDetail extends OrderListItem {
    label: string;
    lines: OrderLine[];
    client: ClientSummary | null;
    history: StatusStep[];
    payment: OrderPayment | null;
    rejection: OrderRejection | null;
    deliveryNotes: string | null;
    scheduleTime: string | null;
    createdBy: string | null;   // staff que registró la venta en caja
}

/* ---------- venta en caja ---------- */

// POST /orders/preview
export interface SalePreview {
    lines: OrderLine[];
    subtotal: number;
    walletAvailable: number;
    walletApplied: number;
    total: number;
    warnings: string[];
}

// POST /orders/in-store
export interface SaleCreated {
    order: OrderDetail;
    change: number | null;      // cambio a entregar si fue efectivo
}

/* ---------- menú (GET /menu) ---------- */
// Misma forma que hoy ({ drinkTypes, flavors, options, beverages }) con
// campos nuevos en cada bebida, para no romper la app del cliente.

export interface MenuDrinkType {
    id: number;
    name: string;               // también funciona como categoría: Matchas, Frappés, Tés, Postres
    isActive: boolean;
}

export interface MenuFlavor {
    id: number;
    idDrinkType: number;
    name: string;
    isActive: boolean;
}

export interface MenuOption {
    id: number;
    kind: 'SIZE' | 'MILK' | 'SWEETENER' | 'EXTRA';
    name: string;
    surcharge: number;
    isActive: boolean;
}

export interface MenuBeverage {
    id: number;
    name: string;
    idDrinkType: number;
    idFlavor: number;
    basePrice: number;
    isActive: boolean;
    allowsMilk: boolean;
    description: string;
    imageUrl: string | null;
    availability: ProductAvailability; // de la sucursal consultada
    canMake: number;                   // cuántas alcanzan con la receta
}

export interface MenuPanel {
    drinkTypes: MenuDrinkType[];
    flavors: MenuFlavor[];
    options: MenuOption[];
    beverages: MenuBeverage[];
}

/* ---------- inventario ---------- */

export interface MovementSummary {
    at: string;
    user: string;
    quantity: number;           // con signo, en la unidad del insumo
    type: MovementType;
}

// GET /inventory. Conserva los campos de la respuesta anterior.
export interface InventoryItem {
    id: number;
    name: string;
    unit: IngredientUnit;
    stock: number;
    minStock: number;
    isLow: boolean;
    daysOfCoverage: number | null;
    suggestedReplenishment: number;
    state: StockState;
    idLocation: number;
    lastMovement: MovementSummary | null;
}

// GET /inventory/movements, POST /inventory/adjustments
export interface InventoryMovement {
    id: number;
    idIngredient: number;
    ingredientName: string;
    unit: IngredientUnit;
    idLocation: number;
    movementType: MovementType;
    direction: AdjustmentDirection;
    quantity: number;           // con signo
    balanceAfter: number;
    reason: string | null;
    note: string | null;
    responsible: string;
    createdAt: string;
}

/* ---------- insumos ---------- */

export interface IngredientAdmin {
    id: number;
    name: string;
    unit: IngredientUnit;
    isActive: boolean;
    idLocation: number;         // sucursal de la que vienen stock y mínimo
    stock: number;
    minStock: number;
    usedInRecipes: number;      // productos activos que lo usan
}

export interface IngredientUsage {
    idIngredient: number;
    products: { id: number; name: string; isActive: boolean }[];
}

export interface IngredientActiveResult {
    ingredient: IngredientAdmin;
    affectedProducts: { id: number; name: string }[]; // quedan "Sin insumos"
}

/* ---------- productos y recetas (REAL, contra la base) ---------- */

// Una línea de la receta base. La receta es una sola por bebida: la leche
// se descuenta aparte según la que elija el cliente (RN-26).
export interface RecipeItem {
    idIngredient: number;
    ingredientName: string;
    baseQuantity: number;       // en la misma unidad que la existencia del insumo
    stock: number;              // existencia actual del insumo
    idSize: number | null;      // null = receta base; valor = opción SIZE
}

export interface ProductAdminItem {
    id: number;
    name: string;
    idDrinkType: number;
    typeName: string;           // funciona como categoría: Matchas, Frappés, Tés, Postres
    idFlavor: number;
    flavorName: string;
    basePrice: number;
    recipeIngredients: number;  // líneas en la receta base (0 = sin receta)
    availability: ProductAvailability;
    canMake: number;            // cuántas alcanzan con la existencia actual
    isActive: boolean;
    imageUrl: string | null;
}

export interface ProductDetail extends ProductAdminItem {
    description: string;
    allowsMilk: boolean;
    recipe: RecipeItem[];
}

// GET /menu/admin/ingredients — para elegir insumos en la receta.
export interface IngredientOption {
    id: number;
    name: string;
    stock: number;
}

export interface UploadedImage {
    url: string;
}

/* ---------- personal ---------- */

export interface StaffMember {
    id: number;
    name: string;
    email: string;
    phone: string;
    role: 'staff' | 'admin';
    isActive: boolean;
    idLocation: number;
    locationName: string;
    lastLoginAt: string | null;
    mustChangePassword: boolean;
}

/* ---------- historial ---------- */

export interface AuditEntry {
    id: number;
    at: string;
    user: { id: number; name: string; role: 'staff' | 'admin' };
    module: AuditModule;
    action: string;             // "Disminuyó inventario", "Rechazó orden", ...
    reference: string;          // "Leche de avena", "#1048", "Diego Ramos"
    details: string;            // "Existencia 3 L → 2 L · Motivo merma"
    idLocation: number;
}

/* ---------- reportes ---------- */

export interface SalesReport {
    from: string;
    to: string;
    idLocation: number;
    sales: number;
    orders: number;
    averageTicket: number;
    rejectedOrders: number;
    salesChangePct: number | null;   // contra el periodo anterior de la misma duración
    byDay: { date: string; total: number; orders: number }[];
    topProducts: { idBeverage: number; name: string; units: number }[];
    paymentMethods: { method: PaymentMethod; total: number; pct: number }[];
    rejectionsByReason: { reason: RejectionReason; label: string; count: number }[];
}

export interface InventoryReport {
    from: string;
    to: string;
    idLocation: number;
    consumption: { idIngredient: number; name: string; unit: IngredientUnit; consumed: number }[];
    waste: { idIngredient: number; name: string; unit: IngredientUnit; quantity: number }[];
    adjustments: { count: number; totalIn: number; totalOut: number };
}

/* ---------- notificaciones ---------- */

export interface PanelNotification {
    id: number;
    type: NotificationType;
    message: string;
    idOrder: number | null;
    at: string;
    read: boolean;
}

/* ---------- pagos (POST /payments) ---------- */

export interface PaymentResult {
    id: number;
    idOrder: number;
    method: PaymentMethod;
    amount: number;
    status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'REFUNDED';
    providerPaymentId: string | null;
    createdAt: string;
}

/* ==========================================================================
 * Lo que NO está en respuestas.ts
 * ======================================================================== */

// Toda respuesta exitosa viene en este sobre (lo quita servicios/api.ts).
export interface Sobre<T> {
    data: T;
    meta: { ruta?: string; duracionMs?: number; timestamp?: string };
}

// POST /auth/login → TokenDto
export interface TokenLogin {
    access_token: string;
    token_type: string;
    expires_in: number;
}

/* ---------- cuerpos que manda el panel ---------- */

export interface SaleItem {
    idBeverage: number;
    quantity: number;          // 1 a 20
    customization?: Customization;
}

export interface PreviewSaleBody {
    items: SaleItem[];
    idClient?: number;
    useWallet?: boolean;
}

export interface InStoreSaleBody extends PreviewSaleBody {
    paymentMethod: PaymentMethod;
    cashReceived?: number;
    notes?: string;
}

export interface AdjustmentBody {
    idIngredient: number;
    direction: AdjustmentDirection;
    quantity: number;
    reason: AdjustmentReason;
    note?: string;
    idLocation?: number;
}

export interface IngredientBody {
    name: string;
    unit: IngredientUnit;
    minStock: number;
    idLocation?: number;
}

export interface RecipeLineBody {
    idIngredient: number;
    baseQuantity: number;
    idSize?: number;           // sin valor = receta base (todos los tamaños)
}

export interface BeverageBody {
    name: string;
    idDrinkType: number;
    idFlavor: number;
    basePrice: number;
    description?: string;
    imageUrl?: string | null;
    allowsMilk?: boolean;
    isActive?: boolean;
    recipe?: RecipeLineBody[];
}

export interface StaffBody {
    name: string;
    email: string;
    phone: string;
    temporaryPassword: string;
    isActive?: boolean;
}

export type StaffUpdateBody = Partial<Pick<StaffBody, 'name' | 'email' | 'phone'>>;
