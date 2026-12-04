// ---------------------------------------------------------------------------
// <app-movimientos> — los últimos movimientos de un insumo en la sucursal.
// GET /inventory/movements?idIngredient=&idLocation=
// ---------------------------------------------------------------------------

import { Component, inject, input, output } from '@angular/core';
import { ESTADOS } from '../../componentes/estados';
import { Ventana } from '../../componentes/ventana';
import { TIPO_MOVIMIENTO } from '../../modelos/etiquetas';
import type { InventoryItem } from '../../modelos/panel';
import { InventarioApi } from '../../servicios/inventario-api';
import { consultar } from '../../utilidades/consulta';
import { FechaHoraPipe, NumeroPipe } from '../../utilidades/formato';

@Component({
  selector: 'app-movimientos',
  imports: [Ventana, ESTADOS, FechaHoraPipe, NumeroPipe],
  template: `
    <app-ventana [titulo]="'Movimientos · ' + insumo().name" [ancha]="true" (cerrar)="cerrar.emit()">
      @if (movs.cargando()) {
        <app-cargando [cuantas]="5" />
      } @else if (!movs.datos()) {
        <app-error-consulta [mensaje]="movs.error() ?? ''" (reintentar)="movs.recargar()" />
      } @else if (!movs.datos()!.length) {
        <app-vacio titulo="Sin movimientos todavía" texto="Las entradas, ventas y mermas de este insumo aparecerán aquí." icono="caja" />
      } @else {
        <div class="tabla-marco" style="border:1px solid var(--linea)">
          <table class="tabla">
            <thead><tr><th>Fecha</th><th>Tipo</th><th class="der">Cantidad</th><th class="der">Queda</th><th>Motivo</th><th>Responsable</th></tr></thead>
            <tbody>
              @for (m of movs.datos() ?? []; track m.id) {
                <tr>
                  <td class="num">{{ m.createdAt | fechaHora }}</td>
                  <td>{{ tipo[m.movementType] }}</td>
                  <td class="der num" [class.peligro-texto]="m.quantity < 0" [class.exito-texto]="m.quantity > 0" style="font-weight:700">
                    {{ m.quantity > 0 ? '+' : '' }}{{ m.quantity | numero }} {{ m.unit }}
                  </td>
                  <td class="der num">{{ m.balanceAfter | numero }} {{ m.unit }}</td>
                  <td>{{ m.reason ?? '—' }}@if (m.note) {<div class="sub">{{ m.note }}</div>}</td>
                  <td>{{ m.responsible }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }
    </app-ventana>
  `,
})
export class Movimientos {
  private readonly api = inject(InventarioApi);

  readonly insumo = input.required<InventoryItem>();
  readonly idLocation = input<number | undefined>(undefined);
  readonly cerrar = output<void>();

  protected readonly tipo = TIPO_MOVIMIENTO;

  protected readonly movs = consultar(
    () => ({ idIngredient: this.insumo().id, idLocation: this.idLocation() }),
    (f) => this.api.movimientos(f),
  );
}
