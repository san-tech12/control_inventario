import type pg from 'pg'
import { pool } from '../db.js'
import { publicarPlanSurtido } from './publicarPlan.js'

export type CrearOrdenInput = {
  id_distribuidor: number
  id_usuario: number
  fecha?: string
  productos: Array<{
    id_producto: number
    cantidad: number
    tipo_precio?: 'mayoreo' | 'menudeo'
    precio_aplicado?: number
  }>
  pago: { nombre: string; clabe: string; referencia: string }
  contacto?: { nombre: string; telefono: string } | null
  condiciones: { texto: string; dias?: number | null }
  soporte?: {
    nombre: string
    mime: string
    data: string
    notas?: string
  } | null
}

export type OrdenRow = Record<string, unknown>

function money(n: number) {
  return Math.round(n * 100) / 100
}

export async function crearOrdenVenta(
  input: CrearOrdenInput,
): Promise<{ ok: true; orden: OrdenRow } | { ok: false; error: string }> {
  const pagoNombre = input.pago.nombre.trim()
  const pagoClabe = input.pago.clabe.replace(/\D/g, '').slice(0, 18)
  const pagoRef = input.pago.referencia.trim()
  if (!pagoNombre || pagoClabe.length !== 18 || !pagoRef) {
    return {
      ok: false,
      error: 'Completa datos de pago: nombre, CLABE (18 dígitos) y referencia',
    }
  }
  const condicionesTexto = (input.condiciones?.texto ?? '').trim()
  if (!condicionesTexto) {
    return {
      ok: false,
      error: 'Indica las condiciones de pago pactadas con el cliente',
    }
  }
  if (!input.productos?.length) {
    return { ok: false, error: 'Agrega al menos un producto con cantidad' }
  }

  const client = await pool.connect()
  try {
    await client.query('BEGIN')

    const { rows: distRows } = await client.query<{
      contacto_nombre: string
      telefono: string
    }>(
      `SELECT contacto_nombre, telefono FROM Distribuidor WHERE id_distribuidor = $1`,
      [input.id_distribuidor],
    )
    if (!distRows[0]) {
      await client.query('ROLLBACK')
      return { ok: false, error: 'Distribuidor no encontrado' }
    }
    const dist = distRows[0]

    const dias_credito =
      input.condiciones.dias == null
        ? null
        : Math.max(0, Number(input.condiciones.dias) || 0)

    const contactoNombre =
      input.contacto?.nombre.trim() || dist.contacto_nombre.trim() || ''
    const contactoTel =
      (input.contacto?.telefono ?? '').replace(/\D/g, '') ||
      dist.telefono.replace(/\D/g, '') ||
      ''

    const tieneArchivo = Boolean(input.soporte?.data && input.soporte?.nombre)
    const fecha = input.fecha ?? new Date().toISOString().slice(0, 10)

    const { rows: ordenRows } = await client.query(
      `INSERT INTO OrdenCarga (
         id_distribuidor, id_usuario, fecha, estado, estado_pago,
         contacto_nombre, contacto_telefono,
         condiciones_credito, dias_credito,
         soporte_nombre, soporte_mime, soporte_data, soporte_notas,
         pago_nombre, pago_clabe, pago_referencia
       ) VALUES (
         $1, $2, $3, 'Borrador', 'por_pagar',
         $4, $5, $6, $7,
         $8, $9, $10, $11,
         $12, $13, $14
       )
       RETURNING *`,
      [
        input.id_distribuidor,
        input.id_usuario,
        fecha,
        contactoNombre,
        contactoTel,
        condicionesTexto,
        dias_credito,
        tieneArchivo ? input.soporte!.nombre : null,
        tieneArchivo ? input.soporte!.mime : null,
        tieneArchivo ? input.soporte!.data : null,
        input.soporte?.notas?.trim() || null,
        pagoNombre,
        pagoClabe,
        pagoRef,
      ],
    )
    const orden = ordenRows[0]
    const id_orden_carga = orden.id_orden_carga as number

    let totalImporte = 0
    for (const req of input.productos) {
      if (!(req.cantidad > 0)) {
        await client.query('ROLLBACK')
        return { ok: false, error: 'Cantidad inválida en productos' }
      }
      const { rows: prodRows } = await client.query<{
        id_producto: number
        precio_mayoreo: string
        precio_menudeo: string
      }>(
        `SELECT id_producto, precio_mayoreo, precio_menudeo
         FROM Producto WHERE id_producto = $1 AND activo = TRUE`,
        [req.id_producto],
      )
      const prod = prodRows[0]
      if (!prod) {
        await client.query('ROLLBACK')
        return { ok: false, error: `Producto ${req.id_producto} no encontrado` }
      }
      const tipo_precio = req.tipo_precio ?? 'menudeo'
      const precio_aplicado =
        req.precio_aplicado ??
        Number(
          tipo_precio === 'mayoreo' ? prod.precio_mayoreo : prod.precio_menudeo,
        )
      totalImporte += Number(req.cantidad) * precio_aplicado
      await client.query(
        `INSERT INTO SolicitudCarga (
           id_orden_carga, id_producto, cantidad, tipo_precio, precio_aplicado
         ) VALUES ($1, $2, $3, $4, $5)`,
        [
          id_orden_carga,
          req.id_producto,
          req.cantidad,
          tipo_precio,
          money(precio_aplicado),
        ],
      )
    }

    await client.query(
      `INSERT INTO Notificacion (id_orden_carga, rol_destino, mensaje)
       VALUES ($1, 'Administrador', $2)`,
      [
        id_orden_carga,
        `COBRO OV-${id_orden_carga} · $${Math.round(totalImporte)}. Autoriza en Ingresos · clientes (cobro o crédito).`,
      ],
    )

    await client.query('COMMIT')
    return { ok: true, orden }
  } catch (err) {
    await client.query('ROLLBACK')
    throw err
  } finally {
    client.release()
  }
}

export async function pagarOrden(input: {
  id_orden_carga: number
  id_usuario_pago: number
}): Promise<
  | {
      ok: true
      orden: OrdenRow
      plan: { publicado: boolean; resumen?: string; error?: string }
    }
  | { ok: false; error: string }
> {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')

    const { rows } = await client.query(
      `SELECT * FROM OrdenCarga WHERE id_orden_carga = $1 FOR UPDATE`,
      [input.id_orden_carga],
    )
    const orden = rows[0] as OrdenRow | undefined
    if (!orden) {
      await client.query('ROLLBACK')
      return { ok: false, error: 'Orden no encontrada' }
    }

    if (orden.estado_pago === 'pagada') {
      await client.query('ROLLBACK')
      return { ok: false, error: 'La orden ya está pagada' }
    }

    const fechaPago = new Date().toISOString().slice(0, 10)

    // Cobro de cartera: ya autorizada a crédito
    if (orden.estado_pago === 'credito') {
      const { rows: updated } = await client.query(
        `UPDATE OrdenCarga
         SET estado_pago = 'pagada',
             id_usuario_pago = $2,
             fecha_pago = $3
         WHERE id_orden_carga = $1
         RETURNING *`,
        [input.id_orden_carga, input.id_usuario_pago, fechaPago],
      )
      await client.query('COMMIT')
      return {
        ok: true,
        orden: updated[0],
        plan: {
          publicado: false,
          resumen: 'Cobro de cartera (sin republicar plan)',
        },
      }
    }

    if (orden.estado !== 'Borrador') {
      await client.query('ROLLBACK')
      return {
        ok: false,
        error:
          'Solo se confirman cobros/autorizaciones en borrador (antes de surtido)',
      }
    }

    await client.query(
      `UPDATE OrdenCarga
       SET estado_pago = 'pagada',
           id_usuario_pago = $2,
           fecha_pago = $3
       WHERE id_orden_carga = $1`,
      [input.id_orden_carga, input.id_usuario_pago, fechaPago],
    )

    const autoPlan = await publicarPlanSurtido(
      client,
      input.id_orden_carga,
      null,
      { silenciosoAlmacen: true },
    )

    if (autoPlan.ok) {
      await client.query(
        `INSERT INTO Notificacion (id_orden_carga, rol_destino, mensaje)
         VALUES ($1, 'Encargado de Almacén', $2)`,
        [
          input.id_orden_carga,
          `OC-${input.id_orden_carga} cobrada · plan auto. Supervisa picker/MC.`,
        ],
      )
    } else {
      await client.query(
        `INSERT INTO Notificacion (id_orden_carga, rol_destino, mensaje)
         VALUES ($1, 'Encargado de Almacén', $2)`,
        [
          input.id_orden_carga,
          `OC-${input.id_orden_carga} pagada. Plan no auto: ${autoPlan.error}`,
        ],
      )
    }

    const { rows: finalRows } = await client.query(
      `SELECT * FROM OrdenCarga WHERE id_orden_carga = $1`,
      [input.id_orden_carga],
    )

    await client.query('COMMIT')
    return {
      ok: true,
      orden: finalRows[0],
      plan: autoPlan.ok
        ? { publicado: true, resumen: autoPlan.resumen }
        : { publicado: false, error: autoPlan.error },
    }
  } catch (err) {
    await client.query('ROLLBACK')
    throw err
  } finally {
    client.release()
  }
}

/** Autoriza despacho a crédito: libera plan; el dinero queda en cartera. */
export async function autorizarCreditoOrden(input: {
  id_orden_carga: number
  id_usuario: number
}): Promise<
  | {
      ok: true
      orden: OrdenRow
      plan: { publicado: boolean; resumen?: string; error?: string }
    }
  | { ok: false; error: string }
> {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')

    const { rows } = await client.query(
      `SELECT * FROM OrdenCarga WHERE id_orden_carga = $1 FOR UPDATE`,
      [input.id_orden_carga],
    )
    const orden = rows[0] as OrdenRow | undefined
    if (!orden) {
      await client.query('ROLLBACK')
      return { ok: false, error: 'Orden no encontrada' }
    }

    if (orden.estado_pago !== 'por_pagar') {
      await client.query('ROLLBACK')
      return {
        ok: false,
        error: 'Solo se autoriza crédito en órdenes por autorizar',
      }
    }
    if (orden.estado !== 'Borrador') {
      await client.query('ROLLBACK')
      return {
        ok: false,
        error: 'Solo se autoriza crédito en borrador (antes de surtido)',
      }
    }

    const dias = orden.dias_credito == null ? null : Number(orden.dias_credito)
    if (!(dias != null && dias > 0)) {
      await client.query('ROLLBACK')
      return {
        ok: false,
        error: 'La OV no tiene días de crédito; usa Confirmar cobro',
      }
    }

    await client.query(
      `UPDATE OrdenCarga
       SET estado_pago = 'credito',
           id_usuario_pago = $2,
           fecha_pago = NULL
       WHERE id_orden_carga = $1`,
      [input.id_orden_carga, input.id_usuario],
    )

    const autoPlan = await publicarPlanSurtido(
      client,
      input.id_orden_carga,
      null,
      { silenciosoAlmacen: true },
    )

    if (autoPlan.ok) {
      await client.query(
        `INSERT INTO Notificacion (id_orden_carga, rol_destino, mensaje)
         VALUES ($1, 'Encargado de Almacén', $2)`,
        [
          input.id_orden_carga,
          `OC-${input.id_orden_carga} crédito autorizado · plan auto. Supervisa picker/MC.`,
        ],
      )
    } else {
      await client.query(
        `INSERT INTO Notificacion (id_orden_carga, rol_destino, mensaje)
         VALUES ($1, 'Encargado de Almacén', $2)`,
        [
          input.id_orden_carga,
          `OC-${input.id_orden_carga} crédito OK. Plan no auto: ${autoPlan.error}`,
        ],
      )
    }

    await client.query(
      `INSERT INTO Notificacion (id_orden_carga, rol_destino, mensaje)
       VALUES ($1, 'Vendedor', $2)`,
      [
        input.id_orden_carga,
        `OV-${input.id_orden_carga} autorizada a crédito (${dias} días). Despacho liberado; cobro pendiente.`,
      ],
    )

    const { rows: finalRows } = await client.query(
      `SELECT * FROM OrdenCarga WHERE id_orden_carga = $1`,
      [input.id_orden_carga],
    )

    await client.query('COMMIT')
    return {
      ok: true,
      orden: finalRows[0],
      plan: autoPlan.ok
        ? { publicado: true, resumen: autoPlan.resumen }
        : { publicado: false, error: autoPlan.error },
    }
  } catch (err) {
    await client.query('ROLLBACK')
    throw err
  } finally {
    client.release()
  }
}

export async function getOrdenDetalle(
  id_orden_carga: number,
): Promise<{
  orden: OrdenRow
  solicitudes: OrdenRow[]
  plan: OrdenRow[]
} | null> {
  const { rows: ordenes } = await pool.query(
    `SELECT * FROM OrdenCarga WHERE id_orden_carga = $1`,
    [id_orden_carga],
  )
  if (!ordenes[0]) return null
  const { rows: solicitudes } = await pool.query(
    `SELECT * FROM SolicitudCarga WHERE id_orden_carga = $1 ORDER BY id_solicitud`,
    [id_orden_carga],
  )
  const { rows: plan } = await pool.query(
    `SELECT * FROM PlanLineaCarga WHERE id_orden_carga = $1 ORDER BY id_plan_linea`,
    [id_orden_carga],
  )
  return { orden: ordenes[0], solicitudes, plan }
}
