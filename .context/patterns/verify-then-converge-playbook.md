# The Verify-then-Converge Loop — Control de Inventario playbook

> **What this is.** The repo-instance half of the review-loop doctrine. The org-wide core —
> the loop, the verdict contract, the adjudication catalog, the operational reviewer layer —
> lives in [`verify-then-converge-core.md`](verify-then-converge-core.md) (kit-managed;
> upgraded by `ai-workflow-scaffold` — don't edit that one). THIS file is repo-owned and
> never touched by upgrades: it holds what only this repo knows. The always-on trigger is
> [`verify-then-converge.mdc`](../../.cursor/rules/verify-then-converge.mdc); the
> pasted-comment triage overlay is
> [`code-review.mdc`](../../.cursor/rules/code-review.mdc).
>
> Grow this file from real loop runs: every refuted finding whose class could recur, every
> incident, every reviewer false positive with a name. A playbook that names specific
> expected false positives pre-adjudicates them for free.

## Reviewer setup and consent

- **Default:** in-house review — user pastes AI reviewer comments; agent runs [`code-review.mdc`](../../.cursor/rules/code-review.mdc).
- **No committed** CodeRabbit/Copilot config in this repo as of 2026-08-28.
- **External bots:** ask once before enabling; demo repo may contain business logic the team treats as internal.

## The gate, and what it does not check

```bash
npm run build                    # tsc + vite build (front)
cd backend && npx tsc --noEmit   # API types only
npm run test:flujo               # optional; mock OV script, not full coverage
```

| Green proves | Does NOT prove |
|---|---|
| TS compiles front + back | Runtime role flows, FEFO edge cases |
| Vite bundles | API mode parity with mock |
| `test:flujo` (if run) | One headless path only |

Pre-existing: no ESLint gate in CI; manual demo script is the acceptance bar ([`docs/11-presentacion-demo.md`](../../docs/11-presentacion-demo.md)).

## Front-load-mandatory subsystems

Full adversarial pass (read callers, both data modes, demo script impact) before merging changes to:

- [`src/data/DataStore.tsx`](../../src/data/DataStore.tsx) — dual-mode façade
- OV / cobro / surtido / montacargas / despacho flows
- Stock location (`estado_ubicacion`, anaquel assignment, FEFO)
- [`backend/src/services/`](../../backend/src/services/) when API mode is affected
- Auth / role routing ([`src/app/router.tsx`](../../src/app/router.tsx), [`src/auth/roles.ts`](../../src/auth/roles.ts))

## This repo's adjudication heuristics

| Class | Verify | Fix shape | Trap |
|---|---|---|---|
| "Use i18n for string" | Grep for i18n lib — none | Skip — Spanish inline is intentional | Reviewer assumes React i18n stack |
| "Fetch in component" | Read file — is it domain state? | Route through DataStore/service | Quick fix breaks mock mode |
| "Stock available" | Check `estado_ubicacion` / reception | Enforce ubicación rules | Demo FEFO breaks |
| "Add unit tests" | Read package.json scripts | Skip or add only if user asked | No test runner in CI today |

## Per-stack finding taxonomy

**Likely true positives:** missing `await`, unguarded optional chain on API responses, secrets in source, role route without guard.

**Expected false positives:** i18n/locale suggestions; "extract to shared hook" on one-off demo pages; performance micro-opts without measured issue.

**Static review cannot see:** cross-role runtime flows, Postgres state after seed, EC2 networking (`dev:host`, security groups), mock vs API behavioral divergence.

## Incidents and convergence history

_2026-08-28 — Playbook seeded at ai-workflow-scaffold install; no loop incidents recorded yet._
