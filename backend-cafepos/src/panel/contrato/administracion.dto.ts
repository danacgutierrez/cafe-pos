// Entradas de la zona Administración del panel (solo admin): insumos,
// productos y recetas, personal, historial y reportes.
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
    IsBoolean,
    IsByteLength,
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
    Matches,
    MaxLength,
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
    @MaxLength(160)
    email!: string;

    @IsString()
    @Length(7, 20)
    @Matches(/^(?=.*\d)[0-9+()\s-]+$/, { message: 'phone debe ser un teléfono válido' })
    phone!: string;

    // La persona la cambia en su primer acceso (PATCH /auth/password).
    @IsString()
    @Length(8, 72)
    @IsByteLength(8, 72, { message: 'temporaryPassword debe tener entre 8 y 72 bytes' })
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
    @MaxLength(160)
    email?: string;

    @IsOptional()
    @IsString()
    @Length(7, 20)
    @Matches(/^(?=.*\d)[0-9+()\s-]+$/, { message: 'phone debe ser un teléfono válido' })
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
    @ApiPropertyOptional({ example: '2026-12-01', description: 'Primer día inclusivo de Sonora (UTC-07), formato YYYY-MM-DD. Máximo 366 días.' })
    @IsOptional()
    @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'from debe tener formato YYYY-MM-DD' })
    @IsDateString({ strict: true })
    from?: string;

    @ApiPropertyOptional({ example: '2026-12-03', description: 'Último día inclusivo de Sonora (UTC-07). Por defecto, hoy en Sonora.' })
    @IsOptional()
    @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'to debe tener formato YYYY-MM-DD' })
    @IsDateString({ strict: true })
    to?: string;

    @ApiPropertyOptional({ example: '1', description: 'Sucursal; por defecto la asignada al administrador.' })
    @IsOptional()
    @Matches(/^[1-9]\d*$/, { message: 'idLocation debe ser un entero positivo' })
    idLocation?: string;
}

export class ReportExportQueryDto extends ReportQueryDto {
    @ApiProperty({ enum: TIPOS_REPORTE, description: 'sales: ventas diarias (HU 7). inventory: consumo, merma, ajustes y existencias actuales por insumo (HU 8).' })
    @IsIn(TIPOS_REPORTE)
    type!: (typeof TIPOS_REPORTE)[number];
}
