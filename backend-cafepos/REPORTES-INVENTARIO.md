# HU A8 · Generar reportes de inventario (backend)

Implementación real del contrato existente, sin cambios en las rutas, DTO de
respuesta ni frontend. Usa el módulo `reportes`: servicio de cálculo, puerto de
lectura `ReportesRepository` y adaptador Prisma. No requiere migraciones nuevas.

## Endpoints y acceso

- `GET /reports/inventory?from=2026-12-01&to=2026-12-03&idLocation=1`
- `GET /reports/export?type=inventory&from=2026-12-01&to=2026-12-03&idLocation=1`

Ambos requieren `Authorization: Bearer <token>` de administrador. Sin sesión,
token vencido/revocado o cuenta desactivada: **401**. Staff/cliente o cuenta cuyo
rol vigente dejó de ser admin: **403**. Se comprueba el estado actual de la cuenta,
no solo el rol del JWT. Funcionan con `PANEL_STUBS=true` y `false`; se retiró el stub
de reportes de inventario.

`idLocation` es opcional: usa la sucursal asignada a la cuenta; el administrador
puede elegir otra. Sin sucursal asignada ni filtro: **403**. Sucursal inexistente:
**404**. Identificador no entero positivo o fuera del rango seguro: **400**.

Fechas `YYYY-MM-DD` válidas, inclusivas en Sonora (UTC−07, sin horario de verano):
desde las 00:00 del primer día hasta antes de las 00:00 del siguiente al último.
Los límites se convierten a instantes UTC para consultar MySQL. Sin `to`: hoy en Sonora. Sin
`from`: seis días antes de `to`, dando siete días inclusivos. Fechas inválidas,
`from > to`, rango mayor de 366 días, tipo de exportación inválido o filtros
desconocidos: **400**. Los errores usan el manejo global de la API.

## Respuesta JSON

Se conserva el sobre `{ data, meta }` del servicio:

```json
{
  "from": "2026-12-01",
  "to": "2026-12-03",
  "idLocation": 1,
  "consumption": [{ "idIngredient": 1, "name": "Matcha", "unit": "kg", "consumed": 0.325 }],
  "waste": [{ "idIngredient": 1, "name": "Matcha", "unit": "kg", "quantity": 0.15 }],
  "adjustments": { "count": 6, "totalIn": 5.15, "totalOut": 0.35 }
}
```

### Reglas de cálculo

- Fuente: `inventory_movements` de la sucursal y periodo solicitados; no se
  recalculan recetas ni se deduce consumo a partir de ventas monetarias.
- `consumption`: suma positiva de salidas (`quantity < 0`) de tipo `SALE`, por
  identificador de insumo. Es consumo bruto: las devoluciones no lo reducen.
- `waste`: suma positiva de salidas de tipo `WASTE` y de tipo `ADJUSTMENT` cuyo
  motivo es `WASTE`. Esto contempla los ajustes que registra el panel real.
  Una misma merma se cuenta una vez, aunque coincidan tipo y motivo.
- `adjustments`: conserva la semántica del stub/contrato: todos los movimientos
  distintos de `SALE`, incluidas entradas, devoluciones, mermas y correcciones.
  `count` cuenta filas, `totalIn` suma cantidades positivas y `totalOut` expresa
  las negativas como magnitud positiva. Una merma también forma parte de estas
  salidas; las secciones son vistas del mismo historial, no sumandos disjuntos.
- Cantidades redondeadas al final a tres decimales, como los ajustes del panel.
  Consumo y merma ordenados por cantidad descendente, desempate por id de insumo.
- Incluye insumos inactivos para conservar su historial. Nombre y unidad son los
  actuales del insumo, ya que los movimientos existentes no guardan su snapshot.
- No mezcla sucursales ni asigna a una sucursal movimientos legados sin
  `idLocation`: no existe información suficiente para atribuirlos con certeza.
- Sin movimientos: arreglos vacíos y contadores en cero, no datos simulados.
- Es una operación de solo lectura: no cambia stock, pedidos ni movimientos
  históricos (RN-30 y RN-50).

El contrato de `InventoryReport` no contiene existencias actuales ni cobertura.
Se mantienen en `GET /inventory`: stock por sucursal, mínimo y alerta cuando
stock ≤ mínimo (RN-32), días de cobertura (RN-33) y sugerencia de reabastecimiento
(RN-34). El reporte no genera compras. Los totales globales de ajustes pueden
contener unidades diferentes; no representan una masa o volumen comparable.
Para analizar uso por unidad, usar las filas por insumo, sin comparar kg con g o L
con ml sin una conversión explícita.

## Exportación CSV

Desde la corrección del 04/12/2026 incluye una fila por insumo, con las columnas:

`sucursal_id,desde,hasta,insumo_id,insumo,unidad,activo,existencia_actual,minimo_actual,consumo,merma,entradas,salidas,ajustes`

- Mismos filtros y permisos del JSON; consumo, merma y movimientos corresponden
  al periodo. `ajustes` cuenta movimientos distintos de `SALE`; `entradas` y
  `salidas` suman sus cantidades como magnitudes positivas. La merma puede
  formar parte de las salidas: no se deben sumar estas columnas como categorías
  mutuamente excluyentes.
- Existencia y mínimo son **actuales**, leídos de `ingredient_stocks` de la
  sucursal, no saldos históricos reconstruidos al cierre del periodo.
- Incluye insumos inactivos y existencias sin movimientos. Para movimientos
  sin fila de stock, existencia/mínimo/activo quedan vacíos, no se inventa cero.
- UTF-8 con BOM, CRLF y escape de comillas, comas y saltos de línea; protege
  texto que podría ejecutarse como fórmula. Cantidades numéricas no se vuelven texto.
- Sin existencias ni movimientos devuelve solo encabezados.

Respuesta directa, sin sobre JSON:

- `Content-Type: text/csv; charset=utf-8`
- `Content-Disposition: attachment; filename="reporte-inventory.csv"`

## Ejecución y pruebas

Desde `backend-cafepos`, con las dependencias instaladas y la base existente
configurada en `.env`:

```powershell
npm run start:dev
```

Autenticarse con `POST /auth/login` y usar las peticiones de
`peticiones-panel.http`. Swagger en `http://localhost:3000/docs`.

```powershell
npm test -- --runInBand reportes
npm test -- --runInBand
npm run build
```

Las pruebas usan repositorios simulados: verifican cálculo, fracciones,
insumos inactivos, merma del panel, límites de consulta de Sonora, permisos HTTP,
tokens inválidos/revocados, validación y coincidencia JSON/CSV sin requerir base.
No sustituyen una comprobación contra una instancia real de la base de datos.

### Resultado de verificación · 2026-12-04

- Reportes (HU A7 y A8): **93 pruebas aprobadas**, 4 suites, sin fallos.
- Backend completo: **205 pruebas aprobadas**, 15 suites, sin fallos.
- `npm run build`: compilación correcta.
- Servicio `reportes.service.ts`: **100 % de líneas y ramas** cubiertas por las
  pruebas de ambas historias. Controlador y adaptador de reportes: 100 % de líneas.

Se reforzaron los casos de merma sin doble conteo, compras y correcciones sin
consumo falso, agrupación de insumos por id, redondeo al final, reportes actualizados
en consultas posteriores, propagación de fallos de lectura y protección CSV sin
alterar los nombres del JSON. También se verificaron por HTTP los casos vacíos,
merma del panel, coherencia JSON/CSV, sucursal inexistente o no asignada y filtros
repetidos/arreglos, además de los controles de sesión y rol existentes.

Para repetir la medición:

```powershell
npm test -- --runInBand reportes --coverage --collectCoverageFrom=reportes/**/*.ts --coverageDirectory=coverage/hu8
```

El HTML de cobertura queda en `coverage/hu8/lcov-report/index.html`. Estas
ejecuciones usaron dependencias de persistencia simuladas, no una base real;
no se insertaron, modificaron ni borraron datos del negocio.
