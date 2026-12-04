// Productos y recetas (admin). Estos endpoints YA son reales: lo que se
// guarda aquí aparece en el menú del portal del cliente.
import { HttpClient } from '@angular/common/http';
import { Service, inject } from '@angular/core';
import { map } from 'rxjs';
import { API_URL } from '../config';
import type {
  BeverageBody,
  IngredientOption,
  MenuDrinkType,
  MenuFlavor,
  MenuOption,
  ProductAdminItem,
  ProductDetail,
  RecipeLineBody,
  Sobre,
  UploadedImage,
} from '../modelos/panel';
import { Api } from './api';

/** GET /menu: el menú real (tipos, sabores y tamaños para el formulario). */
export interface CatalogoBase {
  drinkTypes: MenuDrinkType[];
  flavors: MenuFlavor[];
  options: MenuOption[];
}

@Service()
export class CatalogoApi {
  private readonly api = inject(Api);
  private readonly http = inject(HttpClient);

  productos(f: { idDrinkType?: number; status?: 'active' | 'inactive'; q?: string }) {
    return this.api.get<ProductAdminItem[]>('/menu/admin/products', { ...f });
  }

  catalogoBase() {
    return this.api.get<CatalogoBase>('/menu');
  }

  insumosParaReceta() {
    return this.api.get<IngredientOption[]>('/menu/admin/ingredients');
  }

  obtener(id: number) {
    return this.api.get<ProductDetail>(`/menu/beverages/${id}`);
  }

  crear(cuerpo: BeverageBody) {
    return this.api.post<ProductDetail>('/menu/beverages', cuerpo);
  }

  editar(id: number, cuerpo: Partial<Omit<BeverageBody, 'recipe' | 'isActive'>>) {
    return this.api.patch<ProductDetail>(`/menu/beverages/${id}`, cuerpo);
  }

  guardarReceta(id: number, items: RecipeLineBody[]) {
    return this.api.put<ProductDetail>(`/menu/beverages/${id}/recipe`, { items });
  }

  activar(id: number, isActive: boolean) {
    return this.api.patch<ProductDetail>(`/menu/beverages/${id}/active`, { isActive });
  }

  subirImagen(archivo: File) {
    const forma = new FormData();
    forma.append('imagen', archivo);
    return this.http
      .post<Sobre<UploadedImage>>(`${API_URL}/uploads/images`, forma)
      .pipe(map((r) => r.data));
  }
}
