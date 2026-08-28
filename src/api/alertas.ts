import { apiFetch } from './client'
import type { Notificacion, Rol, Usuario } from '../data/types'

function num(v: unknown, fallback = 0): number {
  const n = Number(v)
  return Number.isFinite(n) ? n : fallback
}

function str(v: unknown, fallback = ''): string {
  return v == null ? fallback : String(v)
}

function iso(v: unknown): string {
  if (v == null) return new Date().toISOString()
  if (v instanceof Date) return v.toISOString()
  return String(v)
}

export function mapNotificacion(n: Record<string, unknown>): Notificacion {
  return {
    id_notificacion: num(n.id_notificacion),
    id_orden_carga: n.id_orden_carga == null ? null : num(n.id_orden_carga),
    rol_destino: str(n.rol_destino) as Rol,
    id_usuario_destino:
      n.id_usuario_destino == null ? null : num(n.id_usuario_destino),
    mensaje: str(n.mensaje),
    href: n.href == null ? null : str(n.href),
    fecha_creacion: iso(n.fecha_creacion),
    leida: Boolean(n.leida),
  }
}

export function mapUsuarioLite(u: Record<string, unknown>): Usuario {
  return {
    id_usuario: num(u.id_usuario),
    nombre: str(u.nombre),
    username: str(u.username),
    password: '',
    rol: str(u.rol) as Rol,
    activo: Boolean(u.activo),
    foto: u.foto == null ? null : str(u.foto),
    frase: u.frase == null ? '' : str(u.frase),
  }
}

export async function apiGetNotificaciones(incluirLeidas = false) {
  const q = incluirLeidas ? '?leidas=1' : ''
  const res = await apiFetch<{ notificaciones: Record<string, unknown>[] }>(
    `/api/notificaciones${q}`,
  )
  return res.notificaciones.map(mapNotificacion)
}

export async function apiCrearNotificacion(body: {
  rol_destino: Rol
  id_usuario_destino?: number | null
  id_orden_carga?: number | null
  mensaje: string
  href?: string | null
}) {
  return apiFetch<{ notificacion: Record<string, unknown> }>(
    '/api/notificaciones',
    { method: 'POST', body: JSON.stringify(body) },
  )
}

export async function apiMarcarNotificacionLeida(id: number) {
  return apiFetch<{ notificacion: Record<string, unknown> }>(
    `/api/notificaciones/${id}/leida`,
    { method: 'POST' },
  )
}

export async function apiGetUsuarios() {
  const res = await apiFetch<{ usuarios: Record<string, unknown>[] }>(
    '/api/usuarios',
  )
  return res.usuarios.map(mapUsuarioLite)
}
