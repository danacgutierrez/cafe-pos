// Entradas de la zona Administración del panel (solo admin): insumos,
// productos y recetas, personal, historial y reportes.
import {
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
    Min,
} from 'class-validator';

export const UNIDADES = ['g', 'kg', 'ml', 'L', 'pz'] as const;
export const MODULOS_AUDITORIA = ['ORDERS', 'INVENTORY', 'CATALOG', 'STAFF'] as const;
export const TIPOS_REPORTE = ['sales', 'inventory'] as const;

/* ---------- comunes ---------- */

export class ActiveQueryDto {
    @IsOptional()
    @IsIn(['active', 'inactive'])
    status?: 'active' | 'inactive';

    @IsOptional()
    @IsString()
    @Length(1, 100)
    q?: string;

    @IsOptional()
    @IsNumberString()
    idLocation?: string;
}

export class SetActivePanelDto {
    @IsBoolean()
    isActive!: boolean;
}

/* ---------- insumos ---------- */

export class CreateIngredientDto {
    @IsString()
    @Length(1, 100)
    name!: string;

    @IsIn(UNIDADES)
    unit!: (typeof UNIDADES)[number];

    // Mínimo para la sucursal indicada (o la del admin). En las demás
    // sucursales el insumo nace con existencia 0 y mínimo 0.
    @IsNumber({ maxDecimalPlaces: 3 })
    @Min(0)
    minStock!: number;

    @IsOptional()
    @IsInt()
    @IsPositive()
    idLocation?: number;
}

// La existencia no se edita aquí: solo cambia con un ajuste.
export class UpdateIngredientDto {
    @IsOptional()
    @IsString()
    @Length(1, 100)
    name?: string;

    @IsOptional()
    @IsIn(UNIDADES)
    unit?: (typeof UNIDADES)[number];

    @IsOptional()
    @IsNumber({ maxDecimalPlaces: 3 })
    @Min(0)
    minStock?: number;

    @IsOptional()
    @IsInt()
    @IsPositive()
    idLocation?: number;
}

/* ---------- productos y recetas ---------- */
// Ya son reales: sus DTO viven en menu/dto/menu.dto.ts
// (CreateBeverageDto, UpdateBeverageDto, SaveRecipeDto, ProductsQueryDto).

/* ---------- personal ---------- */

export class CreateStaffDto {
    @IsString()
    @Length(1, 120)
    name!: string;

    @IsEmail({}, { message: 'el correo no tiene un formato valido' })
    email!: string;

    @IsString()
    @Length(7, 20)
    phone!: string;

    // La persona la cambia en su primer acceso (PATCH /auth/password).
    @IsString()
    @Length(8, 72)
    temporaryPassword!: string;

    @IsOptional()
    @IsBoolean()
    isActive?: boolean;
}

// Rol y sucursal no se editan: son los del admin que dio de alta.
export class UpdateStaffDto {
    @IsOptional()
    @IsString()
    @Length(1, 120)
    name?: string;

    @IsOptional()
    @IsEmail()
    email?: string;

    @IsOptional()
    @IsString()
    @Length(7, 20)
    phone?: string;
}

/* ---------- historial y reportes ---------- */

export class AuditQueryDto {
    @IsOptional()
    @IsIn(MODULOS_AUDITORIA)
    module?: (typeof MODULOS_AUDITORIA)[number];

    @IsOptional()
    @IsDateString()
    from?: string;

    @IsOptional()
    @IsDateString()
    to?: string;

    @IsOptional()
    @IsNumberString()
    idUser?: string;

    @IsOptional()
    @IsString()
    @Length(1, 100)
    q?: string;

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

export class ReportQueryDto {
    // Rango inclusivo YYYY-MM-DD. Sin valores: los últimos 7 días.
    @IsOptional()
    @IsDateString()
    from?: string;

    @IsOptional()
    @IsDateString()
    to?: string;

    @IsOptional()
    @IsNumberString()
    idLocation?: string;
}

export class ReportExportQueryDto extends ReportQueryDto {
    @IsIn(TIPOS_REPORTE)
    type!: (typeof TIPOS_REPORTE)[number];
}
