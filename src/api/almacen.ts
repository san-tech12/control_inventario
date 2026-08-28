import { apiFetch } from './client'
import type { ConteoInventario, Merma, OrigenMerma } from '../data/types'

function num(v: unknown, fallback = 0): number {
  const n = Number(v)
  return Number.isFinite(n) ? n : fallback
}

function str(v: unknown, fallback = ''): string {
  return v == null ? fallback : String(v)
}

function dateOnly(v: unknown): string {
  if (v == null) return new Date().toISOString().slice(0, 10)
  if (v instanceof Date) return v.toISOString().slice(0, 10)
  const s = String(v)
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10)
  const d = new Date(s)
  return Number.isNaN(d.getTime())
    ? new Date().toISOString().slice(0, 10)
    : d.toISOString().slice(0, 10)
}

export function mapMerma(m: Record<string, unknown>): Merma {
  return {
    id_merma: num(m.id_merma),
    id_produccion: m.id_produccion == null ? null : num(m.id_produccion),
    id_orden_carga: m.id_orden_carga == null ? null : num(m.id_orden_carga),
    origen: str(m.origen, 'almacen') as OrigenMerma,
    cantidad: num(m.cantidad),
    motivo: str(m.motivo),
  }
}

export function mapConteo(c: Record<string, unknown>): ConteoInventario {
  return {
    id_conteo: num(c.id_conteo),
    id_tarima: num(c.id_tarima),
    id_usuario: num(c.id_usuario),
    fecha: dateOnly(c.fecha),
    cantidad_sistema: num(c.cantidad_sistema),
    cantidad_fisica: num(c.cantidad_fisica),
    diferencia: num(c.diferencia),
  }
}

export async function apiGetConteos() {
  const res = await apiFetch<{ conteos: Record<string, unknown>[] }>(
    '/api/conteos',
  )
  return res.conteos.map(mapConteo)
}

export async function apiGetMermas() {
  const res = await apiFetch<{ mermas: Record<string, unknown>[] }>(
    '/api/mermas',
  )
  return res.mermas.map(mapMerma)
}

export async function apiRegistrarConteo(body: {
  id_tarima: number
  cantidad_fisica: number
}) {
  return apiFetch<{ conteo: Record<string, unknown> }>('/api/conteos', {
    method: 'POST',
    body: JSON.stringify(body),
  })
}

export async function apiRetirarLote(body: {
  id_lote_producto?: number | null
  id_lote_insumo?: number | null
  cantidad: number
  motivo: string
}) {
  return apiFetch<{ merma: Record<string, unknown>; id_merma: number }>(
    '/api/retiros',
    { method: 'POST', body: JSON.stringify(body) },
  )
}
