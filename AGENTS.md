# Control de Inventario — Agent guide

Control de Inventario is a functional inventory demo: React/Vite front, Fastify API, PostgreSQL — aligned to MER/DDL for a tacos warehouse operation.

**Start here:** [`ARCHITECTURE.md`](ARCHITECTURE.md) for the full system overview, file map, and documentation navigation.

## Stack (read once)

| Area | Fact |
| --- | --- |
| Platform | Web SPA + Node API + PostgreSQL (Docker Compose) |
| Languages | TypeScript (front `src/`, back `backend/src/`) |
| Runtime / package manager | Node.js 20+ · **npm** (separate installs in root and `backend/`) |
| Build / run | Front: `npm run dev` / `npm run build` · Back: `cd backend && npm run dev` · DB: `docker compose up -d` |
| Data | **Mock:** `DataStore` + `seed.ts` · **API:** `src/api/*` when `VITE_USE_API=true` → Fastify → Postgres |
| UI / forms / nav | React Router role routes · shared components in `src/components/` · Spanish copy inline (no i18n) |
| i18n | **Not implemented** — do not add i18n keys unless the team requests it |
| Secrets | `.env`, `backend/.env` (never commit); copy from `*.example` |

## Hard constraints

Violations are bugs.

1. **Respect dual data mode.** Feature logic that mutates domain state belongs in `DataStore` (mock) and/or `backend/src/services/` (API). Pages call store/API modules — not ad-hoc fetches. → [ADR 0001](.context/decisions/0001-dual-data-mode.md)
2. **Never commit secrets** (`.env*`, tokens). Only `*.example` templates are tracked. → [`.context/constraints.md`](.context/constraints.md)
3. **Do not bypass role routing.** New screens need a route in [`src/app/router.tsx`](src/app/router.tsx) and a role entry in [`src/auth/roles.ts`](src/auth/roles.ts) when applicable.
4. **Stock is vendible only when ubicado** (production lots) or received into anaquel (insumos) — match existing `estado_ubicacion` / reception flows; do not invent shortcuts.
5. **Never bump versions or cut a release proactively.** The developer asks explicitly.
6. **Don't silently update docs.** After substantial work, emit a `## Context-Update Assessment` and prompt once. → [`.cursor/rules/context-maintenance.mdc`](.cursor/rules/context-maintenance.mdc)

## More guidance

→ [`.context/agents/README.md`](.context/agents/README.md) — topic index (build/run, data layer, testing, conventions).

Always-on rules (mirrored for Claude Code in [`CLAUDE.md`](CLAUDE.md)):

<!-- aiscaffold:rules-list:start -->
- [`control-inventario-architecture.mdc`](.cursor/rules/control-inventario-architecture.mdc) — Always-on architecture context
- [`context-maintenance.mdc`](.cursor/rules/context-maintenance.mdc) — Context maintenance / doc orchestration
- [`core-workflow.mdc`](.cursor/rules/core-workflow.mdc) — Core workflow
- [`git-workflow.mdc`](.cursor/rules/git-workflow.mdc) — Git workflow
- [`verify-then-converge.mdc`](.cursor/rules/verify-then-converge.mdc) — Verify-then-converge (AI-review loop)
<!-- aiscaffold:rules-list:end -->
