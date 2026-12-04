// ---------------------------------------------------------------------------
// Mapa de pantallas del panel. Mismo esquema que gimnasio-admin:
//   /login (pública) y un marco <app-panel> protegido con las páginas hijas.
//
// Zona Operación  (staff y admin): dashboard, órdenes, nueva venta, inventario.
// Zona Administración (solo admin): insumos, productos, personal, historial,
// reportes. El staff que escribe una de esas rutas ve "Acceso restringido".
// ---------------------------------------------------------------------------

import { Routes } from '@angular/router';
import { sinCambiosPendientes } from './guardias/sin-cambios-pendientes';
import { Panel } from './paginas/panel/panel';
import { Login } from './paginas/acceso/login';
import { passwordAlDia, sinSesion, soloAdmin, soloPersonal } from './sesion/guardias';

export const routes: Routes = [
  { path: 'login', component: Login, canActivate: [sinSesion], title: 'Entrar · mima.' },
  {
    path: 'recuperar',
    loadComponent: () => import('./paginas/acceso/recuperar').then((m) => m.Recuperar),
    canActivate: [sinSesion],
    title: 'Recuperar acceso · mima.',
  },
  {
    path: 'restablecer',
    loadComponent: () => import('./paginas/acceso/restablecer').then((m) => m.Restablecer),
    title: 'Nueva contraseña · mima.',
  },
  {
    path: 'cambiar-password',
    loadComponent: () => import('./paginas/acceso/cambiar-password').then((m) => m.CambiarPassword),
    canActivate: [soloPersonal],
    title: 'Cambiar contraseña · mima.',
  },
  {
    path: '',
    component: Panel,
    canActivate: [soloPersonal, passwordAlDia],
    canActivateChild: [passwordAlDia],
    children: [
      /* ---------- Operación: staff y admin ---------- */
      {
        path: 'dashboard',
        loadComponent: () => import('./paginas/dashboard/dashboard').then((m) => m.Dashboard),
        title: 'Resumen del día · mima.',
      },
      {
        path: 'ordenes',
        loadComponent: () => import('./paginas/ordenes/ordenes').then((m) => m.Ordenes),
        title: 'Órdenes · mima.',
      },
      {
        path: 'ordenes/:id',
        loadComponent: () => import('./paginas/ordenes/detalle-orden').then((m) => m.DetalleOrden),
        title: 'Orden · mima.',
      },
      {
        path: 'nueva-venta',
        loadComponent: () => import('./paginas/venta/nueva-venta').then((m) => m.NuevaVenta),
        canDeactivate: [sinCambiosPendientes],
        title: 'Nueva venta · mima.',
      },
      {
        path: 'inventario',
        loadComponent: () => import('./paginas/inventario/inventario').then((m) => m.Inventario),
        title: 'Inventario · mima.',
      },

      /* ---------- Administración: solo admin ---------- */
      {
        path: 'insumos',
        canActivate: [soloAdmin],
        loadComponent: () => import('./paginas/insumos/insumos').then((m) => m.Insumos),
        title: 'Insumos · mima.',
      },
      {
        path: 'productos',
        canActivate: [soloAdmin],
        loadComponent: () => import('./paginas/productos/productos').then((m) => m.Productos),
        title: 'Productos y recetas · mima.',
      },
      {
        path: 'productos/nuevo',
        canActivate: [soloAdmin],
        canDeactivate: [sinCambiosPendientes],
        loadComponent: () =>
          import('./paginas/productos/formulario-producto').then((m) => m.FormularioProducto),
        title: 'Nuevo producto · mima.',
      },
      {
        path: 'productos/:id',
        canActivate: [soloAdmin],
        canDeactivate: [sinCambiosPendientes],
        loadComponent: () =>
          import('./paginas/productos/formulario-producto').then((m) => m.FormularioProducto),
        title: 'Editar producto · mima.',
      },
      {
        path: 'personal',
        canActivate: [soloAdmin],
        loadComponent: () => import('./paginas/personal/personal').then((m) => m.Personal),
        title: 'Personal · mima.',
      },
      {
        path: 'historial',
        canActivate: [soloAdmin],
        loadComponent: () => import('./paginas/historial/historial').then((m) => m.Historial),
        title: 'Historial · mima.',
      },
      {
        path: 'reportes',
        canActivate: [soloAdmin],
        loadComponent: () => import('./paginas/reportes/reportes').then((m) => m.Reportes),
        title: 'Reportes · mima.',
      },

      {
        path: 'acceso-restringido',
        loadComponent: () => import('./paginas/sistema/acceso-restringido').then((m) => m.AccesoRestringido),
        title: 'Acceso restringido · mima.',
      },
      { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
      {
        path: '**',
        loadComponent: () => import('./paginas/sistema/no-encontrado').then((m) => m.NoEncontrado),
        title: 'No encontrado · mima.',
      },
    ],
  },
];
