# admin-cafepos · Panel administrativo (Angular)

Tercera aplicación del proyecto: el panel que usa el **personal** (staff y
administradores). Corre por su cuenta y consume el mismo servicio del avance 2
(`backend-cafepos`). El portal del cliente sigue en React (`frontend-cafepos`);
el panel está en **Angular 22** con la misma arquitectura que `gimnasio-admin`:

| Pieza | Dónde | Qué hace |
| --- | --- | --- |
| Sesión | `src/app/sesion/sesion.ts` | `@Service()` con signals: token + `GET /auth/yo` (nombre, rol, sucursal) |
| Interceptores | `src/app/sesion/interceptores.ts` | `conToken` pone el `Authorization` en **cada** petición; `alFallar` cierra la sesión y manda al login con un 401 |
| Guardias | `src/app/sesion/guardias.ts` | `soloPersonal`, `soloAdmin`, `passwordAlDia`, `sinSesion`; `guardias/sin-cambios-pendientes.ts` para formularios |
| Contrato | `src/app/modelos/panel.ts` | Copia de `backend-cafepos/src/panel/contrato/respuestas.ts` + cuerpos de las peticiones |
| Servicios de datos | `src/app/servicios/*-api.ts` | Una clase por área (órdenes, inventario, catálogo, personal, reportes, tablero) |
| Consultas | `src/app/utilidades/consulta.ts` | filtros (signal) → `switchMap` → `toSignal`: cargando / datos / vacío / error, `recargar()` y refresco automático |
| Componentes | `src/app/componentes/` | Ventana (modal), confirmación, estados, encabezado, ícono, paginación, ajuste de inventario, cobro y rechazo de orden |
| Páginas | `src/app/paginas/` | Una carpeta por módulo del Figma "Admin POS (v2)" |
| Estilos | `src/styles.css` | Una sola hoja con los valores del Figma (Baloo 2 + DM Sans, tinta `#0f1f4a`, crema `#fcf3da`) |

## Cómo levantarlo

Requisitos: Node 22 o superior.

1. Levanta el backend (ver el README de la raíz). Para usar la base MySQL real,
   en `backend-cafepos/.env` pon:

   ```
   PANEL_STUBS=false
   ```

   y arranca con `npm run start:dev`. El backend ya permite CORS desde
   `http://localhost:5174`.

   El tablero `/dashboard/summary` ya es real. Los filtros de fechas usan días
   de Sonora (UTC−07); las ventas agregadas solo son visibles para admin.
   El CSV de inventario incluye consumo, merma, ajustes y existencias actuales.

2. En otra terminal:

   ```bash
   cd admin-cafepos
   npm install
   npm start          # ng serve en http://localhost:5174
   ```

3. Entra con una cuenta del seed:

   | Cuenta | Contraseña | Rol |
   | --- | --- | --- |
   | `admin@itson.mx` | `cafeteria2026` | admin |
   | `barista@itson.mx` | `cafeteria2026` | staff |

### Apuntarlo a otro servicio

La URL del backend está en **`src/app/config.ts`**:

```ts
export const API_URL = 'http://localhost:3000';
```

Cámbiala ahí (por ejemplo `http://192.168.1.20:3000`) y, si el panel corre en
otro origen, agrégalo a `CORS_ORIGINS` en el `.env` del backend
(separado por comas). Ahí mismo están `REFRESCO_MS` (cada cuánto se actualizan
solas las pantallas en vivo, 20 s) y la meta de preparación.

### Compilar

```bash
npm run build      # deja el sitio en dist/admin-cafepos/browser
```

## Roles

- **Staff**: Dashboard, Órdenes, Nueva venta e Inventario de **su** sucursal
  (el servicio se la fija; en el panel aparece con candado).
- **Admin**: todo lo anterior + Insumos, Productos y recetas, Personal,
  Historial y Reportes. Puede cambiar de sucursal desde el encabezado.

Ocultar una opción **no** la protege: si un staff escribe `/insumos` ve
"Solo para administradores", y aunque se saltara el guardia el servicio
responde 403. Lo que protege es el `@Roles(...)` del backend.

## Atajos de teclado

| Atajo | Va a |
| --- | --- |
| `Alt+1` … `Alt+4` | Dashboard, Órdenes, Nueva venta, Inventario |
| `Alt+5` … `Alt+9` | Insumos, Productos, Personal, Historial, Reportes (admin) |
| `Esc` | Cierra la ventana abierta (pregunta si hay cambios sin guardar) |
| `Enter` sobre una fila | Abre el detalle |

El mapa de pantallas, la relación caso de uso → pantalla y qué ve cada rol
están en [`MAPA-DE-PANTALLAS.md`](./MAPA-DE-PANTALLAS.md).
