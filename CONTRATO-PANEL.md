# Contrato del panel de staff y administración

Este documento es el acuerdo entre front y back para el panel administrativo
(`admin-cafepos`, pantallas de Figma "Panel administrativo"). El front programa
contra estas rutas desde hoy; el back las va haciendo reales una por una sin que el
front tenga que cambiar nada.

- Tipos de respuesta: `backend-cafepos/src/panel/contrato/respuestas.ts`
  (copia en `admin-cafepos/src/compartido/api/tipos-panel.ts`).
- Cuerpos y filtros con sus validaciones: `backend-cafepos/src/panel/contrato/*.dto.ts`
  y, para lo que ya es real, el DTO del módulo (`menu/dto/menu.dto.ts`).
- Funciones del front: `admin-cafepos/src/compartido/api/servicios.ts`.
- Ejemplos para REST Client: `backend-cafepos/peticiones-panel.http`.
- Swagger: con el backend corriendo, `http://localhost:3000/docs` muestra los cuerpos.

Todas las respuestas llegan dentro del sobre `{ data, meta }` (lo quita `api.ts`),
salvo las exportaciones CSV. Los errores tienen la forma de siempre:
`{ statusCode, error, message, path, timestamp }`.

## Cómo trabajar en paralelo

**Front:** en `backend-cafepos/.env` pon `PANEL_STUBS=true`, arranca el backend
(`npm run start:dev`) y el panel (`admin-cafepos`, `npm run dev`, puerto 5174). Las rutas de abajo responden con datos de ejemplo en memoria
(se reinician al reiniciar el servidor). Entra con las cuentas del seed:

| Cuenta | Contraseña | Rol | Sucursal en los stubs |
| --- | --- | --- | --- |
| `admin@itson.mx` | `cafeteria2026` | admin | Sucursal Centro (1) |
| `barista@itson.mx` | `cafeteria2026` | staff | Sucursal Centro (1) |

Las órdenes de ejemplo son la #1043 a la #1053 (9 en la sucursal 1, 2 en la
sucursal 2). Productos, insumos y personal también son de ejemplo.

**Back:** trabaja con `PANEL_STUBS=false` (o sin la variable). Con la bandera
apagada no se registra ningún stub y la API se comporta igual que antes. Para
hacer real un endpoint:

1. Implementa la ruta en su módulo real (`ordenes`, `inventario`, etc.) con la
   misma ruta, el mismo cuerpo (puedes mover el DTO de `panel/contrato`) y la
   misma forma de respuesta de `respuestas.ts`.
2. Borra el método del stub (o el controlador si ya no le quedan métodos) y
   quítalo de la lista en `src/panel/panel-stubs.module.ts`.
3. Marca la fila como **Real** en la tabla de este documento.

Cuando no quede ningún stub, borra `src/panel/stubs`, `panel-stubs.module.ts`, las
dos líneas de `app.module.ts` y la variable `PANEL_STUBS`. `panel/contrato` puede
quedarse o repartirse en los módulos reales.

### Por qué hay stubs "antes" y "después"

Nest registra las rutas en el orden de los imports de `AppModule` y Express usa la
primera que coincide. Los stubs que **sobrescriben** una ruta existente (porque su
respuesta cambia en el contrato) van en `PanelStubsAntesModule`, el primer import.
Los stubs de rutas **nuevas** van en `PanelStubsDespuesModule`, el último, para no
tapar rutas reales como `GET /orders/mine` con `GET /orders/:id`.

Dos sobrescrituras no rompen la app del cliente aunque la bandera esté prendida:

- `GET /menu` **sin** `idLocation` responde el menú real de la base (incluye lo que
  se crea en Productos); **con** `idLocation` responde el menú de ejemplo que usa la
  venta en caja mientras sea stub.
- `POST /payments` sobre un pedido que no es de ejemplo pasa al servicio real.

## Endpoints

Estado: **Stub** (responde datos de ejemplo), **Real** (ya está en el backend).
Roles: S = staff, A = admin, C = client. Al staff siempre se le fija su sucursal; el
admin puede mandar `idLocation` para ver otra (si no, usa la suya).

### Sesión y sucursales

| Método y ruta | Roles | Entrada | Respuesta | Estado |
| --- | --- | --- | --- | --- |
| `GET /auth/yo` | todos | — | `SesionPanel` | Stub (sobrescribe) |
| `POST /auth/password/forgot` | público | `{ correo }` | `Mensaje` (202) | Stub |
| `POST /auth/password/reset` | público | `{ token, password }` | `Mensaje` | Stub |
| `PATCH /auth/password` | S, A | `{ passwordActual, passwordNueva }` | `Mensaje` | Stub |
| `GET /locations` | S, A | — | `Location[]` | Stub |

`POST /auth/login` no cambia de forma. En el backend real debe rechazar cuentas
desactivadas y guardar `lastLoginAt`; el front lee nombre y sucursal de `GET /auth/yo`.
Si `mustChangePassword` es `true`, el front manda a cambiar la contraseña.

### Dashboard y notificaciones

| Método y ruta | Roles | Entrada | Respuesta | Estado |
| --- | --- | --- | --- | --- |
| `GET /dashboard/summary` | S, A | `?idLocation` | `DashboardSummary` | Stub |
| `GET /notifications` | S, A | `?idLocation` | `PanelNotification[]` | Stub |
| `PATCH /notifications/:id/read` | S, A | — | `Mensaje` | Stub |

`attention[].action` dice qué botón mostrar: `DELIVER` (Entregar), `CHARGE`
(Cobrar → `POST /payments`), `ACCEPT` (Aceptar → `PATCH /orders/:id/status`).
Sugerencia: consultar notificaciones y dashboard cada 15 a 30 segundos.

### Órdenes

| Método y ruta | Roles | Entrada | Respuesta | Estado |
| --- | --- | --- | --- | --- |
| `GET /orders` | S, A | `?status&origin&deliveryMode&date&q&idLocation&page&pageSize` | `Pagina<OrderListItem>` | Stub (sobrescribe) |
| `GET /orders/:id` | S, A | — | `OrderDetail` | Stub |
| `PATCH /orders/:id/status` | S, A | `{ status }` | `OrderDetail` | Stub (sobrescribe) |
| `POST /orders/:id/reject` | S, A | `{ reason, message }` | `OrderDetail` | Stub |
| `POST /orders/:id/arrived` | C | — | `{ id, arrivedAt }` | Stub |

- Transiciones: `PENDING → IN_PROGRESS | CANCELLED`, `IN_PROGRESS → READY`,
  `READY → COMPLETED`. Otra transición: **409**. Entregar sin cobrar: **409**.
- Rechazar solo en `PENDING`. Pasa a `REJECTED`; si estaba pagado, el pago queda `REFUNDED`.
- `reason`: `NO_STOCK`, `PRODUCT_UNAVAILABLE`, `OUT_OF_HOURS`, `PAYMENT_PROBLEM`, `OTHER`.
- Staff pidiendo una orden de otra sucursal: **403**.
- `GET /orders` ahora devuelve una página `{ items, total, page, pageSize }`, ya no un arreglo.

### Venta en caja

| Método y ruta | Roles | Entrada | Respuesta | Estado |
| --- | --- | --- | --- | --- |
| `GET /menu?idLocation=1` | público | `?idLocation` | `MenuPanel` | Stub (sobrescribe, ver arriba) |
| `POST /menu/quote` | público | igual que hoy | igual que hoy | Real |
| `GET /clients/search` | S, A | `?q` (teléfono, correo, id o nombre) | `ClientSummary[]` | Stub |
| `POST /orders/preview` | S, A | `{ items, idClient?, useWallet? }` | `SalePreview` (200) | Stub |
| `POST /orders/in-store` | S, A | lo de preview + `{ paymentMethod, cashReceived?, notes? }` | `SaleCreated` (201) | Stub |
| `POST /payments` | todos | `{ idOrder, method, providerPaymentId? }` | `PaymentResult` | Stub (sobrescribe, ver arriba) |

- `items[]`: `{ idBeverage, quantity (1–20), customization? }`;
  `customization` es el mismo objeto de la app del cliente
  (`sizeId, milkId, sweetenerId, sweetness 0–100, extraIds, note`).
- Producto agotado, desactivado o sin insumos en la sucursal: **409**.
- La venta queda `IN_STORE`, en `IN_PROGRESS` y pagada. Tarjeta simulada: se aprueba
  al registrar con referencia `DEMO-…` (decisión del equipo). Los estados
  "Procesando" y "Pago rechazado" del modal son solo del front.
- Efectivo con `cashReceived` menor al total: **409**. `change` trae el cambio.

### Inventario

| Método y ruta | Roles | Entrada | Respuesta | Estado |
| --- | --- | --- | --- | --- |
| `GET /inventory` | S, A | `?idLocation&state&q` | `InventoryItem[]` | Stub (sobrescribe) |
| `GET /inventory/movements` | S, A | `?idIngredient&idLocation` | `InventoryMovement[]` | Stub (sobrescribe) |
| `POST /inventory/adjustments` | S, A | `{ idIngredient, direction, quantity, reason, note?, idLocation? }` | `InventoryMovement` (201) | Stub (sobrescribe) |

- `direction`: `IN` o `OUT`. `quantity` positiva, en la unidad del insumo.
- `reason`: `PURCHASE`, `RETURN`, `WASTE`, `COUNT_CORRECTION`, `OTHER`.
- Salida mayor a la existencia: **409**. Insumo desactivado: **409**.
- `state`: `AVAILABLE`, `LOW` (existencia ≤ mínimo), `OUT` (0).

### Insumos (admin)

| Método y ruta | Roles | Entrada | Respuesta | Estado |
| --- | --- | --- | --- | --- |
| `GET /ingredients` | A | `?status=active\|inactive&q&idLocation` | `IngredientAdmin[]` | Stub |
| `POST /ingredients` | A | `{ name, unit, minStock, idLocation? }` | `IngredientAdmin` (201) | Stub |
| `PATCH /ingredients/:id` | A | `{ name?, unit?, minStock?, idLocation? }` | `IngredientAdmin` | Stub |
| `GET /ingredients/:id/usage` | A | — | `IngredientUsage` | Stub |
| `PATCH /ingredients/:id/active` | A | `{ isActive }` | `IngredientActiveResult` | Stub |

- `unit`: `g`, `kg`, `ml`, `L`, `pz`. Nombre repetido: **409**.
- La existencia no se edita aquí; solo cambia con un ajuste. El mínimo es por sucursal.
- Al desactivar, `affectedProducts` lista los productos que quedan "Sin insumos".

### Productos y recetas (admin) · REAL

Funcionan contra la base con o sin `PANEL_STUBS`: lo que se crea o desactiva aquí
se ve en el menú del portal del cliente. Requiere la migración
`20261201100000_producto_descripcion_imagen`.

| Método y ruta | Roles | Entrada | Respuesta | Estado |
| --- | --- | --- | --- | --- |
| `GET /menu/admin/products` | A | `?idDrinkType&status=active\|inactive&q` | `ProductAdminItem[]` | Real |
| `GET /menu/admin/ingredients` | A | — | `IngredientOption[]` | Real |
| `GET /menu/beverages/:id` | A | — | `ProductDetail` | Real |
| `POST /menu/beverages` | A | `{ name, idDrinkType, idFlavor, basePrice, description?, imageUrl?, allowsMilk?, isActive?, recipe?: [{ idIngredient, baseQuantity }] }` | `ProductDetail` (201) | Real |
| `PATCH /menu/beverages/:id` | A | `{ name?, idDrinkType?, idFlavor?, basePrice?, description?, imageUrl? (null la quita), allowsMilk? }` | `ProductDetail` | Real |
| `PUT /menu/beverages/:id/recipe` | A | `{ items: [{ idIngredient, baseQuantity }] }` | `ProductDetail` | Real |
| `PATCH /menu/beverages/:id/active` | A | `{ isActive }` | `ProductDetail` | Real |
| `PATCH /menu/beverages/:id/price` | A | `{ basePrice }` | `Beverage` | Real (ya existía) |
| `POST /uploads/images` | A | multipart, campo `imagen` (PNG/JPG/WEBP, ≤ 2 MB) | `{ url }` (201) | Stub |

- Las categorías de Figma (Matchas, Frappés, Tés, Postres) son los `drinkTypes`.
- La receta es una sola por bebida (receta base). La leche se descuenta aparte
  según la que elija el cliente (RN-26). La receta por tamaño del Figma queda
  pendiente: necesita `idSize` en `recipe_items`.
- Activar sin receta: **409** `BeverageWithoutRecipeError` (RN-03). Sabor de otro
  tipo: **409** `FlavorNotAllowedError` (RN-01). Insumo inexistente: **404**.
  Id que no existe: **404** `BeverageNotFoundError`.
- `availability`: `AVAILABLE` u `OUT_OF_STOCK` (sin receta o la existencia no
  alcanza para una unidad). `canMake` = cuántas alcanzan con la existencia actual.
  `INACTIVE_INGREDIENT` llegará cuando los insumos tengan `isActive`.
- El stub de imágenes devuelve una URL de marcador de posición; el formulario
  también acepta pegar una URL.

### Personal (admin)

| Método y ruta | Roles | Entrada | Respuesta | Estado |
| --- | --- | --- | --- | --- |
| `GET /staff` | A | `?status&q&idLocation` | `StaffMember[]` | Stub |
| `POST /staff` | A | `{ name, email, phone, temporaryPassword, isActive? }` | `StaffMember` (201) | Stub |
| `PATCH /staff/:id` | A | `{ name?, email?, phone? }` | `StaffMember` | Stub |
| `PATCH /staff/:id/active` | A | `{ isActive }` | `StaffMember` | Stub |

- Rol y sucursal no se mandan: son `staff` y la sucursal del admin.
- Correo repetido: **409**. Desactivar tu propia cuenta: **409**.

### Historial y reportes (admin)

| Método y ruta | Roles | Entrada | Respuesta | Estado |
| --- | --- | --- | --- | --- |
| `GET /audit-log` | A | `?module&from&to&idUser&q&idLocation&page&pageSize` | `Pagina<AuditEntry>` | Stub |
| `GET /audit-log/export` | A | mismos filtros | CSV | Stub |
| `GET /reports/sales` | A | `?from&to&idLocation` | `SalesReport` | Stub |
| `GET /reports/inventory` | A | `?from&to&idLocation` | `InventoryReport` | Stub |
| `GET /reports/export` | A | `?type=sales\|inventory&from&to&idLocation` | CSV | Stub |

- `module`: `ORDERS`, `INVENTORY`, `CATALOG`, `STAFF`. Fechas `YYYY-MM-DD`.
- Sin `from`/`to` los reportes usan los últimos 7 días. `from` > `to`: **400**.
- Los números de ventas del stub mezclan las órdenes de ejemplo con un historial
  sintético para que las gráficas tengan datos.

## Lo que el backend real tiene que agregar (y el stub solo simula)

- Tablas: `locations`, `ingredient_stocks`, `order_status_history`, `audit_log`,
  `password_reset_tokens`; campos nuevos en `usuarios`, `orders`, `ingredients` y
  `recipe_items` (`idSize`). `beverages.description` e `imageUrl` ya existen.
- Escribir en `audit_log` desde cada servicio que cambia algo.
- Descontar inventario por receta al vender en caja y al pasar pedidos de app a preparación.
- Revertir puntos y monedero al rechazar.
- Invalidar los tokens de un staff desactivado.
