# Agent topic index

The map of "where do I look for X" for agents working in Control de Inventario. Keep entries
short and link out — this is an index, not a manual.

## Build / run / verify

See [`.cursor/rules/core-workflow.mdc`](../../.cursor/rules/core-workflow.mdc):

- Install: `npm install` (root) + `cd backend && npm install`
- DB: `docker compose up -d` · seed: `cd backend && npm run seed`
- Dev: `npm run dev` · API: `cd backend && npm run dev`
- EC2/LAN: `npm run dev:host` or `npm run preview:host`
- Verify: `npm run build`, `cd backend && npx tsc --noEmit`, optional `npm run test:flujo`

## Project layout

| Path | Contents |
|---|---|
| [`src/pages/`](../../src/pages/) | Role screens (admin, almacén, comprador, …) |
| [`src/data/`](../../src/data/) | `DataStore`, `seed.ts`, domain types |
| [`src/api/`](../../src/api/) | HTTP client when `VITE_USE_API=true` |
| [`src/app/router.tsx`](../../src/app/router.tsx) | Routes + role guards |
| [`backend/src/`](../../backend/src/) | Fastify routes + services |
| [`docs/`](../../docs/) | MER/DDL, demo script, AWS checklist |

Full map: [`ARCHITECTURE.md`](../../ARCHITECTURE.md).

## Data layer

- **Mock (default):** [`src/data/DataStore.tsx`](../../src/data/DataStore.tsx) + [`src/data/seed.ts`](../../src/data/seed.ts)
- **API:** set `VITE_USE_API=true` → [`src/api/*`](../../src/api/) → Fastify → Postgres
- **Rule:** one façade (`DataStore`); see [ADR 0001](../decisions/0001-dual-data-mode.md)

## Conventions & gotchas

- Hard constraints: [`AGENTS.md`](../../AGENTS.md)
- Forbidden patterns: [`.context/constraints.md`](../constraints.md)
- Always-on rules: [`.cursor/rules/control-inventario-architecture.mdc`](../../.cursor/rules/control-inventario-architecture.mdc)
- UI: Spanish inline — **no i18n keys**
- Terminology: **anaquel** (not "placa") for shelf locations

## Testing

**No unit/integration test suite in CI.** Verify with:

1. `npm run build` (front typecheck + Vite build)
2. `cd backend && npx tsc --noEmit`
3. Optional: `npm run test:flujo` (headless OV script, mock mode)
4. Manual: [`docs/11-presentacion-demo.md`](../../docs/11-presentacion-demo.md)

## Spec-driven development (OpenSpec)

Non-trivial changes are proposed as specs first. Author with `/opsx:propose`, implement with `/opsx:apply`, archive with `/opsx:archive`. Full playbook: [`openspec-workflow.md`](openspec-workflow.md).
