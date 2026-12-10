# Café POS — Aplicación móvil

Aplicación móvil del sistema Café POS con la interfaz del portal del cliente:
inicio, menú, personalización, carrito, checkout, seguimiento, recompensas y perfil.

Utiliza el mismo backend y base de datos que el portal del cliente
y el panel administrativo.

## Interfaz reutilizada del frontend

`src/portal/` contiene una copia de la interfaz de `frontend-cafepos`, incluidos
sus componentes, estilos y pantallas. La app móvil se compila de forma independiente;
no necesita importar archivos fuera de `movil-cafepos`.

- Usa `HashRouter` para abrir y recargar rutas dentro de Capacitor.
- Los adaptadores de API y tipos reutilizan `src/compartido/api/`.
- El contexto del portal usa la validación móvil mediante `/auth/yo`, sin confiar
  en la identidad almacenada ni aceptar cuentas de personal.
- La única pantalla pública es `/entrar`: inicio, menú, carrito, pedidos,
  recompensas, perfil y cualquier otra ruta requieren una sesión validada.
  La app móvil no ofrece acceso de invitado ni registro.
- El login se muestra sin comprobar primero la disponibilidad del backend.
  Si el servicio falla al iniciar sesión, conserva el formulario y muestra
  un aviso de conexión para volver a intentar. Una sesión guardada no validada
  tampoco permite entrar: se muestra el login y se puede reintentar su validación.
- Las peticiones tienen un límite independiente de 8 segundos, también en Android:
  el puente `CapacitorHttp` no transmite el `timeout` de XMLHttpRequest.
  Al agotarse el plazo se muestra el aviso de conexión y se permite reintentar;
  una respuesta tardía no cambia el resultado a éxito.
- Conserva CapacitorHttp y los avisos READY; también notifica aceptación y
  preparación (IN_PROGRESS) y entrega confirmada (COMPLETED).
- Seguimiento e Historial tienen acceso directo en la barra inferior. Comparten
  una única consulta de pedidos propios cada 15 segundos, con actualización manual.
- El detalle reutiliza el seguimiento móvil anterior: productos, personalización,
  modalidad, horario, notas, total y «Ya llegué» para pedidos de recogida activos.
- La configuración de avisos está en Seguimiento, Historial y Perfil. Al tocar
  una notificación de esta cuenta y servicio se abre el detalle protegido del pedido.
- Los avisos de entrega no notifican pedidos que ya estaban entregados en la primera
  consulta y se deduplican independientemente de los avisos de pedido listo.
- `src/portal/movil.css` adapta áreas seguras y navegación inferior.
- Los módulos móviles anteriores se conservan como soporte de sesión, seguimiento
  y notificaciones; `src/App.tsx` monta ahora la interfaz reutilizada.

Para ver el cambio en Android, ejecutar `npm run build` y `npx cap sync android`,
y volver a generar e instalar el APK. No se modificó `frontend-cafepos`.

Verificación de esta integración: compilación y ESLint correctos, 34 pruebas
automatizadas aprobadas y recursos web sincronizados con Android. Inicio y acceso
se comprobaron en navegador con API simulada. El backend local no admite actualmente
el origen `http://localhost:5175` por CORS; para probar con el servicio real desde
ese puerto, incluir ese origen en `CORS_ORIGINS` al iniciar el backend.
Queda pendiente generar e instalar el APK y probarlo en un teléfono.

### Comprobación del acceso sin servicio

1. Sin token guardado y con el backend apagado, abrir la app: debe aparecer
   el login, sin barra de navegación ni comprobación previa del servicio.
2. Intentar iniciar sesión: debe aparecer un error de conexión, conservarse
   los campos y habilitarse nuevamente el botón. No debe confundirse con
   credenciales incorrectas ni desaparecer el formulario.
3. Abrir directamente inicio, menú, personalización, carrito, checkout,
   registro, pedidos, seguimiento, historial, recompensas, perfil y una ruta
   desconocida: todas deben redirigir a `/entrar` sin mostrar contenido privado.
4. Reabrir con un token guardado y el servicio apagado: el login debe permanecer
   visible mientras se valida la sesión y al fallar, con opción de reintentar.
5. Encender el backend e iniciar sesión: debe abrirse la ruta protegida
   solicitada (o inicio). Cerrar sesión y volver atrás no debe permitir acceder.

## Pedidos y seguimiento

Incluye pedidos activos, detalle, historial, actualización manual y aviso de
llegada para pedidos propios. Flujo, API, reutilización del frontend y matriz de
pruebas: [docs/pedidos.md](docs/pedidos.md).

## Avisos READY

Notificaciones locales Android con permiso solicitado por acción del usuario,
deduplicación persistente por servicio/cuenta/pedido y consultas cada 15 segundos
con la app activa, incluso en Perfil. Si se niega el permiso, falta la capacidad
o falla, se muestra un aviso y se conserva Actualizar como alternativa.
No se promete push con la app cerrada.
Justificación, límites y pruebas físicas pendientes:
[docs/notificaciones.md](docs/notificaciones.md).

## Tecnologías

- React 19
- TypeScript
- Vite
- React Router y Zustand (interfaz reutilizada del portal)
- Capacitor 9
- Axios
- Android SDK

## Requisitos

- Node.js 24 LTS y npm.
- Java JDK 21.
- Android Studio y Android SDK.
- Android SDK API 37.
- Dispositivo Android o emulador.
- Backend Café POS disponible.
- MySQL 8 en ejecución.

## Instalación

Desde la raíz del repositorio:

```powershell
cd movil-cafepos
npm ci
```

## Configuración del backend

La aplicación utiliza la variable VITE_API_URL para establecer
la dirección del servicio.

Crear un archivo .env.local dentro de movil-cafepos.

### Desarrollo web

```dotenv
VITE_API_URL=http://localhost:3000
```

### Emulador Android

```dotenv
VITE_API_URL=http://10.0.2.2:3000
```

### Dispositivo físico

Utilizar la dirección IP local de la computadora donde se ejecuta
el backend.

```dotenv
VITE_API_URL=http://192.168.1.100:3000
```

La dirección anterior es únicamente un ejemplo.

El teléfono y la computadora deben estar en la misma red.
El puerto 3000 debe estar disponible para el dispositivo.

Para consultar la dirección IP de la computadora:

```powershell
ipconfig
```

Después de modificar VITE_API_URL es necesario volver a compilar
y sincronizar la aplicación Android.

## Iniciar el backend

Desde backend-cafepos, con la base de datos previamente configurada:

Antes de iniciarlo, comprobar `http://localhost:3000/docs` y el proceso que
escucha el puerto (`Get-NetTCPConnection -LocalPort 3000 -State Listen`).
Si ya responde, reutilizarlo; no iniciar una segunda instancia.

```powershell
$env:PORT = "3000"
$env:CORS_ORIGINS = "http://localhost:5173,http://localhost:5174,https://localhost,http://localhost"
npm run start:dev
```

Consultar la documentación del backend para preparar MySQL y Prisma.

No ejecutar el seed sobre una base de datos que se desea conservar.

## Ejecutar en navegador

Desde movil-cafepos:

```powershell
npm run dev
```

## Generar el APK de desarrollo

Desde movil-cafepos:

```powershell
$env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"

npm run build
npx cap sync android

cd android
.\gradlew.bat assembleDebug
cd ..
```

El APK generado se encuentra en:

android/app/build/outputs/apk/debug/app-debug.apk

## Instalar el APK

Con un emulador iniciado o un dispositivo conectado mediante USB
y con la depuración USB habilitada:

```powershell
$adb = "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe"

& $adb devices -l

& $adb install -r "android\app\build\outputs\apk\debug\app-debug.apk"

& $adb shell am start -n "mx.itson.cafepos/.MainActivity"
```

También es posible abrir el proyecto en Android Studio:

```powershell
npx cap open android
```

## Comunicación con el servicio

El cliente API compartido se encuentra en:

src/compartido/api/

Responsabilidades:

- Configuración centralizada de la URL.
- Solicitudes HTTP mediante Axios.
- Comunicación nativa mediante CapacitorHttp.
- Incorporación del token JWT.
- Procesamiento del formato de respuesta del backend.
- Traducción de errores del servicio.
- Eventos de pérdida y recuperación de conexión.
- Limpieza de sesión ante respuestas HTTP 401 protegidas.

## Endpoints verificados

| Método | Endpoint | Propósito |
| --- | --- | --- |
| GET | /menu | Consultar catálogo |
| POST | /auth/login | Iniciar sesión |
| GET | /auth/yo | Consultar usuario autenticado |
| GET | /orders/mine | Consultar pedidos propios |

## Acceso, perfil y navegación

El módulo de acceso sustituye la plantilla inicial de Vite:

- Login breve con correo y contraseña, opción de mostrarla y prevención de envíos repetidos.
- Acceso exclusivo para clientes. Las cuentas staff/admin deben usar el panel.
- Validación de la identidad mediante `GET /auth/yo` antes de guardar el token.
- Recuperación de la sesión al abrir: se consulta de nuevo `/auth/yo`; no se confía en datos de usuario guardados.
- Un HTTP 401 protegido limpia la sesión y vuelve al acceso. Un fallo de red al validar permite reintentar sin borrar el token.
- Perfil: consulta `GET /clients/me` y edición de nombre, apellido y teléfono mediante `PATCH /clients/me`. No envía identificadores ni modifica el correo.
- Logout con confirmación, limpieza local y regreso al acceso. El backend no ofrece revocación: cerrar sesión elimina el token de este dispositivo, no invalida copias del JWT.
- Navegación inferior: Inicio, Ordenar, Seguimiento, Historial y Perfil.
  Recompensas sigue disponible desde Inicio y Perfil.
- Rutas hash y protección por sesión, `viewport-fit=cover`, márgenes de áreas seguras, etiquetas y avisos accesibles.

La dirección del servicio se muestra en acceso/perfil; se configura con `VITE_API_URL` antes de compilar, no mediante una pantalla editable.
Los avisos nativos se gestionan desde el bloque de avisos en Perfil y el seguimiento
se mantiene durante la sesión mientras la app está activa.

### Pruebas del módulo

```powershell
npm test
npm run lint
npm run build
```

Las pruebas automatizadas usan adaptadores Axios simulados, sin conectarse a MySQL ni modificar cuentas.
Cubren validación, rol de cliente, rutas, contrato del login/perfil, token, HTTP 401, errores de red y cancelación de solicitudes.

Comprobación de interfaz realizada en navegador **con API simulada**: credenciales incorrectas, acceso correcto, navegación, consulta/edición del perfil, cierre de sesión y retorno al login al recibir un 401 protegido.
Esto no sustituye la prueba integral con el backend real ni las evidencias de teléfono físico.

### Lista de aceptación en el teléfono (pendiente)

1. Configurar una URL accesible desde el teléfono, compilar, sincronizar e instalar el APK.
2. Entrar con una cuenta cliente existente; comprobar errores con contraseña incorrecta y backend apagado.
3. Rechazar una cuenta staff/admin sin conservar su sesión.
4. Abrir Perfil, editar datos y comprobar el cambio desde el portal con la misma cuenta.
5. Reiniciar la app: debe validar la sesión antes de mostrar contenido protegido.
6. Reiniciar sin conexión: debe ofrecer reintentar o usar otra cuenta, sin mostrar el perfil sin validar.
7. Probar un token vencido/inválido: debe volver al login, limpiar la sesión y avisar.
8. Cerrar sesión, confirmar y usar Atrás: no debe recuperar el perfil.
9. Revisar teclado, muesca, barra de gestos, foco, legibilidad y controles en un teléfono real.

## Verificaciones

```powershell
npm run lint
npm run build
npm audit --omit=dev
```

Pruebas realizadas durante el desarrollo:

| Prueba | Resultado |
| --- | --- |
| Conexión desde emulador Android | Correcta |
| Consulta del catálogo | Correcta |
| Autenticación mediante JWT | Correcta |
| Consulta de pedidos desde Android | Correcta |
| Credenciales incorrectas | HTTP 401 |
| JWT inválido desde PowerShell | HTTP 401 |
| Solicitud sin JWT desde PowerShell | HTTP 401 |
| Recuperación de conexión | Correcta |
| Compilación Android | Correcta |
| ESLint | Sin errores ni advertencias |
| Auditoría de dependencias de producción | 0 vulnerabilidades detectadas durante la prueba |

## Seguridad

- No almacenar contraseñas ni secretos en el repositorio.
- No incluir archivos .env.local.
- VITE_API_URL es una configuración pública, no un secreto.
- El tráfico HTTP sin cifrado se permite únicamente en la
  configuración Android de depuración.
- Utilizar HTTPS en producción.
- El respaldo automático de datos de Android está deshabilitado.
- Los tokens se manejan actualmente mediante localStorage.
  Para producción se recomienda almacenamiento seguro nativo.
- Existe una vulnerabilidad pendiente en dependencias de desarrollo.
  Revisar npm audit antes de distribuir una versión definitiva.

## Problemas frecuentes

### No devices/emulators found

Iniciar el emulador o conectar un dispositivo Android y ejecutar:

```powershell
& $adb devices -l
```

### Backend no disponible

Verificar que el servicio esté iniciado, la URL sea correcta y
el puerto sea accesible desde el dispositivo.

### Los cambios no aparecen en Android

Volver a ejecutar:

```powershell
npm run build
npx cap sync android
```

Después generar e instalar nuevamente el APK.

## Estado del desarrollo

La infraestructura móvil, comunicación con el backend y
autenticación han sido verificadas mediante pantallas temporales
de diagnóstico.

El módulo de login, logout, perfil editable y navegación está implementado.
Sus pruebas automatizadas y de interfaz con API simulada no acreditan todavía
la integración en un teléfono físico. Seguimiento, historial y notificaciones
locales están integrados en código; falta comprobar el flujo nativo en teléfono real.

Pendientes:

- Pruebas en un dispositivo físico.
- Verificación integral del módulo de acceso/perfil con el servicio real en Android.
- Validación integral de pedidos, historial y notificaciones nativas en teléfono real.
- Generación del APK final.

## Proyecto

Café POS — ITSON

Rama de desarrollo: feat-movil.
