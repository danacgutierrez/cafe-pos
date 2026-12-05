# Corrección de los tres hallazgos del panel

Se mantuvo MySQL `cafeteria` con `PANEL_STUBS=false`. No se aplicaron migraciones,
seed ni cambios a datos históricos.

## 1. Dashboard

Se agregó el módulo real `backend-cafepos/src/dashboard/` y se registró en
`AppModule`. El endpoint `GET /dashboard/summary` ya no depende del stub.

- Contadores de órdenes activas por estado y entregas del día.
- Pendientes de cobro, nuevas órdenes y clientes que llegaron por su orden lista.
- Alertas de stock ≤ mínimo, solo para insumos activos de la sucursal.
- Ventas del día usando las mismas reglas de reportes: total congelado, pagos
  aprobados suficientes, sin canceladas ni rechazadas, sin duplicar intentos.
- Personal autorizado: staff ve operación de su sucursal; admin puede consultar
  otra. `salesToday: null` para staff y métricas ocultas en el frontend (RN-47).
- Sin datos: ceros y listas vacías, no ejemplos.

Captura: [dashboard-corregido-2026-12-04.jpeg](dashboard-corregido-2026-12-04.jpeg).

## 2. Fecha del historial

Se eliminó la combinación `new Date('YYYY-MM-DD')` (UTC) + `setHours` (local),
que en Sonora podía consultar el día anterior.

La utilidad `backend-cafepos/src/comun/fechas-negocio.ts` establece el día de
Ciudad Obregón, UTC−07, sin depender del reloj local del proceso:

`04/12/2026 = [2026-12-04T07:00:00Z, 2026-12-05T07:00:00Z)`

Historial, exportación de bitácora, listado de órdenes, reportes y tablero usan
esa misma convención. El frontend también muestra fechas y horas de Sonora,
aunque el navegador esté en otra zona.

Verificación visual: el rango predeterminado 28/11–04/12 ahora muestra los dos
movimientos del 04/12, sin tener que elegir 05/12.

Captura: [historial-corregido-2026-12-04.jpeg](historial-corregido-2026-12-04.jpeg).

Nota sobre la evidencia anterior: el script SQL original convertía `DATETIME`
como hora local. Se configuró `dateStrings: true` para evitar una conversión
adicional al inspeccionarlos. No hubo corrección masiva de timestamps de la BD.

## 3. CSV de inventario

Se amplió la exportación con una fila por insumo, sucursal, fechas, estado activo,
existencias/mínimos actuales, consumo, merma, entradas, salidas y número de ajustes.
Incluye inactivos y existencias sin movimientos.

Las existencias se identifican como **actuales**, no como un saldo histórico al
cierre del periodo. Entradas/salidas y conteo de ajustes corresponden a movimientos
no `SALE`, igual que el resumen JSON. La merma puede formar parte de las salidas.
Se conserva BOM, escape CSV y protección de texto frente a fórmulas.

Descarga desde el botón del frontend:
[inventario-corregido-2026-12-04.csv](inventario-corregido-2026-12-04.csv).

El registro QA previamente desactivado aparece con stock **80.25 g**, entrada
**100.5 g**, salida **20.25 g**, consumo **0** y **2** ajustes. La descarga
anterior tenía solo cabecera; la nueva contiene 4 insumos y 392 bytes.

## Pruebas ejecutadas

- `npm test -- --runInBand`: **221 aprobadas**, 18 suites.
- Misma suite con `TZ=UTC`: **221 aprobadas**, comprobando independencia de zona.
- `npm run test:admin:db`: **26 aprobadas** con Nest, HTTP, Prisma y MySQL reales.
  Incluye permisos del dashboard, medianoche y última milésima del historial,
  exclusión de días vecinos, CSV con ajustes sin consumo y aislamiento de sucursal.
  Se eliminan únicamente los fixtures exclusivos de esa ejecución.
- `npm run build` en backend y panel: correctos.
- Navegador: dashboard con datos reales, historial con rango correcto y descarga
  del CSV ampliado.

Se dejaron los servidores disponibles en http://localhost:5174 (panel) y
http://localhost:3000 (API). Estas correcciones no constituyen una revisión
completa de todos los entregables del Avance 04 (PDF, video, publicación, etc.).
