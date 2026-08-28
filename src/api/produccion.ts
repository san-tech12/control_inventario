import { apiFetch } from './client'
import type {
  EstadoUbicacionLote,
  LoteProducto,
  Produccion,
  Receta,
} from '../data/types'

function num(v: unknown, fallback = 0): number {
  const n = Number(v)
  return Number.isFinite(n) ? n : fallback
}

function str(v: unknown, fallback = ''): string {
  return v == null ? fallback : String(v)
}

function dateOnly(v: unknown): string | null {
  if (v == null) return null
  if (v instanceof Date) return v.toISOString().slice(0, 10)
  const s = String(v)
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10)
  const d = new Date(s)
  return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10)
}

export function mapProduccion(p: Record<string, unknown>): Produccion {
  return {
    id_produccion: num(p.id_produccion),
    id_producto: num(p.id_producto),
    id_usuario: num(p.id_usuario),
    fecha: dateOnly(p.fecha) ?? new Date().toISOString().slice(0, 10),
    cantidad_producida: num(p.cantidad_producida),
  }
}

export function mapReceta(r: Record<string, unknown>): Receta {
  return {
    id_receta: num(r.id_receta),
    id_producto: num(r.id_producto),
    id_ingrediente: num(r.id_ingrediente),
    cantidad_requerida: num(r.cantidad_requerida),
  }
}

export function mapLoteProductoFull(l: Record<string, unknown>): LoteProducto {
  return {
    id_lote_producto: num(l.id_lote_producto),
    id_producto: num(l.id_producto),
    id_produccion: num(l.id_produccion),
    id_tarima: l.id_tarima == null ? null : num(l.id_tarima),
    fecha_caducidad: dateOnly(l.fecha_caducidad),
    cantidad_disponible: num(l.cantidad_disponible),
    estado_ubicacion: str(
      l.estado_ubicacion,
      'ubicado',
    ) as EstadoUbicacionLote,
    merma_revisada: Boolean(l.merma_revisada),
    etiqueta_generada: Boolean(l.etiqueta_generada),
    id_usuario_ubicacion:
      l.id_usuario_ubicacion == null ? null : num(l.id_usuario_ubicacion),
    fecha_ubicacion: dateOnly(l.fecha_ubicacion),
  }
}

export async function apiGetProduccionBundle() {
  const res = await apiFetch<{
    producciones: Record<string, unknown>[]
    consumos: Record<string, unknown>[]
    recetas: Record<string, unknown>[]
    mermas: Record<string, unknown>[]
  }>('/api/produccion')
  return {
    producciones: res.producciones.map(mapProduccion),
    consumos: res.consumos.map((c) => ({
      id_consumo: num(c.id_consumo),
      id_produccion: num(c.id_produccion),
      id_lote_insumo: num(c.id_lote_insumo),
      cantidad_consumida: num(c.cantidad_consumida),
    })),
    recetas: res.recetas.map(mapReceta),
    mermas: res.mermas.map((m) => ({
      id_merma: num(m.id_merma),
      id_produccion: m.id_produccion == null ? null : num(m.id_produccion),
      id_orden_carga: m.id_orden_carga == null ? null : num(m.id_orden_carga),
      origen: str(m.origen, 'produccion') as 'produccion',
      cantidad: num(m.cantidad),
      motivo: str(m.motivo),
    })),
  }
}

export async function apiCrearProduccion(body: {
  id_producto: number
  cantidad_producida: number
}) {
  return apiFetch<{
    produccion: Record<string, unknown>
    id_lote_producto: number
  }>('/api/produccion', { method: 'POST', body: JSON.stringify(body) })
}

export async function apiMermaProduccion(
  id: number,
  body: { cantidad: number; motivo?: string },
) {
  return apiFetch<{ lote: Record<string, unknown> }>(
    `/api/produccion/${id}/merma`,
    { method: 'POST', body: JSON.stringify(body) },
  )
}

export async function apiCaducidadLote(
  id: number,
  fecha_caducidad: string,
) {
  return apiFetch<{ lote: Record<string, unknown> }>(
    `/api/lotes-producto/${id}/caducidad`,
    { method: 'POST', body: JSON.stringify({ fecha_caducidad }) },
  )
}

export async function apiEtiquetaLote(id: number) {
  return apiFetch<{ lote: Record<string, unknown> }>(
    `/api/lotes-producto/${id}/etiqueta`,
    { method: 'POST' },
  )
}

export async function apiLiberarLote(id: number) {
  return apiFetch<{ lote: Record<string, unknown> }>(
    `/api/lotes-producto/${id}/liberar`,
    { method: 'POST' },
  )
}

export async function apiUbicarLote(id: number, id_tarima: number) {
  return apiFetch<{ lote: Record<string, unknown> }>(
    `/api/lotes-producto/${id}/ubicar`,
    { method: 'POST', body: JSON.stringify({ id_tarima }) },
  )
}
