# Cambios al DDL (respecto al documento 07)

## Dónde están los scripts

| Archivo | Uso |
|---------|-----|
| [`10-schema-actualizado.sql`](./10-schema-actualizado.sql) | **DDL completo** para crear la BD desde cero |
| [`10-migracion-desde-ddl-07.sql`](./10-migracion-desde-ddl-07.sql) | Parches si ya aplicaste el DDL del PDF 07 |
| [`07-modelo-logico-ddl.pdf`](./07-modelo-logico-ddl.pdf) | DDL original (sin estos cambios) |

Ruta en el proyecto:

```text
control_inventario/docs/10-schema-actualizado.sql
control_inventario/docs/10-migracion-desde-ddl-07.sql
```

## Resumen de cambios

### Columnas nuevas
- `Usuario`: `username`, `password`, `foto`, `frase`
- `Proveedor`: `id_usuario_registro`
- `Ingrediente`: `tipo` (`materia_prima` | `empaque` | `equipo`) → canastas / anafres
- `Producto`: `precio_unitario`, `activo`, `tipo_producto` (`guiso` | `accesorio`), `id_ingrediente_origen` (accesorio → stock desde `LoteInsumo`)
- `DetalleCarga`: `id_lote_producto` nullable + `id_lote_insumo` (uno de los dos; accesorios salen de insumos)
- `Bodega`: `color`, `temp_min`, `temp_max`, `capacidad_tarimas` (ocupación se calcula)
- `Compra`: `estado`, `fecha_estimada_llegada`, `estado_pago`, `id_usuario_pago`, `fecha_pago`, presupuesto (`presupuesto_nombre|mime|data|notas`)
- `DetalleCompra`: `id_tarima_sugerida` (anaquel previsto). Caducidad solo en `LoteInsumo` al recibir.
- `LoteProducto`: `estado_ubicacion` (`en_cierre` | `por_ubicar` | `ubicado`), `id_usuario_ubicacion`, `fecha_ubicacion`. Stock vendible solo si `ubicado`.
- `LoteInsumo`: `id_usuario_recepcion`, `fecha_recepcion` (quién recibió en almacén).
- `Tarima` (en UI: **anaquel**): `nombre`, `pasillo` (etiqueta legible = código + nombre + pasillo; igual en piso y sistema).
- `Distribuidor`: `muelle` (vacío = pendiente almacén), `id_usuario_registro`. Vendedora da de alta cliente; almacén asigna muelle.
- `OrdenCarga`: `estado_pago`, pago audit, `soporte_*` (adjunto del pedido), `pago_nombre|clabe|referencia`. Flujo: vendedora + adjunto → admin paga → almacén.
- `Compra`: `pago_nombre|clabe|referencia` (cuenta del proveedor para transferencia).
- `Montacargas`: `id_usuario` (operador habitual; varios equipos en paralelo).

### Tablas nuevas
- `SolicitudCarga`
- `MovimientoInventario`
- `Notificacion`
- `FacturaDistribuidor`

### Ajustes
- Más estados en `OrdenCarga`
- `MovimientoCarga.hora_inicio` puede ser NULL hasta iniciar el viaje
- **Flujo compra/pago/recepción**: comprador pide (+ cotización) → admin paga → tránsito → almacén recibe (caducidad + anaquel → `LoteInsumo`). Capacidad de bodega proyecta llegadas vs salidas OC.
- **Flujo producción/ubicación**: nueva producción valida insumos y crea lote `en_cierre` (sin caducidad) → cierre: merma → caducidad → etiqueta → libera a Almacén (`por_ubicar`) → almacén asigna anaquel → `ubicado`.

## Nota

La app React **aún no ejecuta** estos SQL: hoy usa datos mock. Los scripts son la definición lista para cuando conecten PostgreSQL (u otro motor adaptando tipos).

**Siguiente paso DDL:** aplicar [`12-ddl-gaps.sql`](./12-ddl-gaps.sql) (crédito OV, condiciones, contacto, imprevisto, muelles, plan, precios mayoreo/menudeo). Plan de API: [`12-plan-backend.md`](./12-plan-backend.md).
