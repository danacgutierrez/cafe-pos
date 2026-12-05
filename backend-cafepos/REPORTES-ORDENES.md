# HU 7 de Administrador · Generar reportes de órdenes (backend)

Permite analizar las ventas reales del historial sin modificar órdenes, pagos,
precios congelados ni movimientos (RN-07, RN-24, RN-47, RN-49 y RN-50).
No incluye frontend ni el reporte de inventario de la HU 8.

## Arranque y consumo

Desde `backend-cafepos`, con las variables `DATABASE_URL` y `JWT_SECRET` existentes:

```sh
npm ci
npm run prisma:generate
npm run start:dev
```

Usa el esquema y las migraciones existentes de MySQL; esta HU no cambia la base
ni agrega migraciones. Aunque el documento propone PostgreSQL, no se migra el
proveedor de todo el proyecto para implementar una consulta.

Obtén un JWT mediante `POST /auth/login` con una cuenta admin y envíalo como
`Authorization: Bearer <token>`:

```http
GET http://localhost:3000/reports/sales?from=2026-12-01&to=2026-12-03&idLocation=1
Authorization: Bearer <token>

GET http://localhost:3000/reports/export?type=sales&from=2026-12-01&to=2026-12-03&idLocation=1
Authorization: Bearer <token>
```

`GET /reports/sales` usa el contrato `SalesReport` de
`src/panel/contrato/respuestas.ts`, dentro de `{ data, meta }`.
El CSV devuelve `text/csv; charset=utf-8`, BOM para Excel y nombre
`reporte-sales.csv`, con columnas `fecha,ventas,ordenes`, sin sobre JSON.
Swagger se encuentra en `/docs`.

## Filtros y permisos

- Solo admin: sin JWT, inválido o vencido → **401**; staff o cliente → **403**.
  También se comprueba el rol vigente y estado de la cuenta al generar el reporte.
- `from` y `to`: fechas válidas `YYYY-MM-DD`, inclusivas, por día de Sonora (UTC−07) y fecha de
  creación de la orden (no fecha programada ni fecha de pago).
- Sin fechas: hoy y seis días anteriores. Solo `to`: los siete días hasta esa
  fecha. Solo `from`: desde esa fecha hasta hoy. Máximo 366 días.
- Rango invertido, demasiado amplio o campos inválidos → **400** con motivo.
- `idLocation`: entero positivo; si se omite, sucursal asignada al admin.
  Puede seleccionar otra sucursal existente. Sucursal inexistente → **404**;
  sin sucursal asignada y sin selección explícita → **403**.
- Las respuestas vacías son **200** con métricas en cero y días sin ventas.

## Criterios de cálculo

- Una venta es una orden no cancelada/rechazada cuya suma de pagos `APPROVED`
  cubre su total. Un pedido solo registrado con efectivo/transferencia pendiente
  no se presenta como ingreso cobrado. Se incluyen órdenes cobradas aunque aún
  estén en preparación. El reporte representa el estado actual del historial.
- `sales` suma una vez el total congelado de cada venta; incluye envío y los
  descuentos ya reflejados en ese total. No consulta precios actuales.
- `orders` cuenta esas ventas; `averageTicket` divide ventas entre órdenes.
  Los cálculos monetarios se acumulan en centavos y se presentan con dos decimales.
- `byDay` contiene todos los días, incluso los que no tienen ventas.
- `salesChangePct` compara con el periodo inmediatamente anterior de igual
  duración. Sin ventas anteriores devuelve `null`, no una variación inventada.
- `topProducts`: las cinco bebidas con más unidades, incluso desactivadas,
  con desempate por identificador. Por compatibilidad con el contrato existente,
  el ranking solo incluye líneas `idBeverage`; las líneas antiguas `idProduct`
  sí participan en ingresos y órdenes, pero no en este ranking de bebidas.
  Los nombres son los actuales: el esquema no guarda un snapshot del nombre.
- `paymentMethods` considera solo pagos aprobados de las ventas, en orden de
  registro. Si existe sobrepago, lo limita al total de la orden. Intentos
  rechazados, pendientes o reembolsados no multiplican ventas.
- `rejectedOrders` y `rejectionsByReason` cuentan las órdenes rechazadas del
  periodo, independientemente del pago; motivo ausente/desconocido se agrupa en
  `OTHER`. Canceladas no cuentan como rechazadas.

## Arquitectura y compatibilidad

`ReportesService` depende del puerto `ReportesRepository`; solo el adaptador
`ReportesPrismaRepository` conoce Prisma. Selecciona únicamente los datos
necesarios, sin datos personales de clientes ni referencias de pago.
Ambos periodos se leen en una consulta para evitar consultas por día o producto.
No se cambia la estructura del monolito existente ni se crean aplicaciones.

Ventas y CSV de ventas siempre son reales, incluso con `PANEL_STUBS=true`.
La ruta de exportación compartida delega únicamente `type=inventory` al stub
posterior cuando esa bandera está habilitada. Sin ella, exportar inventario
devuelve **501** explicando que corresponde a la HU 8, no datos ficticios.

## Verificación

```sh
npm test -- --runInBand reportes
npm run build
```

Pruebas unitarias del cálculo con puerto en memoria, del adaptador de lectura y
pruebas HTTP con JWT, guardias, validación y sobre reales. No requieren ni alteran
la base de desarrollo. Cubren permisos, fechas, sucursales, vacío, pagos, precios
congelados, comparación de periodos, CSV y compatibilidad de inventario.
