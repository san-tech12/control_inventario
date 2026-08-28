import { loteNoCaducado } from './reposicion'
import { labelTarima } from './tarimas'
import type {
  AppData,
  Muelle,
  PlanLineaCarga,
  Rol,
} from './types'

export function labelMuelle(m: Muelle | undefined | null): string {
  if (!m) return 'Muelle (sin asignar)'
  return `${formatCodigoMuelle(m.codigo)} · ${m.nombre}`
}

/** Normaliza códigos legacy (M-01, M01) a MU-01. */
export function formatCodigoMuelle(codigo: string): string {
  const raw = codigo.trim()
  const m = raw.match(/^(?:MU|M)[\s.-]?(\d+)$/i)
  if (m) return `MU-${m[1].padStart(2, '0')}`
  if (/^MU-/i.test(raw)) return raw.toUpperCase()
  return raw
}

export function muelleDeOrden(data: AppData, id_orden_carga: number): Muelle | null {
  const orden = data.ordenesCarga.find((o) => o.id_orden_carga === id_orden_carga)
  if (!orden?.id_muelle) return null
  return data.muelles.find((m) => m.id_muelle === orden.id_muelle) ?? null
}

export function muellesLibres(data: AppData): Muelle[] {
  return data.muelles.filter((m) => m.estado === 'libre')
}

/** Resumen legible del plan para notificaciones y UI. */
export function resumenPlanCarga(
  data: AppData,
  id_orden_carga: number,
): {
  origenes: string
  destino: string
  lineas: Array<{
    producto: string
    cantidad: number
    bahia: string
    bodega: string
    bodegaColor: string
    loteTag: string
  }>
  texto: string
} {
  const plan = data.planCarga.filter((p) => p.id_orden_carga === id_orden_carga)
  const muelle = muelleDeOrden(data, id_orden_carga)
  const destino = labelMuelle(muelle)
  const lineas = plan.map((p) => {
    const prod = data.productos.find((x) => x.id_producto === p.id_producto)
    const tarima = data.tarimas.find((t) => t.id_tarima === p.id_tarima)
    const bodega = tarima
      ? data.bodegas.find((b) => b.id_bodega === tarima.id_bodega)
      : null
    const loteTag =
      p.id_lote_producto != null
        ? `LP-${p.id_lote_producto}`
        : p.id_lote_insumo != null
          ? `LI-${p.id_lote_insumo}`
          : '—'
    return {
      producto: prod?.nombre ?? 'Producto',
      cantidad: p.cantidad,
      bahia: labelTarima(tarima, bodega),
      bodega: bodega?.nombre ?? '—',
      bodegaColor: bodega?.color ?? '#999',
      loteTag,
    }
  })
  const origenes =
    [...new Set(lineas.map((l) => l.bahia))].join(' · ') || 'sin anaqueles'
  return {
    origenes,
    destino,
    lineas,
    texto: `Recoger ${origenes} → ${destino}`,
  }
}

/**
 * Arma plan FEFO por solicitudes: localiza lotes ubicados / insumos
 * sin sobrescribir cantidades ya reservadas en el borrador del plan.
 */
export function buildPlanFefo(
  data: AppData,
  id_orden_carga: number,
): { ok: true; lineas: Omit<PlanLineaCarga, 'id_plan_linea'>[] } | { ok: false; error: string } {
  const solicitudes = data.solicitudesCarga.filter(
    (s) => s.id_orden_carga === id_orden_carga,
  )
  if (solicitudes.length === 0) {
    return { ok: false, error: 'La orden no tiene productos solicitados' }
  }

  const stockProd = new Map(
    data.lotesProducto.map((l) => [l.id_lote_producto, l.cantidad_disponible]),
  )
  const stockIns = new Map(
    data.lotesInsumo.map((l) => [l.id_lote_insumo, l.cantidad_disponible]),
  )
  const lineas: Omit<PlanLineaCarga, 'id_plan_linea'>[] = []

  for (const sol of solicitudes) {
    const prod = data.productos.find((p) => p.id_producto === sol.id_producto)
    if (!prod) {
      return { ok: false, error: `Producto ${sol.id_producto} no encontrado` }
    }
    let pendiente = sol.cantidad

    if (prod.tipo_producto === 'accesorio' && prod.id_ingrediente_origen != null) {
      const lotes = [...data.lotesInsumo]
        .filter(
          (l) =>
            l.id_ingrediente === prod.id_ingrediente_origen &&
            loteNoCaducado(l.fecha_caducidad),
        )
        .sort((a, b) => a.fecha_caducidad.localeCompare(b.fecha_caducidad))
      for (const lote of lotes) {
        if (pendiente <= 0) break
        const disp = stockIns.get(lote.id_lote_insumo) ?? 0
        if (disp <= 0) continue
        const usar = Math.min(disp, pendiente)
        stockIns.set(lote.id_lote_insumo, disp - usar)
        pendiente -= usar
        lineas.push({
          id_orden_carga,
          id_producto: prod.id_producto,
          cantidad: usar,
          id_lote_producto: null,
          id_lote_insumo: lote.id_lote_insumo,
          id_tarima: lote.id_tarima,
        })
      }
    } else {
      const lotes = [...data.lotesProducto]
        .filter(
          (l) =>
            l.id_producto === prod.id_producto &&
            l.estado_ubicacion === 'ubicado' &&
            l.id_tarima != null &&
            loteNoCaducado(l.fecha_caducidad),
        )
        .sort((a, b) =>
          (a.fecha_caducidad ?? '').localeCompare(b.fecha_caducidad ?? ''),
        )
      for (const lote of lotes) {
        if (pendiente <= 0) break
        const disp = stockProd.get(lote.id_lote_producto) ?? 0
        if (disp <= 0) continue
        const usar = Math.min(disp, pendiente)
        stockProd.set(lote.id_lote_producto, disp - usar)
        pendiente -= usar
        lineas.push({
          id_orden_carga,
          id_producto: prod.id_producto,
          cantidad: usar,
          id_lote_producto: lote.id_lote_producto,
          id_lote_insumo: null,
          id_tarima: lote.id_tarima!,
        })
      }
    }

    if (pendiente > 0) {
      return {
        ok: false,
        error: `Stock insuficiente para planificar ${prod.nombre} (faltan ${pendiente} u. ubicadas)`,
      }
    }
  }

  return { ok: true, lineas }
}

export function elegirMuelleParaOrden(
  data: AppData,
  id_distribuidor: number,
  id_muelle_forzado?: number | null,
): { ok: true; muelle: Muelle } | { ok: false; error: string } {
  if (id_muelle_forzado != null) {
    const m = data.muelles.find((x) => x.id_muelle === id_muelle_forzado)
    if (!m) return { ok: false, error: 'Muelle no encontrado' }
    if (m.estado === 'mantenimiento') {
      return { ok: false, error: `${m.codigo} está en mantenimiento` }
    }
    if (m.estado === 'ocupado') {
      return {
        ok: false,
        error: `${m.codigo} está ocupado (OC-${m.id_orden_carga ?? '?'})`,
      }
    }
    return { ok: true, muelle: m }
  }

  void id_distribuidor // el muelle es por OV/despacho, no preferido de la ruta

  const libre = muellesLibres(data)[0]
  if (!libre) {
    return {
      ok: false,
      error: 'No hay muelles libres. Libera uno o espera a que termine un despacho.',
    }
  }
  return { ok: true, muelle: libre }
}

export function ocuparMuelle(
  muelles: Muelle[],
  id_muelle: number,
  id_orden_carga: number,
): Muelle[] {
  return muelles.map((m) =>
    m.id_muelle === id_muelle
      ? { ...m, estado: 'ocupado' as const, id_orden_carga }
      : m,
  )
}

export function liberarMuelleDeOrden(
  muelles: Muelle[],
  id_orden_carga: number,
): Muelle[] {
  return muelles.map((m) =>
    m.id_orden_carga === id_orden_carga
      ? { ...m, estado: 'libre' as const, id_orden_carga: null }
      : m,
  )
}

export const ROLES_PLAN: Rol[] = [
  'Encargado de Almacén',
  'Picker',
  'Operador de Montacargas',
]
