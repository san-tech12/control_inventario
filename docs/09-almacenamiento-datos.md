# Dónde se guardan los datos

## Estado actual (borrador frontend)

Hoy **no hay servidor ni PostgreSQL/MySQL conectados**. La app es un borrador en React.

### 1. Memoria de la aplicación (principal)

Casi todo el inventario vive en el estado de React:

- Archivo: `src/data/DataStore.tsx`
- Datos iniciales: `src/data/seed.ts`
- Tipos / “tablas”: `src/data/types.ts`

Al **recargar la página**, las órdenes, compras, producciones, etc. **vuelven al seed**, salvo lo que está en `localStorage` (abajo).

### 2. Navegador — `localStorage` (persiste al recargar)

| Clave | Qué guarda | Código |
|-------|------------|--------|
| `ci_user_id` | Sesión (quién está logueado) | `src/auth/AuthContext.tsx` |
| `ci_theme` | Tema claro/oscuro | `src/theme/ThemeContext.tsx` |
| `ci_profiles` | Foto y frase de perfil por usuario | `src/data/profileStorage.ts` |
| `ci_facturas` | Facturas de distribuidores | `src/data/facturas.ts` |
| `ci_alerts_dismissed_{id}` | Alertas marcadas como solucionadas | `src/components/AlertsPanel.tsx` |

Esos datos se quedan en **el navegador de esa máquina/perfil**. No son una base de datos compartida entre compañeros.

### 3. Archivos estáticos

- Imagen de login: `public/login-hero.png`

## Cuando exista base de datos real

Usa el script actualizado:

- **`docs/10-schema-actualizado.sql`** — crear todo desde cero  
- **`docs/12-ddl-gaps.sql`** — parches para igualar la app actual (crédito, muelles, plan, …)  
- **`docs/10-migracion-desde-ddl-07.sql`** — si ya aplicaste el PDF 07  
- Detalle: **`docs/10-cambios-ddl.md`** · Plan API: **`docs/12-plan-backend.md`**

Hasta conectar ese SQL, el “guardado” del demo sigue siendo: **DataStore + localStorage**.
