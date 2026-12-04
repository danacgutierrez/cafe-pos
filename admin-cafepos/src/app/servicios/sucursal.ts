// ---------------------------------------------------------------------------
// servicios/sucursal.ts — de qué sucursal se están viendo los datos.
//
// Contrato: al staff el servicio le fija SU sucursal (no se manda nada). El
// admin puede mandar `idLocation` para ver otra; si no, usa la suya.
// ---------------------------------------------------------------------------

import { Service, computed, inject, signal } from '@angular/core';
import type { Location } from '../modelos/panel';
import { Sesion } from '../sesion/sesion';
import { Api } from './api';

@Service()
export class Sucursal {
  private readonly sesion = inject(Sesion);
  private readonly api = inject(Api);

  private readonly elegida = signal<number | null>(null);
  readonly lista = signal<Location[]>([]);

  /** La sucursal que se está viendo. */
  readonly id = computed(() => this.elegida() ?? this.sesion.usuario()?.idLocation ?? null);

  readonly nombre = computed(() => {
    const id = this.id();
    return (
      this.lista().find((l) => l.id === id)?.name ??
      this.sesion.usuario()?.location?.name ??
      'Sucursal'
    );
  });

  /** Lo que se agrega a los filtros: solo el admin lo manda. */
  readonly parametro = computed<number | undefined>(() =>
    this.sesion.esAdmin() ? (this.id() ?? undefined) : undefined,
  );

  cargar(): void {
    if (!this.sesion.esAdmin() || this.lista().length) return;
    this.api.get<Location[]>('/locations').subscribe({
      next: (l) => this.lista.set(l),
      error: () => this.lista.set([]),
    });
  }

  elegir(id: number): void {
    this.elegida.set(id);
  }

  olvidar(): void {
    this.elegida.set(null);
    this.lista.set([]);
  }
}
