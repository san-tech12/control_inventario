import { apiFetch, setApiToken } from './client'
import type {
  DetalleCarga,
  Distribuidor,
  EstadoMuelle,
  EstadoOrdenCarga,
  EstadoPagoOrden,
  Muelle,
  MovimientoCarga,
  OrdenCarga,
  PlanLineaCarga,
  Producto,
  Rol,
  SolicitudCarga,
  TipoPrecioVenta,
  TipoProducto,
  Usuario,
} from '../data/types'

function num(v: unknown, fallback = 0): number {
  const n = Number(v)
  return Number.isFinite(n) ? n : fallback
}

function str(v: unknown, fallback = ''): string {
  return v == null ? fallback : String(v)
}

function dateOnly(v: unknown): string {
  if (v == null) return new Date().toISOString().slice(0, 10)
  const s = String(v)
  return s.slice(0, 10)
}

export function mapUsuarioApi(u: Record<string, unknown>): Usuario {
  return {
    id_usuario: num(u.id_usuario),
    nombre: str(u.nombre),
    username: str(u.username),
    password: '',
    rol: str(u.rol) as Rol,
    activo: Boolean(u.activo ?? true),
    foto: (u.foto as string | null) ?? null,
    frase: str(u.frase),
  }
}

export function mapProducto(p: Record<string, unknown>): Producto {
  return {
    id_producto: num(p.id_producto),
    nombre: str(p.nombre),
    descripcion: str(p.descripcion),
    precio_mayoreo: num(p.precio_mayoreo),
    precio_menudeo: num(p.precio_menudeo ?? p.precio_unitario),
    activo: Boolean(p.activo ?? true),
    tipo_producto: (str(p.tipo_producto, 'guiso') as TipoProducto) || 'guiso',
    id_ingrediente_origen:
      p.id_ingrediente_origen == null ? null : num(p.id_ingrediente_origen),
  }
}

export function mapDistribuidor(d: Record<string, unknown>): Distribuidor {
  return {
    id_distribuidor: num(d.id_distribuidor),
    nombre: str(d.nombre),
    contacto_nombre: str(d.contacto_nombre ?? d.contacto),
    telefono: str(d.telefono),
    rfc: str(d.rfc),
    razon_social: str(d.razon_social),
    correo: str(d.correo),
    whatsapp: str(d.whatsapp),
    direccion_entrega: str(d.direccion_entrega),
    zona: str(d.zona),
    notas: str(d.notas),
    muelle: str(d.muelle),
    id_muelle: d.id_muelle == null ? null : num(d.id_muelle),
    id_usuario_registro:
      d.id_usuario_registro == null ? null : num(d.id_usuario_registro),
  }
}

export function mapMuelle(m: Record<string, unknown>): Muelle {
  return {
    id_muelle: num(m.id_muelle),
    codigo: str(m.codigo),
    nombre: str(m.nombre),
    id_bodega: m.id_bodega == null ? null : num(m.id_bodega),
    estado: str(m.estado, 'libre') as EstadoMuelle,
    id_orden_carga: m.id_orden_carga == null ? null : num(m.id_orden_carga),
  }
}

export function mapOrden(o: Record<string, unknown>): OrdenCarga {
  return {
    id_orden_carga: num(o.id_orden_carga),
    id_distribuidor: num(o.id_distribuidor),
    id_usuario: num(o.id_usuario),
    fecha: dateOnly(o.fecha),
    estado: str(o.estado, 'Borrador') as EstadoOrdenCarga,
    estado_pago: str(o.estado_pago, 'por_pagar') as EstadoPagoOrden,
    id_usuario_pago: o.id_usuario_pago == null ? null : num(o.id_usuario_pago),
    fecha_pago: o.fecha_pago == null ? null : dateOnly(o.fecha_pago),
    id_muelle: o.id_muelle == null ? null : num(o.id_muelle),
    contacto_nombre: str(o.contacto_nombre),
    contacto_telefono: str(o.contacto_telefono),
    condiciones_credito: str(o.condiciones_credito),
    dias_credito: o.dias_credito == null ? null : num(o.dias_credito),
    soporte_nombre: (o.soporte_nombre as string | null) ?? null,
    soporte_mime: (o.soporte_mime as string | null) ?? null,
    soporte_data: (o.soporte_data as string | null) ?? null,
    soporte_notas: (o.soporte_notas as string | null) ?? null,
    pago_nombre: (o.pago_nombre as string | null) ?? null,
    pago_clabe: (o.pago_clabe as string | null) ?? null,
    pago_referencia: (o.pago_referencia as string | null) ?? null,
    imprevisto_tipo: (o.imprevisto_tipo as string | null) ?? null,
    imprevisto_nota: (o.imprevisto_nota as string | null) ?? null,
    imprevisto_fecha: (o.imprevisto_fecha as string | null) ?? null,
    imprevisto_id_usuario:
      o.imprevisto_id_usuario == null ? null : num(o.imprevisto_id_usuario),
  }
}

export function mapSolicitud(s: Record<string, unknown>): SolicitudCarga {
  return {
    id_solicitud: num(s.id_solicitud),
    id_orden_carga: num(s.id_orden_carga),
    id_producto: num(s.id_producto),
    cantidad: num(s.cantidad),
    tipo_precio: str(s.tipo_precio, 'menudeo') as TipoPrecioVenta,
    precio_aplicado: num(s.precio_aplicado),
  }
}

export function mapPlan(p: Record<string, unknown>): PlanLineaCarga {
  return {
    id_plan_linea: num(p.id_plan_linea),
    id_orden_carga: num(p.id_orden_carga),
    id_producto: num(p.id_producto),
    cantidad: num(p.cantidad),
    id_lote_producto:
      p.id_lote_producto == null ? null : num(p.id_lote_producto),
    id_lote_insumo: p.id_lote_insumo == null ? null : num(p.id_lote_insumo),
    id_tarima: num(p.id_tarima),
  }
}

export function mapDetalle(d: Record<string, unknown>): DetalleCarga {
  return {
    id_detalle_carga: num(d.id_detalle_carga),
    id_orden_carga: num(d.id_orden_carga),
    id_lote_producto:
      d.id_lote_producto == null ? null : num(d.id_lote_producto),
    id_lote_insumo: d.id_lote_insumo == null ? null : num(d.id_lote_insumo),
    cantidad: num(d.cantidad),
  }
}

export function mapMovimiento(m: Record<string, unknown>): MovimientoCarga {
  const hi = m.hora_inicio
  const hf = m.hora_fin
  return {
    id_movimiento: num(m.id_movimiento),
    id_orden_carga: num(m.id_orden_carga),
    id_montacargas: num(m.id_montacargas),
    id_usuario: num(m.id_usuario),
    hora_inicio: hi == null ? null : String(hi).slice(0, 5),
    hora_fin: hf == null ? null : String(hf).slice(0, 5),
  }
}

export async function apiLogin(username: string, password: string) {
  const res = await apiFetch<{
    token: string
    usuario: Record<string, unknown>
  }>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username, password }),
  })
  setApiToken(res.token)
  return mapUsuarioApi(res.usuario)
}

export async function apiGetProductos() {
  const res = await apiFetch<{ productos: Record<string, unknown>[] }>(
    '/api/productos',
  )
  return res.productos.map(mapProducto)
}

export async function apiGetDistribuidores() {
  const res = await apiFetch<{ distribuidores: Record<string, unknown>[] }>(
    '/api/distribuidores',
  )
  return res.distribuidores.map(mapDistribuidor)
}

export async function apiGetMuelles() {
  const res = await apiFetch<{ muelles: Record<string, unknown>[] }>(
    '/api/muelles',
  )
  return res.muelles.map(mapMuelle)
}

export async function apiGetMontacargas() {
  const res = await apiFetch<{ montacargas: Record<string, unknown>[] }>(
    '/api/montacargas',
  )
  return res.montacargas.map((m) => ({
    id_montacargas: num(m.id_montacargas),
    codigo: str(m.codigo),
    estado: str(m.estado, 'disponible') as import('../data/types').EstadoMontacargas,
    id_usuario: m.id_usuario == null ? null : num(m.id_usuario),
  }))
}

export async function apiGetLotesProducto() {
  const res = await apiFetch<{ lotes: Record<string, unknown>[] }>(
    '/api/lotes-producto',
  )
  return res.lotes.map((l) => ({
    id_lote_producto: num(l.id_lote_producto),
    id_producto: num(l.id_producto),
    id_produccion: num(l.id_produccion),
    id_tarima: l.id_tarima == null ? null : num(l.id_tarima),
    fecha_caducidad:
      l.fecha_caducidad == null ? null : dateOnly(l.fecha_caducidad),
    cantidad_disponible: num(l.cantidad_disponible),
    estado_ubicacion: str(
      l.estado_ubicacion,
      'ubicado',
    ) as import('../data/types').EstadoUbicacionLote,
    merma_revisada: Boolean(l.merma_revisada),
    etiqueta_generada: Boolean(l.etiqueta_generada),
    id_usuario_ubicacion:
      l.id_usuario_ubicacion == null ? null : num(l.id_usuario_ubicacion),
    fecha_ubicacion:
      l.fecha_ubicacion == null ? null : dateOnly(l.fecha_ubicacion),
  }))
}

export async function apiGetOrdenesBundle() {
  const res = await apiFetch<{
    ordenes: Record<string, unknown>[]
    solicitudes: Record<string, unknown>[]
    plan: Record<string, unknown>[]
    detalles: Record<string, unknown>[]
    movimientos: Record<string, unknown>[]
  }>('/api/ordenes')
  return {
    ordenes: res.ordenes.map(mapOrden),
    solicitudes: res.solicitudes.map(mapSolicitud),
    plan: res.plan.map(mapPlan),
    detalles: res.detalles.map(mapDetalle),
    movimientos: res.movimientos.map(mapMovimiento),
  }
}

export async function apiCrearOrden(body: unknown) {
  return apiFetch<{ orden: Record<string, unknown> }>('/api/ordenes', {
    method: 'POST',
    body: JSON.stringify(body),
  })
}

export async function apiCobro(id: number) {
  return apiFetch<{ orden: Record<string, unknown> }>(
    `/api/ordenes/${id}/cobro`,
    { method: 'POST' },
  )
}

export async function apiAutorizarCredito(id: number) {
  return apiFetch<{ orden: Record<string, unknown> }>(
    `/api/ordenes/${id}/autorizar-credito`,
    { method: 'POST' },
  )
}

export async function apiPublicarPlan(id: number, id_muelle?: number | null) {
  return apiFetch<{ orden: Record<string, unknown> }>(
    `/api/ordenes/${id}/plan`,
    {
      method: 'POST',
      body: JSON.stringify({ id_muelle: id_muelle ?? null }),
    },
  )
}

export async function apiSurtir(
  id: number,
  lineas?: Array<{
    id_lote_producto: number | null
    id_lote_insumo: number | null
    cantidad: number
  }>,
) {
  return apiFetch<{ orden: Record<string, unknown> }>(
    `/api/ordenes/${id}/surtir`,
    {
      method: 'POST',
      body: JSON.stringify(lineas ? { lineas } : {}),
    },
  )
}

export async function apiCerrarDespacho(id: number) {
  return apiFetch<{ orden: Record<string, unknown> }>(
    `/api/ordenes/${id}/cerrar-despacho`,
    { method: 'POST' },
  )
}

export async function apiImprevisto(
  id: number,
  body: { tipo: string; nota?: string },
) {
  return apiFetch<{ orden: Record<string, unknown> }>(
    `/api/ordenes/${id}/imprevisto`,
    { method: 'POST', body: JSON.stringify(body) },
  )
}

export async function apiIniciarViaje(id: number) {
  return apiFetch(`/api/movimientos/${id}/iniciar`, { method: 'POST' })
}

export async function apiFinalizarViaje(id: number) {
  return apiFetch(`/api/movimientos/${id}/finalizar`, { method: 'POST' })
}
