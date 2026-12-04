// Inventario (staff y admin) e insumos (admin).
import { Service, inject } from '@angular/core';
import type {
  AdjustmentBody,
  IngredientActiveResult,
  IngredientAdmin,
  IngredientBody,
  IngredientUsage,
  InventoryItem,
  InventoryMovement,
  StockState,
} from '../modelos/panel';
import { Api } from './api';

@Service()
export class InventarioApi {
  private readonly api = inject(Api);

  existencias(f: { idLocation?: number; state?: StockState; q?: string }) {
    return this.api.get<InventoryItem[]>('/inventory', { ...f });
  }

  movimientos(f: { idIngredient?: number; idLocation?: number }) {
    return this.api.get<InventoryMovement[]>('/inventory/movements', { ...f });
  }

  ajustar(cuerpo: AdjustmentBody) {
    return this.api.post<InventoryMovement>('/inventory/adjustments', cuerpo);
  }

  /* ---------- insumos (admin) ---------- */

  insumos(f: { status?: 'active' | 'inactive'; q?: string; idLocation?: number }) {
    return this.api.get<IngredientAdmin[]>('/ingredients', { ...f });
  }

  crearInsumo(cuerpo: IngredientBody) {
    return this.api.post<IngredientAdmin>('/ingredients', cuerpo);
  }

  editarInsumo(id: number, cuerpo: Partial<IngredientBody>) {
    return this.api.patch<IngredientAdmin>(`/ingredients/${id}`, cuerpo);
  }

  usoDeInsumo(id: number) {
    return this.api.get<IngredientUsage>(`/ingredients/${id}/usage`);
  }

  activarInsumo(id: number, isActive: boolean) {
    return this.api.patch<IngredientActiveResult>(`/ingredients/${id}/active`, { isActive });
  }
}
