import {
    ArrayNotEmpty,
    IsArray,
    IsBoolean,
    IsEnum,
    IsIn,
    IsInt,
    IsNumberString,
    IsNumber,
    IsOptional,
    IsPositive,
    IsString,
    IsUrl,
    Length,
    Max,
    Min,
    ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { OptionKind } from '../dominio/entidades';

export class CreateDrinkTypeDto {
    @IsString()
    @Length(1, 100)
    name!: string;
}

export class CreateFlavorDto {
    @IsInt()
    @IsPositive()
    idDrinkType!: number;

    @IsString()
    @Length(1, 100)
    name!: string;
}

export class CreateOptionDto {
    @IsEnum(OptionKind)
    kind!: OptionKind;

    @IsString()
    @Length(1, 100)
    name!: string;

    @IsNumber({ maxDecimalPlaces: 2 })
    @Min(0)
    surcharge!: number;
}

export class CreateBeverageDto {
    @IsString()
    @Length(1, 100)
    name!: string;

    @IsInt()
    @IsPositive()
    idDrinkType!: number;

    @IsInt()
    @IsPositive()
    idFlavor!: number;

    @IsNumber({ maxDecimalPlaces: 2 })
    @Min(0)
    basePrice!: number;

    @IsOptional()
    @IsBoolean()
    allowsMilk?: boolean;

    // Panel administrativo (avance 4).
    @IsOptional()
    @IsString()
    @Length(0, 500)
    description?: string;

    // URL devuelta por POST /uploads/images.
    @IsOptional()
    @IsUrl({ require_tld: false })
    @Length(1, 500)
    imageUrl?: string;

    // Receta base en el mismo alta. Sin receta la bebida queda inactiva.
    @IsOptional()
    @IsArray()
    @ValidateNested({ each: true })
    @Type(() => RecipeItemDto)
    recipe?: RecipeItemDto[];

    // Solo se puede activar si trae receta (RN-03).
    @IsOptional()
    @IsBoolean()
    isActive?: boolean;
}

// PATCH /menu/beverages/:id — edición completa desde el panel.
export class UpdateBeverageDto {
    @IsOptional()
    @IsString()
    @Length(1, 100)
    name?: string;

    @IsOptional()
    @IsInt()
    @IsPositive()
    idDrinkType?: number;

    @IsOptional()
    @IsInt()
    @IsPositive()
    idFlavor?: number;

    @IsOptional()
    @IsNumber({ maxDecimalPlaces: 2 })
    @Min(0)
    basePrice?: number;

    @IsOptional()
    @IsBoolean()
    allowsMilk?: boolean;

    @IsOptional()
    @IsString()
    @Length(0, 500)
    description?: string;

    // null quita la imagen.
    @IsOptional()
    @IsUrl({ require_tld: false })
    @Length(1, 500)
    imageUrl?: string | null;
}

// GET /menu/admin/products. Los query params llegan como texto.
export class ProductsQueryDto {
    @IsOptional()
    @IsNumberString()
    idDrinkType?: string;

    @IsOptional()
    @IsIn(['active', 'inactive'])
    status?: 'active' | 'inactive';

    @IsOptional()
    @IsString()
    @Length(1, 100)
    q?: string;

    // Reservado para cuando haya existencias por sucursal.
    @IsOptional()
    @IsNumberString()
    idLocation?: string;
}

export class CustomizationDto {
    @IsOptional()
    @IsInt()
    @IsPositive()
    sizeId?: number;

    @IsOptional()
    @IsInt()
    @IsPositive()
    milkId?: number;

    @IsOptional()
    @IsInt()
    @IsPositive()
    sweetenerId?: number;

    // RN-06: 0 % a 100 %, solo si hay endulzante.
    @IsOptional()
    @IsInt()
    @Min(0)
    @Max(100)
    sweetness?: number;

    @IsOptional()
    @IsArray()
    @IsInt({ each: true })
    @IsPositive({ each: true })
    extraIds?: number[];

    // Nota libre del cliente (ej. "poco hielo"). No afecta al precio.
    @IsOptional()
    @IsString()
    @Length(1, 200)
    note?: string;
}

export class QuoteDto {
    @IsInt()
    @IsPositive()
    idBeverage!: number;

    @IsOptional()
    @ValidateNested()
    @Type(() => CustomizationDto)
    customization?: CustomizationDto;
}

export class SetActiveDto {
    @IsBoolean()
    isActive!: boolean;
}

export class UpdatePriceDto {
    @IsNumber({ maxDecimalPlaces: 2 })
    @Min(0)
    basePrice!: number;
}

export class RecipeItemDto {
    @IsInt()
    @IsPositive()
    idIngredient!: number;

    @IsNumber({ maxDecimalPlaces: 2 })
    @IsPositive()
    baseQuantity!: number;

    // Opcional: id de la opción SIZE a la que aplica esta cantidad.
    // Sin valor, la línea pertenece a la receta base.
    @IsOptional()
    @IsInt()
    @IsPositive()
    idSize?: number;
}

export class SaveRecipeDto {
    @IsArray()
    @ArrayNotEmpty()
    @ValidateNested({ each: true })
    @Type(() => RecipeItemDto)
    items!: RecipeItemDto[];
}
