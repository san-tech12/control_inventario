import { pool } from '../db.js'

export type Row = Record<string, unknown>

const ROLES = new Set([
  'Administrador',
  'Comprador',
  'Encargado de Producción',
  'Encargado de Almacén',
  'Picker',
  'Operador de Montacargas',
  'Vendedor',
])

export async function listMisNotificaciones(input: {
  id_usuario: number
  rol: string
  incluirLeidas?: boolean
}): Promise<Row[]> {
  const { rows } = await pool.query(
    `SELECT id_notificacion, id_orden_carga, rol_destino, id_usuario_destino,
            mensaje, href, fecha_creacion, leida
     FROM Notificacion
     WHERE (
         id_usuario_destino = $1
         OR (id_usuario_destino IS NULL AND rol_destino = $2)
       )
       AND ($3::boolean OR leida = FALSE)
     ORDER BY fecha_creacion DESC
     LIMIT 100`,
    [input.id_usuario, input.rol, Boolean(input.incluirLeidas)],
  )
  return rows
}

export async function crearNotificacion(input: {
  rol_destino: string
  id_usuario_destino?: number | null
  id_orden_carga?: number | null
  mensaje: string
  href?: string | null
}): Promise<{ ok: true; notificacion: Row } | { ok: false; error: string }> {
  if (!ROLES.has(input.rol_destino)) {
    return { ok: false, error: 'Rol destino inválido' }
  }
  const mensaje = input.mensaje.trim()
  if (!mensaje) {
    return { ok: false, error: 'Mensaje vacío' }
  }
  if (input.id_usuario_destino != null) {
    const { rows } = await pool.query<{ id_usuario: number; rol: string }>(
      `SELECT id_usuario, rol FROM Usuario
       WHERE id_usuario = $1 AND activo = TRUE`,
      [input.id_usuario_destino],
    )
    const u = rows[0]
    if (!u) {
      return { ok: false, error: 'Usuario destino no encontrado' }
    }
    if (u.rol !== input.rol_destino) {
      return {
        ok: false,
        error: 'El usuario no pertenece al rol seleccionado',
      }
    }
  }
  if (input.id_orden_carga != null) {
    const { rows } = await pool.query(
      `SELECT 1 FROM OrdenCarga WHERE id_orden_carga = $1`,
      [input.id_orden_carga],
    )
    if (!rows[0]) {
      return { ok: false, error: 'Orden no encontrada' }
    }
  }

  const { rows } = await pool.query(
    `INSERT INTO Notificacion
       (id_orden_carga, rol_destino, id_usuario_destino, mensaje, href)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id_notificacion, id_orden_carga, rol_destino, id_usuario_destino,
               mensaje, href, fecha_creacion, leida`,
    [
      input.id_orden_carga ?? null,
      input.rol_destino,
      input.id_usuario_destino ?? null,
      mensaje,
      input.href?.trim() || null,
    ],
  )
  return { ok: true, notificacion: rows[0] }
}

export async function marcarNotificacionLeida(input: {
  id_notificacion: number
  id_usuario: number
  rol: string
}): Promise<{ ok: true; notificacion: Row } | { ok: false; error: string }> {
  const { rows: found } = await pool.query<Row>(
    `SELECT id_notificacion, id_usuario_destino, rol_destino, leida
     FROM Notificacion WHERE id_notificacion = $1`,
    [input.id_notificacion],
  )
  const n = found[0]
  if (!n) {
    return { ok: false, error: 'Notificación no encontrada' }
  }
  const destUser = n.id_usuario_destino as number | null
  const destRol = String(n.rol_destino)
  const mine =
    destUser != null
      ? destUser === input.id_usuario
      : destRol === input.rol || input.rol === 'Administrador'
  if (!mine) {
    return { ok: false, error: 'No puedes marcar esta notificación' }
  }
  const { rows } = await pool.query(
    `UPDATE Notificacion SET leida = TRUE
     WHERE id_notificacion = $1
     RETURNING id_notificacion, id_orden_carga, rol_destino, id_usuario_destino,
               mensaje, href, fecha_creacion, leida`,
    [input.id_notificacion],
  )
  return { ok: true, notificacion: rows[0] }
}
