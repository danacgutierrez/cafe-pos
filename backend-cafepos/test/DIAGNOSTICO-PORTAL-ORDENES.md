# Diagnóstico: portal, dashboard y entrega

Verificación local del 4 de diciembre de 2026 (día de Sonora).

## Evidencia

- En el servidor local, `GET /dashboard/summary` y `GET /orders` incluían
  la orden #41 como `PENDING`. También se vio en el dashboard del navegador.
- Una consulta directa de MySQL encontró la orden #39 como `COMPLETED`.
  No se cambiaron esas órdenes durante el diagnóstico.
- Se agregó una prueba HTTP con Prisma/MySQL reales en
  `admin-db.e2e-spec.ts`: crear como cliente, comprobar atención pendiente de
  cobro, pagar, aceptar, preparar, avisar llegada y entregar. Comprueba cada
  estado directamente en la base y consulta el seguimiento como cliente.
- Se comprueba que reintentar la entrega no duplica puntos ni historial.
- Otra prueba comprueba que entregar sin pago devuelve 409 y conserva `READY`.
- Las pruebas crean fixtures propios y los eliminan, incluidos puntos y
  bitácoras; no necesitan modificar las órdenes existentes.

## Hallazgos

1. **Sucursal fija del portal.** `CreateOrderDto` no recibe `idLocation` y
   `PrismaOrderRepository.save` no lo asigna. Se usa el valor predeterminado 1
   de Prisma. Un dashboard de otra sucursal no verá esos pedidos. La prueba
   verifica esta separación. No se ha cambiado la política de sucursales.
2. **Seguimiento sin actualización automática.**
   `frontend-cafepos/src/caracteristicas/pedidos/paginas/PaginaSeguimiento.tsx`
   consulta al montar/cambiar el ID, pero no tiene consulta periódica. Que
   esa pantalla conserve el estado anterior no implica que MySQL no guardó.
3. **Atención no es el listado completo.** El resumen muestra pedidos sin
   pago, nuevos pagados y listos cuyo cliente avisó su llegada. Un pedido
   pagado en preparación, o listo sin llegada, no aparece en esa sección;
   sí se cuenta en su estado y se consulta desde Órdenes.
4. **Entrega bloqueada sin cobro.** `OrderPanelService.changeStatus`
   rechaza `COMPLETED` si los pagos aprobados no cubren el total.

El fallo general de persistencia reportado no se reprodujo en el ciclo
HTTP/MySQL probado. Para ubicar un caso distinto hace falta el ID de la
orden afectada, la sucursal y la respuesta de la petición de cambio de estado.

## Ejecutar

```powershell
npm test -- --runInBand
npm run test:admin:db
```

La suite de integración requiere MySQL local de desarrollo y `.env`
configurado. No ejecutar sobre producción.
