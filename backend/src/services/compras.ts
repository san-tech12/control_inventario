import { pool } from '../db.js'

export type CompraRow = Record<string, unknown>

async function sugerirTarima(
  client: { query: typeof pool.query },
  _id_ingrediente: number,
): Promise<number | null> {
  const { rows } = await client.query<{ id_tarima: number }>(
    `SELECT id_tarima FROM Tarima
     ORDER BY CASE WHEN estado = 'disponible' THEN 0 ELSE 1 END, id_tarima
     LIMIT 1`,
  )
  return rows[0]?.id_tarima ?? null
}

export async function listCompras() {
  const { rows: compras } = await pool.query(
    `SELECT * FROM Compra ORDER BY id_compra DESC`,
  )
  const { rows: detalles } = await pool.query(
    `SELECT * FROM DetalleCompra ORDER BY id_detalle_compra`,
  )
  return { compras, detalles }
}

export async function getCompraDetalle(id_compra: number) {
  const { rows: compras } = await pool.query(
    `SELECT * FROM Compra WHERE id_compra = $1`,
    [id_compra],
  )
  if (!compras[0]) return null
  const { rows: detalles } = await pool.query(
    `SELECT * FROM DetalleCompra WHERE id_compra = $1 ORDER BY id_detalle_compra`,
    [id_compra],
  )
  const { rows: lotes } = await pool.query(
    `SELECT li.* FROM LoteInsumo li
     JOIN DetalleCompra d ON d.id_detalle_compra = li.id_detalle_compra
     WHERE d.id_compra = $1`,
    [id_compra],
  )
  return { compra: compras[0], detalles, lotes }
}

export async function crearCompra(input: {
  id_proveedor: number
  id_usuario: number
  fecha?: string
  fecha_estimada_llegada?: string | null
  presupuesto?: {
    nombre: string
    mime: string
    data: string
    notas?: string | null
  } | null
  pago?: { nombre: string; clabe: string; referencia: string } | null
  lineas: Array<{
    id_ingrediente: number
    cantidad: number
    costo_unitario: number
  }>
}): Promise<{ ok: true; compra: CompraRow } | { ok: false; error: string }> {
  if (!input.lineas?.length) {
    return { ok: false, error: 'Agrega al menos una línea de compra' }
  }

  const client = await pool.connect()
  try {
    await client.query('BEGIN')

    const { rows: prov } = await client.query(
      `SELECT id_proveedor FROM Proveedor WHERE id_proveedor = $1`,
      [input.id_proveedor],
    )
    if (!prov[0]) {
      await client.query('ROLLBACK')
      return { ok: false, error: 'Proveedor no encontrado' }
    }

    const fecha = input.fecha ?? new Date().toISOString().slice(0, 10)
    const eta = input.fecha_estimada_llegada ?? fecha
    const presup = input.presupuesto
    const pago = input.pago
    const pagoClabe = pago?.clabe.replace(/\D/g, '').slice(0, 18) || null

    const { rows: compraRows } = await client.query(
      `INSERT INTO Compra (
         id_proveedor, id_usuario, fecha, estado, fecha_estimada_llegada,
         estado_pago,
         presupuesto_nombre, presupuesto_mime, presupuesto_data, presupuesto_notas,
         pago_nombre, pago_clabe, pago_referencia
       ) VALUES (
         $1, $2, $3, 'pedida', $4,
         'por_pagar',
         $5, $6, $7, $8,
         $9, $10, $11
       )
       RETURNING *`,
      [
        input.id_proveedor,
        input.id_usuario,
        fecha,
        eta,
        presup?.nombre ?? null,
        presup?.mime ?? null,
        presup?.data ?? null,
        presup?.notas ?? null,
        pago?.nombre.trim() || null,
        pagoClabe,
        pago?.referencia.trim() || null,
      ],
    )
    const compra = compraRows[0]
    const id_compra = compra.id_compra as number

    let total = 0
    const nombres: string[] = []
    for (const linea of input.lineas) {
      if (!(linea.cantidad > 0) || linea.costo_unitario < 0) {
        await client.query('ROLLBACK')
        return { ok: false, error: 'Cantidad o costo inválido' }
      }
      const { rows: ings } = await client.query<{ nombre: string }>(
        `SELECT nombre FROM Ingrediente WHERE id_ingrediente = $1`,
        [linea.id_ingrediente],
      )
      if (!ings[0]) {
        await client.query('ROLLBACK')
        return {
          ok: false,
          error: `Ingrediente ${linea.id_ingrediente} no encontrado`,
        }
      }
      nombres.push(ings[0].nombre)
      total += Number(linea.cantidad) * Number(linea.costo_unitario)
      const idTarima = await sugerirTarima(client, linea.id_ingrediente)
      await client.query(
        `INSERT INTO DetalleCompra (
           id_compra, id_ingrediente, cantidad, costo_unitario, id_tarima_sugerida
         ) VALUES ($1, $2, $3, $4, $5)`,
        [
          id_compra,
          linea.id_ingrediente,
          linea.cantidad,
          linea.costo_unitario,
          idTarima,
        ],
      )
    }

    await client.query(
      `INSERT INTO Notificacion (rol_destino, mensaje)
       VALUES ('Administrador', $1)`,
      [
        `PAGO proveedor C-${id_compra} · $${Math.round(total)}: ${nombres.join(', ')}. ETA ${eta}. Autoriza en Egresos · proveedores.`,
      ],
    )

    await client.query('COMMIT')
    return { ok: true, compra }
  } catch (err) {
    await client.query('ROLLBACK')
    throw err
  } finally {
    client.release()
  }
}

function asDateOnly(v: unknown, fallback: string): string {
  if (v == null) return fallback
  if (v instanceof Date && !Number.isNaN(v.getTime())) {
    return v.toISOString().slice(0, 10)
  }
  const s = String(v)
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10)
  const d = new Date(s)
  if (!Number.isNaN(d.getTime())) return d.toISOString().slice(0, 10)
  return fallback
}

export async function pagarCompra(input: {
  id_compra: number
  id_usuario_pago: number
  fecha_estimada_llegada?: string | null
  marcar_en_transito?: boolean
}): Promise<{ ok: true; compra: CompraRow } | { ok: false; error: string }> {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const { rows } = await client.query(
      `SELECT * FROM Compra WHERE id_compra = $1 FOR UPDATE`,
      [input.id_compra],
    )
    const compra = rows[0]
    if (!compra) {
      await client.query('ROLLBACK')
      return { ok: false, error: 'Compra no encontrada' }
    }
    if (compra.estado_pago === 'pagada') {
      await client.query('ROLLBACK')
      return { ok: false, error: 'La compra ya está pagada' }
    }
    if (compra.estado === 'cancelada') {
      await client.query('ROLLBACK')
      return { ok: false, error: 'La compra está cancelada' }
    }

    const fechaPago = new Date().toISOString().slice(0, 10)
    const eta = asDateOnly(
      input.fecha_estimada_llegada ?? compra.fecha_estimada_llegada,
      fechaPago,
    )
    const enTransito = Boolean(input.marcar_en_transito)

    const { rows: updated } = await client.query(
      `UPDATE Compra SET
         estado_pago = 'pagada',
         id_usuario_pago = $2,
         fecha_pago = $3,
         fecha_estimada_llegada = $4,
         estado = CASE WHEN $5 THEN 'en_transito' ELSE estado END
       WHERE id_compra = $1
       RETURNING *`,
      [input.id_compra, input.id_usuario_pago, fechaPago, eta, enTransito],
    )

    const { rows: dets } = await client.query<{
      cantidad: string
      costo_unitario: string
    }>(
      `SELECT cantidad, costo_unitario FROM DetalleCompra WHERE id_compra = $1`,
      [input.id_compra],
    )
    const total = dets.reduce(
      (s, d) => s + Number(d.cantidad) * Number(d.costo_unitario),
      0,
    )

    await client.query(
      `INSERT INTO Notificacion (rol_destino, mensaje)
       VALUES ('Comprador', $1), ('Encargado de Almacén', $2)`,
      [
        `C-${input.id_compra} pagada · $${Math.round(total)} · ETA ${eta}.`,
        enTransito
          ? `C-${input.id_compra} pagada y en tránsito. ETA ${eta}. Preparar recepción.`
          : `C-${input.id_compra} pagada. ETA ${eta}.`,
      ],
    )

    await client.query('COMMIT')
    return { ok: true, compra: updated[0] }
  } catch (err) {
    await client.query('ROLLBACK')
    throw err
  } finally {
    client.release()
  }
}

export async function marcarCompraEnTransito(
  id_compra: number,
): Promise<{ ok: true; compra: CompraRow } | { ok: false; error: string }> {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const { rows } = await client.query(
      `SELECT * FROM Compra WHERE id_compra = $1 FOR UPDATE`,
      [id_compra],
    )
    const compra = rows[0]
    if (!compra || compra.estado !== 'pedida') {
      await client.query('ROLLBACK')
      return {
        ok: false,
        error: 'Solo se pueden marcar pedidos en estado pedida',
      }
    }
    if (compra.estado_pago !== 'pagada') {
      await client.query('ROLLBACK')
      return {
        ok: false,
        error: 'La compra debe estar pagada antes de marcarla en tránsito',
      }
    }
    const { rows: updated } = await client.query(
      `UPDATE Compra SET estado = 'en_transito' WHERE id_compra = $1 RETURNING *`,
      [id_compra],
    )
    await client.query(
      `INSERT INTO Notificacion (rol_destino, mensaje)
       VALUES ('Encargado de Almacén', $1)`,
      [
        `C-${id_compra} en tránsito. Preparar verificación (ETA ${compra.fecha_estimada_llegada ?? '—'}).`,
      ],
    )
    await client.query('COMMIT')
    return { ok: true, compra: updated[0] }
  } catch (err) {
    await client.query('ROLLBACK')
    throw err
  } finally {
    client.release()
  }
}

export async function recibirCompra(input: {
  id_compra: number
  id_usuario: number
  lineas: Array<{
    id_detalle_compra: number
    id_tarima: number
    fecha_caducidad: string
    cantidad_recibida?: number
  }>
}): Promise<{ ok: true; compra: CompraRow } | { ok: false; error: string }> {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const { rows } = await client.query(
      `SELECT * FROM Compra WHERE id_compra = $1 FOR UPDATE`,
      [input.id_compra],
    )
    const compra = rows[0]
    if (!compra || !['pedida', 'en_transito'].includes(compra.estado as string)) {
      await client.query('ROLLBACK')
      return {
        ok: false,
        error: 'La compra debe estar pedida o en tránsito para recibirla',
      }
    }
    if (compra.estado_pago !== 'pagada') {
      await client.query('ROLLBACK')
      return {
        ok: false,
        error: 'No se puede recibir una compra sin pago registrado',
      }
    }

    const { rows: detalles } = await client.query<{
      id_detalle_compra: number
      id_ingrediente: number
      cantidad: string
    }>(
      `SELECT id_detalle_compra, id_ingrediente, cantidad
       FROM DetalleCompra WHERE id_compra = $1 FOR UPDATE`,
      [input.id_compra],
    )
    if (detalles.length === 0) {
      await client.query('ROLLBACK')
      return { ok: false, error: 'La compra no tiene líneas' }
    }

    const fecha = new Date().toISOString().slice(0, 10)

    for (const det of detalles) {
      const recv = input.lineas.find(
        (l) => l.id_detalle_compra === det.id_detalle_compra,
      )
      if (!recv) {
        await client.query('ROLLBACK')
        return {
          ok: false,
          error: `Falta ubicar el detalle D-${det.id_detalle_compra}`,
        }
      }

      const { rows: ya } = await client.query(
        `SELECT 1 FROM LoteInsumo WHERE id_detalle_compra = $1`,
        [det.id_detalle_compra],
      )
      if (ya.length > 0) continue

      const { rows: tarimas } = await client.query(
        `SELECT id_tarima FROM Tarima WHERE id_tarima = $1`,
        [recv.id_tarima],
      )
      if (!tarimas[0]) {
        await client.query('ROLLBACK')
        return { ok: false, error: `Tarima ${recv.id_tarima} no encontrada` }
      }

      const cantidad = recv.cantidad_recibida ?? Number(det.cantidad)
      const { rows: loteRows } = await client.query<{ id_lote_insumo: number }>(
        `INSERT INTO LoteInsumo (
           id_ingrediente, id_tarima, id_detalle_compra, fecha_caducidad,
           cantidad_disponible, id_usuario_recepcion, fecha_recepcion
         ) VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING id_lote_insumo`,
        [
          det.id_ingrediente,
          recv.id_tarima,
          det.id_detalle_compra,
          recv.fecha_caducidad.slice(0, 10),
          cantidad,
          input.id_usuario,
          fecha,
        ],
      )

      await client.query(
        `UPDATE Tarima SET estado = 'ocupada' WHERE id_tarima = $1`,
        [recv.id_tarima],
      )
      await client.query(
        `UPDATE DetalleCompra SET id_tarima_sugerida = $2
         WHERE id_detalle_compra = $1`,
        [det.id_detalle_compra, recv.id_tarima],
      )
      await client.query(
        `INSERT INTO MovimientoInventario (
           tipo, id_lote_insumo, cantidad, id_usuario, fecha, nota
         ) VALUES (
           'entrada_insumo', $1, $2, $3, $4, $5
         )`,
        [
          loteRows[0].id_lote_insumo,
          cantidad,
          input.id_usuario,
          fecha,
          `Recepción compra C-${input.id_compra}`,
        ],
      )
    }

    const { rows: updated } = await client.query(
      `UPDATE Compra SET estado = 'recibida' WHERE id_compra = $1 RETURNING *`,
      [input.id_compra],
    )

    await client.query(
      `INSERT INTO Notificacion (rol_destino, mensaje)
       VALUES
         ('Comprador', $1),
         ('Encargado de Producción', $2)`,
      [
        `C-${input.id_compra} recibida y verificada en almacén. Stock actualizado.`,
        `Insumos de C-${input.id_compra} ya están en anaquel. Puedes producir.`,
      ],
    )

    await client.query('COMMIT')
    return { ok: true, compra: updated[0] }
  } catch (err) {
    await client.query('ROLLBACK')
    throw err
  } finally {
    client.release()
  }
}
