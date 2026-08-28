# Control de Inventario — Tacos de canasta

Borrador funcional en React (Vite + TypeScript) con datos mock alineados al MER/DDL.

## Documentación

Todo lo formal se queda en la carpeta [`docs/`](./docs/):

| Documento | Qué es |
|-----------|--------|
| [`docs/11-presentacion-demo.md`](./docs/11-presentacion-demo.md) | **Guion para presentar mañana** |
| [`docs/14-checklist-aws.md`](./docs/14-checklist-aws.md) | **Checklist EC2 / AWS (arranque, puertos, env)** |
| [`docs/08-implementacion-borrador.md`](./docs/08-implementacion-borrador.md) | Bitácora de lo implementado |
| [`docs/10-schema-actualizado.sql`](./docs/10-schema-actualizado.sql) | Tablas actualizadas (PostgreSQL) |
| [`docs/10-cambios-ddl.md`](./docs/10-cambios-ddl.md) | Qué cambió respecto al DDL 07 |
| [`docs/09-almacenamiento-datos.md`](./docs/09-almacenamiento-datos.md) | Dónde se guardan los datos hoy |
| [`docs/06-modelo-entidad-relacion.pdf`](./docs/06-modelo-entidad-relacion.pdf) | MER inicial |
| [`docs/07-modelo-logico-ddl.pdf`](./docs/07-modelo-logico-ddl.pdf) | DDL inicial |

Índice: [`docs/README.md`](./docs/README.md)

## Documentation (AI-first)

This repo is **AI-first**: the docs are written so Cursor, Claude Code, and Codex can
navigate the codebase and contribute with minimal back-and-forth.

- **[`ARCHITECTURE.md`](ARCHITECTURE.md)** — the canonical system map. Start here.
- **[`AGENTS.md`](AGENTS.md)** — hard constraints for any contributor (human or agent).
- **[`.context/`](.context/)** — engineering memory: vision, constraints, decisions (ADRs), patterns, history.
- **`.cursor/rules/*.mdc`** — always-on + scoped guidance (Cursor native; mirrored for Claude Code via [`CLAUDE.md`](CLAUDE.md)).
- **`openspec/`** — spec-driven change workflow (propose → apply → archive). See [`.context/agents/openspec-workflow.md`](.context/agents/openspec-workflow.md).

When you finish substantial work, emit a `## Context-Update Assessment` (see
[`.cursor/rules/context-maintenance.mdc`](.cursor/rules/context-maintenance.mdc)); the assessment — approved once —
determines which docs get updated. Never update the canonical hubs silently.

## Dónde se guardan los datos (resumen)

- **Modo mock (default):** inventario / órdenes / compras en memoria (`DataStore` + `seed.ts`). Se reinician al recargar.
- **Modo API** (`VITE_USE_API=true`): OV, compras y producción van contra Postgres vía `backend/` (`http://localhost:3001`). Ver [`backend/README.md`](./backend/README.md).
- **Perfil, facturas, tema, sesión, alertas cerradas:** `localStorage` del navegador (persisten al recargar).

Detalle: [`docs/09-almacenamiento-datos.md`](./docs/09-almacenamiento-datos.md) · plan: [`docs/12-plan-backend.md`](./docs/12-plan-backend.md)

## Arranque

```bash
npm install
npm run dev
```

Con API + Postgres:

```bash
docker compose up -d
cd backend && npm install && npm run seed && npm run dev
# otra terminal, raíz del repo:
cp .env.example .env   # VITE_USE_API=true
npm run dev
```

## Despliegue EC2 (AWS)

Resumen para el ejercicio en instancia. Detalle completo: [`docs/14-checklist-aws.md`](./docs/14-checklist-aws.md).

**Repo dedicado:** [`github.com/san-tech12/control_inventario`](https://github.com/san-tech12/control_inventario)

```bash
git clone git@github.com:san-tech12/control_inventario.git
cd control_inventario

chmod +x scripts/ec2-setup.sh
./scripts/ec2-setup.sh <IP_PUBLICA_EC2>

docker compose up -d
cd backend && npm install && npm run seed && npm run dev

# otra terminal (raíz del proyecto):
npm install
npm run dev:host                    # demo en vivo
# o: npm run build && npm run preview:host   # build compilado
```

Abrir `http://<IP_PUBLICA>:5173` · Security Group: **22, 3001, 5173** (no 5432).

## Credenciales demo

Contraseña para todos: `demo`

| Usuario | Rol |
|---------|-----|
| `ana.admin` | Administrador |
| `carlos.compra` | Comprador |
| `patricia.prod` | Encargado de Producción |
| `luis.almacen` | Encargado de Almacén |
| `pedro.picker` | Picker |
| `miguel.monta` | Operador de Montacargas (MC-01, MC-02) |
| `rosa.monta` | Operador de Montacargas (MC-03) |
| `diana.vende` | Vendedor |

## Flujo central (OV · orden de venta / carga)

Listo para demo en vivo. Contraseña: `demo`. En el login, toca los botones **1 · Venta … 5 · Almacén**.

**Importante:** no recargues (F5) al cambiar de rol — los datos viven en memoria. Usa F5 solo para reiniciar el seed.

### Guion corto (≈ 5 min)

| Paso | Usuario | Qué hacer |
|------|---------|-----------|
| 1 | `diana.vende` | *(Opcional)* Nueva OV · Ruta Centro · Enviar a pago. O salta: ya hay **OV-1** por cobrar. |
| 2 | `ana.admin` | **Ingresos · clientes** → Confirmar cobro de OV-1 (o la nueva). Plan FEFO + muelle auto. |
| 3 | `pedro.picker` | Tarjeta **Surtir ahora** → Confirmar surtido. MC se asigna solo. |
| 4 | `miguel.monta` | Iniciar viaje → Finalizar en muelle. |
| 5 | `luis.almacen` | **Torre** → **Cerrar despacho** (libera muelle · factura). |

Prueba automática (sin UI):

```bash
npm run test:flujo
```

## Merma y caducidad (fuera del flujo OV)

| Quién | Qué |
|-------|-----|
| Sistema | Alerta lotes caducados / por caducar |
| `luis.almacen` | **Retiros / caducidad** → baja stock (no se puede surtir caducado) |
| `patricia.prod` | Merma de producción (cocina) |

## Otras mejoras

- Comprador puede dar de alta proveedores (teléfono `55 1234 5678`)
- Costos/cantidades aceptan decimales (`25.5` o `25,5`)
- Admin registra productos + receta → aparecen en Producción
- Insumos incluyen materia prima, empaque (canastas) y equipo (anafres) con campo `tipo`
- Alertas operativas se recalculan al resolver el problema; avisos se marcan con **Enterado / Solucionado**

## Impacto en base de datos (cuando conectes SQL)

Canastas y anafres **no requieren tablas nuevas**. Se usan en el catálogo de insumos (`ingrediente` / `insumo`) con un campo adicional:

```sql
ALTER TABLE ingrediente
  ADD COLUMN tipo VARCHAR(20) NOT NULL DEFAULT 'materia_prima'
  CHECK (tipo IN ('materia_prima', 'empaque', 'equipo'));
```

- Recetas de guisos solo usan `materia_prima`
- Compras, lotes y entradas de almacén siguen igual (`detalle_compra`, `lote_insumo`)
- Empaque/equipo se compran y almacenan en piezas (`pza`)
