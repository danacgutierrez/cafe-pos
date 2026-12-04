// Pruebas de la historia A3 · Configurar producto (rol administrador).
//
// Cubre el alta, edición, baja lógica y recetas por tamaño, además de la
// resolución de líneas por tamaño en el repositorio Prisma (RN-25).
import type { MenuRepository, RecipeItemData } from '../dominio/menu.repository';
import { OptionKind } from '../dominio/entidades';
import {
    BeverageNotFoundError,
    BeverageWithoutRecipeError,
    EmptyRecipeError,
    IngredientNotFoundError,
    MenuOptionNotFoundError,
} from '../dominio/errores';
import { seleccionarLineasPorTamano } from '../dominio/receta';
import { MenuService } from './menu.service';

/* ======================================================================
 * Doble del repositorio con la misma resolución de recetas por tamaño
 * que PrismaMenuRepository, para probar el servicio de extremo a extremo.
 * ==================================================================== */

function crearRepo() {
    const tipos = [
        { id: 1, name: 'Matchas', isActive: true },
        { id: 2, name: 'Frappés', isActive: true },
    ];
    const sabores = [
        { id: 1, idDrinkType: 1, name: 'Natural', isActive: true },
        { id: 2, idDrinkType: 2, name: 'Fresa', isActive: true },
    ];
    const opciones = [
        { id: 10, kind: OptionKind.SIZE, name: 'Chico', surcharge: 0, isActive: true },
        { id: 11, kind: OptionKind.SIZE, name: 'Grande', surcharge: 10, isActive: true },
        { id: 20, kind: OptionKind.MILK, name: 'Avena', surcharge: 5, isActive: true },
    ];
    const insumos = [
        { id: 1, name: 'Matcha', stock: 100, isActive: true },
        { id: 2, name: 'Vaso', stock: 30, isActive: true },
        { id: 3, name: 'Leche', stock: 50, isActive: true },
    ];
    const bebidas: any[] = [
        {
            id: 1,
            name: 'Latte',
            idDrinkType: 1,
            idFlavor: 1,
            basePrice: 85,
            isActive: true,
            allowsMilk: true,
            description: 'rico',
            imageUrl: null,
            recipe: { id: 1, idBeverage: 1, hasItems: true },
        },
    ];
    // Receta base (idSize null) + línea específica del tamaño "Grande" (11).
    const recetas: Record<number, RecipeItemData[]> = {
        1: [
            { idIngredient: 1, baseQuantity: 4, idSize: null },
            { idIngredient: 2, baseQuantity: 1, idSize: null },
            { idIngredient: 1, baseQuantity: 6, idSize: 11 },
        ],
    };

    function resolverLineas(id: number, idSize?: number | null) {
        const todas = recetas[id] ?? [];
        let usadas = todas;
        if (idSize !== undefined) {
            const delTamano = todas.filter((l) => (l.idSize ?? null) === idSize);
            const base = todas.filter((l) => (l.idSize ?? null) === null);
            if (delTamano.length > 0) {
                usadas = delTamano;
            } else if (base.length > 0) {
                usadas = base;
            } else if (idSize === null) {
                usadas = todas;
            } else {
                usadas = [];
            }
        }
        return usadas.map((l) => {
            const insumo = insumos.find((i) => i.id === l.idIngredient)!;
            return {
                ...l,
                ingredientName: insumo.name,
                stock: insumo.stock,
                isActive: insumo.isActive,
            };
        });
    }

    const repo = {
        locationExists: async (id: number) => [1, 2].includes(id),
        findAllTypes: async () => tipos,
        findDrinkType: async (id: number) => tipos.find((t) => t.id === id) ?? null,
        createDrinkType: async () => {
            throw new Error('no usado');
        },
        setTypeActive: async () => {
            throw new Error('no usado');
        },
        findFlavors: async () => sabores,
        findFlavor: async (id: number) => sabores.find((f) => f.id === id) ?? null,
        createFlavor: async () => {
            throw new Error('no usado');
        },
        setFlavorActive: async () => {
            throw new Error('no usado');
        },
        findAllOptions: async () => opciones,
        findOption: async (id: number) => opciones.find((o) => o.id === id) ?? null,
        createOption: async () => {
            throw new Error('no usado');
        },
        setOptionActive: async () => {
            throw new Error('no usado');
        },
        findAllBeverages: async () => bebidas,
        findBeverage: async (id: number) => bebidas.find((b) => b.id === id) ?? null,
        createBeverage: async (datos: any) => {
            const nueva = { id: bebidas.length + 1, ...datos, isActive: false, recipe: null };
            bebidas.push(nueva);
            return nueva;
        },
        updateBeverage: async (id: number, datos: any) =>
            Object.assign(bebidas.find((b) => b.id === id)!, datos),
        setBeverageActive: async (id: number, isActive: boolean) =>
            Object.assign(bebidas.find((b) => b.id === id)!, { isActive }),
        updateBeveragePrice: async (id: number, basePrice: number) =>
            Object.assign(bebidas.find((b) => b.id === id)!, { basePrice }),
        findIngredient: async (id: number) => {
            const insumo = insumos.find((i) => i.id === id);
            return insumo ? { id: insumo.id, name: insumo.name } : null;
        },
        findAllIngredients: async () =>
            insumos.map((i) => ({ id: i.id, name: i.name, stock: i.stock })),
        findRecipeLines: async (id: number, _idLocation?: number, idSize?: number | null) =>
            resolverLineas(id, idSize),
        saveRecipe: async (id: number, items: RecipeItemData[]) => {
            recetas[id] = items.map((i) => ({ ...i, idSize: i.idSize ?? null }));
            return Object.assign(bebidas.find((b) => b.id === id)!, {
                recipe: { id: 9, idBeverage: id, hasItems: items.length > 0 },
            });
        },
    } as unknown as MenuRepository;

    return { repo, bebidas, recetas, insumos, opciones };
}

describe('MenuService · A3 configurar producto', () => {
    let estado: ReturnType<typeof crearRepo>;
    let service: MenuService;

    beforeEach(() => {
        estado = crearRepo();
        service = new MenuService(estado.repo);
    });

    it('crea un producto con receta base y líneas por tamaño', async () => {
        const nuevo = await service.createBeverage({
            name: '  Matcha Mango  ',
            idDrinkType: 1,
            idFlavor: 1,
            basePrice: 90,
            isActive: true,
            recipe: [
                { idIngredient: 1, baseQuantity: 5 },
                { idIngredient: 2, baseQuantity: 1 },
                { idIngredient: 1, baseQuantity: 8, idSize: 11 },
            ],
        });

        expect(nuevo.name).toBe('Matcha Mango');
        expect(nuevo.isActive).toBe(true);
        expect(nuevo.recipe).toEqual(
            expect.arrayContaining([
                expect.objectContaining({ idIngredient: 1, baseQuantity: 5, idSize: null }),
                expect.objectContaining({ idIngredient: 2, baseQuantity: 1, idSize: null }),
                expect.objectContaining({ idIngredient: 1, baseQuantity: 8, idSize: 11 }),
            ]),
        );
        // La línea por tamaño quedó persistida con su idSize.
        expect(estado.recetas[nuevo.id]).toEqual(
            expect.arrayContaining([
                expect.objectContaining({ idIngredient: 1, baseQuantity: 8, idSize: 11 }),
            ]),
        );
    });

    it('no activa un producto sin receta (RN-03)', async () => {
        await expect(
            service.createBeverage({
                name: 'Sin receta',
                idDrinkType: 1,
                idFlavor: 1,
                basePrice: 10,
                isActive: true,
            }),
        ).rejects.toBeInstanceOf(BeverageWithoutRecipeError);
    });

    it('rechaza un idSize que no es una opción SIZE (RN-25)', async () => {
        await expect(
            service.createBeverage({
                name: 'X',
                idDrinkType: 1,
                idFlavor: 1,
                basePrice: 10,
                recipe: [{ idIngredient: 1, baseQuantity: 1, idSize: 20 }],
            }),
        ).rejects.toBeInstanceOf(MenuOptionNotFoundError);
    });

    it('rechaza una receta con un insumo que no existe', async () => {
        await expect(
            service.createBeverage({
                name: 'X',
                idDrinkType: 1,
                idFlavor: 1,
                basePrice: 10,
                recipe: [{ idIngredient: 99, baseQuantity: 1 }],
            }),
        ).rejects.toBeInstanceOf(IngredientNotFoundError);
    });

    it('guarda la receta con líneas base y por tamaño', async () => {
        const editado = await service.saveRecipe(1, {
            items: [
                { idIngredient: 1, baseQuantity: 4 },
                { idIngredient: 1, baseQuantity: 6, idSize: 11 },
                { idIngredient: 3, baseQuantity: 2, idSize: 10 },
            ],
        });

        expect(editado.recipe).toHaveLength(3);
        expect(editado.recipe).toEqual(
            expect.arrayContaining([
                expect.objectContaining({ idIngredient: 1, baseQuantity: 4, idSize: null }),
                expect.objectContaining({ idIngredient: 1, baseQuantity: 6, idSize: 11 }),
                expect.objectContaining({ idIngredient: 3, baseQuantity: 2, idSize: 10 }),
            ]),
        );
    });

    it('no guarda una receta vacía (RN-03)', async () => {
        await expect(service.saveRecipe(1, { items: [] })).rejects.toBeInstanceOf(
            EmptyRecipeError,
        );
    });

    it('edita los datos del producto, incluidos descripción e imagen', async () => {
        const editado = await service.updateBeverage(1, {
            name: 'Latte Vainilla',
            basePrice: 90,
            description: 'Nueva descripción',
            imageUrl: 'https://cdn.local/latte.png',
            allowsMilk: false,
        });

        expect(editado).toMatchObject({
            name: 'Latte Vainilla',
            basePrice: 90,
            description: 'Nueva descripción',
            imageUrl: 'https://cdn.local/latte.png',
            allowsMilk: false,
        });
    });

    it('responde no encontrado al editar un producto que no existe', async () => {
        await expect(service.updateBeverage(77, { basePrice: 1 })).rejects.toBeInstanceOf(
            BeverageNotFoundError,
        );
    });

    it('desactivar saca el producto del menú público y no se puede reactivar sin receta', async () => {
        const desactivado = await service.setBeverageActive(1, { isActive: false });
        expect(desactivado.isActive).toBe(false);

        const menu = await service.listCatalog();
        expect(menu.beverages.some((b) => b.id === 1)).toBe(false);

        estado.bebidas[0].recipe = null;
        await expect(service.setBeverageActive(1, { isActive: true })).rejects.toBeInstanceOf(
            BeverageWithoutRecipeError,
        );
    });

    it('la disponibilidad del panel usa la receta base, no las líneas por tamaño', async () => {
        const [latte] = await service.listAdminProducts({});

        // Base: 100/4 = 25 de Matcha y 30/1 = 30 de Vaso → 25.
        // Si sumara la línea de tamaño (6 de Matcha) daría 16.
        expect(latte).toMatchObject({
            recipeIngredients: 2,
            availability: 'AVAILABLE',
            canMake: 25,
        });
    });

    it('el catálogo público también calcula con la receta base', async () => {
        const menu = await service.listCatalog();
        const latte = menu.beverages.find((b) => b.id === 1)!;

        expect(latte).toMatchObject({ availability: 'AVAILABLE', canMake: 25 });
    });

    it('el detalle devuelve todas las líneas pero calcula con la base', async () => {
        const detalle = await service.productDetail(1);

        expect(detalle.recipe).toHaveLength(3);
        expect(detalle.recipeIngredients).toBe(2);
        expect(detalle.canMake).toBe(25);
    });
});

/* ======================================================================
 * Resolución de la receta por tamaño (función pura usada por el repositorio).
 * ==================================================================== */

describe('seleccionarLineasPorTamano · recetas por tamaño', () => {
    const lineas = [
        { id: 1, idSize: null },
        { id: 2, idSize: null },
        { id: 3, idSize: 11 },
        { id: 4, idSize: 11 },
    ];

    it('devuelve las líneas del tamaño cuando existen', () => {
        expect(seleccionarLineasPorTamano(lineas, 11).map((l) => l.id)).toEqual([3, 4]);
    });

    it('usa la receta base como respaldo si el tamaño no tiene líneas', () => {
        expect(seleccionarLineasPorTamano(lineas, 10).map((l) => l.id)).toEqual([1, 2]);
    });

    it('sin idSize devuelve todas las líneas (formulario del panel)', () => {
        expect(seleccionarLineasPorTamano(lineas)).toHaveLength(4);
    });

    it('con idSize null devuelve la base; si no hay base, devuelve todas', () => {
        expect(seleccionarLineasPorTamano(lineas, null).map((l) => l.id)).toEqual([1, 2]);

        const soloTamanos = [{ id: 3, idSize: 11 }];
        expect(seleccionarLineasPorTamano(soloTamanos, null)).toHaveLength(1);
    });
});
