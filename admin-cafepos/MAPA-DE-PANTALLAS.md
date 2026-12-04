# Panel administrativo · Mapa de pantallas

Base del documento PDF del avance 4. Las pantallas siguen el Figma
"Admin POS (v2)"; el número de cada caso de uso es el de la tabla
"Cobertura de HU" del mismo archivo.

## 1. Mapa de pantallas

```
/login ─────────────── Inicia sesión
  ├─ /recuperar ────── Recuperar acceso → Enlace enviado
  ├─ /restablecer ──── Nueva contraseña (desde el enlace del correo)
  └─ /cambiar-password  Obligatoria si la cuenta tiene contraseña temporal

<app-panel>  (menú lateral; requiere sesión de staff o admin)
  OPERACIÓN (staff y admin)
  ├─ /dashboard ─────── Resumen del día ── ventana: Cobrar · Registrar ajuste
  ├─ /ordenes ───────── Tablero | Lista ── ventanas: Rechazar orden · Cobrar
  │    └─ /ordenes/:id  Detalle de orden ─ ventanas: Rechazar · Cobrar
  ├─ /nueva-venta ───── Nueva venta ────── ventanas: Personalizar bebida ·
  │                                         Vincular cliente · Resumen y cobro ·
  │                                         Venta registrada · Cancelar venta
  └─ /inventario ────── Inventario ─────── ventanas: Registrar ajuste · Movimientos
  ADMINISTRACIÓN (solo admin)
  ├─ /insumos ───────── Insumos ────────── ventanas: Crear/editar insumo · Desactivar
  ├─ /productos ─────── Productos y recetas  ventana: Desactivar producto
  │    ├─ /productos/nuevo  Crear producto con receta
  │    └─ /productos/:id    Editar producto
  ├─ /personal ──────── Personal ───────── ventanas: Invitar/editar staff · Desactivar
  ├─ /historial ─────── Historial (Órdenes terminadas | Movimientos)
  └─ /reportes ──────── Reportes de ventas e inventario
  SISTEMA
  ├─ /acceso-restringido  "Solo para administradores" (staff en zona admin)
  └─ cualquier otra ruta  "No encontramos esta página"
```

## 2. Caso de uso → pantalla

| HU | Caso de uso | Pantalla / ventana | Ruta | Endpoints |
| --- | --- | --- | --- | --- |
| 01 | Iniciar sesión | Login | `/login` | `POST /auth/login`, `GET /auth/yo` |
| 24 | Recuperar acceso | Recuperar acceso | `/recuperar` | `POST /auth/password/forgot` |
| 28 | Enlace enviado | Recuperar acceso (confirmación) | `/recuperar` | — |
| — | Restablecer / cambiar contraseña temporal | Nueva contraseña · Crea tu contraseña | `/restablecer`, `/cambiar-password` | `POST /auth/password/reset`, `PATCH /auth/password` |
| 02 | Tablero de resumen | Dashboard | `/dashboard` | `GET /dashboard/summary`, `GET /notifications` |
| 03 | Consultar órdenes | Órdenes · Tablero y Lista | `/ordenes` | `GET /orders` |
| 04 | Ver detalle y avanzar una orden | Detalle de orden | `/ordenes/:id` | `GET /orders/:id`, `PATCH /orders/:id/status`, `POST /payments` |
| 05 | Rechazar orden | Rechazar orden (ventana) | `/ordenes`, `/ordenes/:id` | `POST /orders/:id/reject` |
| 06 | Registrar venta en caja | Nueva venta | `/nueva-venta` | `GET /menu?idLocation` |
| 07 | Personalizar bebida | Personalizar bebida (ventana) | `/nueva-venta` | — (opciones del menú) |
| 08 | Vincular cliente | Vincular cliente (ventana) | `/nueva-venta` | `GET /clients/search` |
| 09 | Resumen y pago | Resumen y cobro (ventana) | `/nueva-venta` | `POST /orders/preview`, `POST /orders/in-store` |
| 27 | Venta registrada | Venta registrada (ventana) | `/nueva-venta` | — |
| 10 | Consultar inventario | Inventario | `/inventario` | `GET /inventory`, `GET /inventory/movements` |
| 11 | Registrar ajuste | Registrar ajuste (ventana) | `/inventario`, `/dashboard` | `POST /inventory/adjustments` |
| 13 | Catálogo de insumos | Insumos | `/insumos` | `GET /ingredients` |
| 14 | Crear o editar insumo | Crear o editar insumo (ventana) | `/insumos` | `POST /ingredients`, `PATCH /ingredients/:id` |
| 15 | Desactivar insumo | Desactivar insumo (ventana) | `/insumos` | `GET /ingredients/:id/usage`, `PATCH /ingredients/:id/active` |
| 16 | Productos y recetas | Productos y recetas | `/productos` | `GET /menu/admin/products` |
| 12 | Crear producto con receta | Nuevo producto | `/productos/nuevo` | `POST /menu/beverages`, `POST /uploads/images` |
| 25 | Editar producto | Editar producto | `/productos/:id` | `PATCH /menu/beverages/:id`, `PUT …/recipe`, `PATCH …/active` |
| 17 | Desactivar producto | Desactivar producto (ventana) | `/productos` | `PATCH /menu/beverages/:id/active` |
| 18 | Personal | Personal | `/personal` | `GET /staff` |
| 19 | Alta de staff | Invitar staff (ventana) | `/personal` | `POST /staff` |
| 26 | Editar staff | Editar staff (ventana) | `/personal` | `PATCH /staff/:id` |
| 20 | Desactivar staff | Desactivar staff (ventana) | `/personal` | `PATCH /staff/:id/active` |
| 21 | Historial | Historial | `/historial` | `GET /orders`, `GET /reports/sales`, `GET /audit-log`, `GET /audit-log/export` |
| 22 | Reportes | Reportes | `/reportes` | `GET /reports/sales`, `GET /reports/inventory`, `GET /reports/export` |
| 23 | Dashboard (vista staff) | Dashboard | `/dashboard` | igual que 02, fijo a su sucursal |

## 3. Qué ve y qué puede hacer cada rol

| | Staff | Admin |
| --- | --- | --- |
| Menú | Operación | Operación + Administración |
| Sucursal | La suya, fija (candado) | La suya por omisión; puede elegir otra |
| Dashboard | Ver, entregar, cobrar, aceptar, ajustar | Igual |
| Órdenes | Ver, aceptar, marcar lista, cobrar, entregar, rechazar | Igual |
| Nueva venta | Sí | Sí |
| Inventario | Ver existencias y movimientos, registrar ajustes | Igual |
| Insumos, Productos, Personal, Historial, Reportes | No: ve "Solo para administradores" y el servicio responde 403 | Ver, crear, editar, desactivar, exportar |

## 4. Comportamiento común (requisitos del avance)

- **Sin sesión** → cualquier ruta del panel manda a `/login`.
- **Token en cada petición** → interceptor `conToken`.
- **Credencial vencida (401)** → interceptor `alFallar`: cierra sesión y va a
  `/login?motivo=vencio`.
- **Salir** → navega al login y la sesión se borra cuando la navegación de
  verdad ocurre; nadie se queda viendo datos.
- **Cuatro estados** en toda pantalla que pide datos: cargando (esqueletos),
  con información, vacía (con qué hacer) y error (con Reintentar).
- **Después de guardar** el listado se recarga solo (`consulta.recargar()`).
- **Id que no existe** (`/ordenes/99999`, `/productos/99999`) → pantalla de
  no encontrado.
- **Formularios** → validación por campo con el mensaje junto al campo; aviso
  al salir o cerrar a medio llenar (`canDeactivate`, `beforeunload` y ventanas).
- **Operaciones irreversibles** → confirmación explícita (rechazar,
  desactivar, cancelar venta, confirmar cobro).
- **Reglas de negocio** → el motivo del 409 se muestra tal cual, dentro de la
  ventana o en el aviso de la pantalla.
- **Teclado** → `Alt+1…9` entre módulos, `Esc` cierra ventanas, `Enter` abre
  filas, foco visible en todo.

## 5. Evidencias sugeridas para el entregable

| Evidencia | Cómo provocarla |
| --- | --- |
| Acceso rechazado sin sesión | Abrir `http://localhost:5174/insumos` en una ventana privada → login. Entrar como barista y abrir `/insumos` → "Solo para administradores". |
| Formulario con errores | Personal → Invitar staff → escribir `marco.diaz@` y enviar. |
| Regla de negocio | Inventario → Ajustar → Salida mayor a la existencia → aviso con el 409. O Productos → activar uno sin receta (RN-03). |
| Tablero de resumen | `/dashboard`. |
| Tarea completa | Productos → Nuevo producto con receta y "Visible en la app" → verlo en el portal del cliente (`:5173`) → Desactivar → desaparece del portal. |
