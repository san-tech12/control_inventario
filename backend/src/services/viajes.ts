import type pg from 'pg'
import { pool } from '../db.js'

function nowTime(): string {
  return new Date().toTimeString().slice(0, 8)
}

export async function elegirEquipoMontacargas(
  client: pg.PoolClient,
): Promise<
  | {
      ok: true
      id_montacargas: number
      id_usuario: number
      codigo: string
      operadorNombre: string
    }
  | { ok: false; error: string }
> {
  const { rows: libres } = await client.query<{
    id_montacargas: number
    codigo: string
    id_usuario: number | null
  }>(
    `SELECT id_montacargas, codigo, id_usuario
     FROM Montacargas
     WHERE estado = 'disponible'
     ORDER BY id_montacargas`,
  )
  if (libres.length === 0) {
    return { ok: false, error: 'No hay montacargas disponibles' }
  }

  const { rows: operadores } = await client.query<{
    id_usuario: number
    nombre: string
  }>(
    `SELECT id_usuario, nombre FROM Usuario
     WHERE activo = TRUE AND rol = 'Operador de Montacargas'
     ORDER BY id_usuario`,
  )
  if (operadores.length === 0) {
    return { ok: false, error: 'No hay operadores de montacargas activos' }
  }

  const conHabitual = libres.find(
    (m) =>
      m.id_usuario != null &&
      operadores.some((o) => o.id_usuario === m.id_usuario),
  )
  const mc = conHabitual ?? libres[0]
  const op =
    (mc.id_usuario != null
      ? operadores.find((o) => o.id_usuario === mc.id_usuario)
      : null) ?? operadores[0]

  return {
    ok: true,
    id_montacargas: mc.id_montacargas,
    id_usuario: op.id_usuario,
    codigo: mc.codigo,
    operadorNombre: op.nombre,
  }
}

export async function aplicarAsignacionViaje(
  client: pg.PoolClient,
  input: {
    id_orden_carga: number
    id_montacargas: number
    id_usuario: number
  },
): Promise<
  | { ok: true; resumen: string; codigo: string; operador: string }
  | { ok: false; error: string }
> {
  const { rows: ordenes } = await client.query<{
    estado: string
    id_muelle: number | null
  }>(
    `SELECT estado, id_muelle FROM OrdenCarga WHERE id_orden_carga = $1 FOR UPDATE`,
    [input.id_orden_carga],
  )
  const orden = ordenes[0]
  if (!orden || orden.estado !== 'En surtido') {
    return {
      ok: false,
      error: 'La orden debe estar en surtido (con salida del picker)',
    }
  }
  if (orden.id_muelle == null) {
    return {
      ok: false,
      error: 'La orden no tiene muelle en el plan de carga',
    }
  }

  const { rows: mcs } = await client.query<{
    codigo: string
    estado: string
  }>(`SELECT codigo, estado FROM Montacargas WHERE id_montacargas = $1 FOR UPDATE`, [
    input.id_montacargas,
  ])
  const mc = mcs[0]
  if (!mc || mc.estado !== 'disponible') {
    return { ok: false, error: 'El montacargas no está disponible' }
  }

  const { rows: ops } = await client.query<{ nombre: string }>(
    `SELECT nombre FROM Usuario
     WHERE id_usuario = $1 AND rol = 'Operador de Montacargas' AND activo = TRUE`,
    [input.id_usuario],
  )
  if (!ops[0]) {
    return { ok: false, error: 'Operador de montacargas inválido' }
  }

  const { rows: activos } = await client.query(
    `SELECT 1 FROM MovimientoCarga
     WHERE id_orden_carga = $1 AND hora_fin IS NULL
     LIMIT 1`,
    [input.id_orden_carga],
  )
  if (activos.length > 0) {
    return {
      ok: false,
      error: 'Esta orden ya tiene un viaje de montacargas activo',
    }
  }

  const resumen = `OC-${input.id_orden_carga} → muelle`

  await client.query(
    `INSERT INTO MovimientoCarga (
       id_orden_carga, id_montacargas, id_usuario, hora_inicio, hora_fin
     ) VALUES ($1, $2, $3, NULL, NULL)`,
    [input.id_orden_carga, input.id_montacargas, input.id_usuario],
  )
  await client.query(
    `UPDATE Montacargas SET estado = 'en_uso' WHERE id_montacargas = $1`,
    [input.id_montacargas],
  )
  await client.query(
    `UPDATE OrdenCarga SET estado = 'En traslado' WHERE id_orden_carga = $1`,
    [input.id_orden_carga],
  )
  await client.query(
    `INSERT INTO Notificacion (id_orden_carga, rol_destino, id_usuario_destino, mensaje)
     VALUES ($1, 'Operador de Montacargas', $2, $3)`,
    [
      input.id_orden_carga,
      input.id_usuario,
      `${mc.codigo} → OC-${input.id_orden_carga}: ${resumen}. Abre Movimientos asignados.`,
    ],
  )
  await client.query(
    `INSERT INTO Notificacion (id_orden_carga, rol_destino, mensaje)
     VALUES ($1, 'Encargado de Almacén', $2)`,
    [
      input.id_orden_carga,
      `Misión automática ${mc.codigo} (${ops[0].nombre}): ${resumen}. Solo supervisa el traslado.`,
    ],
  )

  return {
    ok: true,
    resumen,
    codigo: mc.codigo,
    operador: ops[0].nombre,
  }
}

export async function autoAsignarTrasSurtido(
  client: pg.PoolClient,
  id_orden_carga: number,
) {
  const equipo = await elegirEquipoMontacargas(client)
  if (!equipo.ok) return equipo
  return aplicarAsignacionViaje(client, {
    id_orden_carga,
    id_montacargas: equipo.id_montacargas,
    id_usuario: equipo.id_usuario,
  })
}

export async function listMovimientos() {
  const { rows } = await pool.query(
    `SELECT m.*, mc.codigo AS montacargas_codigo, u.nombre AS operador_nombre,
            o.estado AS orden_estado
     FROM MovimientoCarga m
     JOIN Montacargas mc ON mc.id_montacargas = m.id_montacargas
     JOIN Usuario u ON u.id_usuario = m.id_usuario
     JOIN OrdenCarga o ON o.id_orden_carga = m.id_orden_carga
     ORDER BY m.id_movimiento DESC`,
  )
  return { movimientos: rows }
}

export async function iniciarViaje(
  id_movimiento: number,
): Promise<{ ok: true; movimiento: Record<string, unknown> } | { ok: false; error: string }> {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const { rows } = await client.query(
      `SELECT * FROM MovimientoCarga WHERE id_movimiento = $1 FOR UPDATE`,
      [id_movimiento],
    )
    const mov = rows[0]
    if (!mov) {
      await client.query('ROLLBACK')
      return { ok: false, error: 'Movimiento no encontrado' }
    }
    if (mov.hora_fin) {
      await client.query('ROLLBACK')
      return { ok: false, error: 'El viaje ya terminó' }
    }
    if (mov.hora_inicio) {
      await client.query('ROLLBACK')
      return { ok: false, error: 'El viaje ya fue iniciado' }
    }
    const { rows: updated } = await client.query(
      `UPDATE MovimientoCarga SET hora_inicio = $2::time
       WHERE id_movimiento = $1 RETURNING *`,
      [id_movimiento, nowTime()],
    )
    await client.query('COMMIT')
    return { ok: true, movimiento: updated[0] }
  } catch (err) {
    await client.query('ROLLBACK')
    throw err
  } finally {
    client.release()
  }
}

export async function finalizarViaje(
  id_movimiento: number,
): Promise<{ ok: true; movimiento: Record<string, unknown> } | { ok: false; error: string }> {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const { rows } = await client.query(
      `SELECT * FROM MovimientoCarga WHERE id_movimiento = $1 FOR UPDATE`,
      [id_movimiento],
    )
    const mov = rows[0]
    if (!mov) {
      await client.query('ROLLBACK')
      return { ok: false, error: 'Movimiento no encontrado' }
    }
    if (mov.hora_fin) {
      await client.query('ROLLBACK')
      return { ok: false, error: 'El viaje ya terminó' }
    }
    const t = nowTime()
    const { rows: updated } = await client.query(
      `UPDATE MovimientoCarga
       SET hora_inicio = COALESCE(hora_inicio, $2::time),
           hora_fin = $2::time
       WHERE id_movimiento = $1
       RETURNING *`,
      [id_movimiento, t],
    )
    await client.query(
      `UPDATE Montacargas SET estado = 'disponible' WHERE id_montacargas = $1`,
      [mov.id_montacargas],
    )
    await client.query(
      `UPDATE OrdenCarga SET estado = 'Cargada' WHERE id_orden_carga = $1`,
      [mov.id_orden_carga],
    )
    await client.query('COMMIT')
    return { ok: true, movimiento: updated[0] }
  } catch (err) {
    await client.query('ROLLBACK')
    throw err
  } finally {
    client.release()
  }
}
