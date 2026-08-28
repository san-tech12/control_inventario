# Control de Inventario — Architecture

> **Canonical map of the system.** This is the entry point for humans and agents.
> [`AGENTS.md`](AGENTS.md) (hard constraints) and
> [`.cursor/rules/control-inventario-architecture.mdc`](.cursor/rules/control-inventario-architecture.mdc)
> (always-on reminders) must agree with this file.

## What Control de Inventario is

> **Drafted from facts.** Source: [`README.md`](README.md), [`src/app/router.tsx`](src/app/router.tsx), [`docs/08-implementacion-borrador.md`](docs/08-implementacion-borrador.md).

Demo funcional de **control de inventario** para operación de tacos (semillero). Es una SPA React con roles (admin, comprador, producción, almacén, picker, montacargas, vendedor) que cubre el flujo **OV (orden de venta/carga) → cobro → surtido → montacargas → muelle → despacho**, más compras, producción, ubicación en **anaqueles**, mapa en planta y reportes.

Flujos críticos para la demo: **cobro/autorización de OV**, **surtido FEFO**, **viaje montacargas a muelle**, **recepción de compras con anaquel**, **ubicación de lote de producción** antes de stock vendible.

## Stack

| Area | Technology |
| --- | --- |
| **Platform** | Web SPA (Vite dev/preview) + Node HTTP API + PostgreSQL 16 (Docker Compose) |
| **Languages** | TypeScript (front + backend) |
| **Front** | React 19, React Router 7, Vite 6 |
| **Back** | Fastify 5, `pg`, JWT, Zod, bcryptjs |
| **Version** | 0.1.0 |
| **Package manager** | npm (root + `backend/`) |
| **Runtime** | Node.js 20+ (local dev tested on newer Node) |
| **Data (front)** | Mock: [`src/data/DataStore.tsx`](src/data/DataStore.tsx) + [`src/data/seed.ts`](src/data/seed.ts). API: [`src/api/*`](src/api/) when `VITE_USE_API=true` |
| **UI / nav** | Role-based routes in [`src/app/router.tsx`](src/app/router.tsx); layout in [`src/components/AppLayout.tsx`](src/components/AppLayout.tsx) |
| **i18n** | None — UI copy in Spanish inline in components |
| **Secrets** | `.env` / `backend/.env` (gitignored); templates in `.env.example`, `backend/.env.example` |

## System overview

> **Drafted from facts.**

```mermaid
flowchart LR
  subgraph browser [Browser]
    SPA[React SPA]
    LS[localStorage session theme alerts]
  end
  subgraph modes [Data mode]
    Mock[DataStore plus seed in memory]
    API[src/api HTTP client]
  end
  subgraph server [Backend optional]
    Fastify[Fastify API :3001]
    PG[(PostgreSQL :5432)]
  end
  SPA --> Mock
  SPA --> API
  API --> Fastify
  Fastify --> PG
  SPA --> LS
```

- **Mock mode (default without API env):** all domain state in memory via `DataStore`; resets on full page reload.
- **API mode:** `DataStore` delegates to REST endpoints; Postgres is source of truth for OV, compras, producción (see [`docs/09-almacenamiento-datos.md`](docs/09-almacenamiento-datos.md)).
- **Hybrid persistence:** profile, theme, dismissed alerts, some facturas → `localStorage` even in API mode.

## Module / file map

```text
control_inventario/
├── src/                    # React SPA
│   ├── app/router.tsx      # Routes per role (admin, almacén, …)
│   ├── auth/               # AuthContext, roles, login session
│   ├── api/                # HTTP client + domain API modules (API mode)
│   ├── data/               # DataStore, seed, domain logic (mock + shared)
│   ├── pages/              # Screens grouped by role (admin/, almacen/, …)
│   ├── components/         # Shared UI (Modal, ListFilter, badges, …)
│   └── styles/global.css   # Design tokens, btn-* hierarchy
├── backend/                # Fastify API
│   ├── src/routes/         # REST routes (ordenes, compras, produccion, …)
│   ├── src/services/       # Business logic
│   └── scripts/seed-users.ts
├── docs/                   # MER/DDL, demo script, AWS checklist
├── docker-compose.yml      # Postgres 16 + schema init
└── scripts/                # ec2-setup.sh, probar-flujo-central, publish-github
```

Formal DDL: [`docs/10-schema-actualizado.sql`](docs/10-schema-actualizado.sql). Domain types: [`src/data/types.ts`](src/data/types.ts).

## Key patterns

| Pattern | Where | Notes |
| --- | --- | --- |
| Dual data mode (mock/API) | [`src/api/env.ts`](src/api/env.ts), [`DataStore.tsx`](src/data/DataStore.tsx) | See ADR [0001](.context/decisions/0001-dual-data-mode.md) |
| Role-based routing | [`src/auth/roles.ts`](src/auth/roles.ts), [`router.tsx`](src/app/router.tsx) | Each role has home + feature pages |
| Button hierarchy | [`src/styles/global.css`](src/styles/global.css) | `btn-primary`, `btn-nav`, `btn-secondary`, `btn-ghost` |
| ListFilter + chips | [`src/components/ListFilter.tsx`](src/components/ListFilter.tsx) | Admin catalog/list pages |
| FEFO / plan de carga | [`src/data/planCarga.ts`](src/data/planCarga.ts), [`reposicion.ts`](src/data/reposicion.ts) | Warehouse picking logic |
| Anaquel terminology | UI + [`src/data/tarimas.ts`](src/data/tarimas.ts) | Stock location label; not “placa” |

Pattern docs accrete under [`.context/patterns/`](.context/patterns/) as features mature.

## Documentation navigation

This table is the **hub** of the triple-hub topology. It is kept in sync by
`ai-workflow-scaffold` — do not hand-edit between the markers; run
`ai-workflow-scaffold validate` after changing the installed rule set.

<!-- aiscaffold:rules-table:start -->
| Guidance | Rule | Always-on |
|---|---|---|
| Always-on architecture context | [`control-inventario-architecture.mdc`](.cursor/rules/control-inventario-architecture.mdc) | yes |
| Context maintenance / doc orchestration | [`context-maintenance.mdc`](.cursor/rules/context-maintenance.mdc) | yes |
| Core workflow | [`core-workflow.mdc`](.cursor/rules/core-workflow.mdc) | yes |
| Git workflow | [`git-workflow.mdc`](.cursor/rules/git-workflow.mdc) | yes |
| Verify-then-converge (AI-review loop) | [`verify-then-converge.mdc`](.cursor/rules/verify-then-converge.mdc) | yes |
| Code review (repo overlay) | [`code-review.mdc`](.cursor/rules/code-review.mdc) | on-request |
<!-- aiscaffold:rules-table:end -->

### Engineering memory (`.context/`)

| Topic | Path |
|---|---|
| Project vision | [`.context/vision/project-vision.md`](.context/vision/project-vision.md) |
| Constraints (forbidden patterns) | [`.context/constraints.md`](.context/constraints.md) |
| Decisions / ADRs | [`.context/decisions/`](.context/decisions/) |
| Patterns (deep dives) | [`.context/patterns/`](.context/patterns/) |
| History | [`.context/history.md`](.context/history.md) |
| Agent topic index | [`.context/agents/README.md`](.context/agents/README.md) |

## When working on…

| Task | Read first |
| --- | --- |
| New admin list/catalog screen | [`ProductosPage.tsx`](src/pages/admin/ProductosPage.tsx), [`ListFilter`](src/components/ListFilter.tsx), [`docs/13-como-pedir-cambios.md`](docs/13-como-pedir-cambios.md) |
| OV / surtido / montacargas flow | [`docs/11-presentacion-demo.md`](docs/11-presentacion-demo.md), [`src/data/flujoCentral.ts`](src/data/flujoCentral.ts) |
| API + Postgres integration | [`backend/README.md`](backend/README.md), [`docs/12-plan-backend.md`](docs/12-plan-backend.md) |
| Mapa / bodegas / anaqueles | [`MapaPlantaPage.tsx`](src/pages/admin/MapaPlantaPage.tsx), [`BodegasPage.tsx`](src/pages/admin/BodegasPage.tsx) |
| EC2 / AWS demo deploy | [`docs/14-checklist-aws.md`](docs/14-checklist-aws.md), [`scripts/ec2-setup.sh`](scripts/ec2-setup.sh) |
| OpenSpec change | [`.context/agents/openspec-workflow.md`](.context/agents/openspec-workflow.md), [`openspec/project.md`](openspec/project.md) |
