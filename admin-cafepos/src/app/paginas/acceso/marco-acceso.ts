import { Component } from '@angular/core';

/** Las pantallas de acceso (Figma 1): panel azul con la marca y el formulario a la derecha. */
@Component({
  selector: 'app-marco-acceso',
  template: `
    <div class="acceso">
      <aside class="acceso__lado">
        <span class="marca">mima.</span>
        <div>
          <p class="acceso__lema">sip a cloud</p>
          <p style="color:#aebbe0">Panel de administración y punto de venta</p>
        </div>
      </aside>
      <main class="acceso__forma">
        <div class="acceso__caja"><ng-content /></div>
      </main>
    </div>
  `,
})
export class MarcoAcceso {}
