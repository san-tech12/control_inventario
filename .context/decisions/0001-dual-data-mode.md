# ADR-0001: Dual data mode (mock in-memory vs API + Postgres)

- **Status:** Accepted
- **Date:** 2026-08-28
- **Deciders:** Semillero team (inferred from codebase)

## Context

The demo must run **without infrastructure** (quick UI walkthrough) and **with a real backend** (OV/compras/producción persisted). The front must not fork into two apps.

Evidence: [`src/api/env.ts`](../../src/api/env.ts) (`VITE_USE_API`), [`src/data/DataStore.tsx`](../../src/data/DataStore.tsx) (branches on `isApiMode()`), [`docs/09-almacenamiento-datos.md`](../../docs/09-almacenamiento-datos.md).

## Decision

Single React app with **`DataStore` as the façade**:

- **Mock mode:** in-memory `createSeed()` state; reload resets.
- **API mode:** `DataStore` calls `src/api/*` modules; Fastify + PostgreSQL hold authoritative state for bridged domains.

Some client-only state (theme, profile extras, dismissed alerts) stays in `localStorage` in both modes.

## Alternatives considered

- **Separate demo and prod frontends** — rejected; duplicate UI maintenance.
- **API-only, no mock** — rejected; demo and local UX require zero-setup mode.

## Consequences

- **Positive:** One UI; toggle via `.env`; gradual API bridge per domain.
- **Negative / cost:** `DataStore` is large; changes must consider both paths.
- **Follow-ups:** Keep [`backend/README.md`](../../backend/README.md) and API modules in sync when adding features.
