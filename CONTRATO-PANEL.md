# Contrato del panel de staff y administración

Este documento es el acuerdo entre front y back para el panel administrativo
(`admin-cafepos`, pantallas de Figma "Panel administrativo"). El front programa
contra estas rutas desde hoy; el back las va haciendo reales una por una sin que el
front tenga que cambiar nada.

- Tipos de respuesta: `backend-cafepos/src/panel/contrato/respuestas.ts`
  (copia en `admin-cafepos/src/app/modelos/panel.ts`).
- Cuerpos y filtros con sus validaciones: `backend-cafepos/src/panel/contrato/*.dto.ts`
  y, para lo que ya es real, el DTO del módulo (`menu/dto/menu.dto.ts`).
- Funciones del front (Angular): `admin-cafepos/src/app/servicios/*-api.ts`.
- Ejemplos para REST Client: `backend-cafepos/peticiones-panel.http`.
- Swagger: con el backend corriendo, `http://localhost:3000/docs` muestra los cuerpos.

Todas las respuestas llegan dentro del sobre `{ data, meta }` (lo quita `api.ts`),
salvo las exportaciones CSV. Los errores tienen la forma de siempre:
`{ statusCode, error, message, path, timestamp }`.

## Cómo trabajar en paralelo

**Front:** en `backend-cafepos/.env` pon `PANEL_STUBS=true`, arranca el backend
(`npm run start:dev`) y el panel (`admin-cafepos`, `npm start`, Angular, puerto 5174). Las rutas de abajo responden con datos de ejemplo en memoria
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
| `GET /dashboard/summary` | S, A | `?idLocation` | `DashboardSummary` | Real |
| `GET /notifications` | S, A | `?idLocation` | `PanelNotification[]` | Stub |
| `PATCH /notifications/:id/read` | S, A | — | `Mensaje` | Stub |

`attention[].action` dice qué botón mostrar: `DELIVER` (Entregar), `CHARGE`
(Cobrar → `POST /payments`), `ACCEPT` (Aceptar → `PATCH /orders/:id/status`).
Sugerencia: consultar notificaciones y dashboard cada 15 a 30 segundos.

El tablero consulta MySQL, incluso con los stubs habilitados. Cuenta órdenes
activas, entregas del día de Sonora, alertas de insumos activos y pendientes de
atención. `salesToday` es `null` para staff (RN-47); solo administradores reciben
ventas, ticket promedio y número de ventas, con las reglas de `/reports/sales`.

### Órdenes

| Método y ruta | Roles | Entrada | Respuesta | Estado |
| --- | --- | --- | --- | --- |
| `GET /orders` | S, A | `?status&origin&deliveryMode&date&q&idLocation&page&pageSize` | `Pagina<OrderListItem>` | Real |
| `GET /orders/:id` | S, A | — | `OrderDetail` | Real |
| `PATCH /orders/:id/status` | S, A | `{ status }` | `OrderDetail` | Real |
| `POST /orders/:id/reject` | S, A | `{ reason, message }` | `OrderDetail` | Real |
| `POST /orders/:id/arrived` | C | — | `{ id, arrivedAt }` | Real |

- Transiciones: `PENDING → IN_PROGRESS | CANCELLED`, `IN_PROGRESS → READY`,
  `READY → COMPLETED`. Otra transición: **409**. Entregar sin cobrar: **409**.
- Rechazar solo en `PENDING`. Pasa a `REJECTED`; si estaba pagado, el pago queda `REFUNDED`.
- `reason`: `NO_STOCK`, `PRODUCT_UNAVAILABLE`, `OUT_OF_HOURS`, `PAYMENT_PROBLEM`, `OTHER`.
- Staff pidiendo una orden de otra sucursal: **403**.
- `GET /orders` ahora devuelve una página `{ items, total, page, pageSize }`, ya no un arreglo.
- Cada cambio de estado escribe una fila en `order_status_history` (inmutable) y una entrada en `audit_log`. El detalle incluye `history` con quién y cuándo movió el pedido.
- El rechazo guarda motivo, mensaje, fecha y responsable; si había pagos aprobados quedan `REFUNDED`.
- Entregar un pedido sin pagos aprobados que cubran el total: **409**.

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
se ve en el menú del portal del cliente. Requiere las migraciones
`20261201100000_producto_descripcion_imagen` y
`20261203130000_recetas_por_tamano_historial_auditoria`.

| Método y ruta | Roles | Entrada | Respuesta | Estado |
| --- | --- | --- | --- | --- |
| `GET /menu/admin/products` | A | `?idDrinkType&status=active\|inactive&q` | `ProductAdminItem[]` | Real |
| `GET /menu/admin/ingredients` | A | — | `IngredientOption[]` | Real |
| `GET /menu/beverages/:id` | A | — | `ProductDetail` | Real |
| `POST /menu/beverages` | A | `{ name, idDrinkType, idFlavor, basePrice, description?, imageUrl?, allowsMilk?, isActive?, recipe?: [{ idIngredient, baseQuantity, idSize? }] }` | `ProductDetail` (201) | Real |
| `PATCH /menu/beverages/:id` | A | `{ name?, idDrinkType?, idFlavor?, basePrice?, description?, imageUrl? (null la quita), allowsMilk? }` | `ProductDetail` | Real |
| `PUT /menu/beverages/:id/recipe` | A | `{ items: [{ idIngredient, baseQuantity, idSize? }] }` | `ProductDetail` | Real |
| `PATCH /menu/beverages/:id/active` | A | `{ isActive }` | `ProductDetail` | Real |
| `PATCH /menu/beverages/:id/price` | A | `{ basePrice }` | `Beverage` | Real (ya existía) |
| `POST /uploads/images` | A | multipart, campo `imagen` (PNG/JPG/WEBP, ≤ 2 MB) | `{ url }` (201) | Real |

- Las categorías de Figma (Matchas, Frappés, Tés, Postres) son los `drinkTypes`.
- La receta se guarda por bebida. Cada línea puede llevar `idSize` (id de una
  opción `SIZE`): las líneas sin `idSize` son la receta base y las que lo llevan
  aplican a ese tamaño. Si un tamaño no tiene líneas propias, se usa la receta
  base como respaldo. La leche se descuenta aparte según la que elija el cliente
  (RN-26).
- Activar sin receta: **409** `BeverageWithoutRecipeError` (RN-03). Sabor de otro
  tipo: **409** `FlavorNotAllowedError` (RN-01). Insumo inexistente: **404**.
  `idSize` que no es una opción `SIZE`: **404**. Id que no existe: **404**
  `BeverageNotFoundError`.
- `availability`: `AVAILABLE`, `OUT_OF_STOCK` (sin receta o la existencia no
  alcanza para una unidad) o `INACTIVE_INGREDIENT`. `canMake` = cuántas alcanzan
  con la existencia actual, calculado con la receta base.
- `POST /uploads/images` guarda el archivo en `uploads/` y lo sirve en
  `/uploads/...`; devuelve una URL absoluta. El formulario también acepta pegar
  una URL de imagen.

### Personal (admin) · REAL

| Método y ruta | Roles | Entrada | Respuesta | Estado |
| --- | --- | --- | --- | --- |
| `GET /staff` | A | `?status&q&idLocation` | `StaffMember[]` | Real |
| `GET /staff/:id` | A | — | `StaffMember` | Real |
| `POST /staff` | A | `{ name, email, phone, temporaryPassword, isActive? }` | `StaffMember` (201) | Real |
| `PATCH /staff/:id` | A | `{ name?, email?, phone? }` | `StaffMember` | Real |
| `PATCH /staff/:id/active` | A | `{ isActive }` | `StaffMember` | Real |

- Rol y sucursal no se mandan: son `staff` y la sucursal del admin.
- Correo repetido: **409**. Desactivar tu propia cuenta: **409**.

### Historial y reportes (admin)

| Método y ruta | Roles | Entrada | Respuesta | Estado |
| --- | --- | --- | --- | --- |
| `GET /audit-log` | A | `?module&from&to&idUser&q&idLocation&page&pageSize` | `Pagina<AuditEntry>` | Real |
| `GET /audit-log/export` | A | mismos filtros | CSV | Real |
| `GET /reports/sales` | A | `?from&to&idLocation` | `SalesReport` | Real |
| `GET /reports/inventory` | A | `?from&to&idLocation` | `InventoryReport` | Real |
| `GET /reports/export` | A | `?type=sales\|inventory&from&to&idLocation` | CSV | Real |

- `module`: `ORDERS`, `INVENTORY`, `CATALOG`, `STAFF`. Fechas `YYYY-MM-DD`.
- Sin `from`/`to` los reportes usan los últimos 7 días. `from` > `to`: **400**.
- Ventas reales con o sin `PANEL_STUBS`: órdenes cubiertas por pagos aprobados,
  excluyendo canceladas/rechazadas. Se usa `orders.total` congelado, nunca el precio
  actual del catálogo. Periodos por `createdAt`, fechas inclusivas de Sonora (UTC−07), máximo
  366 días. Los días sin ventas aparecen con ceros.
- `salesChangePct` compara con el periodo anterior de la misma duración; es `null`
  si aquel periodo no tiene ventas. Pagos pendientes, rechazados y reembolsados no
  suman ventas. Varios pagos no multiplican una orden; sobrepagos se limitan al total.
- CSV de ventas: BOM UTF-8, columnas `fecha,ventas,ordenes`, sin sobre JSON y con los
  mismos filtros y reglas del reporte. No modifica registros históricos.
- Detalles y decisiones de cálculo: `backend-cafepos/REPORTES-ORDENES.md`.
- Inventario real con o sin `PANEL_STUBS`: historial de movimientos por sucursal,
  fechas inclusivas de Sonora y máximo 366 días. Incluye insumos desactivados; no modifica
  ni elimina movimientos (RN-30, RN-50).
- `consumption`: salidas `SALE` agrupadas por insumo. `waste`: salidas `WASTE` y
  ajustes `ADJUSTMENT` con motivo `WASTE`. `adjustments`: cantidad y entradas/salidas
  de todos los movimientos distintos de `SALE`, como en el contrato original.
- Historial y órdenes usan el mismo día de Sonora: inicio inclusivo y siguiente
  medianoche exclusiva, sin depender del TZ del servidor ni cambiar registros.
- CSV de inventario: BOM UTF-8, columnas
  `sucursal_id,desde,hasta,insumo_id,insumo,unidad,activo,existencia_actual,minimo_actual,consumo,merma,entradas,salidas,ajustes`.
  Mismos filtros y consumo del JSON, movimientos redondeados a tres decimales;
  existencias y mínimos **actuales**, no históricos. Incluye inactivos y stocks
  sin movimientos. `ajustes` cuenta movimientos no `SALE`; entradas/salidas son
  sus magnitudes positivas. Alertas, cobertura y sugerencias: `GET /inventory`.
- Detalles y ejemplos: `backend-cafepos/REPORTES-INVENTARIO.md`.

## Lo que el backend real tiene que agregar (y el stub solo simula)

Ya implementado en este avance:

- Tablas `order_status_history` y `audit_log`; campos de operación en `orders`
  (`idLocation`, `origin`, `arrivedAt`, `createdBy`, `rejection*`) y `idSize` en
  `recipe_items`.
- Escritura de historial de estados y bitácora desde órdenes, inventario,
  insumos y productos.
- Órdenes reales (listado, detalle, cambio de estado, rechazo y llegada), recetas
  por tamaño, imágenes en `uploads/` e historial (`GET /audit-log`).
- Gestión real de personal (`/staff`), invalidación inmediata de tokens al desactivar staff y rechazo de cuentas desactivadas en `POST /auth/login`.

Pendiente:

- Descontar inventario por receta al vender en caja y al pasar pedidos de app a preparación.
- Revertir puntos y monedero al rechazar.
- Hacer reales las rutas de dashboard, notificaciones, sesión
  y sucursales que siguen en stub.
