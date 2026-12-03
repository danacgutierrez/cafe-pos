import { BadRequestException, NotFoundException } from '@nestjs/common';
// Casos de uso del panel sobre productos y recetas (avance 4).
import type { MenuRepository } from '../dominio/menu.repository';
import {
    BeverageNotFoundError,
    BeverageWithoutRecipeError,
    FlavorNotAllowedError,
    IngredientNotFoundError,
} from '../dominio/errores';
import { MenuService } from './menu.service';

function crearRepo() {
    const tipos = [{ id: 1, name: 'Matchas', isActive: true }, { id: 2, name: 'Frappés', isActive: true }];
    const sabores = [{ id: 1, idDrinkType: 1, name: 'Natural', isActive: true }, { id: 2, idDrinkType: 2, name: 'Fresa', isActive: true }];
    const insumos = [{ id: 1, name: 'Matcha', stock: 100 }, { id: 2, name: 'Vaso', stock: 3 }];
    const bebidas: any[] = [
        { id: 1, name: 'Latte', idDrinkType: 1, idFlavor: 1, basePrice: 85, isActive: true, allowsMilk: true, description: '', imageUrl: null, recipe: { id: 1, idBeverage: 1, hasItems: true } },
    ];
    const recetas: Record<number, { idIngredient: number; baseQuantity: number }[]> = { 1: [{ idIngredient: 1, baseQuantity: 4 }] };

    const repo: Partial<MenuRepository> = {
        locationExists: async (id) => [1, 2].includes(id),
        findAllTypes: async () => tipos,
        findDrinkType: async (id) => tipos.find((t) => t.id === id) ?? null,
        findFlavors: async () => sabores,
        findFlavor: async (id) => sabores.find((f) => f.id === id) ?? null,
        findAllOptions: async () => [],
        findAllBeverages: async () => bebidas,
        findBeverage: async (id) => bebidas.find((b) => b.id === id) ?? null,
        createBeverage: async (datos) => {
            const b = { id: bebidas.length + 1, ...datos, isActive: false, recipe: null };
            bebidas.push(b);
            return b;
        },
        updateBeverage: async (id, datos) => Object.assign(bebidas.find((b) => b.id === id), datos),
        setBeverageActive: async (id, isActive) => Object.assign(bebidas.find((b) => b.id === id), { isActive }),
        findIngredient: async (id) => insumos.find((i) => i.id === id) ?? null,
        findAllIngredients: async () => insumos,
        findRecipeLines: async (id) =>
            (recetas[id] ?? []).map((r) => {
                const i = insumos.find((x) => x.id === r.idIngredient)!;
                return { ...r, ingredientName: i.name, stock: i.stock };
            }),
        saveRecipe: async (id, items) => {
            recetas[id] = items;
            return Object.assign(bebidas.find((b) => b.id === id), { recipe: { id: 9, idBeverage: id, hasItems: items.length > 0 } });
        },
    };
    return { repo: repo as MenuRepository, bebidas };
}

describe('MenuService · panel de productos', () => {
    let service: MenuService;
    let bebidas: any[];

    beforeEach(() => {
        const r = crearRepo();
        service = new MenuService(r.repo);
        bebidas = r.bebidas;
    });

    it('lista productos con categoría, sabor y cuántas alcanzan', async () => {
        const [latte] = await service.listAdminProducts({});
        expect(latte).toMatchObject({ typeName: 'Matchas', flavorName: 'Natural', recipeIngredients: 1, availability: 'AVAILABLE', canMake: 25 });
    });

    it('rechaza una sucursal inexistente en el catalogo', async () => {
        await expect(service.listCatalog(999))
            .rejects.toBeInstanceOf(NotFoundException);
    });

    it('rechaza un identificador invalido en el catalogo', async () => {
        await expect(service.listCatalog(0))
            .rejects.toBeInstanceOf(BadRequestException);
    });

    it('rechaza una sucursal inexistente en el panel', async () => {
        await expect(service.listAdminProducts({ idLocation: '999' }))
            .rejects.toBeInstanceOf(NotFoundException);
    });

    it('permite consultar una sucursal existente', async () => {
        const menu = await service.listCatalog(2);
        expect(menu.beverages).toHaveLength(1);
    });

    it('crea un producto activo con su receta (RN-03)', async () => {
        const nuevo = await service.createBeverage({
            name: ' Matcha Mango ', idDrinkType: 1, idFlavor: 1, basePrice: 90, isActive: true,
            recipe: [{ idIngredient: 1, baseQuantity: 5 }, { idIngredient: 2, baseQuantity: 1 }],
        });
        expect(nuevo).toMatchObject({ name: 'Matcha Mango', isActive: true, recipeIngredients: 2, canMake: 3 });
    });

    it('no activa un producto sin receta (RN-03)', async () => {
        await expect(
            service.createBeverage({ name: 'X', idDrinkType: 1, idFlavor: 1, basePrice: 10, isActive: true }),
        ).rejects.toBeInstanceOf(BeverageWithoutRecipeError);
    });

    it('rechaza un sabor de otro tipo de bebida (RN-01)', async () => {
        await expect(
            service.createBeverage({ name: 'X', idDrinkType: 1, idFlavor: 2, basePrice: 10 }),
        ).rejects.toBeInstanceOf(FlavorNotAllowedError);
        await expect(service.updateBeverage(1, { idFlavor: 2 })).rejects.toBeInstanceOf(FlavorNotAllowedError);
    });

    it('rechaza una receta con un insumo que no existe', async () => {
        await expect(
            service.createBeverage({ name: 'X', idDrinkType: 1, idFlavor: 1, basePrice: 10, recipe: [{ idIngredient: 99, baseQuantity: 1 }] }),
        ).rejects.toBeInstanceOf(IngredientNotFoundError);
    });

    it('edita datos sin tocar los que no se mandan', async () => {
        const editado = await service.updateBeverage(1, { basePrice: 88 });
        expect(editado).toMatchObject({ basePrice: 88, name: 'Latte' });
    });

    it('responde no encontrado al editar un id que no existe', async () => {
        await expect(service.updateBeverage(77, { basePrice: 1 })).rejects.toBeInstanceOf(BeverageNotFoundError);
    });

    it('desactivar deja el producto fuera del menú público', async () => {
        await service.setBeverageActive(1, { isActive: false });
        expect(bebidas[0].isActive).toBe(false);
        const menu = await service.listCatalog();
        expect(menu.beverages.some((b) => b.id === 1)).toBe(false);
    });
});
