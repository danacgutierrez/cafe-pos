# Insumos e inventario - Avance 4

## Funcionalidades implementadas

- Administracion de insumos.
- Activacion y desactivacion logica.
- Inventario independiente por sucursal.
- Entradas y salidas de existencias.
- Historial de movimientos.
- Validacion de existencias insuficientes.
- Disponibilidad de productos segun sus insumos.
- Restricciones de acceso por rol y sucursal.

## Endpoints reales

| Metodo | Endpoint | Rol |
|---|---|---|
| GET | /ingredients | admin |
| POST | /ingredients | admin |
| PATCH | /ingredients/:id | admin |
| GET | /ingredients/:id/usage | admin |
| PATCH | /ingredients/:id/active | admin |
| GET | /inventory | admin, staff |
| GET | /inventory/movements | admin, staff |
| POST | /inventory/adjustments | admin, staff |

## Sucursales

- ID 1: Sucursal Centro.
- ID 2: Sucursal Norte.
- El administrador puede consultar ambas sucursales.
- El personal solamente puede operar en su sucursal.
- Centro es la sucursal predeterminada del catalogo.

## Instalacion

Desde backend-cafepos, configurar primero el archivo .env.

npm ci
npx prisma migrate deploy
npx prisma generate
npm run build
npm test -- --runInBand
npm run start:dev

Para cargar datos iniciales en una base de desarrollo vacia:

npx prisma db seed

Advertencia: el seed elimina datos existentes.

## Verificaciones realizadas

- 50 pruebas automatizadas aprobadas.
- 7 verificaciones HTTP finales aprobadas.
- 9 migraciones aplicadas desde una base vacia.
- Seed ejecutado correctamente.
- Rechazo de existencias insuficientes.
- Rechazo de nombres duplicados.
- Reversion de movimientos cuando falla una transaccion.
- Disponibilidad del catalogo por sucursal.
- Validacion de autenticacion y permisos.

## Integracion pendiente

- Conectar el consumo automatico de insumos con los pedidos reales.
- Verificar conversiones de unidades durante el consumo de recetas.
- Integrar y comprobar los flujos completos del panel administrativo.
- Los endpoints antiguos de movimientos operan solamente en Centro.
- Revisar la concurrencia en la validacion de nombres duplicados.
- Los stubs ajenos a insumos e inventario se conservan.
