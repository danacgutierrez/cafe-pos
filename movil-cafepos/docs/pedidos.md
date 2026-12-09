# Pedidos y seguimiento móvil · Avance 05

## Alcance y reutilización

Para clientes que esperan o van hacia la cafetería: consultar pedidos propios,
ver su detalle, actualizar su estado y comunicar su llegada sin capturar texto.
No se copia el portal de compras: no hay menú de compra, carrito, checkout ni
repetición. La cancelación opcional no se incluye.

Se adaptaron `PaginaPedidos.tsx` y `PaginaSeguimiento.tsx` de
`frontend-cafepos/src/caracteristicas/pedidos/paginas`. Se reutilizaron
`Cargando`, `Vacio`, `MensajeError`, los trazos de `Icono`, los formatos de
dinero/fecha/personalización y `nombreDetalle`. Son copias locales adaptadas,
no imports entre aplicaciones: el móvil compila independientemente y no requiere
agregar el router, Zustand ni el carrito del portal.

## Flujo y API (texto base para el PDF)

1. El cliente crea un pedido en el portal.
2. El panel lo recibe y cambia su estado con `PATCH /orders/:id/status`.
3. Móvil lee `GET /orders/mine`, con el JWT del mismo cliente. No envía
   `idClient`: el servicio existente determina la propiedad.
4. Inicio muestra `PENDING`, `IN_PROGRESS` y `READY`. Historial muestra
   `COMPLETED`, `CANCELLED` y `REJECTED`, del más reciente al más antiguo.
5. El detalle se obtiene de esa misma lista propia, nunca de la ruta
   `GET /orders/:id` reservada al personal. Se puede abrir con
   `#/inicio?pedido=123` o `#/historial?pedido=123`. Un número ajeno o inexistente
   muestra “Pedido no disponible” sin consultar el detalle del panel.
6. “Actualizar” vuelve a consultar el mismo servicio. Una falla conserva la última
   lectura con una advertencia visible; no presenta datos antiguos como nuevos.
7. Para pedidos activos `PICKUP`, “Ya llegué” envía
   `POST /orders/:id/arrived`, sin datos de cliente. Solo muestra éxito después
   de la respuesta. El panel refleja `arrivedAt`.
8. `GET /orders/mine` incluye `arrivedAt` (ISO o `null`), para conservar la
   confirmación al volver a entrar. El servicio rechaza pedidos ajenos, cerrados
   y entregas a domicilio; un reintento conserva la llegada ya registrada.

Las rutas usan el cliente Axios existente: token, sobre `{ data, meta }`,
timeout y tratamiento central de 401. `/menu` y `/products` solo resuelven nombres:
si fallan, se informa y se muestran referencias, sin bloquear los pedidos.
No se agrega base de datos ni servicio. `arrivedAt` ya existe en la BD.

## Estados y seguridad

- Carga inicial y actualización identificadas, con botones bloqueados mientras
  se procesa para evitar dobles envíos.
- Vacío diferente para activos e historial; error con reintento.
- El cliente filtra defensivamente `idClient`; la autorización real sigue en
  NestJS. El detalle solo se busca dentro de `/orders/mine`.
- El estado de pedidos no se guarda en localStorage. Se desmonta al cerrar
  sesión o cambiar de cuenta; las peticiones pendientes se cancelan.
- El móvil no modifica estados administrativos ni consulta `/notifications`.
- Ante un error de actualización se deshabilita llegada hasta recuperar la lectura.
- No hay sondeo ni notificaciones nativas en este módulo: corresponden al
  integrante 4. La actualización manual es la alternativa disponible.

## Pruebas automatizadas

Desde `movil-cafepos`:

```sh
npm test
npm run lint
npm run build
```

Desde `backend-cafepos`:

```sh
npm test -- --runInBand --runTestsByPath src/ordenes/servicio/order-panel.service.a5.spec.ts src/ordenes/dto/order-response.dto.spec.ts src/ordenes/orders.controller.spec.ts src/ordenes/orders.service.spec.ts
npm run build
```

Se cubren clasificación, filtrado por dueño, orden, llegada permitida,
contrato HTTP/JWT/sobre, errores y cancelación de peticiones. Backend prueba
propiedad, llegada en pedidos activos, rechazo de domicilio, reintento y DTO.
Estas pruebas no sustituyen la prueba de interfaz ni el teléfono real.

También se revisó la interfaz en navegador con respuestas simuladas del cliente
HTTP: activos, exclusión de un pedido ajeno, detalle, confirmación de llegada,
actualización posterior, historial, error con datos anteriores, reintento,
vacío y enlace a pedido no disponible. No hubo errores de consola. Esta
verificación no acredita conexión real con MySQL/panel ni instalación Android.

## Prueba integral y evidencias pendientes

Se ejecutó una prueba contra NestJS y la base real: resultados, corrección y
pedido de prueba conservado en [prueba-backend-real.md](prueba-backend-real.md).
La verificación en teléfono y el recorrido por las tres interfaces siguen pendientes.

Usar una URL accesible desde el teléfono, conforme al README, y dos cuentas
cliente A/B; mantener el mismo pedido en portal, panel y móvil:

| Caso | Resultado esperado |
| --- | --- |
| A sin pedidos | Vacío explicativo en Inicio e Historial |
| A crea un pedido en portal | Aparece al actualizar Inicio con importe, productos y modalidad |
| Abrir detalle | Cantidades, personalización, notas, horario, envío y total |
| Panel pasa a preparación y listo | Actualizar cambia etiqueta y pasos |
| A avisa llegada | Se bloquea durante envío y solo confirma al responder; panel refleja llegada |
| Volver a abrir la app | Confirmación persiste; no permite repetir el aviso |
| Panel entrega/cancela/rechaza | Al actualizar deja Inicio y aparece en Historial |
| Pedido a domicilio | No ofrece llegada; POST directo devuelve conflicto |
| Cliente B | No ve pedidos de A; enlace al número de A no abre detalle |
| B intenta POST de llegada de A | API devuelve 403 sin escribir llegada |
| Red lenta/sin red y recuperación | Carga, error legible, datos anteriores advertidos y reintento exitoso |
| Falla solo catálogo | Aviso de nombres y referencias; seguimiento funciona |
| Cerrar sesión durante consulta | No reaparecen datos de A en sesión B |
| Teléfono pequeño | Controles legibles, sin desbordamiento ni solaparse con barra de gestos |

Capturar evidencias reales sin contraseñas ni tokens. No afirmar instalación,
flujo real ni notificación nativa hasta ejecutarlos en el dispositivo.

## Guion para coordinar la grabación

- 0:00–2:00: contexto, cliente A y creación en portal.
- 2:00–4:30: mismo pedido en panel, acceso móvil, activos, detalle y actualización.
- 4:30–7:00 (con integrante 4): READY, aviso nativo, llegada reflejada en panel,
  alternativa manual con permiso denegado; mostrar historial al completar.
- 7:00–8:00: piezas reutilizadas, límites, aprendizajes y pendientes.

Para el cierre: se mantiene un único dominio y servicio; el portal crea, el
panel prepara y el móvil acompaña la recogida. Mejoraría un contrato de DTO
compartido entre clientes para evitar divergencias como el estado `REJECTED`.
Quedan fuera de este módulo permisos/notificaciones, configuración de URL,
APK, evidencias físicas y producción final de PDF/video, que requieren integración
con los responsables y pruebas en teléfono real.
