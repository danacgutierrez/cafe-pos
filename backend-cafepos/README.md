# Backend · Café POS

API en **NestJS** con **Prisma 7** y **MySQL 8**, compartida por el portal React y el panel Angular.

## Requisitos

- Node.js **24.15.0 o posterior de la rama 24 LTS** y npm (versión común recomendada para los tres proyectos).
- MySQL 8 en ejecución.
- Una base exclusiva de desarrollo y un usuario con permisos para aplicar migraciones.

## 1. Instalar dependencias

Desde la raíz `cafe-pos`, en PowerShell:

```powershell
cd backend-cafepos
npm ci
```

Los comandos restantes se ejecutan dentro de `backend-cafepos`.

## 2. Configurar `.env`

Crea un archivo `.env` en esta carpeta. Si ya existe, revisa su configuración sin sobrescribirla. No existe una plantilla `.env.ejemplo`.

```dotenv
DATABASE_URL="mysql://root:TU_PASSWORD@localhost:3306/cafe_pos"
JWT_SECRET="REEMPLAZAR_POR_UN_SECRETO_ALEATORIO"
PORT=3000
CORS_ORIGINS="http://localhost:5173,http://localhost:5174"
PANEL_URL="http://localhost:5174"
```

- Ajusta las credenciales y el nombre de la base. Codifica los caracteres especiales para una URL; por ejemplo, `@` en la contraseña se escribe `%40`.
- Genera un secreto con el comando siguiente y copia el resultado a `JWT_SECRET`:

  ```powershell
  node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
  ```

- `CORS_ORIGINS` permite los orígenes del portal y del panel, separados por comas.
- `PANEL_URL` es la dirección del panel usada en los enlaces de recuperación.
- No subas `.env` ni secretos al repositorio.

## 3. Preparar Prisma y MySQL

Con MySQL iniciado:

```powershell
npx prisma generate
npx prisma migrate deploy
```

El primer comando genera el cliente en `src/generado/prisma`; el segundo aplica las migraciones versionadas. Si la base no existe, Prisma puede crearla si el usuario tiene permisos. En caso contrario, créala previamente en MySQL:

```sql
CREATE DATABASE IF NOT EXISTS cafe_pos CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

Para cargar datos de demostración en una base de desarrollo:

> **Advertencia:** el seed elimina datos existentes de múltiples tablas y después carga los de demostración. No lo ejecutes en producción, en una base con datos que quieras conservar ni en cada arranque.

```powershell
npx prisma db seed
```

Las cuentas `karla@itson.mx` (cliente), `barista@itson.mx` (staff) y `admin@itson.mx` (admin) usan la contraseña de desarrollo `cafeteria2026`.

## 4. Iniciar

```powershell
npm run start:dev
```

- API: http://localhost:3000
- Swagger: http://localhost:3000/docs
- Detener: `Ctrl+C`.

En los siguientes arranques basta con iniciar MySQL y ejecutar `npm run start:dev`. Tras cambios de dependencias usa `npm ci`; tras cambios de Prisma, genera el cliente y aplica las migraciones antes de iniciar. No repitas el seed automáticamente.

Los otros proyectos se ejecutan en terminales independientes:

- [Portal del cliente](../frontend-cafepos/README.md).
- [Panel administrativo](../admin-cafepos/README.md).

## Verificaciones y herramientas

```powershell
npm run build
npm test -- --runInBand
```

- `npm run lint`: revisa el código **y aplica correcciones**.
- `npx prisma migrate status`: consulta el estado de las migraciones.
- `npm run prisma:studio`: abre Prisma Studio.
- [Pruebas con MySQL real](test/README.md).
- Opcional: usa la extensión REST Client de VS Code con `peticiones.http` y `peticiones-panel.http`. No es requisito para ejecutar la API.

Si falla la conexión, revisa el servicio MySQL, `DATABASE_URL` y los permisos. Si cambias el puerto o los orígenes de los portales, ajusta su URL de API y `CORS_ORIGINS`, y reinicia los procesos afectados.

[Volver a la guía de los tres proyectos](../README.md).
