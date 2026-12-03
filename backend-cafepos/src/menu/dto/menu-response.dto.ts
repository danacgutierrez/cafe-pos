import { Beverage, DrinkType, Flavor, MenuOption, Quote } from '../dominio/entidades';
import type { ProductAvailability } from '../../panel/contrato/respuestas';

export interface CatalogBeverage extends Beverage {
    availability: ProductAvailability;
    canMake: number;
}

export interface MenuResponseDto {
    drinkTypes: DrinkType[];
    flavors: Flavor[];
    options: MenuOption[];
    beverages: CatalogBeverage[];
}

export function toMenuResponse(
    drinkTypes: DrinkType[],
    flavors: Flavor[],
    options: MenuOption[],
    beverages: CatalogBeverage[],
): MenuResponseDto {
    return { drinkTypes, flavors, options, beverages };
}

export type QuoteResponseDto = Quote;