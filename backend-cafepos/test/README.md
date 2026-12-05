# Pruebas del administrador con MySQL real

`admin-db.e2e-spec.ts` contiene 26 casos para las ocho historias del PDF y las
regresiones de tablero, filtro de fechas y CSV ampliado:

| HU | Verificaciones |
| --- | --- |
| 1 | Alta, edición, desactivación, filtros, duplicados, unidades y protección del stock |
| 2 | Entradas/salidas decimales, saldo, responsable, sucursales, stock insuficiente e insumos inactivos |
| 3 | Productos, edición conservando ID, recetas, activación y productos afectados por insumos |
| 4 | Staff, contraseña cifrada, duplicados, edición, desactivación, login y revocación de tokens |
| 5 | Consulta de órdenes, historial de estados, filtros y bitácora |
| 6 | Movimientos persistidos, insumos desactivados y exportación sin modificar historial |
| 7 | Ventas, pagos parciales/múltiples, cancelaciones, rechazos, sucursales y CSV |
| 8 | Consumo decimal, merma, insumos desactivados, sucursales y CSV |

También verifica autenticación/autorización y rangos inválidos de reportes.
Es una suite de API HTTP, no de interfaz gráfica. Usa los módulos reales de Nest,
Prisma y MySQL, sin mocks ni stubs (`PANEL_STUBS=false`).

Las regresiones verifican `/dashboard/summary` con permisos admin/staff/cliente,
las cuatro fronteras de un día de Sonora en la bitácora y exportación de
existencias/ajustes de insumos inactivos sin consumo. Las fechas son días del
negocio en UTC−07, independientemente de la zona del servidor.

## Ejecutar

Desde `backend-cafepos`, con `DATABASE_URL` configurada en `.env` y MySQL iniciado:

```powershell
npx prisma migrate status
# Solo si existen migraciones pendientes, revisarlas y aplicarlas:
npx prisma migrate deploy
npm run test:admin:db
```

El comando genera Prisma Client y comprueba conexión/migraciones antes de Jest.
No aplica migraciones automáticamente ni necesita arrancar el servidor o ejecutar
el seed. La bandera de Node permite cargar el compilador WASM de Prisma 7 en Jest.

Cada ejecución crea dos sucursales, cuentas, cliente y catálogo propios con prefijo
`TEST-ADMIN-<id>`. Al terminar elimina únicamente sus fixtures, incluidos sus
movimientos y bitácoras de prueba; no modifica registros existentes. Una interrupción
forzada del proceso puede dejar fixtures identificables por ese prefijo.
No ejecutar sobre una base de producción o una instancia con operaciones en curso.

## Estado de la verificación

- `npm test -- --runInBand`: **205 pruebas existentes aprobadas**, 15 suites.
- `npm run build`: **correcto**.
- `prisma generate`: **correcto**.
- Base real: **23 pruebas aprobadas** contra MySQL `cafeteria`, con stubs
  desactivados. Las 11 migraciones están aplicadas.
- Se aplicaron las cinco migraciones pendientes mediante `prisma migrate deploy`,
  sin resetear la base. Antes de aplicarlas se corrigió el orden de dependencia:
  las FK de `orders` y `audit_log` hacia `locations` se agregan al finalizar
  `20261203213655_insumos_inventario_sucursales`, después de crear la tabla y la
  sucursal 1, no en la migración anterior de historial.
  Si otra instalación ya aplicó las versiones anteriores de esos dos archivos,
  revisar sus checksums antes de usar `migrate dev`; no resetear sus datos.

Si MySQL está detenido, iniciar `MySQL80` desde Servicios de Windows o una consola
PowerShell con permisos de administrador (`Start-Service MySQL80`) y repetir
los comandos anteriores. No se debe usar `migrate reset` ni `db push --force-reset`.
