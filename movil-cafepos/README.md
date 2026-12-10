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
El APK se generó, instaló y probó en un teléfono Android real.
Las evidencias están en [evidencias-avance-05](../evidencias-avance-05/).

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
Justificación, límites y guía de pruebas:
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

- Node.js 24.15.0 o posterior de la rama 24 LTS y npm.
- Java JDK 21.
- Android Studio y Android SDK.
- Android SDK API 37.
- Dispositivo con Android 8.0 (API 26) o posterior, o emulador compatible.
- Backend Café POS disponible.
- MySQL 8 en ejecución.

MySQL se ejecuta en la computadora del backend, no en el teléfono. Se necesita
acceso a Internet para instalar dependencias y para la primera compilación.
No es necesario instalar Gradle globalmente ni ejecutar `npx cap add android`:
el proyecto Android y su Gradle Wrapper ya están en el repositorio.

## Guía de primera ejecución (Windows / PowerShell)

Seguir este orden antes de los comandos de generación e instalación de abajo.

### 1. Obtener el código e instalar dependencias

Si todavía no tienes el repositorio:

```powershell
git clone https://github.com/danacgutierrez/cafe-pos.git
cd cafe-pos
git switch feat-movil
```

Si ya lo tienes, usar la copia existente en la rama `feat-movil`; no repetir
el clon. Desde la raíz `cafe-pos`:

```powershell
cd movil-cafepos
npm ci
```

### 2. Preparar Java y Android SDK

En Android Studio > **SDK Manager**, instalar **Android SDK Platform 37**.
En **SDK Tools**, instalar **Android SDK Build-Tools** y
**Android SDK Platform-Tools** (incluye `adb`), y aceptar las licencias.
Para usar un emulador, instalar también Android Emulator y crear un dispositivo
en **Device Manager** con una imagen de sistema compatible.

En la terminal de compilación, ajustar estas rutas a la instalación real:

```powershell
# Sustituir por la carpeta real del JDK 21, no por su subcarpeta bin.
$env:JAVA_HOME = "C:\ruta\a\jdk-21"
$env:Path = "$env:JAVA_HOME\bin;$env:Path"
$env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"

node --version
npm --version
java -version
& "$env:JAVA_HOME\bin\java.exe" -version
Test-Path "$env:ANDROID_HOME\platforms\android-37\android.jar"
& "$env:ANDROID_HOME\platform-tools\adb.exe" version
```

Ambas comprobaciones de Java deben mostrar 21 y `Test-Path` debe devolver `True`.
Si el SDK está en otra ubicación, usar la ruta indicada en SDK Manager.
Estas variables duran solo en esa terminal; repetirlas si se abre otra o
configurarlas como variables de entorno del usuario.

### 3. Preparar el servicio y configurar la URL

En una **terminal separada**, seguir el
[README del backend](../backend-cafepos/README.md): instalar dependencias,
crear `.env` con `DATABASE_URL` y `JWT_SECRET`, iniciar MySQL, generar Prisma
y aplicar las migraciones. El seed es opcional y **borra datos existentes**:
usarlo únicamente para inicializar una base de demostración descartable.
Después seguir la sección **Iniciar el backend** de esta guía y dejarlo activo.

Copiar `.env.example` a `.env` (comando en **Configuración del backend**)
y ajustar `VITE_API_URL` según la sección
**Configuración del backend**: IP local de la computadora para un teléfono,
`10.0.2.2` para el emulador estándar, o `localhost` para desarrollo web.
No sobrescribir una configuración existente sin revisarla.

Comprobar `http://localhost:3000/docs` en la computadora y
`http://IP_DE_LA_COMPUTADORA:3000/docs` desde el navegador del teléfono.
Si el teléfono no puede abrirlo, revisar misma red Wi-Fi, IP, VPN,
aislamiento de clientes del router y firewall. Permitir el puerto TCP 3000
solo en la red privada de desarrollo; no desactivar el firewall completo.

No hace falta ejecutar el portal ni el panel para abrir la app. El panel sí
se necesita para probar cambios de estado y la entrega de pedidos.

### 4. Preparar el dispositivo

Para un teléfono físico:

1. Activar Opciones de desarrollador tocando siete veces **Número de
   compilación** en Ajustes > Acerca del teléfono > Información de software
   (los nombres varían según el fabricante).
2. Activar **Depuración USB**, conectar un cable con transferencia de datos
   y desbloquear el teléfono.
3. Aceptar en el teléfono la autorización de depuración de la computadora.
   Si Windows no lo reconoce, instalar el controlador USB del fabricante.

Para un emulador, iniciarlo desde Android Studio > Device Manager y esperar
a que termine de arrancar.

### 5. Compilar, instalar y abrir

Seguir las secciones **Generar el APK de desarrollo** e **Instalar el APK**.
El APK de depuración se firma automáticamente con la llave local de desarrollo;
no hace falta crear ni publicar una llave de producción.

Los comandos de instalación se ejecutan desde **`movil-cafepos`**, no desde
`movil-cafepos/android`. `adb devices -l` debe mostrar el dispositivo como
`device`, no `unauthorized` ni `offline`. Si hay varios dispositivos, usar
el identificador de esa lista:

```powershell
$adb = "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe"
& $adb -s "IDENTIFICADOR_DEL_DISPOSITIVO" install -r "android\app\build\outputs\apk\debug\app-debug.apk"
& $adb -s "IDENTIFICADOR_DEL_DISPOSITIVO" shell am start -n "mx.itson.cafepos/.MainActivity"
```

Si el SDK está en otra ubicación, ajustar también `$adb`.
También se puede abrir **Cafe POS Movil** desde su ícono.
Una vez instalada no necesita Vite ni el cable USB para funcionar, pero sí
acceso por red al backend.

Como alternativa, después de `npm run build` y `npx cap sync android`,
ejecutar `npx cap open android` desde `movil-cafepos`. En Android Studio,
esperar la sincronización de Gradle, seleccionar el dispositivo y pulsar
**Run**. Configurar el Gradle JDK de Android Studio con el JDK 21.

### 6. Comprobar el flujo móvil

1. Con MySQL y el backend encendidos, entrar con una cuenta **cliente**
   existente. La app no ofrece registro ni admite staff/admin. Las cuentas
   del seed de demostración están documentadas en el README del backend.
2. Crear un pedido para recoger desde Ordenar o desde el portal con esa cuenta.
3. En Seguimiento, tocar **Activar / comprobar avisos** y conceder el permiso
   si Android lo solicita.
4. En el panel, aceptar el pedido y marcarlo como listo. Mantener la app
   activa: consulta cada 15 segundos. Tocar el aviso para abrir el detalle.
5. Tocar **Ya llegué**, comprobar la llegada en el panel, entregar el pedido
   y revisar el aviso de entrega y su paso a Historial.
6. Denegar el permiso desde Ajustes de Android y volver a comprobar los avisos:
   debe aparecer una explicación y la alternativa **Actualizar pedidos**.
   Con el backend apagado debe mostrar un error y permitir reintentar,
   sin cerrarse.

No son notificaciones push: no se detectan cambios con la app cerrada o
en segundo plano. En arranques posteriores basta con iniciar MySQL y el
backend y abrir la app instalada. Si cambia el código o `VITE_API_URL`,
repetir compilación, sincronización y generación/instalación del APK.

## Instalación

Desde la raíz del repositorio:

```powershell
cd movil-cafepos
npm ci
```

## Configuración del backend

La aplicación utiliza la variable VITE_API_URL para establecer
la dirección del servicio.

Desde `movil-cafepos`, copiar la plantilla, solo si todavía no existe `.env`:

```powershell
Copy-Item .env.example .env
```

No hace falta renombrar ni eliminar `.env.example`: se conserva como plantilla.
Esta guía usa `.env` para la configuración local. Vite también admite
`.env.local`, que tiene prioridad si existen ambos: comprobar que no haya una
URL anterior en ese archivo que sustituya la de `.env`. El archivo `.env.example`
por sí solo no se carga.

La plantilla contiene `VITE_API_URL=http://localhost:3000`, válida para ejecutar
la interfaz en el navegador de la computadora. **Antes de generar el APK**,
editar `.env` y cambiar esa URL por `http://10.0.2.2:3000` para el emulador
o por la IP de la computadora para el teléfono físico, como se muestra abajo.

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
$env:CORS_ORIGINS = "http://localhost:5173,http://localhost:5174,http://localhost:5175,https://localhost,http://localhost"
npm run start:dev
```

Consultar la documentación del backend para preparar MySQL y Prisma.

No ejecutar el seed sobre una base de datos que se desea conservar.

## Ejecutar en navegador

Desde movil-cafepos:

```powershell
npm run dev
```

Abrir la URL que imprima Vite. Si usa otro puerto, agregar ese origen exacto
a `CORS_ORIGINS` y reiniciar el backend. El navegador permite revisar la
interfaz, pero las notificaciones nativas se prueban con el APK en Android.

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
Además de las comprobaciones con API simulada, se realizaron pruebas en un
teléfono Android real. Las evidencias están en
[evidencias-avance-05](../evidencias-avance-05/).

### Lista de comprobación en el teléfono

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
- No incluir archivos `.env` ni `.env.local` en el repositorio.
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

### Java o SDK no encontrados

Si aparece `SDK location not found`, revisar `ANDROID_HOME` o configurar el
SDK abriendo el proyecto en Android Studio. No publicar `local.properties`.
Desde `movil-cafepos/android`, ejecutar `.\gradlew.bat --version` para comprobar
el JDK que usa Gradle; corregir `JAVA_HOME` o el Gradle JDK si no es 21.

### El APK no actualiza la instalación anterior

Si aparece `INSTALL_FAILED_UPDATE_INCOMPATIBLE`, la instalación anterior tiene
otra firma. Usar la misma llave con la que se generó o, solo si se puede perder
la sesión y los datos locales, desinstalar manualmente la app anterior y volver
a instalar. Normalmente `adb install -r` actualiza conservando los datos.

## Estado del desarrollo

La aplicación incluye acceso de clientes, perfil, navegación, seguimiento,
historial y notificaciones locales.

El APK se generó, instaló y probó en un teléfono Android real, según las
pruebas realizadas por el equipo. Las evidencias están disponibles en la
carpeta [evidencias-avance-05](../evidencias-avance-05/).

La lista de comprobación anterior se conserva como guía para repetir las
pruebas después de futuros cambios.

## Proyecto

Café POS — ITSON

Rama de desarrollo: feat-movil.
