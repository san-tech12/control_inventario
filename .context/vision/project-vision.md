# Project Vision — Control de Inventario

> The durable "why" behind Control de Inventario. Agents read this to weigh trade-offs the way
> the team would. Keep it stable; it changes far less often than architecture.

## Problem

> **Drafted from facts.** Source: [`README.md`](../../README.md), [`docs/08-implementacion-borrador.md`](../../docs/08-implementacion-borrador.md).

A tacos warehouse operation needs a **walkthroughable demo** of inventory control: sales orders (OV), purchasing, production lots, anaquel placement, FEFO picking, forklift trips to the dock, and role-specific views — aligned to a MER/DDL the semillero can present and extend.

## What it is

Control de Inventario is a functional React/Vite + Fastify + PostgreSQL demo for inventory control in a tacos warehouse, with mock mode for zero-setup demos and API mode for persisted flows.

## Principles / non-negotiables

> **Drafted from facts.**

- **Demo fidelity over feature breadth** — flows in [`docs/11-presentacion-demo.md`](../../docs/11-presentacion-demo.md) must stay coherent end-to-end.
- **Dual data mode must stay unified** — one UI; mock and API share `DataStore` (ADR 0001).
- **Domain rules beat shortcuts** — stock location, FEFO, and role gates are not optional.
- **No silent doc drift** — context updates go through the assessment workflow.

## Out of scope

> **Drafted from facts.**

- Production-grade auth, billing, or multi-tenant SaaS.
- Full i18n / localization layer (UI is Spanish inline).
- Replacing [`docs/`](../../docs/) MER/DDL artifacts with generated-only docs.
- Automated CI test suite (verification is build + manual demo script today).

> **Stub — team conversation needed.** Whether this demo graduates to a production system, and which domains must be API-only first.

## Success looks like

> **Drafted from facts.**

- A presenter can run the demo script without infrastructure (mock) or on EC2 with Postgres (API).
- New contributors (human or agent) orient from [`ARCHITECTURE.md`](../../ARCHITECTURE.md) in one pass.
- `npm run build` and backend `tsc --noEmit` stay green after changes.
