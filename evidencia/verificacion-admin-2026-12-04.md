# Verificación del administrador desde el frontend

Fecha: 4 de diciembre de 2026.

> Registro de la verificación inicial, antes de las correcciones.
> Los tres hallazgos se resolvieron después; ver
> [correcciones y evidencias](correcciones-admin-2026-12-04.md).

## Entorno

- Panel Angular: http://localhost:5174
- Backend Nest: http://localhost:3000
- MySQL real: `cafeteria`, localhost:3306.
- Backend iniciado con `PANEL_STUBS=false`; no se ejecutó seed ni reset.
- `prisma migrate status`: 11 migraciones, esquema actualizado.
- Se instalaron las dependencias del panel con `npm ci`.
- Sesión iniciada desde el formulario con la cuenta administradora del seed.

Las operaciones de negocio se ejecutaron mediante formularios y controles del
panel en el navegador, no mediante peticiones directas para simular la interfaz.
Se usó una consulta SQL adicional de solo lectura para corroborar persistencia.
Algunos controles se accionaron con `element.click()` por fallos de coordenadas
del navegador automatizado.

## Resultado por historia

| HU | Resultado de los escenarios probados |
| --- | --- |
| 1. Configurar insumo | Alta con nombre/unidad g, edición conservando ID 13 y desactivación mediante confirmación. |
| 2. Ajustar stock | Entrada de 100.5 g y salida de 20.25 g desde inventario; saldo 80.25 g corroborado en MySQL, con responsable y movimientos persistidos. |
| 3. Configurar producto | Alta de bebida ID 5, categoría/sabor/precio/descripción y receta de 2.5 g; edición del mismo producto a receta de 3.75 g y desactivación. La receta editada y estado inactivo se corroboraron por SQL. |
| 4. Gestionar staff | Alta de cuenta ID 34, edición de nombre y desactivación desde confirmación. Nombre y estado inactivo corroborados por SQL. No se probó aquí el inicio de sesión de esa cuenta ni la revocación de tokens. |
| 5. Historial de órdenes | Consulta de órdenes canceladas del 18/11/2026 y apertura del detalle #24 con productos, total, pago y avance de estado. No se crearon ventas nuevas ni se alteraron órdenes existentes. |
| 6. Historial de inventario | La bitácora muestra entrada/salida, responsable, referencia y saldo, pero el rango predeterminado omite los movimientos recientes: requiere revisión de fechas. |
| 7. Reportes de órdenes | Rango 01/11–04/12: ventas $66.50, 5 órdenes, ticket promedio $13.30, gráfica y desglose por pago. Descarga CSV real completada (671 bytes). No es una conciliación contable exhaustiva. |
| 8. Reportes de inventario | La pantalla muestra 2 ajustes de prueba, +100.5 y -20.25. Descarga CSV completada, pero contiene solo cabecera de consumo (24 bytes); no incluye existencias ni ajustes. Cumplimiento parcial del alcance de la HU. |

## Hallazgos

### Dashboard sin endpoint real

Tras iniciar sesión, el panel muestra:

`No pudimos cargar el resumen del día / Cannot GET /dashboard/summary`.

No se habilitaron stubs para ocultar el problema. El encabezado además muestra
“Sucursal” y no ofrece selector visible durante la sesión probada; no se validó
operación multisucursal desde el panel.

### Historial: límite de fecha final

Con rango 28/11–04/12, la pestaña Movimientos no mostraba los cambios recién
realizados el 04/12 por la tarde. Al ampliar el límite hasta 05/12 aparecieron
las altas, ediciones y movimientos con fecha visible 04/12.

La consulta SQL devuelve los movimientos de prueba con `createdAt`
`2026-12-05T06:37:29.445Z` y `2026-12-05T06:38:11.041Z`.
Revisar conversión entre fechas locales, UTC y almacenamiento MySQL, y los
límites en `backend-cafepos/src/auditoria/auditoria.service.ts`
(`inicioDelDia` / `finDelDia`). No se modificaron fechas de registros ni el reloj.
La ampliación fue únicamente diagnóstica; el campo indica fecha futura inválida.

### Exportación de inventario limitada

El CSV descargado para 28/11–04/12 solo contiene las columnas
`insumo,unidad,consumo`, aunque la pantalla sí presenta ajustes en ese periodo.
`backend-cafepos/src/reportes/reportes.service.ts` exporta únicamente
`reporte.consumption`. Si HU 8 exige analizar existencias y movimientos, faltan
esos datos en la exportación; la descarga exitosa no prueba cumplimiento completo.

## Registros y evidencias

Prefijo de prueba: `QA-UI-20261204`.

- Insumo 13: `QA-UI-20261204 Cacao editado`, desactivado al terminar.
- Bebida 5: `QA-UI-20261204 Bebida editada`, desactivada.
- Staff 34: `qa.ui.20261204@example.com`, desactivado.
- Movimientos 22 y 23: +100.5 / -20.25, sucursal 1, saldo 80.25 g.
- No se borraron movimientos, bitácoras ni registros operativos existentes.
- Se conservaron los registros de prueba desactivados para trazabilidad.

Archivos:

- `evidencia/reporte-ventas-2026-11-01-a-2026-12-04.csv`
- `evidencia/reporte-inventario-2026-11-28-a-2026-12-04.csv`
- `backend-cafepos/test/verificar-qa-ui.cjs`: consulta de solo lectura reproducible
  desde backend con `node test/verificar-qa-ui.cjs`.

Esta verificación cubre los escenarios descritos, no todos los casos negativos,
roles, concurrencia o combinaciones posibles. No se corrigió código funcional.
