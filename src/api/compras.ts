import { apiFetch } from './client'
import type {
  Compra,
  DetalleCompra,
  EstadoCompra,
  EstadoPagoCompra,
  Ingrediente,
  LoteInsumo,
  Proveedor,
  Tarima,
  TipoInsumo,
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

export function mapProveedor(p: Record<string, unknown>): Proveedor {
  return {
    id_proveedor: num(p.id_proveedor),
    nombre: str(p.nombre),
    contacto_nombre: str(p.contacto),
    telefono: '',
    rfc: '',
    razon_social: '',
    regimen_fiscal: '',
    correo_facturacion: '',
    clabe: '',
    banco: '',
    direccion_fiscal: '',
    notas: '',
    id_usuario_registro:
      p.id_usuario_registro == null ? undefined : num(p.id_usuario_registro),
  }
}

export function mapIngrediente(i: Record<string, unknown>): Ingrediente {
  return {
    id_ingrediente: num(i.id_ingrediente),
    nombre: str(i.nombre),
    unidad_medida: str(i.unidad_medida, 'kg'),
    tipo: str(i.tipo, 'materia_prima') as TipoInsumo,
  }
}

export function mapTarima(t: Record<string, unknown>): Tarima {
  return {
    id_tarima: num(t.id_tarima),
    id_bodega: num(t.id_bodega),
    codigo: str(t.codigo),
    nombre: str(t.nombre),
    pasillo: str(t.pasillo),
    estado: str(t.estado, 'disponible') as Tarima['estado'],
  }
}

export function mapCompra(c: Record<string, unknown>): Compra {
  return {
    id_compra: num(c.id_compra),
    id_proveedor: num(c.id_proveedor),
    id_usuario: num(c.id_usuario),
    fecha: dateOnly(c.fecha) ?? new Date().toISOString().slice(0, 10),
    estado: str(c.estado, 'pedida') as EstadoCompra,
    fecha_estimada_llegada: dateOnly(c.fecha_estimada_llegada),
    estado_pago: str(c.estado_pago, 'por_pagar') as EstadoPagoCompra,
    id_usuario_pago: c.id_usuario_pago == null ? null : num(c.id_usuario_pago),
    fecha_pago: dateOnly(c.fecha_pago),
    presupuesto_nombre: (c.presupuesto_nombre as string | null) ?? null,
    presupuesto_mime: (c.presupuesto_mime as string | null) ?? null,
    presupuesto_data: (c.presupuesto_data as string | null) ?? null,
    presupuesto_notas: (c.presupuesto_notas as string | null) ?? null,
    pago_nombre: (c.pago_nombre as string | null) ?? null,
    pago_clabe: (c.pago_clabe as string | null) ?? null,
    pago_referencia: (c.pago_referencia as string | null) ?? null,
  }
}

export function mapDetalleCompra(d: Record<string, unknown>): DetalleCompra {
  return {
    id_detalle_compra: num(d.id_detalle_compra),
    id_compra: num(d.id_compra),
    id_ingrediente: num(d.id_ingrediente),
    cantidad: num(d.cantidad),
    costo_unitario: num(d.costo_unitario),
    id_tarima_sugerida:
      d.id_tarima_sugerida == null ? null : num(d.id_tarima_sugerida),
  }
}

export function mapLoteInsumo(l: Record<string, unknown>): LoteInsumo {
  return {
    id_lote_insumo: num(l.id_lote_insumo),
    id_ingrediente: num(l.id_ingrediente),
    id_tarima: num(l.id_tarima),
    id_detalle_compra: num(l.id_detalle_compra),
    fecha_caducidad: dateOnly(l.fecha_caducidad) ?? '',
    cantidad_disponible: num(l.cantidad_disponible),
    id_usuario_recepcion:
      l.id_usuario_recepcion == null ? null : num(l.id_usuario_recepcion),
    fecha_recepcion: dateOnly(l.fecha_recepcion),
  }
}

export async function apiGetProveedores() {
  const res = await apiFetch<{ proveedores: Record<string, unknown>[] }>(
    '/api/proveedores',
  )
  return res.proveedores.map(mapProveedor)
}

export async function apiGetIngredientes() {
  const res = await apiFetch<{ ingredientes: Record<string, unknown>[] }>(
    '/api/ingredientes',
  )
  return res.ingredientes.map(mapIngrediente)
}

export async function apiGetTarimas() {
  const res = await apiFetch<{ tarimas: Record<string, unknown>[] }>(
    '/api/tarimas',
  )
  return res.tarimas.map(mapTarima)
}

export async function apiGetComprasBundle() {
  const res = await apiFetch<{
    compras: Record<string, unknown>[]
    detalles: Record<string, unknown>[]
  }>('/api/compras')
  return {
    compras: res.compras.map(mapCompra),
    detalles: res.detalles.map(mapDetalleCompra),
  }
}

export async function apiGetLotesInsumo() {
  const res = await apiFetch<{ lotes: Record<string, unknown>[] }>(
    '/api/lotes-insumo',
  )
  return res.lotes.map(mapLoteInsumo)
}

export async function apiCrearCompra(body: unknown) {
  return apiFetch<{ compra: Record<string, unknown> }>('/api/compras', {
    method: 'POST',
    body: JSON.stringify(body),
  })
}

export async function apiCobrarCompra(
  id: number,
  body?: {
    fecha_estimada_llegada?: string | null
    marcar_en_transito?: boolean
  },
) {
  return apiFetch<{ compra: Record<string, unknown> }>(
    `/api/compras/${id}/cobro`,
    { method: 'POST', body: JSON.stringify(body ?? {}) },
  )
}

export async function apiTransitoCompra(id: number) {
  return apiFetch<{ compra: Record<string, unknown> }>(
    `/api/compras/${id}/transito`,
    { method: 'POST' },
  )
}

export async function apiRecibirCompra(
  id: number,
  lineas: Array<{
    id_detalle_compra: number
    id_tarima: number
    fecha_caducidad: string
    cantidad_recibida?: number
  }>,
) {
  return apiFetch<{ compra: Record<string, unknown> }>(
    `/api/compras/${id}/recibir`,
    { method: 'POST', body: JSON.stringify({ lineas }) },
  )
}
