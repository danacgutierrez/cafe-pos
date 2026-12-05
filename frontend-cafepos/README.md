# Frontend del cliente · Café POS

Portal del cliente en **React** y **Vite**. Consume la API de `backend-cafepos`.

## Requisitos

- Node.js **24.15.0 o posterior de la rama 24 LTS** y npm (versión común recomendada para los tres proyectos).
- [Backend configurado y en ejecución](../backend-cafepos/README.md), con MySQL y las migraciones aplicadas.

## 1. Instalar dependencias

En una terminal independiente, desde la raíz `cafe-pos`:

```powershell
cd frontend-cafepos
npm ci
```

Los comandos restantes se ejecutan dentro de `frontend-cafepos`.

## 2. Configurar la URL de la API

Si todavía no tienes `.env`, copia la plantilla en PowerShell:

```powershell
Copy-Item .env.example .env
```

En Linux/macOS, el equivalente es `cp .env.example .env`.

Revisa que `.env` contenga:

```dotenv
VITE_API_URL=http://localhost:3000
```

Si no se define esta variable, Vite utiliza `http://localhost:3000`. No sobrescribas un `.env` existente ni lo subas al repositorio. Las variables `VITE_` son públicas en el navegador: no guardes secretos en ellas.

## 3. Iniciar

Con el backend en ejecución:

```powershell
npm run dev
```

Abre **http://localhost:5173/**. Detén el proceso con `Ctrl+C`.

Después del seed del backend, puedes usar `karla@itson.mx` con la contraseña de desarrollo `cafeteria2026`. El seed borra datos existentes: consulta sus advertencias antes de ejecutarlo.

En los siguientes arranques basta con `npm run dev`, siempre con el backend y MySQL disponibles. Si cambias `.env`, reinicia Vite. Tras cambios del lockfile, vuelve a ejecutar `npm ci`.

## Verificar y compilar

```powershell
npm run lint
node --test tests/errores.test.mjs
npm run build
```

La compilación se guarda en `dist/`. Para previsualizarla localmente después de compilar:

```powershell
npm run preview
```

Usa la URL que indique la terminal; la API debe seguir disponible. Si el origen de la previsualización no está permitido, agrégalo a `CORS_ORIGINS` en el backend y reinicia la API.

## Conexión y puertos

- El puerto de desarrollo configurado es `5173`. Si está ocupado, revisa el puerto que indique Vite y los orígenes permitidos del backend.
- Si cambias la dirección de la API, actualiza `VITE_API_URL` y reinicia Vite.
- Si cambias el origen del portal, actualiza `CORS_ORIGINS` en el `.env` del backend y reinicia la API.
- El panel Angular es independiente y no necesita estar iniciado para usar este portal.

[Volver a la guía de los tres proyectos](../README.md).
