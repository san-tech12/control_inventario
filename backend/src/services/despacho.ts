import { pool } from '../db.js'
import { publicarPlanSurtido } from './publicarPlan.js'
import { autoAsignarTrasSurtido } from './viajes.js'

export type OrdenRow = Record<string, unknown>

export async function publicarPlanOrden(
  id_orden_carga: number,
  id_muelle?: number | null,
): Promise<
  | { ok: true; orden: OrdenRow; resumen: string }
  | { ok: false; error: string }
> {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const r = await publicarPlanSurtido(client, id_orden_carga, id_muelle ?? null)
    if (!r.ok) {
      await client.query('ROLLBACK')
      return r
    }
    const { rows } = await client.query(
      `SELECT * FROM OrdenCarga WHERE id_orden_carga = $1`,
      [id_orden_carga],
    )
    await client.query('COMMIT')
    return { ok: true, orden: rows[0], resumen: r.resumen }
  } catch (err) {
    await client.query('ROLLBACK')
    throw err
  } finally {
    client.release()
  }
}

export async function surtirOrden(input: {
  id_orden_carga: number
  id_usuario: number
  lineas?: Array<{
    id_lote_producto: number | null
    id_lote_insumo: number | null
    cantidad: number
  }>
}): Promise<
  | {
      ok: true
      orden: OrdenRow
      viaje: { asignado: boolean; codigo?: string; error?: string }
    }
  | { ok: false; error: string }
> {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')

    const { rows: ordenes } = await client.query(
      `SELECT * FROM OrdenCarga WHERE id_orden_carga = $1 FOR UPDATE`,
      [input.id_orden_carga],
    )
    const orden = ordenes[0]
    if (!orden || orden.estado !== 'Pendiente de surtido') {
      await client.query('ROLLBACK')
      return {
        ok: false,
        error: 'La orden debe estar en Pendiente de surtido',
      }
    }

    let lineas = input.lineas
    if (!lineas?.length) {
      const { rows: plan } = await client.query<{
        id_lote_producto: number | null
        id_lote_insumo: number | null
        cantidad: string
      }>(
        `SELECT id_lote_producto, id_lote_insumo, cantidad
         FROM PlanLineaCarga WHERE id_orden_carga = $1`,
        [input.id_orden_carga],
      )
      if (plan.length === 0) {
        await client.query('ROLLBACK')
        return { ok: false, error: 'No hay plan de carga para surtir' }
      }
      lineas = plan.map((p) => ({
        id_lote_producto: p.id_lote_producto,
        id_lote_insumo: p.id_lote_insumo,
        cantidad: Number(p.cantidad),
      }))
    }

    for (const linea of lineas) {
      if (linea.cantidad <= 0) continue
      if (linea.id_lote_producto == null) {
        await client.query('ROLLBACK')
        return {
          ok: false,
          error: 'Esta API solo surte lotes de producto (guiso) por ahora',
        }
      }
      const { rows: lotes } = await client.query<{
        cantidad_disponible: string
        estado_ubicacion: string
      }>(
        `SELECT cantidad_disponible, estado_ubicacion
         FROM LoteProducto WHERE id_lote_producto = $1 FOR UPDATE`,
        [linea.id_lote_producto],
      )
      const lote = lotes[0]
      if (
        !lote ||
        lote.estado_ubicacion !== 'ubicado' ||
        Number(lote.cantidad_disponible) < linea.cantidad
      ) {
        await client.query('ROLLBACK')
        return { ok: false, error: 'Stock insuficiente o lote no ubicado' }
      }
      await client.query(
        `UPDATE LoteProducto
         SET cantidad_disponible = cantidad_disponible - $2
         WHERE id_lote_producto = $1`,
        [linea.id_lote_producto, linea.cantidad],
      )
      await client.query(
        `INSERT INTO DetalleCarga (
           id_orden_carga, id_lote_producto, id_lote_insumo, cantidad
         ) VALUES ($1, $2, $3, $4)`,
        [
          input.id_orden_carga,
          linea.id_lote_producto,
          linea.id_lote_insumo,
          linea.cantidad,
        ],
      )
    }

    await client.query(
      `UPDATE OrdenCarga SET estado = 'En surtido' WHERE id_orden_carga = $1`,
      [input.id_orden_carga],
    )

    const auto = await autoAsignarTrasSurtido(client, input.id_orden_carga)

    const { rows: finalRows } = await client.query(
      `SELECT * FROM OrdenCarga WHERE id_orden_carga = $1`,
      [input.id_orden_carga],
    )

    await client.query('COMMIT')
    return {
      ok: true,
      orden: finalRows[0],
      viaje: auto.ok
        ? { asignado: true, codigo: auto.codigo }
        : { asignado: false, error: auto.error },
    }
  } catch (err) {
    await client.query('ROLLBACK')
    throw err
  } finally {
    client.release()
  }
}

export async function cerrarDespacho(
  id_orden_carga: number,
): Promise<{ ok: true; orden: OrdenRow } | { ok: false; error: string }> {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')

    const { rows } = await client.query(
      `SELECT * FROM OrdenCarga WHERE id_orden_carga = $1 FOR UPDATE`,
      [id_orden_carga],
    )
    const orden = rows[0]
    if (!orden || !['En traslado', 'Cargada'].includes(orden.estado as string)) {
      await client.query('ROLLBACK')
      return {
        ok: false,
        error: 'Solo se cierra despacho en traslado o cargada (en muelle)',
      }
    }

    const { rows: factExist } = await client.query(
      `SELECT 1 FROM FacturaDistribuidor WHERE id_orden_carga = $1`,
      [id_orden_carga],
    )
    if (factExist.length === 0) {
      const { rows: sols } = await client.query<{
        cantidad: string
        precio_aplicado: string
        nombre: string
      }>(
        `SELECT s.cantidad, s.precio_aplicado, p.nombre
         FROM SolicitudCarga s
         JOIN Producto p ON p.id_producto = s.id_producto
         WHERE s.id_orden_carga = $1`,
        [id_orden_carga],
      )
      let totalU = 0
      let totalI = 0
      const partes: string[] = []
      for (const s of sols) {
        const c = Number(s.cantidad)
        const p = Number(s.precio_aplicado)
        totalU += c
        totalI += c * p
        partes.push(`${c} ${s.nombre}`)
      }
      const folio = `FAC-${String(id_orden_carga).padStart(4, '0')}`
      await client.query(
        `INSERT INTO FacturaDistribuidor (
           folio, id_distribuidor, id_orden_carga, fecha,
           total_unidades, total_importe, resumen, estado
         ) VALUES ($1, $2, $3, CURRENT_DATE, $4, $5, $6, 'pendiente')`,
        [
          folio,
          orden.id_distribuidor,
          id_orden_carga,
          totalU,
          totalI,
          partes.join(' · ') || 'Sin líneas',
        ],
      )
    }

    const t = new Date().toTimeString().slice(0, 8)
    const { rows: viajes } = await client.query<{
      id_movimiento: number
      id_montacargas: number
    }>(
      `SELECT id_movimiento, id_montacargas FROM MovimientoCarga
       WHERE id_orden_carga = $1 AND hora_fin IS NULL
       FOR UPDATE`,
      [id_orden_carga],
    )
    for (const v of viajes) {
      await client.query(
        `UPDATE MovimientoCarga
         SET hora_inicio = COALESCE(hora_inicio, $2::time),
             hora_fin = $2::time
         WHERE id_movimiento = $1`,
        [v.id_movimiento, t],
      )
      await client.query(
        `UPDATE Montacargas SET estado = 'disponible' WHERE id_montacargas = $1`,
        [v.id_montacargas],
      )
    }

    await client.query(
      `UPDATE Muelle
       SET estado = 'libre', id_orden_carga = NULL
       WHERE id_orden_carga = $1`,
      [id_orden_carga],
    )
    await client.query(
      `UPDATE OrdenCarga SET estado = 'En ruta', id_muelle = NULL
       WHERE id_orden_carga = $1`,
      [id_orden_carga],
    )
    await client.query(
      `INSERT INTO Notificacion (id_orden_carga, rol_destino, mensaje)
       VALUES ($1, 'Vendedor', $2)`,
      [
        id_orden_carga,
        `OC-${id_orden_carga} despacho cerrado en muelle. Pedido en ruta.`,
      ],
    )

    const { rows: finalRows } = await client.query(
      `SELECT * FROM OrdenCarga WHERE id_orden_carga = $1`,
      [id_orden_carga],
    )
    await client.query('COMMIT')
    return { ok: true, orden: finalRows[0] }
  } catch (err) {
    await client.query('ROLLBACK')
    throw err
  } finally {
    client.release()
  }
}

export async function reportarImprevisto(input: {
  id_orden_carga: number
  id_usuario: number
  tipo: string
  nota: string
}): Promise<{ ok: true; orden: OrdenRow } | { ok: false; error: string }> {
  const tipo = input.tipo.trim()
  const nota = input.nota.trim()
  if (!tipo) return { ok: false, error: 'Indica el tipo de imprevisto' }

  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const { rows } = await client.query(
      `SELECT * FROM OrdenCarga WHERE id_orden_carga = $1 FOR UPDATE`,
      [input.id_orden_carga],
    )
    const orden = rows[0]
    if (!orden) {
      await client.query('ROLLBACK')
      return { ok: false, error: 'Orden no encontrada' }
    }
    if (
      ![
        'Pendiente de surtido',
        'En surtido',
        'En traslado',
        'Cargada',
      ].includes(orden.estado as string)
    ) {
      await client.query('ROLLBACK')
      return {
        ok: false,
        error: 'Solo se reportan imprevistos en cargas activas',
      }
    }

    const { rows: updated } = await client.query(
      `UPDATE OrdenCarga SET
         imprevisto_tipo = $2,
         imprevisto_nota = $3,
         imprevisto_fecha = NOW(),
         imprevisto_id_usuario = $4
       WHERE id_orden_carga = $1
       RETURNING *`,
      [input.id_orden_carga, tipo, nota || null, input.id_usuario],
    )

    await client.query(
      `INSERT INTO Notificacion (id_orden_carga, rol_destino, mensaje)
       VALUES ($1, 'Administrador', $2),
              ($1, 'Encargado de Almacén', $2)`,
      [
        input.id_orden_carga,
        `Imprevisto OC-${input.id_orden_carga}: ${tipo}${nota ? ` · ${nota}` : ''}`,
      ],
    )

    await client.query('COMMIT')
    return { ok: true, orden: updated[0] }
  } catch (err) {
    await client.query('ROLLBACK')
    throw err
  } finally {
    client.release()
  }
}
