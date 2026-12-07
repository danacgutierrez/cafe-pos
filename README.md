# Café POS

Sistema de punto de venta con cuatro proyectos que se ejecutan por separado:

| Proyecto | Tecnología | URL local | Documentación |
| --- | --- | --- | --- |
| `backend-cafepos` | NestJS, Prisma y MySQL | http://localhost:3000 | [README del backend](backend-cafepos/README.md) |
| `frontend-cafepos` | React y Vite (portal del cliente) | http://localhost:5173 | [README del frontend](frontend-cafepos/README.md) |
| `admin-cafepos` | Angular (panel de personal y administradores) | http://localhost:5174 | [README del panel](admin-cafepos/README.md) |
| `movil-cafepos` | React, Ionic y Capacitor (Android) | APK / emulador | [README móvil](movil-cafepos/README.md) |

## Requisitos

- **Node.js 24 LTS, versión 24.15.0 o posterior de la rama 24**, y npm. Esta versión cubre los requisitos de los cuatro proyectos.
- **MySQL 8** instalado y en ejecución, con un usuario que pueda crear la base y aplicar sus migraciones.
- Tres terminales para el backend y los portales web. Para Android se requiere además un emulador o dispositivo físico.

Comprueba las herramientas:

```powershell
node --version
npm --version
```

Los comandos siguientes usan **PowerShell**. Cada sección comienza desde la carpeta raíz `cafe-pos`; no ejecutes `npm ci` en la raíz, sino dentro de cada proyecto.

## 1. Backend

### Instalar dependencias

En la primera terminal:

```powershell
cd backend-cafepos
npm ci
```

### Configurar el entorno

Crea un archivo **`backend-cafepos/.env`** con este contenido de ejemplo. Si ya existe, revisa sus valores sin sobrescribir tu configuración:

```dotenv
DATABASE_URL="mysql://root:TU_PASSWORD@localhost:3306/cafe_pos"
JWT_SECRET="REEMPLAZAR_POR_UN_SECRETO_ALEATORIO"
PORT=3000
CORS_ORIGINS="http://localhost:5173,http://localhost:5174"
PANEL_URL="http://localhost:5174"
```

- Ajusta usuario, contraseña, host, puerto y nombre de la base en `DATABASE_URL`. Usa una base exclusiva de desarrollo.
- Codifica los caracteres especiales del usuario o contraseña para una URL; por ejemplo, `@` se escribe `%40`.
- Puedes generar un secreto y copiar el resultado a `JWT_SECRET` con:

  ```powershell
  node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
  ```

No hay una plantilla `.env.ejemplo` del backend: el archivo se crea manualmente. No subas archivos `.env` ni secretos al repositorio.

### Preparar la base de datos

Con MySQL iniciado y desde `backend-cafepos`:

```powershell
npx prisma generate
npx prisma migrate deploy
```

Las migraciones crean el esquema y las tablas. Si la base todavía no existe, Prisma puede crearla cuando el usuario tiene permisos; de lo contrario, créala previamente en MySQL:

```sql
CREATE DATABASE IF NOT EXISTS cafe_pos CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

**Solo para inicializar una base de desarrollo con datos de demostración:**

> **Advertencia:** el seed elimina datos existentes de múltiples tablas antes de cargarlos de nuevo. No lo ejecutes sobre una base con información que quieras conservar ni como parte del arranque diario.

```powershell
npx prisma db seed
```

### Iniciar la API

```powershell
npm run start:dev
```

- API: http://localhost:3000
- Documentación Swagger: http://localhost:3000/docs
- Opcional: instala **REST Client** en VS Code para ejecutar `backend-cafepos/peticiones.http` y `backend-cafepos/peticiones-panel.http`. No es necesario para arrancar el sistema.

## 2. Frontend del cliente

En una **segunda terminal**, desde la raíz:

```powershell
cd frontend-cafepos
npm ci
Copy-Item .env.example .env
```

Copia la plantilla solo si todavía no tienes `.env`. Su contenido para desarrollo local es:

```dotenv
VITE_API_URL=http://localhost:3000
```

Con el backend en ejecución:

```powershell
npm run dev
```

Abre http://localhost:5173/. Si cambias `.env`, reinicia Vite. Sin `VITE_API_URL`, se utiliza `http://localhost:3000`.

## 3. Panel administrativo

En una **tercera terminal**, desde la raíz:

```powershell
cd admin-cafepos
npm ci
npm start
```

Abre http://localhost:5174/. Usa el mismo backend y la misma base de datos que el portal del cliente; no requiere ejecutar el frontend React.

La API se configura en `admin-cafepos/src/app/config.ts`:

```typescript
export const API_URL = 'http://localhost:3000';
```

El panel no utiliza un archivo `.env` para esta URL. Si cambias el origen de cualquiera de los portales, actualiza también `CORS_ORIGINS` en el `.env` del backend y reinicia la API.

### Cuentas de demostración

Disponibles después de ejecutar el seed; contraseña para todas: **`cafeteria2026`**. Son solo para desarrollo local.

| Aplicación | Cuenta | Rol |
| --- | --- | --- |
| Portal del cliente | `karla@itson.mx` | Cliente |
| Panel administrativo | `barista@itson.mx` | Staff |
| Panel administrativo | `admin@itson.mx` | Administrador |

## Arranques posteriores

Con las dependencias y el entorno ya preparados, inicia MySQL y ejecuta cada bloque en una terminal distinta, desde la raíz:

```powershell
cd backend-cafepos
npm run start:dev
```

```powershell
cd frontend-cafepos
npm run dev
```

```powershell
cd admin-cafepos
npm start
```

Tras actualizar el código, ejecuta `npm ci` en los proyectos cuyo lockfile cambió. Si hay cambios de Prisma, ejecuta `npx prisma generate` y `npx prisma migrate deploy` en el backend antes de arrancarlo. **No repitas el seed** salvo que quieras reinicializar los datos de demostración.

Detén cada aplicación con `Ctrl+C`.

## Verificaciones

Ejecuta los comandos dentro de la carpeta indicada:

| Proyecto | Comando | Propósito |
| --- | --- | --- |
| Backend | `npm run build` | Compilar NestJS |
| Backend | `npm test -- --runInBand` | Pruebas unitarias |
| Frontend | `npm run build` | Compilar React |
| Frontend | `npm run lint` | Revisar el código |
| Frontend | `node --test tests/errores.test.mjs` | Pruebas de errores |
| Panel | `npm run build` | Compilar Angular |

Para pruebas del backend con MySQL real, consulta [la guía de pruebas](backend-cafepos/test/README.md).

## Problemas frecuentes

- **Error de conexión a MySQL:** verifica que el servicio esté iniciado y que `DATABASE_URL` tenga credenciales, puerto y permisos correctos.
- **Tablas o cliente Prisma faltantes:** ejecuta `npx prisma generate` y `npx prisma migrate deploy` dentro del backend.
- **Migraciones fallidas en una base existente:** revisa `npx prisma migrate status`; no borres la base ni reinicies los datos para ocultar el error.
- **Error de CORS o de conexión desde los portales:** revisa la URL de la API y `CORS_ORIGINS`. Si un puerto está ocupado, libéralo o ajusta las URLs y los orígenes permitidos al puerto realmente utilizado.
- **Node incompatible:** utiliza la versión recomendada y vuelve a instalar las dependencias con `npm ci`.

## 4. Aplicación móvil

La aplicación móvil utiliza el mismo backend que el portal del
cliente y el panel administrativo.

Consulta la [documentación móvil](movil-cafepos/README.md)
para configurar la conexión, generar el APK e instalarlo en Android.
