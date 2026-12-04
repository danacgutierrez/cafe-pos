import { Inject, Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import {
    BeverageNotFoundError,
    BeverageWithoutRecipeError,
    DisabledOptionError,
    DrinkTypeNotFoundError,
    EmptyRecipeError,
    FlavorNotFoundError,
    FlavorNotAllowedError,
    IngredientNotFoundError,
    InvalidSweetnessError,
    MenuOptionNotFoundError,
    MilkNotAllowedError,
} from '../dominio/errores';
import { Beverage, Customization, OptionKind, Quote, RecipeLine } from '../dominio/entidades';
import type {
    IngredientOption,
    ProductAdminItem,
    ProductAvailability,
    ProductDetail,
} from '../../panel/contrato/respuestas';
import { MENU_REPOSITORY, type MenuRepository } from '../dominio/menu.repository';
import {
    CreateBeverageDto,
    CreateDrinkTypeDto,
    CreateFlavorDto,
    CreateOptionDto,
    ProductsQueryDto,
    QuoteDto,
    RecipeItemDto,
    SaveRecipeDto,
    SetActiveDto,
    UpdateBeverageDto,
    UpdatePriceDto,
} from '../dto/menu.dto';
import { toMenuResponse } from '../dto/menu-response.dto';

@Injectable()
export class MenuService {
    constructor(@Inject(MENU_REPOSITORY) private readonly repo: MenuRepository) {}

    private async validarSucursal(idLocation: number): Promise<void> {
        if (!Number.isSafeInteger(idLocation) || idLocation <= 0 || idLocation > 2147483647) {
            throw new BadRequestException('Identificador de sucursal invalido.');
        }

        if (!(await this.repo.locationExists(idLocation))) {
            throw new NotFoundException('Sucursal no encontrada.');
        }
    }

    async listCatalog(idLocation = 1) {
        await this.validarSucursal(idLocation);
        const [drinkTypes, flavors, options, beverages] = await Promise.all([
            this.repo.findAllTypes(),
            this.repo.findFlavors(),
            this.repo.findAllOptions(),
            this.repo.findAllBeverages(),
        ]);
        // RN-02/RN-49: el catálogo público solo muestra lo activo.
        return toMenuResponse(
            drinkTypes.filter((tipo) => tipo.isActive),
            flavors.filter((sabor) => sabor.isActive),
            options.filter((opcion) => opcion.isActive),
            await Promise.all(
                beverages.filter((bebida) => bebida.isActive).map(async (bebida) => ({
                    ...bebida,
                    ...this.disponibilidad(
                        await this.repo.findRecipeLines(bebida.id, idLocation, null),
                    ),
                })),
            ),
        );
    }

    createDrinkType(dto: CreateDrinkTypeDto) {
        return this.repo.createDrinkType(dto.name);
    }

    createFlavor(dto: CreateFlavorDto) {
        return this.repo.createFlavor(dto.idDrinkType, dto.name);
    }

    createOption(dto: CreateOptionDto) {
        return this.repo.createOption(dto.kind, dto.name, dto.surcharge);
    }

    // Alta desde el panel: valida tipo y sabor (RN-01), guarda la receta base
    // si viene y solo activa la bebida si tiene receta (RN-03).
    async createBeverage(dto: CreateBeverageDto): Promise<ProductDetail> {
        await this.validarTipoYSabor(dto.idDrinkType, dto.idFlavor);
        const receta = dto.recipe ?? [];
        if (dto.isActive && receta.length === 0) {
            throw new BeverageWithoutRecipeError();
        }
        await this.validarInsumos(receta);

        const bebida = await this.repo.createBeverage({
            name: dto.name.trim(),
            idDrinkType: dto.idDrinkType,
            idFlavor: dto.idFlavor,
            basePrice: dto.basePrice,
            allowsMilk: dto.allowsMilk ?? true,
            description: dto.description?.trim() ?? '',
            imageUrl: dto.imageUrl ?? null,
        });

        if (receta.length > 0) {
            await this.repo.saveRecipe(bebida.id, this.aLineas(receta));
        }
        if (dto.isActive) {
            await this.repo.setBeverageActive(bebida.id, true);
        }
        return this.productDetail(bebida.id);
    }

    // Edición completa desde el panel. Igual que el precio, solo afecta
    // pedidos futuros: lo vendido conserva su precio congelado (RN-50).
    async updateBeverage(id: number, dto: UpdateBeverageDto): Promise<ProductDetail> {
        const bebida = await this.repo.findBeverage(id);
        if (!bebida) {
            throw new BeverageNotFoundError();
        }
        if (dto.idDrinkType !== undefined || dto.idFlavor !== undefined) {
            await this.validarTipoYSabor(dto.idDrinkType ?? bebida.idDrinkType, dto.idFlavor ?? bebida.idFlavor);
        }
        await this.repo.updateBeverage(id, {
            ...(dto.name !== undefined && { name: dto.name.trim() }),
            ...(dto.idDrinkType !== undefined && { idDrinkType: dto.idDrinkType }),
            ...(dto.idFlavor !== undefined && { idFlavor: dto.idFlavor }),
            ...(dto.basePrice !== undefined && { basePrice: dto.basePrice }),
            ...(dto.allowsMilk !== undefined && { allowsMilk: dto.allowsMilk }),
            ...(dto.description !== undefined && { description: dto.description.trim() }),
            ...(dto.imageUrl !== undefined && { imageUrl: dto.imageUrl }),
        });
        return this.productDetail(id);
    }

    // GET /menu/admin/products: activas e inactivas, con disponibilidad.
    async listAdminProducts(q: ProductsQueryDto): Promise<ProductAdminItem[]> {
        await this.validarSucursal(Number(q.idLocation ?? 1));
        const [tipos, sabores, bebidas] = await Promise.all([
            this.repo.findAllTypes(),
            this.repo.findFlavors(),
            this.repo.findAllBeverages(),
        ]);
        const texto = q.q?.trim().toLowerCase();
        const filtradas = bebidas
            .filter((b) => !q.idDrinkType || b.idDrinkType === Number(q.idDrinkType))
            .filter((b) => !q.status || b.isActive === (q.status === 'active'))
            .filter((b) => !texto || b.name.toLowerCase().includes(texto));

        return await Promise.all(
            filtradas.map(async (b) => {
                const lineas = await this.repo.findRecipeLines(b.id, Number(q.idLocation ?? 1), null);
                return this.aProductoAdmin(
                    b,
                    lineas,
                    tipos.find((t) => t.id === b.idDrinkType)?.name ?? '',
                    sabores.find((f) => f.id === b.idFlavor)?.name ?? '',
                );
            }),
        );
    }

    async productDetail(id: number): Promise<ProductDetail> {
        const bebida = await this.repo.findBeverage(id);
        if (!bebida) {
            throw new BeverageNotFoundError();
        }
        const [tipo, sabor, lineas] = await Promise.all([
            this.repo.findDrinkType(bebida.idDrinkType),
            this.repo.findFlavor(bebida.idFlavor),
            this.repo.findRecipeLines(id),
        ]);
        // Para disponibilidad y conteo se usa la receta base; si el producto
        // solo tiene líneas por tamaño, se usan esas como referencia.
        const base = lineas.filter((l) => l.idSize === null || l.idSize === undefined);
        const referencia = base.length > 0 ? base : lineas;
        return {
            ...this.aProductoAdmin(bebida, referencia, tipo?.name ?? '', sabor?.name ?? ''),
            description: bebida.description,
            allowsMilk: bebida.allowsMilk,
            recipe: lineas.map((l) => ({
                idIngredient: l.idIngredient,
                ingredientName: l.ingredientName,
                baseQuantity: l.baseQuantity,
                stock: l.stock,
                idSize: l.idSize ?? null,
            })),
        };
    }

    // Insumos para armar la receta en el formulario del panel.
    async ingredientOptions(): Promise<IngredientOption[]> {
        return await this.repo.findAllIngredients();
    }

    private aProductoAdmin(b: Beverage, lineas: RecipeLine[], typeName: string, flavorName: string): ProductAdminItem {
        const { availability, canMake } = this.disponibilidad(lineas);
        return {
            id: b.id,
            name: b.name,
            idDrinkType: b.idDrinkType,
            typeName,
            idFlavor: b.idFlavor,
            flavorName,
            basePrice: b.basePrice,
            recipeIngredients: lineas.length,
            availability,
            canMake,
            isActive: b.isActive,
            imageUrl: b.imageUrl,
        };
    }

    // Sin receta o sin existencia suficiente para una unidad: Agotado.
    private disponibilidad(lineas: RecipeLine[]): { availability: ProductAvailability; canMake: number } {
        if (lineas.length === 0) {
            return { availability: 'OUT_OF_STOCK', canMake: 0 };
        }
        if (lineas.some((l) => l.isActive === false)) {
            return { availability: 'INACTIVE_INGREDIENT', canMake: 0 };
        }

        const canMake = Math.min(
            ...lineas.map((l) => (l.baseQuantity > 0 ? Math.floor(l.stock / l.baseQuantity) : Number.MAX_SAFE_INTEGER)),
        );
        return { availability: canMake > 0 ? 'AVAILABLE' : 'OUT_OF_STOCK', canMake };
    }

    private async validarTipoYSabor(idDrinkType: number, idFlavor: number): Promise<void> {
        const tipo = await this.repo.findDrinkType(idDrinkType);
        if (!tipo) {
            throw new DrinkTypeNotFoundError();
        }
        const sabor = await this.repo.findFlavor(idFlavor);
        if (!sabor) {
            throw new FlavorNotFoundError();
        }
        if (sabor.idDrinkType !== idDrinkType) {
            throw new FlavorNotAllowedError();
        }
    }

    private async validarInsumos(items: RecipeItemDto[]): Promise<void> {
        for (const item of items) {
            if (!(await this.repo.findIngredient(item.idIngredient))) {
                throw new IngredientNotFoundError();
            }

            // RN-25: las cantidades por tamaño deben apuntar a una opción SIZE.
            if (item.idSize !== undefined) {
                const tamano = await this.repo.findOption(item.idSize);
                if (!tamano || tamano.kind !== OptionKind.SIZE) {
                    throw new MenuOptionNotFoundError('tamaño');
                }
            }
        }
    }

    private aLineas(items: RecipeItemDto[]) {
        return items.map((item) => ({
            idIngredient: item.idIngredient,
            baseQuantity: item.baseQuantity,
            idSize: item.idSize ?? null,
        }));
    }

    // RN-04/RN-08: no hay borrado, solo baja lógica para conservar el historial.
    async setTypeActive(id: number, dto: SetActiveDto) {
        const tipo = await this.repo.findDrinkType(id);

        if (!tipo) {
            throw new DrinkTypeNotFoundError();
        }

        return this.repo.setTypeActive(id, dto.isActive);
    }

    async setFlavorActive(id: number, dto: SetActiveDto) {
        const sabor = await this.repo.findFlavor(id);

        if (!sabor) {
            throw new FlavorNotFoundError();
        }

        return this.repo.setFlavorActive(id, dto.isActive);
    }

    async setOptionActive(id: number, dto: SetActiveDto) {
        const opcion = await this.repo.findOption(id);

        if (!opcion) {
            throw new MenuOptionNotFoundError('opción');
        }

        return this.repo.setOptionActive(id, dto.isActive);
    }

    async setBeverageActive(id: number, dto: SetActiveDto) {
        const bebida = await this.repo.findBeverage(id);

        if (!bebida) {
            throw new BeverageNotFoundError();
        }

        if (dto.isActive && (!bebida.recipe || !bebida.recipe.hasItems)) {
            throw new BeverageWithoutRecipeError();
        }

        await this.repo.setBeverageActive(id, dto.isActive);
        return this.productDetail(id);
    }

    async updateBeveragePrice(id: number, dto: UpdatePriceDto) {
        const bebida = await this.repo.findBeverage(id);

        if (!bebida) {
            throw new BeverageNotFoundError();
        }

        // RN-08/RN-50: solo afecta pedidos futuros; el precio congelado
        // de los pedidos anteriores permanece intacto.
        return this.repo.updateBeveragePrice(id, dto.basePrice);
    }

    // RN-03/RN-26: la receta base describe los insumos fijos. La leche
    // siempre se descuenta aparte según lo que eligió el cliente.
    async saveRecipe(idBeverage: number, dto: SaveRecipeDto) {
        const bebida = await this.repo.findBeverage(idBeverage);

        if (!bebida) {
            throw new BeverageNotFoundError();
        }

        if (!dto.items || dto.items.length === 0) {
            throw new EmptyRecipeError();
        }

        await this.validarInsumos(dto.items);
        await this.repo.saveRecipe(idBeverage, this.aLineas(dto.items));
        return this.productDetail(idBeverage);
    }

    // RN-01, RN-02, RN-06 y RN-07: validar y cotizar siempre el sistema.
    async quote(dto: QuoteDto): Promise<Quote> {
        const bebida = await this.repo.findBeverage(dto.idBeverage);

        if (!bebida) {
            throw new BeverageNotFoundError();
        }

        if (!bebida.isActive) {
            throw new DisabledOptionError(bebida.name);
        }

        const sabor = await this.repo.findFlavor(bebida.idFlavor);
        const tipo = await this.repo.findDrinkType(bebida.idDrinkType);

        if (!sabor || !tipo || !tipo.isActive || sabor.idDrinkType !== bebida.idDrinkType || !sabor.isActive) {
            throw new FlavorNotAllowedError();
        }

        const personalizacion: Customization = dto.customization ?? {};
        let recargos = 0;
        const desglose: string[] = [];

        const validarOpcion = async (id: number | undefined, kind: OptionKind, etiqueta: string) => {
            if (id === undefined) {
                return null;
            }

            const opcion = await this.repo.findOption(id);

            if (!opcion || opcion.kind !== kind) {
                throw new MenuOptionNotFoundError(etiqueta);
            }

            if (!opcion.isActive) {
                throw new DisabledOptionError(opcion.name);
            }

            recargos += Number(opcion.surcharge);
            desglose.push(`${etiqueta}: ${opcion.name} (+${opcion.surcharge})`);
            return opcion;
        };

        const tamano = await validarOpcion(personalizacion.sizeId, OptionKind.SIZE, 'Tamaño');
        const leche = await validarOpcion(personalizacion.milkId, OptionKind.MILK, 'Leche');
        const endulzante = await validarOpcion(personalizacion.sweetenerId, OptionKind.SWEETENER, 'Endulzante');

        if (leche && !bebida.allowsMilk) {
            throw new MilkNotAllowedError();
        }

        if (personalizacion.sweetness !== undefined && !endulzante) {
            throw new InvalidSweetnessError();
        }

        for (const id of personalizacion.extraIds ?? []) {
            await validarOpcion(id, OptionKind.EXTRA, 'Extra');
        }

        return {
            idBeverage: bebida.id,
            basePrice: bebida.basePrice,
            surcharges: recargos,
            total: bebida.basePrice + recargos,
            breakdown: desglose,
            warnings: tamano ? [] : ['No se eligió tamaño: se cobrará solo el precio base.'],
        };
    }
}
