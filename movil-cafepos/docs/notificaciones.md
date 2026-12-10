# Avance 5 — Notificaciones locales

## Aporte y alcance

Para clientes que esperan su pedido, un aviso local de Android indica que el
panel lo aceptó y pasó a `IN_PROGRESS`, lo marcó `READY` o confirmó su entrega
(`COMPLETED`), sin mantener la mirada en la pantalla. Se reutiliza
`GET /orders/mine` del mismo backend, el JWT y el filtro de propiedad del móvil.
No se utiliza `/notifications`, reservado al personal. No hay servicio ni base
de datos nuevos, push ni detección con la app cerrada.

`usePedidos` vive durante la sesión validada, incluso en Perfil. Consulta cada
15 segundos sin solapar lecturas ni el POST de llegada. La visibilidad del
documento y `@capacitor/app` suspenden las consultas en segundo plano; al volver
se actualiza. Las consultas pendientes se cancelan al salir de la sesión.
Actualizar sigue disponible en Inicio, Historial y detalle, sin depender del
permiso ni del plugin de notificaciones. Un fallo de red muestra error y
conserva la última lectura como datos potencialmente desactualizados.

## Permisos, fallas y deduplicación

- `@capacitor/local-notifications` 9 y permiso `POST_NOTIFICATIONS` declarado
  en AndroidManifest. Solicitud únicamente al pulsar “Activar / comprobar
  avisos”; no al iniciar sesión ni en cada consulta.
- No se requieren alarmas exactas: se emite inmediatamente al detectar READY.
- La aceptación y el comienzo de preparación son un único cambio del servicio:
  `IN_PROGRESS`. Se notifica “Pedido #… aceptado” y se indica que ya se está
  preparando. También avisa si la primera lectura encuentra un pedido propio
  en preparación, pero no inventa este aviso si el pedido ya está listo o entregado.
  Su reserva persistente (`cafepos:preparacion:URL:cliente:pedido`) es independiente
  de READY y COMPLETED; todos abren el detalle protegido al pulsarlos. Cada nuevo
  estado actualiza el aviso Android del mismo pedido, sin perder su deduplicación.
- El bloque de avisos aparece también en Perfil: permiso pendiente, denegado,
  capacidad ausente (incluido navegador), error o disponible. El rechazo indica
  habilitar desde Ajustes de Android. Un botón permite volver a comprobarlo.
- Cada llamada nativa está protegida; una falla no impide consultar pedidos.
- Se detecta cada pedido propio READY, incluso si ya estaba listo en la primera
  lectura. Reservar en localStorage antes del envío evita duplicados entre
  consultas, navegación, concurrencia y reinicios. La clave incluye URL,
  idClient e id del pedido; no almacena tokens ni detalles del pedido.
- Garantía **a lo sumo un intento**, no entrega exactamente una vez: ante un
  fallo ambiguo no se vuelve a intentar ese pedido automáticamente. Se muestra
  error y se ofrece consultar manualmente. Si el almacenamiento falla, no se
  emite un aviso que luego no pueda deduplicarse.
- Borrar datos o reinstalar elimina las marcas y puede volver a avisar de un
  READY todavía activo. Las marcas se conservan al cerrar sesión para evitar
  repetición al volver a entrar con la misma cuenta. Pendiente para producción:
  una política de retención acotada.

## Verificación reproducible

Desde `movil-cafepos`:

```powershell
npm test
npm run lint
npm run build
npx cap sync android
```

Las pruebas de Node cubren detección propia, primera lectura, estados distintos,
duplicados, persistencia entre instancias, concurrencia, aislamiento por
cuenta/servicio, almacenamiento bloqueado, fallo de envío, sesión abandonada,
capacidad ausente y permisos concedidos/denegados/fallidos mediante adaptadores.
Estas pruebas no acreditan entrega real de Android ni sustituyen evidencia física.

## Matriz de aceptación en teléfono real (pendiente)

Instalar APK según README con URL accesible desde el teléfono. No usar localhost
del PC. Crear un pedido desde portal y usar el mismo pedido en el panel.

| Caso | Acción y resultado esperado | Evidencia pendiente |
| --- | --- | --- |
| Conceder | Pulsar activar, aceptar Android; panel cambia preparación → READY; aparece aviso con el número correcto en ≤15 s más latencia | Captura del aviso y del estado |
| Duplicados | Esperar tres intervalos, actualizar, cambiar Inicio/Perfil, reiniciar y volver a entrar | Solo un aviso por pedido |
| Rechazar | Negar permiso; se muestra rechazo; cambiar a READY y pulsar Actualizar | Pantalla de rechazo y estado Listo sin caída |
| No disponible | Abrir versión web; aviso explícito y enlace a Inicio | Captura de capacidad ausente (no sustituye prueba física) |
| Revocar | Revocar desde Ajustes; pulsar comprobar | Rechazo visible; Actualizar funciona |
| Red caída | Interrumpir servicio/red y actualizar; restaurar y actualizar | Error, datos previos y recuperación |
| Segundo plano | Minimizar, cambiar panel y volver | Sin promesa de push; nueva consulta al regresar |
| Aislamiento | Salir, entrar con otro cliente | Sin pedidos ni avisos ajenos |
| Llegada | Desde detalle de pedido para recoger, avisar llegada | Panel refleja llegada |

No se han generado fotografías ni video reales con estas pruebas automatizadas.
Para el segmento 4:30–7:00 del video del equipo: mostrar aviso nativo, detalle,
llegada reflejada en panel; después rechazar permiso y mostrar el mismo
seguimiento mediante Actualizar, sin caída. Adjuntar capturas físicas al PDF
final junto con esta justificación y los resultados reales.
