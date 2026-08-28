# Implementación del borrador funcional

Documento hermano de los adjuntos iniciales (`06` MER y `07` DDL). Resume lo realizado en la aplicación React.

## Stack

- Vite + React + TypeScript + React Router
- Datos mock en memoria (`DataStore`) alineados al MER/DDL
- Sin backend todavía

## Roles y rutas

| Rol | Usuario demo | Home |
|-----|--------------|------|
| Administrador | `ana.admin` | `/admin` |
| Comprador | `carlos.compra` | `/comprador` |
| Encargado de Producción | `patricia.prod` | `/produccion` |
| Encargado de Almacén | `luis.almacen` | `/almacen` |
| Picker | `pedro.picker` | `/picker` |
| Operador de Montacargas | `miguel.monta` / `rosa.monta` | `/montacargas` |
| Vendedor | `diana.vende` | `/vendedor` |

Contraseña demo: `demo`. Login con atajos 1–5 para el flujo OV.

## Flujo central OV (orden de venta / carga)

1. Vendedora crea OV → **por autorizar** (`Borrador` / `por_pagar`) + condiciones pactadas
2. Admin **confirma cobro** *o* **autoriza crédito** → sistema **auto-publica plan FEFO + muelle**
3. Picker confirma surtido → sistema **auto-asigna montacargas**
4. Operador: anaqueles → muelle (iniciar / finalizar viaje); puede **reportar imprevisto**
5. Almacén en **Torre** supervisa y **cierra despacho** (libera muelle + factura). Crédito pendiente → **Cartera** en Ingresos.

Prueba automática: `npm run test:flujo` (`scripts/probar-flujo-central.ts` + `src/data/flujoCentral.ts`).

## Merma y caducidad

| Origen | Quién | Dónde |
|--------|-------|-------|
| Producción | Encargado de Producción | `/produccion` (cierre del día) |
| Almacén (caducidad / daño) | Encargado de Almacén | `/almacen/retiros` |
| Carga | Modelo preparado (`origen: 'carga'`) | UI futura |

- Lotes caducados **no** entran al plan ni al surtido.
- Alertas de caducado enlazan a Retiros.

## Funcionalidades destacadas

- Login con atajos de demo; banners “Paso N/5” en el flujo OV
- Ingresos · clientes vs Egresos · proveedores separados en Admin
- Anaquel de compra solo reserva cupo si ETA ≤ 7 días o va en tránsito
- Imprevistos: los reporta **Montacargas** o **Almacén**; Admin solo los ve en Cargas en curso
- Muelles, plan de carga, Torre de almacén (picker / MC / ruta / muelle)
- Accesorios (canasta/anafre) = producto + stock de insumo
- Conteo de inventario con desglose por anaquel y supervisor
- Alertas operativas (`alerts.ts`) + notificaciones por rol
- Comprador: proveedores, decimales, “hay que comprar”
- Producción: recetas, ubicación de lotes, etiqueta
- Reportes: ganancias, stock, mermas (prod / carga / almacén)
- Ingresos: cobro contado **o** autorizar crédito (cartera)

## Archivos clave del código

| Área | Ruta |
|------|------|
| Tipos / entidades | `src/data/types.ts` |
| Seed | `src/data/seed.ts` |
| Store | `src/data/DataStore.tsx` |
| Flujo OV (pasos puros) | `src/data/flujoCentral.ts` |
| Plan / muelles | `src/data/planCarga.ts`, `publicarPlan.ts` |
| Viajes MC | `src/data/asignarViaje.ts`, `viajes.ts` |
| Torre | `src/data/torreAlmacen.ts` |
| Caducidad / stock | `src/data/reposicion.ts` |
| Alertas | `src/data/alerts.ts` |
| Retiros | `src/pages/almacen/RetirosPage.tsx` |
| Rutas / nav | `src/app/router.tsx`, `src/auth/roles.ts` |

## Documentación relacionada

- Presentación / guion: `docs/11-presentacion-demo.md`
- Arranque: `README.md`
- Almacenamiento: `docs/09-almacenamiento-datos.md`
- DDL: `docs/10-schema-actualizado.sql`, `docs/10-cambios-ddl.md`
- **Siguiente — backend:** `docs/12-plan-backend.md` + gaps `docs/12-ddl-gaps.sql`
