// Entradas de la zona Operación del panel: sesión, órdenes, venta en caja,
// pagos e inventario. Cada clase valida con class-validator porque el
// ValidationPipe global usa whitelist + forbidNonWhitelisted: un campo sin
// decorador hace que la petición falle con 400.
import { Type } from 'class-transformer';
import {
    ArrayMaxSize,
    ArrayNotEmpty,
    IsArray,
    IsBoolean,
    IsDateString,
    IsEmail,
    IsIn,
    IsInt,
    IsNumber,
    IsNumberString,
    IsOptional,
    IsPositive,
    IsString,
    Length,
    Max,
    Min,
    ValidateNested,
} from 'class-validator';
import { CustomizationDto } from '../../menu/dto/menu.dto';

export const ESTADOS_ORDEN = ['PENDING', 'IN_PROGRESS', 'READY', 'COMPLETED', 'CANCELLED', 'REJECTED'] as const;
export const ORIGENES_ORDEN = ['APP_PICKUP', 'APP_CURBSIDE', 'APP_DELIVERY', 'IN_STORE'] as const;
export const METODOS_PAGO = ['CARD', 'CASH', 'TRANSFER'] as const;
export const MOTIVOS_RECHAZO = ['NO_STOCK', 'PRODUCT_UNAVAILABLE', 'OUT_OF_HOURS', 'PAYMENT_PROBLEM', 'OTHER'] as const;
export const DIRECCIONES_AJUSTE = ['IN', 'OUT'] as const;
export const MOTIVOS_AJUSTE = ['PURCHASE', 'RETURN', 'WASTE', 'COUNT_CORRECTION', 'OTHER'] as const;
export const ESTADOS_STOCK = ['AVAILABLE', 'LOW', 'OUT'] as const;

/* ---------- sesión ---------- */

export class ForgotPasswordDto {
    @IsEmail({}, { message: 'el correo no tiene un formato valido' })
    correo!: string;
}

export class ResetPasswordDto {
    @IsString()
    @Length(10, 200)
    token!: string;

    @IsString()
    @Length(8, 72, { message: 'la contrasena debe tener entre 8 y 72 caracteres' })
    password!: string;
}

export class ChangePasswordDto {
    @IsString()
    @Length(1, 72)
    passwordActual!: string;

    @IsString()
    @Length(8, 72, { message: 'la contrasena debe tener entre 8 y 72 caracteres' })
    passwordNueva!: string;
}

/* ---------- órdenes ---------- */

// GET /orders. Los query params llegan como texto (el ValidationPipe no
// transforma), por eso los numéricos se validan con IsNumberString.
export class ListOrdersQueryDto {
    @IsOptional()
    @IsIn(ESTADOS_ORDEN)
    status?: (typeof ESTADOS_ORDEN)[number];

    @IsOptional()
    @IsIn(ORIGENES_ORDEN)
    origin?: (typeof ORIGENES_ORDEN)[number];

    @IsOptional()
    @IsIn(['PICKUP', 'DELIVERY'])
    deliveryMode?: 'PICKUP' | 'DELIVERY';

    // Día a consultar (YYYY-MM-DD). Sin valor: todas las fechas.
    @IsOptional()
    @IsDateString()
    date?: string;

    // Busca en el número de orden y en el nombre del cliente.
    @IsOptional()
    @IsString()
    @Length(1, 100)
    q?: string;

    // Solo admin; al staff se le fija su sucursal.
    @IsOptional()
    @IsNumberString()
    idLocation?: string;

    @IsOptional()
    @IsNumberString()
    page?: string;

    @IsOptional()
    @IsNumberString()
    pageSize?: string;
}

export class ChangeOrderStatusDto {
    @IsIn(['IN_PROGRESS', 'READY', 'COMPLETED', 'CANCELLED'])
    status!: 'IN_PROGRESS' | 'READY' | 'COMPLETED' | 'CANCELLED';
}

export class RejectOrderDto {
    @IsIn(MOTIVOS_RECHAZO)
    reason!: (typeof MOTIVOS_RECHAZO)[number];

    // Mensaje que se le muestra al cliente.
    @IsString()
    @Length(1, 300)
    message!: string;
}

/* ---------- venta en caja ---------- */

export class SaleItemDto {
    @IsInt()
    @IsPositive()
    idBeverage!: number;

    @IsInt()
    @Min(1)
    @Max(20)
    quantity!: number;

    @IsOptional()
    @ValidateNested()
    @Type(() => CustomizationDto)
    customization?: CustomizationDto;
}

export class PreviewSaleDto {
    @IsArray()
    @ArrayNotEmpty()
    @ArrayMaxSize(30)
    @ValidateNested({ each: true })
    @Type(() => SaleItemDto)
    items!: SaleItemDto[];

    // Cliente vinculado (pantalla 08). Sin él es una venta "Sin cuenta".
    @IsOptional()
    @IsInt()
    @IsPositive()
    idClient?: number;

    // Aplicar el monedero del cliente al total.
    @IsOptional()
    @IsBoolean()
    useWallet?: boolean;
}

export class CreateInStoreSaleDto extends PreviewSaleDto {
    @IsIn(METODOS_PAGO)
    paymentMethod!: (typeof METODOS_PAGO)[number];

    // Solo efectivo: con cuánto pagó, para calcular el cambio.
    @IsOptional()
    @IsNumber({ maxDecimalPlaces: 2 })
    @Min(0)
    cashReceived?: number;

    @IsOptional()
    @IsString()
    @Length(1, 300)
    notes?: string;
}

export class SearchClientsQueryDto {
    // Teléfono, correo o id del cliente.
    @IsString()
    @Length(2, 100)
    q!: string;
}

/* ---------- pagos ---------- */

// Igual que el CreatePaymentDto actual; la tarjeta queda simulada.
export class RegisterPaymentDto {
    @IsInt()
    @IsPositive()
    idOrder!: number;

    @IsIn(METODOS_PAGO)
    method!: (typeof METODOS_PAGO)[number];

    @IsOptional()
    @IsString()
    @Length(1, 100)
    providerPaymentId?: string;
}

/* ---------- inventario ---------- */

export class InventoryQueryDto {
    @IsOptional()
    @IsNumberString()
    idLocation?: string;

    @IsOptional()
    @IsIn(ESTADOS_STOCK)
    state?: (typeof ESTADOS_STOCK)[number];

    @IsOptional()
    @IsString()
    @Length(1, 100)
    q?: string;
}

export class MovementsQueryDto {
    @IsOptional()
    @IsNumberString()
    idIngredient?: string;

    @IsOptional()
    @IsNumberString()
    idLocation?: string;
}

// POST /inventory/adjustments: un solo formulario para entrada o salida
// (pantalla 11). Reemplaza al AdjustStockDto actual.
export class InventoryAdjustmentDto {
    @IsInt()
    @IsPositive()
    idIngredient!: number;

    @IsIn(DIRECCIONES_AJUSTE)
    direction!: (typeof DIRECCIONES_AJUSTE)[number];

    // En la unidad del insumo (L, kg, g, ml o pz). Siempre positiva.
    @IsNumber({ maxDecimalPlaces: 3 })
    @IsPositive()
    quantity!: number;

    @IsIn(MOTIVOS_AJUSTE)
    reason!: (typeof MOTIVOS_AJUSTE)[number];

    @IsOptional()
    @IsString()
    @Length(1, 300)
    note?: string;

    // Solo admin; al staff se le fija su sucursal.
    @IsOptional()
    @IsInt()
    @IsPositive()
    idLocation?: number;
}

/* ---------- dashboard y notificaciones ---------- */

export class LocationQueryDto {
    @IsOptional()
    @IsNumberString()
    idLocation?: string;
}
