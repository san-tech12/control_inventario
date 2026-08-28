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

- **Repo:** `git@github.com:san-tech12/control-inventario.git`
- **Rama:** `main`
- **Carpeta tras clonar:** `control-inventario/` (raíz del proyecto)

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
| 3001 | API | 0.0.0.0/0 o red del ejercicio |
| 5173 | Vite (dev / preview) | igual |
| 5432 | Postgres | **no abrir** a internet |

---

## Arranque completo (recomendado)

Sustituye `<IP_PUBLICA>` por la IP elástica de la EC2 (o usa el script del paso 1).

```bash
git clone git@github.com:san-tech12/control-inventario.git
cd control-inventario

# 1) Generar .env con la IP pública (evita dejar localhost por error)
chmod +x scripts/ec2-setup.sh
./scripts/ec2-setup.sh <IP_PUBLICA>
# En la misma EC2 puedes obtener la IP así:
# ./scripts/ec2-setup.sh $(curl -s http://169.254.169.254/latest/meta-data/public-ipv4)

# 2) Postgres
docker compose up -d
docker compose ps       # debe verse healthy

# 3) API (terminal 1)
cd backend
npm install
npm run seed
npm run dev             # deja abierta

# 4) Front (terminal 2, raíz del proyecto)
cd ..                   # control-inventario/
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
git clone git@github.com:san-tech12/control-inventario.git
cd control-inventario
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

## Verificación rápida (antes de presentar)

```bash
curl -s http://127.0.0.1:3001/api/health
# Esperado: "ok": true y "db": "ok"

curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:5173/
# Esperado: 200

npm run build    # en la raíz — debe terminar OK
```

---

## Si algo falla

| Síntoma | Causa típica | Qué hacer |
|---------|----------------|-----------|
| `ECONNREFUSED :5432` | Postgres apagado | `docker compose up -d` y esperar healthy |
| API sin DB / login raro | Sin seed | `cd backend && npm run seed` |
| Front carga pero no API | CORS / URL | `./scripts/ec2-setup.sh <IP>` de nuevo |
| No abre desde otro PC | SG o Vite sin host | Abrir 5173/3001 en SG; usar `npm run dev:host` |
| `npm run build` falla | Error TypeScript | Corregir y volver a build |
| Puerto en uso | Proceso viejo | `ss -tlnp \| grep -E '5173\|3001'` y matar el PID |

---

## Frases para preguntas orales

- “Monorepo lite: Vite en la raíz, Fastify en `/backend`, Postgres con Compose.”
- “En demo usamos seed y `GET /api/health` para validar DB.”
- “CORS y `VITE_API_URL` deben usar la IP pública de la EC2, no localhost.”
- “5432 no se expone; solo 22, 3001 y 5173 según el ejercicio.”

---

## Dependencias (resumen)

**Front:** `react`, `react-dom`, `react-router-dom` · Vite + TypeScript (dev).

**Backend:** `fastify`, `@fastify/cors`, `pg`, `jsonwebtoken`, `bcryptjs`, `dotenv`, `zod` · `tsx` (dev).

**Infra:** imagen `postgres:16-alpine` (`docker-compose.yml`).
