import type pg from 'pg'

type PlanLineaDraft = {
  id_producto: number
  cantidad: number
  id_lote_producto: number | null
  id_lote_insumo: number | null
  id_tarima: number
}

async function buildPlanFefo(
  client: pg.PoolClient,
  id_orden_carga: number,
): Promise<{ ok: true; lineas: PlanLineaDraft[] } | { ok: false; error: string }> {
  const { rows: solicitudes } = await client.query<{
    id_producto: number
    cantidad: string
    nombre: string
    tipo_producto: string
    id_ingrediente_origen: number | null
  }>(
    `SELECT s.id_producto, s.cantidad, p.nombre, p.tipo_producto, p.id_ingrediente_origen
     FROM SolicitudCarga s
     JOIN Producto p ON p.id_producto = s.id_producto
     WHERE s.id_orden_carga = $1`,
    [id_orden_carga],
  )
  if (solicitudes.length === 0) {
    return { ok: false, error: 'La orden no tiene productos solicitados' }
  }

  const stockProd = new Map<number, number>()
  const stockIns = new Map<number, number>()
  const lineas: PlanLineaDraft[] = []

  for (const sol of solicitudes) {
    let pendiente = Number(sol.cantidad)

    if (
      sol.tipo_producto === 'accesorio' &&
      sol.id_ingrediente_origen != null
    ) {
      const { rows: lotes } = await client.query<{
        id_lote_insumo: number
        id_tarima: number
        cantidad_disponible: string
      }>(
        `SELECT id_lote_insumo, id_tarima, cantidad_disponible
         FROM LoteInsumo
         WHERE id_ingrediente = $1
           AND fecha_caducidad >= CURRENT_DATE
         ORDER BY fecha_caducidad ASC`,
        [sol.id_ingrediente_origen],
      )
      for (const lote of lotes) {
        if (pendiente <= 0) break
        const disp =
          stockIns.get(lote.id_lote_insumo) ??
          Number(lote.cantidad_disponible)
        if (disp <= 0) continue
        const usar = Math.min(disp, pendiente)
        stockIns.set(lote.id_lote_insumo, disp - usar)
        pendiente -= usar
        lineas.push({
          id_producto: sol.id_producto,
          cantidad: usar,
          id_lote_producto: null,
          id_lote_insumo: lote.id_lote_insumo,
          id_tarima: lote.id_tarima,
        })
      }
    } else {
      const { rows: lotes } = await client.query<{
        id_lote_producto: number
        id_tarima: number
        cantidad_disponible: string
      }>(
        `SELECT id_lote_producto, id_tarima, cantidad_disponible
         FROM LoteProducto
         WHERE id_producto = $1
           AND estado_ubicacion = 'ubicado'
           AND id_tarima IS NOT NULL
           AND fecha_caducidad >= CURRENT_DATE
         ORDER BY fecha_caducidad ASC`,
        [sol.id_producto],
      )
      for (const lote of lotes) {
        if (pendiente <= 0) break
        const disp =
          stockProd.get(lote.id_lote_producto) ??
          Number(lote.cantidad_disponible)
        if (disp <= 0) continue
        const usar = Math.min(disp, pendiente)
        stockProd.set(lote.id_lote_producto, disp - usar)
        pendiente -= usar
        lineas.push({
          id_producto: sol.id_producto,
          cantidad: usar,
          id_lote_producto: lote.id_lote_producto,
          id_lote_insumo: null,
          id_tarima: lote.id_tarima,
        })
      }
    }

    if (pendiente > 0) {
      return {
        ok: false,
        error: `Stock insuficiente para planificar ${sol.nombre} (faltan ${pendiente} u. ubicadas)`,
      }
    }
  }

  return { ok: true, lineas }
}

async function elegirMuelle(
  client: pg.PoolClient,
  id_muelle_forzado?: number | null,
): Promise<{ ok: true; id_muelle: number; codigo: string; nombre: string } | { ok: false; error: string }> {
  if (id_muelle_forzado != null) {
    const { rows } = await client.query<{
      id_muelle: number
      codigo: string
      nombre: string
      estado: string
      id_orden_carga: number | null
    }>(`SELECT * FROM Muelle WHERE id_muelle = $1`, [id_muelle_forzado])
    const m = rows[0]
    if (!m) return { ok: false, error: 'Muelle no encontrado' }
    if (m.estado === 'mantenimiento') {
      return { ok: false, error: `${m.codigo} está en mantenimiento` }
    }
    if (m.estado === 'ocupado') {
      return {
        ok: false,
        error: `${m.codigo} está ocupado (OC-${m.id_orden_carga ?? '?'})`,
      }
    }
    return { ok: true, id_muelle: m.id_muelle, codigo: m.codigo, nombre: m.nombre }
  }

  const { rows } = await client.query<{
    id_muelle: number
    codigo: string
    nombre: string
  }>(
    `SELECT id_muelle, codigo, nombre FROM Muelle
     WHERE estado = 'libre'
     ORDER BY id_muelle
     LIMIT 1`,
  )
  const libre = rows[0]
  if (!libre) {
    return {
      ok: false,
      error:
        'No hay muelles libres. Libera uno o espera a que termine un despacho.',
    }
  }
  return {
    ok: true,
    id_muelle: libre.id_muelle,
    codigo: libre.codigo,
    nombre: libre.nombre,
  }
}

/**
 * Publica plan FEFO + ocupa muelle → Pendiente de surtido.
 * La orden debe estar en Borrador y con pago que autorice despacho.
 */
export async function publicarPlanSurtido(
  client: pg.PoolClient,
  id_orden_carga: number,
  id_muelle?: number | null,
  opts?: { silenciosoAlmacen?: boolean },
): Promise<{ ok: true; resumen: string } | { ok: false; error: string }> {
  const { rows: ordenes } = await client.query<{
    estado: string
    estado_pago: string
    id_distribuidor: number
  }>(
    `SELECT estado, estado_pago, id_distribuidor
     FROM OrdenCarga WHERE id_orden_carga = $1 FOR UPDATE`,
    [id_orden_carga],
  )
  const orden = ordenes[0]
  if (!orden || orden.estado !== 'Borrador') {
    return {
      ok: false,
      error: 'Solo se pueden enviar a surtido las órdenes en borrador',
    }
  }
  if (orden.estado_pago !== 'pagada' && orden.estado_pago !== 'credito') {
    return {
      ok: false,
      error:
        'La orden debe estar cobrada o autorizada a crédito por el administrador',
    }
  }

  const planBuilt = await buildPlanFefo(client, id_orden_carga)
  if (!planBuilt.ok) return planBuilt

  const elegido = await elegirMuelle(client, id_muelle)
  if (!elegido.ok) return elegido

  await client.query(
    `DELETE FROM PlanLineaCarga WHERE id_orden_carga = $1`,
    [id_orden_carga],
  )

  for (const l of planBuilt.lineas) {
    await client.query(
      `INSERT INTO PlanLineaCarga (
         id_orden_carga, id_producto, cantidad,
         id_lote_producto, id_lote_insumo, id_tarima
       ) VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        id_orden_carga,
        l.id_producto,
        l.cantidad,
        l.id_lote_producto,
        l.id_lote_insumo,
        l.id_tarima,
      ],
    )
  }

  await client.query(
    `UPDATE Muelle
     SET estado = 'ocupado', id_orden_carga = $2
     WHERE id_muelle = $1`,
    [elegido.id_muelle, id_orden_carga],
  )

  await client.query(
    `UPDATE OrdenCarga
     SET estado = 'Pendiente de surtido', id_muelle = $2
     WHERE id_orden_carga = $1`,
    [id_orden_carga, elegido.id_muelle],
  )

  const { rows: distRows } = await client.query<{
    nombre: string
    id_muelle: number | null
  }>(
    `SELECT nombre, id_muelle FROM Distribuidor WHERE id_distribuidor = $1`,
    [orden.id_distribuidor],
  )
  const dist = distRows[0]
  if (dist && dist.id_muelle == null) {
    await client.query(
      `UPDATE Distribuidor
       SET id_muelle = $2, muelle = $3
       WHERE id_distribuidor = $1`,
      [
        orden.id_distribuidor,
        elegido.id_muelle,
        `${elegido.codigo} · ${elegido.nombre}`,
      ],
    )
  }

  const resumen = `OC-${id_orden_carga} · → ${elegido.codigo} · ${elegido.nombre} (${dist?.nombre ?? 'ruta'})`

  await client.query(
    `INSERT INTO Notificacion (id_orden_carga, rol_destino, mensaje)
     VALUES ($1, 'Picker', $2)`,
    [
      id_orden_carga,
      `Plan listo: acomoda ${resumen}. Confirma surtido FEFO.`,
    ],
  )
  if (!opts?.silenciosoAlmacen) {
    await client.query(
      `INSERT INTO Notificacion (id_orden_carga, rol_destino, mensaje)
       VALUES ($1, 'Encargado de Almacén', $2)`,
      [
        id_orden_carga,
        `Plan publicado: ${resumen}. Esperando picker (MC se asigna solo).`,
      ],
    )
  }

  return { ok: true, resumen }
}
