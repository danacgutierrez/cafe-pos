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

## Cómo levantarlo

Todo el contrato ya es **real**: no hay stubs ni bandera `PANEL_STUBS`.
Aplica las migraciones (`npx prisma migrate deploy`), arranca el backend
(`npm run start:dev`) y el panel (`admin-cafepos`, Angular: `npm start`, puerto
5174). Entra con las cuentas del seed:

| Cuenta | Contraseña | Rol | Sucursal |
| --- | --- | --- | --- |
| `admin@itson.mx` | `cafeteria2026` | admin | Sucursal Centro (1) |
| `barista@itson.mx` | `cafeteria2026` | staff | Sucursal Centro (1) |

Para cambiar una ruta: misma ruta, mismo cuerpo y la forma de respuesta de
`respuestas.ts` (y su copia en el panel).

## Endpoints

Estado: **Real** en todas las rutas (MySQL).
Roles: S = staff, A = admin, C = client. Al staff siempre se le fija su sucursal; el
admin puede mandar `idLocation` para ver otra (si no, usa la suya).

### Sesión y sucursales

| Método y ruta | Roles | Entrada | Respuesta | Estado |
| --- | --- | --- | --- | --- |
| `GET /auth/yo` | todos | — | `SesionPanel` | Real |
| `POST /auth/password/forgot` | público | `{ correo }` | `Mensaje` (202) | Real |
| `POST /auth/password/reset` | público | `{ token, password }` | `Mensaje` | Real |
| `PATCH /auth/password` | S, A | `{ passwordActual, passwordNueva }` | `Mensaje` | Real |
| `GET /locations` | S, A | — | `Location[]` | Real |

- `GET /auth/yo` (todos los roles): el contenido del JWT más `nombre`, `idLocation`,
  `location` y `mustChangePassword`, leídos de la base. Para el portal del cliente
  es compatible: solo agrega campos.
- `PATCH /auth/password`: contraseña actual incorrecta o igual a la nueva: **400**
  (no 401, para no cerrar la sesión). Apaga `mustChangePassword`.
- `POST /auth/password/forgot` responde igual exista o no el correo. Guarda el
  hash de un token de un solo uso (tabla `password_reset_tokens`, vence en 1 h).
  **No hay servicio de correo:** el enlace se escribe en la consola del backend
  (`PANEL_URL` cambia la URL base, por omisión `http://localhost:5174`).
- `POST /auth/password/reset`: token inválido, usado o vencido: **400**. Cierra
  las sesiones abiertas (`tokenVersion`).

`POST /auth/login` no cambia de forma. En el backend real debe rechazar cuentas
desactivadas y guardar `lastLoginAt`; el front lee nombre y sucursal de `GET /auth/yo`.
Si `mustChangePassword` es `true`, el front manda a cambiar la contraseña.

### Dashboard y notificaciones

| Método y ruta | Roles | Entrada | Respuesta | Estado |
| --- | --- | --- | --- | --- |
| `GET /dashboard/summary` | S, A | `?idLocation` | `DashboardSummary` | Real |
| `GET /notifications` | S, A | `?idLocation` | `PanelNotification[]` | Real |
| `PATCH /notifications/:id/read` | S, A | — | `Mensaje` | Real |

`attention[].action` dice qué botón mostrar: `DELIVER` (Entregar), `CHARGE`
(Cobrar → `POST /payments`), `ACCEPT` (Aceptar → `PATCH /orders/:id/status`).
Sugerencia: consultar notificaciones y dashboard cada 15 a 30 segundos.

El tablero consulta MySQL. Cuenta órdenes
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
| `GET /menu?idLocation=1` | público | `?idLocation` | `MenuPanel` | Real |
| `POST /menu/quote` | público | igual que hoy | igual que hoy | Real |
| `GET /clients/search` | S, A | `?q` (teléfono, correo, id o nombre) | `ClientSummary[]` | Real |
| `POST /orders/preview` | S, A | `{ items, idClient?, useWallet? }` | `SalePreview` (200) | Real |
| `POST /orders/in-store` | S, A | lo de preview + `{ paymentMethod, cashReceived?, notes? }` | `SaleCreated` (201) | Real |
| `POST /payments` | todos | `{ idOrder, method, providerPaymentId? }` | `PaymentResult` | Real |

- `items[]`: `{ idBeverage, quantity (1–20), customization? }`;
  `customization` es el mismo objeto de la app del cliente
  (`sizeId, milkId, sweetenerId, sweetness 0–100, extraIds, note`).
- Producto agotado, desactivado o sin insumos en la sucursal: **409**.
- La venta queda `IN_STORE`, en `IN_PROGRESS` y pagada. Tarjeta simulada: se aprueba
  al registrar con referencia `DEMO-…` (decisión del equipo). Los estados
  "Procesando" y "Pago rechazado" del modal son solo del front.
- Efectivo con `cashReceived` menor al total: **409**. `change` trae el cambio.
- Todo en una transacción: orden `IN_STORE` en `IN_PROGRESS` con su historial,
  pago `APPROVED`, movimiento `SALE` por insumo de la receta (la del tamaño elegido
  o la base) y, si se usa, el monedero. Sin receta o sin existencia suficiente
  en la sucursal: **409**.
- Monedero = `clients.loyaltyBalance` (1 punto = $1, como lo muestra el panel).
  Se descuenta con un movimiento `REDEEM` ligado a la orden. Sin programa de
  lealtad activo no se aplica (llega un aviso en `warnings`).
- Sin cliente vinculado, la orden se guarda con un cliente genérico (teléfono
  `MOSTRADOR`); el panel lo muestra como "Sin cuenta" y no acumula puntos.
- `GET /clients/search`: por id o teléfono exactos, o parte del nombre, teléfono
  o correo. Máximo 10.

### Inventario

| Método y ruta | Roles | Entrada | Respuesta | Estado |
| --- | --- | --- | --- | --- |
| `GET /inventory` | S, A | `?idLocation&state&q` | `InventoryItem[]` | Real |
| `GET /inventory/movements` | S, A | `?idIngredient&idLocation` | `InventoryMovement[]` | Real |
| `POST /inventory/adjustments` | S, A | `{ idIngredient, direction, quantity, reason, note?, idLocation? }` | `InventoryMovement` (201) | Real |

- `direction`: `IN` o `OUT`. `quantity` positiva, en la unidad del insumo.
- `reason`: `PURCHASE`, `RETURN`, `WASTE`, `COUNT_CORRECTION`, `OTHER`.
- Salida mayor a la existencia: **409**. Insumo desactivado: **409**.
- `state`: `AVAILABLE`, `LOW` (existencia ≤ mínimo), `OUT` (0).

### Insumos (admin)

| Método y ruta | Roles | Entrada | Respuesta | Estado |
| --- | --- | --- | --- | --- |
| `GET /ingredients` | A | `?status=active\|inactive&q&idLocation` | `IngredientAdmin[]` | Real |
| `POST /ingredients` | A | `{ name, unit, minStock, idLocation? }` | `IngredientAdmin` (201) | Real |
| `PATCH /ingredients/:id` | A | `{ name?, unit?, minStock?, idLocation? }` | `IngredientAdmin` | Real |
| `GET /ingredients/:id/usage` | A | — | `IngredientUsage` | Real |
| `PATCH /ingredients/:id/active` | A | `{ isActive }` | `IngredientActiveResult` | Real |

- `unit`: `g`, `kg`, `ml`, `L`, `pz`. Nombre repetido: **409**.
- La existencia no se edita aquí; solo cambia con un ajuste. El mínimo es por sucursal.
- Al desactivar, `affectedProducts` lista los productos que quedan "Sin insumos".

### Productos y recetas (admin) · REAL

Funcionan contra la base: lo que se crea o desactiva aquí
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
- `POST /uploads/images` vive en `src/uploads` (el `.gitignore` ahora ignora solo
  `/uploads/`, la carpeta de archivos, y no `src/uploads`).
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
- Ventas reales: órdenes cubiertas por pagos aprobados,
  excluyendo canceladas/rechazadas. Se usa `orders.total` congelado, nunca el precio
  actual del catálogo. Periodos por `createdAt`, fechas inclusivas de Sonora (UTC−07), máximo
  366 días. Los días sin ventas aparecen con ceros.
- `salesChangePct` compara con el periodo anterior de la misma duración; es `null`
  si aquel periodo no tiene ventas. Pagos pendientes, rechazados y reembolsados no
  suman ventas. Varios pagos no multiplican una orden; sobrepagos se limitan al total.
- CSV de ventas: BOM UTF-8, columnas `fecha,ventas,ordenes`, sin sobre JSON y con los
  mismos filtros y reglas del reporte. No modifica registros históricos.
- Detalles y decisiones de cálculo: `backend-cafepos/REPORTES-ORDENES.md`.
- Inventario real: historial de movimientos por sucursal,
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

## Estado del backend

Implementado:

- Tablas `order_status_history`, `audit_log`, `password_reset_tokens` y
  `notification_reads`; campos de operación en `orders` (`idLocation`, `origin`,
  `arrivedAt`, `createdBy`, `rejection*`) e `idSize` en `recipe_items`.
- Historial de estados y bitácora desde órdenes, inventario, insumos y productos.
- Órdenes reales (listado, detalle, cambio de estado, rechazo y llegada), recetas
  por tamaño, imágenes en `uploads/`, historial y reportes.
- Personal real, invalidación de tokens al desactivar y login que rechaza cuentas
  desactivadas.
- Venta en caja real con descuento de inventario por receta y monedero.
- Al rechazar una orden se revierten los puntos o el monedero usados (RN-42).
- Las órdenes de la app guardan `origin` (`APP_DELIVERY` o `APP_PICKUP` según
  `deliveryMode`) y `idLocation` (opcional en `POST /orders`; sin valor, la 1).
- Sesión (`/auth/yo`), contraseñas, sucursales y notificaciones reales.

Pendiente:

- Descontar inventario al pasar pedidos de la app a preparación.
- Enviar por correo el enlace de recuperar acceso (hoy va a la consola).
- `APP_CURBSIDE`: el portal del cliente todavía no tiene "recoger en auto".
