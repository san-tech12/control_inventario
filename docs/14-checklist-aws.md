# Checklist AWS — Control de Inventario

Guía corta para levantar la app en una instancia EC2 (ejercicio / demo).

---

## Qué llevar / saber decir

| Pieza | Tecnología | Puerto |
|-------|------------|--------|
| Frontend | React 19 + Vite 6 + TypeScript | **5173** (dev / preview) |
| API | Fastify 5 + JWT + Zod + `pg` | **3001** |
| Base de datos | PostgreSQL **16** (Docker Compose) | **5432** (solo en la máquina) |

**Modos de front en EC2**

| Modo | Comando | Cuándo |
|------|---------|--------|
| **Dev** | `npm run dev:host` | Demo en vivo, recarga al editar |
| **Preview** | `npm run build && npm run preview:host` | Si piden build compilado |
| **Mock** | `VITE_USE_API=false` + `npm run dev:host` | Sin Docker/API |

**Login demo:** password `demo` · usuarios en `README.md` (`ana.admin`, `diana.vende`, …).

**Health check API:** `GET http://<IP>:3001/api/health` → `{"ok":true,"db":"ok",...}`

---

## Repo (dedicado)

Este proyecto tiene **su propio repositorio** (no mezclado con otros del semillero):

- **Repo:** `git@github.com:san-tech12/control_inventario.git`
- **Rama:** `main`
- **Carpeta tras clonar:** `control_inventario/` (raíz del proyecto)

---

## Requisitos de la instancia

- AMI Linux x86_64 (Amazon Linux 2023 o Ubuntu 22.04+)
- **Node.js 20 o 22 LTS** + npm + git
- **Docker** + Docker Compose plugin
- Disco ≥ **16 GB** libre (imagen Postgres + `node_modules`)
- RAM ≥ **2 GB** (mejor 4 GB)

### Security Group

| Puerto | Uso | Quién |
|--------|-----|--------|
| 22 | SSH | tu IP |
| 80 | Nginx (opcional) | si usas reverse proxy |
| 443 | HTTPS (opcional) | si usas TLS |
| 3001 | API | 0.0.0.0/0 o red del ejercicio (o solo localhost si Nginx proxy) |
| 5173 | Vite (dev / preview) | igual |
| 5432 | Postgres | **no abrir** a internet |

---

## Arranque completo (recomendado)

Sustituye `<IP_PUBLICA>` por la IP elástica de la EC2 (o usa el script del paso 1).

**Orden importante:** genera `.env` **antes** del primer `docker compose up`. Si levantas Postgres con un volumen que queda en mal estado (o reutilizas uno sin esquema), los scripts de init **no se vuelven a ejecutar** — la única salida limpia hoy es `down -v` (`npm run db:reset`), barato en demo pero destructivo cuando ya hay datos reales.

```bash
git clone git@github.com:san-tech12/control_inventario.git
cd control_inventario

# 1) .env primero — CORS, VITE_API_URL, DATABASE_URL alineados con la IP
chmod +x scripts/ec2-setup.sh
./scripts/ec2-setup.sh <IP_PUBLICA>
# En la misma EC2 puedes obtener la IP así:
# ./scripts/ec2-setup.sh $(curl -s http://169.254.169.254/latest/meta-data/public-ipv4)

# 2) Postgres (init SQL solo si el volumen ci_pgdata está vacío)
docker compose up -d
docker compose ps       # healthy ≠ esquema aplicado — verificar tablas abajo

# Comprobar que el init corrió (debe listar tablas, no quedar vacío):
docker exec -it ci_postgres psql -U ci -d control_inventario -c '\dt'

# 3) API (terminal 1) — seed solo en backend/, usa tsx (devDependency)
cd backend
npm install             # incluye devDependencies; no uses --omit=dev antes del seed
npm run seed
npm run dev             # deja abierta

# 4) Front (terminal 2, raíz del proyecto)
cd ..                   # control_inventario/
npm install

# Opción A — demo en vivo:
npm run dev:host

# Opción B — build compilado:
npm run build && npm run preview:host
```

Abrir en el navegador: `http://<IP_PUBLICA>:5173`

---

## Arranque mínimo (solo mock, sin Docker)

Si el ejercicio no pide base de datos:

```bash
git clone git@github.com:san-tech12/control_inventario.git
cd control_inventario
npm install

echo 'VITE_USE_API=false' > .env
npm run dev:host
```

---

## Script `ec2-setup.sh`

Genera `.env` (front) y `backend/.env` con la IP pública. **No levanta servicios** — solo configura.

```bash
./scripts/ec2-setup.sh 54.123.45.67
```

Variables que escribe:

**Front (`.env` raíz)**

```env
VITE_USE_API=true
VITE_API_URL=http://<IP_PUBLICA>:3001
```

**Backend (`backend/.env`)**

```env
PORT=3001
HOST=0.0.0.0
DATABASE_URL=postgresql://ci:ci@127.0.0.1:5432/control_inventario
JWT_SECRET=cambia-este-secreto-en-produccion
JWT_EXPIRES_IN=8h
CORS_ORIGIN=http://<IP_PUBLICA>:5173,http://localhost:5173
DEMO_PASSWORD=demo
```

Si CORS o `VITE_API_URL` siguen en `localhost`, el navegador desde fuera **falla** aunque la EC2 esté bien.

---

## PostgreSQL y esquema (Docker Compose)

### Servicios y credenciales

| Concepto | Valor |
|----------|--------|
| **Servicio Compose** | `db` |
| **Contenedor** | `ci_postgres` |
| **Imagen** | `postgres:16-alpine` |
| **Volumen** | `ci_pgdata` |
| **Usuario / password / DB** | `ci` / `ci` / `control_inventario` |
| **Puerto en el host** | `127.0.0.1:5432` (mapeado desde el contenedor) |

Fastify **no** va en Compose: corre en el host (`npm run dev`). Por eso `DATABASE_URL` usa `127.0.0.1`, no el hostname `db` (ese hostname solo aplica si la API corriera **dentro** de la red Docker).

### Cómo se crea el esquema

No hay ORM ni herramienta de migraciones (Prisma, Flyway, etc.). El flujo es:

1. **Primer `docker compose up -d`** (volumen `ci_pgdata` vacío): Postgres ejecuta **solo** los SQL montados explícitamente en `docker-compose.yml` (no toda la carpeta `docs/`):

   | Montaje en el contenedor | Archivo en el repo | Qué hace |
   |--------------------------|-------------------|----------|
   | `01_schema.sql` | `docs/10-schema-actualizado.sql` | `CREATE TABLE` base |
   | `02_gaps.sql` | `docs/12-ddl-gaps.sql` | `ALTER TABLE`, gaps vs la app |

   **No se monta** `docs/10-migracion-desde-ddl-07.sql` (migración incremental desde DDL 07; fallaría en BD vacía). Antes de cambiar el compose, revisa: `ls docs/*.sql`.

   > **Orden alfabético:** el init corre los `.sql` de `docker-entrypoint-initdb.d` **por nombre de archivo**. Este repo evita sorpresas renombrando destinos a `01_`, `02_`. Si algún día montas la carpeta entera, usa prefijos de **dos dígitos** (`01-`, `02-`, …): un `9-algo.sql` correría **después** de `12-…` porque `"9" > "1"` como texto.

2. **Arranques siguientes** (volumen ya existe): los `.sql` de init **se omiten en silencio** — sin error, sin log, sin advertencia. Síntoma típico: `docker compose ps` healthy, `psql` conecta, **cero tablas**. Salida: `cd backend && npm run db:reset` y volver a verificar `\dt`.

3. **`cd backend && npm run seed`** (script en `backend/package.json`: `tsx scripts/seed-users.ts`; **no** existe en la raíz): inserta usuarios demo y catálogo. También aplica parches DDL ad hoc en TypeScript (`migrate-produccion`, `migrate-alertas`, `migrate-almacen`). **No** crea el esquema base — asume que el paso 1 ya corrió. Requiere `tsx` (devDependency) → `npm install` en `backend/` sin `--omit=dev`.

4. **Recrear desde cero** (borra datos):

   ```bash
   cd backend && npm run db:reset   # down -v + up -d db
   docker exec -it ci_postgres psql -U ci -d control_inventario -c '\dt'
   npm run seed
   ```

> Las credenciales de Postgres (`ci` / `ci` / `control_inventario`) están fijas en `docker-compose.yml`. El `backend/.env` (`DATABASE_URL`) debe coincidir; `ec2-setup.sh` ya las alinea. Un desajuste no impide el init, pero la API no encontrará tablas o conectará mal.

---

## Nginx (opcional — API detrás del mismo dominio)

Para demo en EC2 suele bastar exponer **3001** y **5173** directamente (ver Security Group). Si montas **Nginx** (puertos 80/443) y quieres que el front llame a `/api/...` en el mismo host:

### Puerto y prefijo de Fastify

- **Puerto:** `3001` (default en `backend/src/config.ts` y `backend/.env`)
- **Rutas:** cada handler declara el path completo con prefijo **`/api`** (p. ej. `/api/health`, `/api/auth/login`). No hay `register(..., { prefix: '/api' })` global.
- El front arma URLs así: `VITE_API_URL` + `/api/ordenes` → `http://<host>:3001/api/ordenes`

### `proxy_pass` — configuración correcta

**Opción A (recomendada)** — upstream **sin** path; Nginx reenvía la URI tal cual (incluye `/api`):

```nginx
location /api/ {
    proxy_pass http://127.0.0.1:3001;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
}
```

**Opción B** — upstream **con** `/api/` al final (equivalente si `location` también es `/api/`):

```nginx
location /api/ {
    proxy_pass http://127.0.0.1:3001/api/;
}
```

**Incorrecto** para este proyecto (quita `/api` y Fastify responde 404):

```nginx
location /api/ {
    proxy_pass http://127.0.0.1:3001/;   # NO — /api/ordenes → /ordenes
}
```

### Front con Nginx en el mismo host

```env
VITE_USE_API=true
VITE_API_URL=http://<IP_PUBLICA>    # sin /api al final; el cliente ya añade /api/...
```

Health check tras Nginx: `GET http://<IP>/api/health` → debe llegar a Fastify como `/api/health`.

Si usas Nginx, abre **80** (y **443** si TLS) en el Security Group; puedes dejar de exponer **3001** al exterior y dejarlo solo en `127.0.0.1`.

---

## Verificación rápida (antes de presentar)

```bash
curl -s http://127.0.0.1:3001/api/health
# Esperado: "ok": true y "db": "ok"

docker exec ci_postgres psql -U ci -d control_inventario -c \
  "SELECT count(*) FROM information_schema.tables WHERE table_schema='public';"
# Esperado: > 0 (si da 0, el init no corrió — ver sección Postgres)

curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:5173/
# Esperado: 200

npm run build    # en la raíz — debe terminar OK
```

---

## Si algo falla

| Síntoma | Causa típica | Qué hacer |
|---------|----------------|-----------|
| `ECONNREFUSED :5432` | Postgres apagado | `docker compose up -d` y esperar healthy |
| Healthy pero **sin tablas** | Volumen viejo; init omitido en silencio | `\dt` en psql → `cd backend && npm run db:reset` → `\dt` otra vez → `npm run seed` |
| API sin DB / login raro | Sin seed tras esquema OK | `cd backend && npm run seed` |
| Esquema desactualizado | Volumen Postgres viejo | `cd backend && npm run db:reset && npm run seed` |
| Front carga pero no API | CORS / URL | `./scripts/ec2-setup.sh <IP>` de nuevo |
| No abre desde otro PC | SG o Vite sin host | Abrir 5173/3001 en SG; usar `npm run dev:host` |
| `npm run build` falla | Error TypeScript | Corregir y volver a build |
| Puerto en uso | Proceso viejo | `ss -tlnp \| grep -E '5173\|3001'` y matar el PID |

---

## Frases para preguntas orales

- “Monorepo lite: Vite en la raíz, Fastify en `/backend`, Postgres con Compose (`db` → `ci_postgres`).”
- “El esquema sale de dos SQL montados explícitos (`01_schema`, `02_gaps`); el init solo corre con volumen vacío.”
- “Si `psql` conecta pero no hay tablas, el volumen saltó el init — `db:reset`.”
- “El seed es `cd backend && npm run seed` (tsx); no hay seed en la raíz del repo.”
- “En demo usamos seed y `GET /api/health` para validar DB.”
- “Todas las rutas API llevan prefijo `/api`; en Nginx el `proxy_pass` no debe quitar ese prefijo.”
- “CORS y `VITE_API_URL` deben usar la IP pública de la EC2, no localhost.”
- “5432 no se expone; solo 22, 3001 y 5173 según el ejercicio (o 80/443 con Nginx).”

---

## Dependencias (resumen)

**Front:** `react`, `react-dom`, `react-router-dom` · Vite + TypeScript (dev).

**Backend:** `fastify`, `@fastify/cors`, `pg`, `jsonwebtoken`, `bcryptjs`, `dotenv`, `zod` · `tsx` (dev).

**Infra:** imagen `postgres:16-alpine` (`docker-compose.yml`).
