import { pool } from '../db.js'

export type Row = Record<string, unknown>

export async function listConteos(): Promise<Row[]> {
  const { rows } = await pool.query(
    `SELECT id_conteo, id_tarima, id_usuario, fecha,
            cantidad_sistema, cantidad_fisica, diferencia
     FROM ConteoInventario
     ORDER BY id_conteo DESC
     LIMIT 200`,
  )
  return rows
}

export async function listMermas(): Promise<Row[]> {
  const { rows } = await pool.query(
    `SELECT id_merma, id_produccion, id_orden_carga, origen, cantidad, motivo
     FROM Merma
     ORDER BY id_merma DESC
     LIMIT 500`,
  )
  return rows
}

export async function registrarConteo(input: {
  id_tarima: number
  id_usuario: number
  cantidad_fisica: number
}): Promise<{ ok: true; conteo: Row } | { ok: false; error: string }> {
  if (!Number.isFinite(input.cantidad_fisica)) {
    return { ok: false, error: 'Cantidad física inválida' }
  }
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const { rows: tarimas } = await client.query(
      `SELECT id_tarima FROM Tarima WHERE id_tarima = $1 FOR UPDATE`,
      [input.id_tarima],
    )
    if (!tarimas[0]) {
      await client.query('ROLLBACK')
      return { ok: false, error: 'Anaquel no encontrado' }
    }

    const { rows: sumProd } = await client.query<{ s: string }>(
      `SELECT COALESCE(SUM(cantidad_disponible), 0)::text AS s
       FROM LoteProducto
       WHERE id_tarima = $1 AND cantidad_disponible > 0`,
      [input.id_tarima],
    )
    const { rows: sumIns } = await client.query<{ s: string }>(
      `SELECT COALESCE(SUM(cantidad_disponible), 0)::text AS s
       FROM LoteInsumo
       WHERE id_tarima = $1 AND cantidad_disponible > 0`,
      [input.id_tarima],
    )
    const cantidad_sistema =
      Number(sumProd[0]?.s ?? 0) + Number(sumIns[0]?.s ?? 0)

    const { rows } = await client.query(
      `INSERT INTO ConteoInventario
         (id_tarima, id_usuario, fecha, cantidad_sistema, cantidad_fisica)
       VALUES ($1, $2, CURRENT_DATE, $3, $4)
       RETURNING id_conteo, id_tarima, id_usuario, fecha,
                 cantidad_sistema, cantidad_fisica, diferencia`,
      [input.id_tarima, input.id_usuario, cantidad_sistema, input.cantidad_fisica],
    )

    const diff = Number(rows[0].diferencia)
    if (Math.abs(diff) >= 2) {
      const { rows: tar } = await client.query<{ codigo: string }>(
        `SELECT codigo FROM Tarima WHERE id_tarima = $1`,
        [input.id_tarima],
      )
      await client.query(
        `INSERT INTO Notificacion (rol_destino, mensaje, href)
         VALUES ('Administrador', $1, '/admin/bodegas')`,
        [
          `Desviación en conteo ${tar[0]?.codigo ?? `T-${input.id_tarima}`}: sistema ${cantidad_sistema} vs físico ${input.cantidad_fisica} (diff ${diff}).`,
        ],
      )
      await client.query(
        `INSERT INTO Notificacion (rol_destino, mensaje, href)
         VALUES ('Encargado de Almacén', $1, '/almacen/conteo')`,
        [
          `Conteo ${tar[0]?.codigo ?? `T-${input.id_tarima}`}: diferencia ${diff}. Revisar anaquel.`,
        ],
      )
    }

    await client.query('COMMIT')
    return { ok: true, conteo: rows[0] }
  } catch (err) {
    await client.query('ROLLBACK')
    throw err
  } finally {
    client.release()
  }
}

export async function retirarLote(input: {
  id_usuario: number
  id_lote_producto?: number | null
  id_lote_insumo?: number | null
  cantidad: number
  motivo: string
}): Promise<{ ok: true; merma: Row } | { ok: false; error: string }> {
  const hasProd = input.id_lote_producto != null
  const hasIns = input.id_lote_insumo != null
  if (hasProd === hasIns) {
    return { ok: false, error: 'Indica un lote de producto o de insumo' }
  }
  if (!(input.cantidad > 0)) {
    return { ok: false, error: 'Cantidad inválida' }
  }
  const motivo = input.motivo.trim() || 'Retiro de almacén'

  const client = await pool.connect()
  try {
    await client.query('BEGIN')

    if (hasProd) {
      const { rows: lotes } = await client.query<{
        id_lote_producto: number
        id_producto: number
        cantidad_disponible: string
        estado_ubicacion: string
      }>(
        `SELECT id_lote_producto, id_producto, cantidad_disponible, estado_ubicacion
         FROM LoteProducto
         WHERE id_lote_producto = $1
         FOR UPDATE`,
        [input.id_lote_producto],
      )
      const lote = lotes[0]
      if (!lote || Number(lote.cantidad_disponible) <= 0) {
        await client.query('ROLLBACK')
        return { ok: false, error: 'Lote de producto sin stock' }
      }
      if (lote.estado_ubicacion !== 'ubicado') {
        await client.query('ROLLBACK')
        return {
          ok: false,
          error: 'Solo se retiran lotes ya ubicados en anaquel',
        }
      }
      const qty = Math.min(input.cantidad, Number(lote.cantidad_disponible))
      const motivoFull = `${motivo} · LP-${lote.id_lote_producto}`

      const { rows: mermaRows } = await client.query(
        `INSERT INTO Merma (origen, cantidad, motivo)
         VALUES ('almacen', $1, $2)
         RETURNING id_merma, id_produccion, id_orden_carga, origen, cantidad, motivo`,
        [qty, motivoFull],
      )
      await client.query(
        `UPDATE LoteProducto
         SET cantidad_disponible = cantidad_disponible - $2
         WHERE id_lote_producto = $1`,
        [lote.id_lote_producto, qty],
      )
      await client.query(
        `INSERT INTO MovimientoInventario
           (tipo, id_lote_producto, cantidad, id_usuario, fecha, nota)
         VALUES ('merma', $1, $2, $3, CURRENT_DATE, $4)`,
        [lote.id_lote_producto, qty, input.id_usuario, motivo],
      )

      const { rows: prods } = await client.query<{ nombre: string }>(
        `SELECT nombre FROM Producto WHERE id_producto = $1`,
        [lote.id_producto],
      )
      const nombre = prods[0]?.nombre ?? 'producto'
      await client.query(
        `INSERT INTO Notificacion (rol_destino, mensaje, href)
         VALUES ('Administrador', $1, '/admin/reportes')`,
        [
          `Retiro almacén: ${qty} u. ${nombre} (LP-${lote.id_lote_producto}). ${motivo}`,
        ],
      )
      await client.query(
        `INSERT INTO Notificacion (rol_destino, mensaje, href)
         VALUES ('Encargado de Producción', $1, '/produccion')`,
        [
          `Baja por retiro: LP-${lote.id_lote_producto} · ${qty} u. ${motivo}`,
        ],
      )

      await client.query('COMMIT')
      return { ok: true, merma: mermaRows[0] }
    }

    const { rows: lotes } = await client.query<{
      id_lote_insumo: number
      id_ingrediente: number
      cantidad_disponible: string
    }>(
      `SELECT id_lote_insumo, id_ingrediente, cantidad_disponible
       FROM LoteInsumo
       WHERE id_lote_insumo = $1
       FOR UPDATE`,
      [input.id_lote_insumo],
    )
    const lote = lotes[0]
    if (!lote || Number(lote.cantidad_disponible) <= 0) {
      await client.query('ROLLBACK')
      return { ok: false, error: 'Lote de insumo sin stock' }
    }
    const qty = Math.min(input.cantidad, Number(lote.cantidad_disponible))
    const motivoFull = `${motivo} · LI-${lote.id_lote_insumo}`

    const { rows: mermaRows } = await client.query(
      `INSERT INTO Merma (origen, cantidad, motivo)
       VALUES ('almacen', $1, $2)
       RETURNING id_merma, id_produccion, id_orden_carga, origen, cantidad, motivo`,
      [qty, motivoFull],
    )
    await client.query(
      `UPDATE LoteInsumo
       SET cantidad_disponible = cantidad_disponible - $2
       WHERE id_lote_insumo = $1`,
      [lote.id_lote_insumo, qty],
    )
    await client.query(
      `INSERT INTO MovimientoInventario
         (tipo, id_lote_insumo, cantidad, id_usuario, fecha, nota)
       VALUES ('merma', $1, $2, $3, CURRENT_DATE, $4)`,
      [lote.id_lote_insumo, qty, input.id_usuario, motivo],
    )

    const { rows: ings } = await client.query<{
      nombre: string
      unidad_medida: string
    }>(`SELECT nombre, unidad_medida FROM Ingrediente WHERE id_ingrediente = $1`, [
      lote.id_ingrediente,
    ])
    const ing = ings[0]
    await client.query(
      `INSERT INTO Notificacion (rol_destino, mensaje, href)
       VALUES ('Administrador', $1, '/admin/reportes')`,
      [
        `Retiro almacén: ${qty} ${ing?.unidad_medida ?? 'u.'} ${ing?.nombre ?? 'insumo'} (LI-${lote.id_lote_insumo}). ${motivo}`,
      ],
    )
    await client.query(
      `INSERT INTO Notificacion (rol_destino, mensaje, href)
       VALUES ('Comprador', $1, '/comprador')`,
      [
        `Baja por retiro de insumo LI-${lote.id_lote_insumo} · ${qty}. Revisar reposición.`,
      ],
    )

    await client.query('COMMIT')
    return { ok: true, merma: mermaRows[0] }
  } catch (err) {
    await client.query('ROLLBACK')
    throw err
  } finally {
    client.release()
  }
}
