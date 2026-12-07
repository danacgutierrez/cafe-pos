# Café POS — Aplicación móvil

Aplicación móvil del sistema Café POS, orientada a la consulta y
seguimiento de pedidos de los clientes.

Utiliza el mismo backend y base de datos que el portal del cliente
y el panel administrativo.

## Tecnologías

- React 19
- TypeScript
- Vite
- Ionic React 9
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

Las pantallas definitivas, seguimiento de pedidos y notificaciones
nativas se encuentran en integración.

Pendientes:

- Pruebas en un dispositivo físico.
- Verificación de limpieza automática de sesiones inválidas.
- Integración de las funcionalidades móviles definitivas.
- Generación del APK final.

## Proyecto

Café POS — ITSON

Rama de desarrollo: feat-movil.
