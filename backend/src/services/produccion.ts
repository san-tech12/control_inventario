import { pool } from '../db.js'

export type Row = Record<string, unknown>

export async function listProduccionBundle() {
  const { rows: producciones } = await pool.query(
    `SELECT * FROM Produccion ORDER BY id_produccion DESC`,
  )
  const { rows: consumos } = await pool.query(
    `SELECT * FROM ConsumoProduccion ORDER BY id_consumo`,
  )
  const { rows: recetas } = await pool.query(
    `SELECT * FROM Receta ORDER BY id_receta`,
  )
  const { rows: mermas } = await pool.query(
    `SELECT * FROM Merma WHERE origen = 'produccion' ORDER BY id_merma`,
  )
  return { producciones, consumos, recetas, mermas }
}

export async function crearProduccion(input: {
  id_producto: number
  id_usuario: number
  cantidad_producida: number
}): Promise<
  | { ok: true; produccion: Row; id_lote_producto: number }
  | { ok: false; error: string }
> {
  if (!(input.cantidad_producida > 0)) {
    return { ok: false, error: 'Cantidad inválida' }
  }
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const { rows: prods } = await client.query<{
      activo: boolean
      tipo_producto: string
      nombre: string
    }>(
      `SELECT activo, tipo_producto, nombre FROM Producto WHERE id_producto = $1 FOR UPDATE`,
      [input.id_producto],
    )
    const producto = prods[0]
    if (!producto?.activo) {
      await client.query('ROLLBACK')
      return { ok: false, error: 'El producto no está activo' }
    }
    if (producto.tipo_producto === 'accesorio') {
      await client.query('ROLLBACK')
      return {
        ok: false,
        error:
          'Los accesorios no se producen: se venden desde stock de insumos',
      }
    }

    const { rows: receta } = await client.query<{
      id_ingrediente: number
      cantidad_requerida: string
    }>(
      `SELECT id_ingrediente, cantidad_requerida FROM Receta WHERE id_producto = $1`,
      [input.id_producto],
    )
    if (receta.length === 0) {
      await client.query('ROLLBACK')
      return { ok: false, error: 'El producto no tiene receta definida' }
    }

    const consumos: Array<{
      id_lote_insumo: number
      cantidad: number
    }> = []

    for (const item of receta) {
      let pendiente =
        Number(item.cantidad_requerida) * Number(input.cantidad_producida)
      const { rows: lotes } = await client.query<{
        id_lote_insumo: number
        cantidad_disponible: string
      }>(
        `SELECT id_lote_insumo, cantidad_disponible
         FROM LoteInsumo
         WHERE id_ingrediente = $1 AND cantidad_disponible > 0
           AND fecha_caducidad >= CURRENT_DATE
         ORDER BY fecha_caducidad ASC
         FOR UPDATE`,
        [item.id_ingrediente],
      )
      const totalDisp = lotes.reduce(
        (s, l) => s + Number(l.cantidad_disponible),
        0,
      )
      if (totalDisp < pendiente) {
        const { rows: ings } = await client.query<{ nombre: string }>(
          `SELECT nombre FROM Ingrediente WHERE id_ingrediente = $1`,
          [item.id_ingrediente],
        )
        await client.query('ROLLBACK')
        return {
          ok: false,
          error: `Insumo insuficiente: ${ings[0]?.nombre ?? 'desconocido'}`,
        }
      }
      for (const lote of lotes) {
        if (pendiente <= 0) break
        const disp = Number(lote.cantidad_disponible)
        const usar = Math.min(disp, pendiente)
        await client.query(
          `UPDATE LoteInsumo SET cantidad_disponible = cantidad_disponible - $2
           WHERE id_lote_insumo = $1`,
          [lote.id_lote_insumo, usar],
        )
        pendiente -= usar
        consumos.push({ id_lote_insumo: lote.id_lote_insumo, cantidad: usar })
      }
    }

    const { rows: prodRows } = await client.query(
      `INSERT INTO Produccion (id_producto, id_usuario, fecha, cantidad_producida)
       VALUES ($1, $2, CURRENT_DATE, $3)
       RETURNING *`,
      [input.id_producto, input.id_usuario, input.cantidad_producida],
    )
    const produccion = prodRows[0]
    const id_produccion = produccion.id_produccion as number

    for (const c of consumos) {
      await client.query(
        `INSERT INTO ConsumoProduccion (id_produccion, id_lote_insumo, cantidad_consumida)
         VALUES ($1, $2, $3)`,
        [id_produccion, c.id_lote_insumo, c.cantidad],
      )
    }

    const { rows: loteRows } = await client.query<{ id_lote_producto: number }>(
      `INSERT INTO LoteProducto (
         id_producto, id_produccion, id_tarima, fecha_caducidad,
         cantidad_disponible, estado_ubicacion,
         merma_revisada, etiqueta_generada
       ) VALUES ($1, $2, NULL, NULL, $3, 'en_cierre', FALSE, FALSE)
       RETURNING id_lote_producto`,
      [input.id_producto, id_produccion, input.cantidad_producida],
    )

    await client.query('COMMIT')
    return {
      ok: true,
      produccion,
      id_lote_producto: loteRows[0].id_lote_producto,
    }
  } catch (err) {
    await client.query('ROLLBACK')
    throw err
  } finally {
    client.release()
  }
}

export async function addMerma(input: {
  id_produccion: number
  cantidad: number
  motivo: string
}): Promise<{ ok: true; lote: Row } | { ok: false; error: string }> {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const { rows: lotes } = await client.query(
      `SELECT * FROM LoteProducto
       WHERE id_produccion = $1 AND estado_ubicacion = 'en_cierre'
       FOR UPDATE`,
      [input.id_produccion],
    )
    const lote = lotes[0]
    if (!lote) {
      await client.query('ROLLBACK')
      return {
        ok: false,
        error: 'Solo puedes registrar merma en producciones en cierre',
      }
    }
    if (lote.merma_revisada) {
      await client.query('ROLLBACK')
      return { ok: false, error: 'La merma de este lote ya fue confirmada' }
    }
    if (input.cantidad < 0) {
      await client.query('ROLLBACK')
      return { ok: false, error: 'Cantidad inválida' }
    }
    if (input.cantidad > Number(lote.cantidad_disponible)) {
      await client.query('ROLLBACK')
      return {
        ok: false,
        error: `Máximo ${lote.cantidad_disponible} u. en el lote`,
      }
    }
    const qty = input.cantidad
    if (qty > 0) {
      await client.query(
        `INSERT INTO Merma (id_produccion, origen, cantidad, motivo)
         VALUES ($1, 'produccion', $2, $3)`,
        [
          input.id_produccion,
          qty,
          input.motivo.trim() || 'Merma de producción',
        ],
      )
    }
    const { rows: updated } = await client.query(
      `UPDATE LoteProducto SET
         cantidad_disponible = cantidad_disponible - $2,
         merma_revisada = TRUE
       WHERE id_lote_producto = $1
       RETURNING *`,
      [lote.id_lote_producto, qty],
    )
    await client.query('COMMIT')
    return { ok: true, lote: updated[0] }
  } catch (err) {
    await client.query('ROLLBACK')
    throw err
  } finally {
    client.release()
  }
}

export async function definirCaducidad(input: {
  id_lote_producto: number
  fecha_caducidad: string
}): Promise<{ ok: true; lote: Row } | { ok: false; error: string }> {
  const fecha = input.fecha_caducidad.trim().slice(0, 10)
  if (!fecha) return { ok: false, error: 'Indica la fecha de caducidad' }
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const { rows } = await client.query(
      `SELECT * FROM LoteProducto WHERE id_lote_producto = $1 FOR UPDATE`,
      [input.id_lote_producto],
    )
    const lote = rows[0]
    if (!lote || lote.estado_ubicacion !== 'en_cierre') {
      await client.query('ROLLBACK')
      return { ok: false, error: 'El lote no está en cierre' }
    }
    if (!lote.merma_revisada) {
      await client.query('ROLLBACK')
      return { ok: false, error: 'Primero confirma la merma (puede ser 0)' }
    }
    const { rows: updated } = await client.query(
      `UPDATE LoteProducto SET fecha_caducidad = $2
       WHERE id_lote_producto = $1 RETURNING *`,
      [input.id_lote_producto, fecha],
    )
    await client.query('COMMIT')
    return { ok: true, lote: updated[0] }
  } catch (err) {
    await client.query('ROLLBACK')
    throw err
  } finally {
    client.release()
  }
}

export async function marcarEtiqueta(
  id_lote_producto: number,
): Promise<{ ok: true; lote: Row } | { ok: false; error: string }> {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const { rows } = await client.query(
      `SELECT * FROM LoteProducto WHERE id_lote_producto = $1 FOR UPDATE`,
      [id_lote_producto],
    )
    const lote = rows[0]
    if (!lote) {
      await client.query('ROLLBACK')
      return { ok: false, error: 'Lote no encontrado' }
    }
    if (!lote.fecha_caducidad) {
      await client.query('ROLLBACK')
      return {
        ok: false,
        error: 'Define la caducidad antes de generar la etiqueta',
      }
    }
    const { rows: updated } = await client.query(
      `UPDATE LoteProducto SET etiqueta_generada = TRUE
       WHERE id_lote_producto = $1 RETURNING *`,
      [id_lote_producto],
    )
    await client.query('COMMIT')
    return { ok: true, lote: updated[0] }
  } catch (err) {
    await client.query('ROLLBACK')
    throw err
  } finally {
    client.release()
  }
}

export async function liberarAAlmacen(
  id_lote_producto: number,
): Promise<{ ok: true; lote: Row } | { ok: false; error: string }> {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const { rows } = await client.query(
      `SELECT * FROM LoteProducto WHERE id_lote_producto = $1 FOR UPDATE`,
      [id_lote_producto],
    )
    const lote = rows[0]
    if (!lote || lote.estado_ubicacion !== 'en_cierre') {
      await client.query('ROLLBACK')
      return {
        ok: false,
        error: 'El lote no está pendiente de cierre / liberación',
      }
    }
    if (!lote.merma_revisada) {
      await client.query('ROLLBACK')
      return { ok: false, error: 'Confirma la merma antes de liberar' }
    }
    if (!lote.fecha_caducidad) {
      await client.query('ROLLBACK')
      return {
        ok: false,
        error: 'Define la caducidad e imprime la etiqueta antes de liberar',
      }
    }
    if (!lote.etiqueta_generada) {
      await client.query('ROLLBACK')
      return {
        ok: false,
        error: 'Genera la etiqueta antes de liberar a Almacén',
      }
    }
    if (Number(lote.cantidad_disponible) <= 0) {
      await client.query('ROLLBACK')
      return {
        ok: false,
        error: 'Sin cantidad para liberar (revisa merma)',
      }
    }
    const { rows: updated } = await client.query(
      `UPDATE LoteProducto SET estado_ubicacion = 'por_ubicar'
       WHERE id_lote_producto = $1 RETURNING *`,
      [id_lote_producto],
    )
    const { rows: prods } = await client.query<{ nombre: string }>(
      `SELECT nombre FROM Producto WHERE id_producto = $1`,
      [lote.id_producto],
    )
    await client.query(
      `INSERT INTO Notificacion (rol_destino, mensaje)
       VALUES ('Encargado de Almacén', $1)`,
      [
        `Nueva producción para recoger: LP-${id_lote_producto} · ${lote.cantidad_disponible} u. ${prods[0]?.nombre ?? 'producto'}. Asigna anaquel en Por ubicar.`,
      ],
    )
    await client.query('COMMIT')
    return { ok: true, lote: updated[0] }
  } catch (err) {
    await client.query('ROLLBACK')
    throw err
  } finally {
    client.release()
  }
}

export async function ubicarLote(input: {
  id_lote_producto: number
  id_tarima: number
  id_usuario: number
}): Promise<{ ok: true; lote: Row } | { ok: false; error: string }> {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const { rows } = await client.query(
      `SELECT * FROM LoteProducto WHERE id_lote_producto = $1 FOR UPDATE`,
      [input.id_lote_producto],
    )
    const lote = rows[0]
    if (!lote || lote.estado_ubicacion !== 'por_ubicar') {
      await client.query('ROLLBACK')
      return { ok: false, error: 'El lote no está pendiente de ubicación' }
    }
    const { rows: tarimas } = await client.query(
      `SELECT * FROM Tarima WHERE id_tarima = $1`,
      [input.id_tarima],
    )
    if (!tarimas[0]) {
      await client.query('ROLLBACK')
      return { ok: false, error: 'Anaquel no encontrado' }
    }
    const fecha = new Date().toISOString().slice(0, 10)
    const { rows: updated } = await client.query(
      `UPDATE LoteProducto SET
         id_tarima = $2,
         estado_ubicacion = 'ubicado',
         id_usuario_ubicacion = $3,
         fecha_ubicacion = $4
       WHERE id_lote_producto = $1
       RETURNING *`,
      [input.id_lote_producto, input.id_tarima, input.id_usuario, fecha],
    )
    await client.query(
      `UPDATE Tarima SET estado = 'ocupada' WHERE id_tarima = $1`,
      [input.id_tarima],
    )
    await client.query(
      `INSERT INTO MovimientoInventario (
         tipo, id_lote_producto, cantidad, id_usuario, fecha, nota
       ) VALUES ('produccion', $1, $2, $3, $4, $5)`,
      [
        input.id_lote_producto,
        lote.cantidad_disponible,
        input.id_usuario,
        fecha,
        `Ubicación LP-${input.id_lote_producto}`,
      ],
    )
    await client.query(
      `INSERT INTO Notificacion (rol_destino, mensaje)
       VALUES
         ('Encargado de Producción', $1),
         ('Vendedor', $2)`,
      [
        `LP-${input.id_lote_producto} ubicado. Stock disponible.`,
        `Stock listo (+${lote.cantidad_disponible}). Ya se puede solicitar carga.`,
      ],
    )
    await client.query('COMMIT')
    return { ok: true, lote: updated[0] }
  } catch (err) {
    await client.query('ROLLBACK')
    throw err
  } finally {
    client.release()
  }
}
