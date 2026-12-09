# Verificación con backend real

Fecha: 9 de diciembre de 2026.

## Entorno

- Interfaz móvil: `http://127.0.0.1:5175`.
- NestJS real: `http://localhost:3000`, conectado a la base configurada.
- Sin adaptadores simulados ni respuestas HTTP sustituidas.
- Cuenta cliente de demostración documentada en el README del backend.
- Pedido nuevo **#80**, creado con autorización del usuario: un Café americano,
  total **$3.00**, recogida inmediata.
- Nota del pedido: `PRUEBA INTEGRACION MOVIL - autorizada - 2026-12-09. No preparar ni cobrar.`

## Resultados

| Comprobación | Resultado |
| --- | --- |
| Login desde el formulario móvil | Correcto contra `/auth/login` y `/auth/yo` reales |
| Pedidos previos | 12 antes de crear la prueba; todos pertenecían al cliente autenticado |
| Activos, detalle, personalización e historial | Visibles con los datos reales |
| Petición a `/orders/mine` sin token | 401 |
| Campo `arrivedAt` en `/orders/mine` | Presente en todos los pedidos |
| Creación del pedido de prueba | #80, `PENDING`, `arrivedAt: null` |
| Actualizar desde el móvil | #80 apareció como Recibido |
| Cambio mediante API del panel, con cuenta admin | `IN_PROGRESS`, HTTP 200 |
| Actualizar y abrir detalle móvil | En preparación |
| Cambio mediante API del panel | `READY`, HTTP 200 |
| Actualizar móvil | Listo, pasos y aviso visibles |
| Pulsar “Ya llegué” en la interfaz | Estado de envío y confirmación exitosa |
| Persistencia cliente y API del panel | Mismo `arrivedAt`: `2026-12-09T18:25:10.875Z` |
| Reintento de llegada | Conserva exactamente la hora inicial |
| Otra cuenta intenta avisar llegada de #80 | 403; la llegada no cambió |
| Entrega del pedido sin pago | 409: “El pedido no está pagado; no se puede entregar.” |
| Recargar enlace al detalle de #80 | Mantiene ruta, detalle y confirmación; no reaparece “Ya llegué” |
| Consola tras recargar | Sin errores |

La segunda cuenta de demostración tiene rol cliente pero no tiene `idClient`
asociado. La prueba negativa comprueba su rechazo, no sustituye una prueba
adicional con dos clientes vinculados distintos.

## Corrección encontrada

En `src/App.tsx`, la transición temporal `verificando` borraba el hash del
detalle. Se limita la limpieza de la ruta al estado `anonimo`; durante la
verificación no se muestran datos protegidos, pero se conserva el destino.
Se verificó recargando `#/inicio?pedido=80` contra el backend real.

## Arranque y CORS

Al comenzar existía un proceso `start:dev`, pero no había un servicio escuchando
en 3000. Se compiló el backend y se arrancó el artefacto generado:

```powershell
cd backend-cafepos
npm run build
$env:CORS_ORIGINS = "http://localhost:5173,http://localhost:5174,http://localhost:5175,http://127.0.0.1:5175,https://localhost,http://localhost"
node dist/src/main.js
```

La ruta observada de salida es `dist/src/main.js`, no `dist/main.js`.
Los orígenes adicionales se configuraron solo en el proceso de prueba, sin
editar `.env` ni ampliar la política del código.

## Datos conservados y límites

- #80 queda **READY / Listo**, con llegada registrada y sin pago.
- No se modificaron pedidos anteriores ni se ejecutó el seed.
- No se registraron pagos, no se completó el pedido ni se borraron registros.
- Los cambios administrativos y la lectura de llegada se verificaron mediante
  los endpoints reales del panel; no mediante su interfaz visual.
- Historial se comprobó con pedidos anteriores reales. No se llevó #80 al
  historial, porque entregarlo requiere registrar un pago.
- Sigue pendiente verificar el APK en teléfono real y las notificaciones nativas.
