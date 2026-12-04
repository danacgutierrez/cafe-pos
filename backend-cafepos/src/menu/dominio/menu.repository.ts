import { Beverage, BeverageData, DrinkType, Flavor, MenuOption, OptionKind, RecipeLine } from './entidades';

export interface RecipeItemData {
    idIngredient: number;
    baseQuantity: number;
    // null = receta base; con valor = cantidades para ese tamaño (SIZE).
    idSize?: number | null;
}

export interface IngredientReference {
    id: number;
    name: string;
}

export interface IngredientStock extends IngredientReference {
    stock: number;
}

export interface MenuRepository {
    locationExists(idLocation: number): Promise<boolean>;
    findAllTypes(): Promise<DrinkType[]>;
    findDrinkType(id: number): Promise<DrinkType | null>;
    createDrinkType(name: string): Promise<DrinkType>;
    setTypeActive(id: number, isActive: boolean): Promise<DrinkType>;

    findFlavors(idDrinkType?: number): Promise<Flavor[]>;
    findFlavor(id: number): Promise<Flavor | null>;
    createFlavor(idDrinkType: number, name: string): Promise<Flavor>;
    setFlavorActive(id: number, isActive: boolean): Promise<Flavor>;

    findAllOptions(): Promise<MenuOption[]>;
    findOption(id: number): Promise<MenuOption | null>;
    createOption(kind: OptionKind, name: string, surcharge: number): Promise<MenuOption>;
    setOptionActive(id: number, isActive: boolean): Promise<MenuOption>;

    findAllBeverages(): Promise<Beverage[]>;
    findBeverage(id: number): Promise<Beverage | null>;
    createBeverage(datos: BeverageData): Promise<Beverage>;
    updateBeverage(id: number, datos: Partial<BeverageData>): Promise<Beverage>;
    setBeverageActive(id: number, isActive: boolean): Promise<Beverage>;
    updateBeveragePrice(id: number, basePrice: number): Promise<Beverage>;

    findIngredient(id: number): Promise<IngredientReference | null>;
    findAllIngredients(): Promise<IngredientStock[]>;
    // Líneas de receta de una bebida con nombre y existencia de cada insumo.
    // Sin idSize devuelve todas (formulario del panel). Con idSize devuelve
    // las del tamaño o, si no hay, la receta base como respaldo (RN-25).
    findRecipeLines(idBeverage: number, idLocation?: number, idSize?: number | null): Promise<RecipeLine[]>;
    // RN-03/RN-30: crear o reemplazar la receta no borra historial de pedidos.
    saveRecipe(idBeverage: number, items: RecipeItemData[]): Promise<Beverage>;
}

export const MENU_REPOSITORY = 'MENU_REPOSITORY';
