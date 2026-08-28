# Project Context

> Read by OpenSpec when generating change artifacts. Keep it short and link to the
> canonical docs instead of duplicating them. Source of truth for architecture is
> [`ARCHITECTURE.md`](../ARCHITECTURE.md); for invariants, [`AGENTS.md`](../AGENTS.md)
> and [`.cursor/rules/control-inventario-architecture.mdc`](../.cursor/rules/control-inventario-architecture.mdc).

## Purpose

Control de Inventario is a semillero demo of warehouse inventory for tacos: multi-role SPA covering OV → cobro → surtido → montacargas → muelle, plus compras, producción, and anaquel placement. Correctness-critical flows for specs: **OV authorization/cobro**, **FEFO surtido**, **forklift trip to dock**, **purchase reception with anaquel**, **production lot ubicación** before vendible stock.

## Tech Stack

- **Platform / language**: Web SPA + Node API + PostgreSQL (Docker) · TypeScript (front + backend).
- **Data**: Mock `DataStore`/`seed.ts` OR `VITE_USE_API=true` → `src/api/*` → Fastify 5 → Postgres 16.
- **State / UI / nav**: React 19 + Vite 6 + React Router 7; role routes in `src/app/router.tsx`; Spanish copy inline (no i18n).
- **Secrets / config**: `.env` and `backend/.env` (gitignored); copy from `*.example` only — never commit secrets.

## Project Conventions

- Domain mutations via `DataStore` (mock) and/or `backend/src/services/` (API) — not ad-hoc fetch in pages.
- Respect dual data mode — see [ADR 0001](../.context/decisions/0001-dual-data-mode.md).
- New screens need routes in `src/app/router.tsx` and role entries when applicable.
- Stock rules: production lots must be ubicados; insumos received to anaquel before vendible.
- **Commits**: Conventional Commits (`type(scope): subject`). Never bump versions or cut a release proactively.

## Constraints & Domain Notes

- Full forbidden-pattern list: [`.context/constraints.md`](../.context/constraints.md). Durable decisions: [`.context/decisions/`](../.context/decisions/).
- Role-based access is demo-level (JWT + role switch), not enterprise IAM.
- [`docs/10-schema-actualizado.sql`](../docs/10-schema-actualizado.sql) is the DDL reference for API changes.

## Key Commands

```bash
npm install && cd backend && npm install
docker compose up -d && cd backend && npm run seed
npm run dev                              # front (mock or API per .env)
cd backend && npm run dev                # API :3001
npm run build                            # verify front
cd backend && npx tsc --noEmit           # verify API types
npm run test:flujo                       # optional mock flow script
```

## OpenSpec Workflow

Spec-driven development runs on the OpenSpec CLI (`core` profile, `spec-driven`
schema). Author changes with `/opsx:propose`, implement with `/opsx:apply`, and
finish with `/opsx:archive`. Full playbook (when to use it, conventions, how it
relates to `.context/`): [`.context/agents/openspec-workflow.md`](../.context/agents/openspec-workflow.md).
