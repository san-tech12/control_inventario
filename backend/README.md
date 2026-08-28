# Control de Inventario — API (fases 0–6)

Scaffold TypeScript + Fastify + PostgreSQL. Sigue [`docs/12-plan-backend.md`](../docs/12-plan-backend.md).

## Arranque

```bash
docker compose up -d          # desde la raíz del repo
cd backend && cp .env.example .env
npm install && npm run seed && npm run dev
```

Password demo: `demo`. Usa **`http://localhost:3001`**.

Front con API: en la raíz del repo, `.env` con `VITE_USE_API=true` y `VITE_API_URL=http://localhost:3001`, luego `npm run dev`.

## Flujo compra (fase 4)

```bash
TOKEN_C=$(curl -s -X POST http://localhost:3001/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"username":"carlos.compra","password":"demo"}' | jq -r .token)

C=$(curl -s -X POST http://localhost:3001/api/compras \
  -H "Authorization: Bearer $TOKEN_C" -H 'Content-Type: application/json' \
  -d '{
    "id_proveedor": 1,
    "lineas": [{"id_ingrediente": 1, "cantidad": 50, "costo_unitario": 12.5}],
    "fecha_estimada_llegada": "2026-08-20"
  }')
ID=$(echo "$C" | jq -r .compra.id_compra)

TOKEN_A=$(curl -s -X POST http://localhost:3001/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"username":"ana.admin","password":"demo"}' | jq -r .token)
curl -s -X POST "http://localhost:3001/api/compras/$ID/cobro" \
  -H "Authorization: Bearer $TOKEN_A" \
  -H 'Content-Type: application/json' \
  -d '{"marcar_en_transito": true}' | jq
```

## Flujo producción (fase 5)

Requiere stock de Papa (recibir una compra primero). Producto demo: `Taco papa` (`id_producto` 1).

```bash
TOKEN_P=$(curl -s -X POST http://localhost:3001/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"username":"patricia.prod","password":"demo"}' | jq -r .token)

P=$(curl -s -X POST http://localhost:3001/api/produccion \
  -H "Authorization: Bearer $TOKEN_P" -H 'Content-Type: application/json' \
  -d '{"id_producto": 1, "cantidad_producida": 10}')
PID=$(echo "$P" | jq -r .produccion.id_produccion)
LID=$(echo "$P" | jq -r .id_lote_producto)

curl -s -X POST "http://localhost:3001/api/produccion/$PID/merma" \
  -H "Authorization: Bearer $TOKEN_P" -H 'Content-Type: application/json' \
  -d '{"cantidad": 0}' | jq

curl -s -X POST "http://localhost:3001/api/lotes-producto/$LID/caducidad" \
  -H "Authorization: Bearer $TOKEN_P" -H 'Content-Type: application/json' \
  -d '{"fecha_caducidad": "2026-08-20"}' | jq

curl -s -X POST "http://localhost:3001/api/lotes-producto/$LID/etiqueta" \
  -H "Authorization: Bearer $TOKEN_P" | jq

curl -s -X POST "http://localhost:3001/api/lotes-producto/$LID/liberar" \
  -H "Authorization: Bearer $TOKEN_P" | jq

TOKEN_L=$(curl -s -X POST http://localhost:3001/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"username":"luis.almacen","password":"demo"}' | jq -r .token)
curl -s -X POST "http://localhost:3001/api/lotes-producto/$LID/ubicar" \
  -H "Authorization: Bearer $TOKEN_L" -H 'Content-Type: application/json' \
  -d '{"id_tarima": 1}' | jq
```

## Notificaciones (fase 6)

```bash
TOKEN_A=$(curl -s -X POST http://localhost:3001/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"username":"ana.admin","password":"demo"}' | jq -r .token)

curl -s -X POST http://localhost:3001/api/notificaciones \
  -H "Authorization: Bearer $TOKEN_A" -H 'Content-Type: application/json' \
  -d '{"rol_destino":"Encargado de Almacén","mensaje":"Revisar anaquel F-001","href":"/almacen/retiros"}' | jq

TOKEN_L=$(curl -s -X POST http://localhost:3001/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"username":"luis.almacen","password":"demo"}' | jq -r .token)
curl -s http://localhost:3001/api/notificaciones \
  -H "Authorization: Bearer $TOKEN_L" | jq

NID=$(curl -s http://localhost:3001/api/notificaciones \
  -H "Authorization: Bearer $TOKEN_L" | jq -r '.notificaciones[0].id_notificacion')
curl -s -X POST "http://localhost:3001/api/notificaciones/$NID/leida" \
  -H "Authorization: Bearer $TOKEN_L" | jq
```

El panel del front hace polling cada 30s (`refreshFromApi`). Las alertas operativas siguen calculándose en `alerts.ts` con datos sincronizados.

## Endpoints

### Auth / catálogos
| Método | Ruta | Rol |
|--------|------|-----|
| POST | `/api/auth/login` | público |
| GET | `/api/me`, `/api/productos`, `/api/distribuidores`, `/api/muelles` | JWT |
| GET | `/api/montacargas`, `/api/lotes-producto`, `/api/proveedores`, `/api/ingredientes`, `/api/tarimas`, `/api/lotes-insumo`, `/api/usuarios` | JWT |

### Órdenes (fase 2)
| Método | Ruta | Rol |
|--------|------|-----|
| POST | `/api/ordenes` | Vendedor, Admin |
| GET | `/api/ordenes`, `/api/ordenes/:id` | JWT |
| POST | `/api/ordenes/:id/cobro` | Admin |
| POST | `/api/ordenes/:id/autorizar-credito` | Admin |
| POST | `/api/ordenes/:id/plan` | Admin, Almacén |
| POST | `/api/ordenes/:id/surtir` | Picker, Almacén, Admin |
| POST | `/api/ordenes/:id/cerrar-despacho` | Almacén, Admin |
| POST | `/api/ordenes/:id/imprevisto` | MC, Almacén, Admin |
| GET | `/api/movimientos` | MC, Almacén, Admin |
| POST | `/api/movimientos/:id/iniciar\|finalizar` | MC, Admin |

### Compras (fase 4)
| Método | Ruta | Rol |
|--------|------|-----|
| GET | `/api/compras`, `/api/compras/:id` | JWT |
| POST | `/api/compras` | Comprador, Admin |
| POST | `/api/compras/:id/cobro` | Admin |
| POST | `/api/compras/:id/transito` | Comprador, Admin |
| POST | `/api/compras/:id/recibir` | Almacén, Admin |

### Producción (fase 5)
| Método | Ruta | Rol |
|--------|------|-----|
| GET | `/api/produccion` | JWT |
| POST | `/api/produccion` | Producción, Admin |
| POST | `/api/produccion/:id/merma` | Producción, Admin |
| POST | `/api/lotes-producto/:id/caducidad` | Producción, Admin |
| POST | `/api/lotes-producto/:id/etiqueta` | Producción, Admin |
| POST | `/api/lotes-producto/:id/liberar` | Producción, Admin |
| POST | `/api/lotes-producto/:id/ubicar` | Almacén, Admin |

### Retiros / conteo (fase 5)
| Método | Ruta | Rol |
|--------|------|-----|
| GET | `/api/mermas`, `/api/conteos` | JWT |
| POST | `/api/retiros` | Almacén, Admin |
| POST | `/api/conteos` | Almacén, Admin |

### Alertas (fase 6)
| Método | Ruta | Rol |
|--------|------|-----|
| GET | `/api/notificaciones` | JWT (las mías / mi rol) |
| POST | `/api/notificaciones` | JWT |
| POST | `/api/notificaciones/:id/leida` | JWT |

## Reset

```bash
npm run db:reset && sleep 5 && npm run seed
```

## Fuera del plan de fases (backlog)

- Test HTTP espejo de `test:flujo`
- WebSockets / push en vivo (hoy: polling 30s)
