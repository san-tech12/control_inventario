# Plan de paso a backend

Hoja de ruta para migrar el borrador React (mock en memoria) a **API TypeScript + PostgreSQL**, sin romper la demo actual.

Documentos hermanos:

| Doc | Rol |
|-----|-----|
| [`10-schema-actualizado.sql`](./10-schema-actualizado.sql) | DDL base |
| [`12-ddl-gaps.sql`](./12-ddl-gaps.sql) | Parches para alinear DDL con `src/data/types.ts` |
| [`11-presentacion-demo.md`](./11-presentacion-demo.md) | Guion demo |
| [`flujoCentral.ts`](../src/data/flujoCentral.ts) | Semántica de dominio a portar |

**Stack asumido:** PostgreSQL + API TypeScript (Fastify o Express) + JWT. Un monolito; sin microservicios en la primera entrega.

---

## 1. Estado actual → objetivo

```mermaid
flowchart LR
  subgraph hoy [Hoy]
    UI[React_UI]
    DS[DataStore_memoria]
    Seed[seed_ts]
    UI --> DS
    Seed --> DS
  end
  subgraph target [Objetivo]
    UI2[React_UI]
    API[API_TypeScript]
    PG[(PostgreSQL)]
    UI2 -->|HTTP_JSON_JWT| API
    API --> PG
  end
  hoy -.->|migrar_por_fases| target
```

| Hoy | Objetivo |
|-----|----------|
| [`DataStore.tsx`](../src/data/DataStore.tsx) | Servicios de dominio en API |
| [`seed.ts`](../src/data/seed.ts) | Seed SQL / migraciones |
| `localStorage` sesión | JWT |
| F5 reinicia datos | Persistencia real |

---

## 2. Regla de oro

1. **DDL alineado a `types.ts`** antes de exponer endpoints → aplicar [`12-ddl-gaps.sql`](./12-ddl-gaps.sql).
2. **Endpoints = pasos de dominio**, no CRUD ciego. Portar la semántica de `flujoCentral.ts` / `planCarga.ts` / `publicarPlan.ts`.
3. **Cada paso crítico = 1 transacción SQL** (ej. cobro + plan FEFO + ocupar muelle).
4. Mantener `DataStore` hasta que el flag `VITE_USE_API` cubra el flujo OV; luego retirar el mock.

Criterio de aceptación del núcleo: equivalente a `npm run test:flujo` (contado **y** crédito → picker → MC → cerrar despacho).

---

## 3. Flujo OV (contado vs crédito)

```mermaid
sequenceDiagram
  participant V as Vendedora
  participant A as Admin
  participant P as Picker
  participant M as Montacargas
  participant L as Almacen
  V->>A: POST /api/ordenes por_pagar
  alt Contado
    A->>P: POST cobro pagada + plan FEFO
  else Credito
    A->>P: POST autorizar-credito + plan
    Note over A: Cartera pendiente
  end
  P->>M: POST surtir + auto MC
  M->>L: viaje anaquel a muelle
  opt Imprevisto
    M->>A: POST imprevisto
    M->>L: notificacion
  end
  L->>V: POST cerrar-despacho
  opt Cobro cartera
    A->>A: POST cobro desde credito
  end
```

Estados de pago OV:

| `estado_pago` | Significado | Libera plan |
|---------------|-------------|-------------|
| `por_pagar` | Espera Admin | No |
| `credito` | Despacho autorizado; dinero pendiente | Sí |
| `pagada` | Cobro registrado | Sí |

Imprevisto: lo reportan **Montacargas** o **Almacén**; Admin solo **ve** en Cargas en curso.

---

## 4. Contratos HTTP (fase OV)

Prefijo: `/api`. Auth: `Authorization: Bearer <jwt>`.

### Auth y catálogos

| Método | Ruta | Rol | Notas |
|--------|------|-----|-------|
| `POST` | `/api/auth/login` | público | `{ username, password }` → `{ token, usuario }` |
| `GET` | `/api/me` | autenticado | Perfil |
| `GET` | `/api/productos` | roles venta/admin/… | Catálogo activo |
| `GET` | `/api/distribuidores` | venta/admin/almacén | |
| `GET` | `/api/muelles` | almacén/admin | Estado libre/ocupado |

### Órdenes de venta (dominio)

| Paso | Función pura (hoy) | Endpoint | Rol |
|------|--------------------|----------|-----|
| Crear OV | `crearOrdenVenta` | `POST /api/ordenes` | Vendedor |
| Listar / detalle | — | `GET /api/ordenes`, `GET /api/ordenes/:id` | según rol |
| Cobro (contado o cartera) | `pagarOrden` | `POST /api/ordenes/:id/cobro` | Admin |
| Autorizar crédito | `autorizarCreditoOrden` | `POST /api/ordenes/:id/autorizar-credito` | Admin |
| Plan fallback | `publicarPlanSurtido` | `POST /api/ordenes/:id/plan` | Admin / Almacén |
| Surtir | `surtirOrden` | `POST /api/ordenes/:id/surtir` | Picker |
| Cerrar despacho | `finalizarEnRuta` / `cerrarDespacho` | `POST /api/ordenes/:id/cerrar-despacho` | Almacén |
| Imprevisto | `reportarImprevistoCarga` | `POST /api/ordenes/:id/imprevisto` | MC / Almacén |

Body mínimo `POST /api/ordenes`:

```json
{
  "id_distribuidor": 1,
  "productos": [
    { "id_producto": 1, "cantidad": 30, "tipo_precio": "menudeo" }
  ],
  "contacto": { "nombre": "…", "telefono": "55…" },
  "condiciones": { "texto": "Crédito 10 días", "dias": 10 },
  "pago": { "nombre": "…", "clabe": "18digitos", "referencia": "…" },
  "soporte": null
}
```

Tras cobro o crédito: el servidor publica plan FEFO, asigna `id_muelle` y notifica (misma semántica que hoy).

### Movimientos montacargas

| Método | Ruta | Rol |
|--------|------|-----|
| `GET` | `/api/movimientos` | MC / Almacén |
| `POST` | `/api/movimientos/:id/iniciar` | MC |
| `POST` | `/api/movimientos/:id/finalizar` | MC |

La auto-asignación de MC ocurre **dentro** de `POST .../surtir` (como `autoAsignarTrasSurtido`).

---

## 5. Capas backend recomendadas

```text
api/
  auth/          login JWT, guards por rol
  ordenes/       crear, cobro, credito, plan, surtir, cerrar, imprevisto
  movimientos/   iniciar / finalizar viaje
  catalogos/     productos, distribuidores, muelles, …
  shared/        db pool, errores, tipos
```

- **Portar lógica:** empezar por copiar/adaptar `flujoCentral.ts`, `planCarga.ts`, `publicarPlan.ts`, `asignarViaje.ts` a servicios con acceso SQL (misma batería de asserts que `test:flujo`).
- **Adjuntos:** a corto plazo `TEXT`/`BYTEA`; a medio plazo object storage (S3-compatible). No depender de data-URL gigantes en producción.
- **Passwords:** hash (bcrypt/argon2); el seed demo puede migrar con hash de `demo`.

---

## 6. Fases de implementación (orden fijo)

| Fase | Qué | Hecho cuando |
|------|-----|--------------|
| **0** | Aplicar [`12-ddl-gaps.sql`](./12-ddl-gaps.sql) (+ seed usuarios demo) | Schema = `types.ts` en OV/muelles/precios |
| **1** | Auth JWT + GET catálogos | Login API + productos/distribuidores |
| **2** | Flujo OV completo (tabla de endpoints) | Test HTTP ≈ `test:flujo` (cobro + crédito) |
| **3** | Frontend: `apiClient` + `VITE_USE_API` | OV demo funciona contra API sin reescribir pantallas |
| **4** | Compra / egresos | API + puente UI (`src/api/compras.ts` + DataStore) |
| **5** | Producción / ubicar / retiros / conteo | API + puente UI (prod + `POST /api/retiros` + `/api/conteos`) |
| **6** | Alertas: polling + notificaciones API | `GET/POST /api/notificaciones`, polling 30s; `buildAlerts` sigue en cliente con datos API |

**No hacer aún:** microservicios; reescritura masiva de UI; borrar DataStore antes de fase 3.

---

## 7. Frontend: puente sin big-bang

1. Crear `src/api/client.ts` (fetch + token).
2. En `DataStore`, si `import.meta.env.VITE_USE_API === 'true'`, las mutaciones OV llaman a la API; si no, comportamiento actual.
3. Misma forma de resultado `{ ok, error }` para no tocar páginas.

---

## 8. Flujos posteriores (resumen)

**Compra:** comprador crea → Admin paga → tránsito → Almacén recibe (lote + anaquel).  
Endpoints: `POST /api/compras`, `/cobro`, `/transito`, `/recibir` (+ GET bundle).

**Producción:** nueva prod (insumos FEFO) → cierre (merma, caducidad, etiqueta) → liberar → Almacén ubica → `ubicado`.  
Endpoints: `POST /api/produccion`, `/merma`, `/api/lotes-producto/:id/{caducidad,etiqueta,liberar,ubicar}`.

**Producción:** nueva prod (insumos FEFO) → cierre (merma, caducidad, etiqueta) → liberar → Almacén ubica → `ubicado`.  
Endpoints: `POST /api/produccion`, `/merma`, `/api/lotes-producto/:id/{caducidad,etiqueta,liberar,ubicar}`.

**Almacén (retiros / conteo):** `POST /api/retiros`, `GET/POST /api/conteos`, `GET /api/mermas`.

**Alertas (fase 6):** notificaciones persistidas en Postgres; el panel hace polling cada 30s (`refreshFromApi`). Las alertas operativas (`buildAlerts`) se calculan en el cliente a partir del estado sincronizado.

---

## 9. Checklist de arranque (equipo backend)

- [ ] Postgres local / Docker con `10-schema-actualizado.sql`
- [ ] Aplicar `12-ddl-gaps.sql`
- [x] Seed usuarios (`ana.admin`, `diana.vende`, …) password hasheado
- [x] Carpeta [`backend/`](../backend/README.md) (Fastify + health + login + catálogos GET)
- [x] Portar `crearOrdenVenta` → `pagarOrden` → `autorizarCreditoOrden` → `surtirOrden` → viaje → `finalizarEnRuta`
- [ ] Test de integración espejo de `scripts/probar-flujo-central.ts`
- [x] Documentar variables: `DATABASE_URL`, `JWT_SECRET`, `CORS_ORIGIN`
- [x] Activar `VITE_USE_API` en el frontend cuando fase 2 esté verde

Arranque front + API:

```bash
# terminal 1
cd backend && npm run dev

# terminal 2
cd control_inventario
cp .env.example .env   # VITE_USE_API=true
npm run dev
```

Sin `VITE_USE_API` (o `false`) el front sigue en mock DataStore.

Backend solo:

```bash
docker compose up -d
cd backend && npm install && npm run seed && npm run dev
```

---

## 10. Huecos DDL (detalle)

Ver script ejecutable: [`12-ddl-gaps.sql`](./12-ddl-gaps.sql).

Principales faltantes vs la app:

- `OrdenCarga`: `credito` en pago; contacto OV; condiciones; imprevisto; `id_muelle`
- `Producto`: `precio_mayoreo` / `precio_menudeo` (retirar dependencia de un solo `precio_unitario`)
- `SolicitudCarga`: `tipo_precio`, `precio_aplicado`
- Tablas **`Muelle`** y **`PlanLineaCarga`**
- `Distribuidor`: campos de ficha + `id_muelle`
- `Merma.origen`: incluir `almacen`
- `LoteProducto`: `merma_revisada`, `etiqueta_generada`

Tras los gaps, conviene fusionar el parche en una próxima revisión de `10-schema-actualizado.sql` (crear-desde-cero).
