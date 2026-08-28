# Constraints — forbidden patterns & hard-won incidents

Append-only memory of patterns that broke production, lint, or the build — so future
agents (and humans) don't repeat them. Add an entry under the relevant `### <area>`
heading whenever a session hits one. Don't delete entries unless an ADR explicitly
supersedes them. When this file passes ~250 lines or ~10 entries, split it per the
progressive-disclosure rule in `context-maintenance.mdc`.

Each entry should read:

```markdown
### <area>

**Forbidden: <short name>**
- **What:** the pattern that bit us.
- **Why:** the failure it caused (with the symptom/error if memorable).
- **Instead:** the correct approach.
- **Seen:** <date> — <one-line context / PR>.
```

---

### Data layer

**Forbidden: mutating domain state outside DataStore / backend services**
- **What:** pages or components calling `fetch` directly, or duplicating stock/OV logic ad hoc.
- **Why:** mock and API modes diverge; bugs appear only in one mode.
- **Instead:** extend [`src/data/DataStore.tsx`](../src/data/DataStore.tsx) and/or [`backend/src/services/`](../backend/src/services/); branch on `isApiMode()` from [`src/api/env.ts`](../src/api/env.ts).
- **Seen:** 2026-08-28 — dual-mode architecture (ADR 0001).

**Forbidden: treating unlocated production lots as vendible stock**
- **What:** skipping `estado_ubicacion` / reception flows when showing or moving inventory.
- **Why:** breaks FEFO and demo script (lote must be on anaquel before surtido).
- **Instead:** follow existing ubicación + recepción paths in almacén/producción pages.
- **Seen:** 2026-08-28 — domain rules in [`docs/08-implementacion-borrador.md`](../docs/08-implementacion-borrador.md).

### Secrets & config

**Forbidden: hardcoded secrets / tokens / machine paths**
- **What:** committing an API key, token, or absolute local path in source.
- **Why:** leaks credentials; breaks on other machines/CI.
- **Instead:** read from env/config; commit only `*.example` templates.
- **Seen:** baseline rule.

### Documentation

**Forbidden: silently editing project docs**
- **What:** changing `ARCHITECTURE.md` / `AGENTS.md` / `.context/**` without being asked.
- **Why:** doc churn the maintainer didn't approve; drifts the triple-hub.
- **Instead:** emit the `## Context-Update Assessment`, prompt once, then apply. See `context-maintenance.mdc`.
- **Seen:** baseline rule.
