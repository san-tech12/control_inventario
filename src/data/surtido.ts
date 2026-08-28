import { esAccesorio } from './reposicion'
import type { AppData, DetalleCarga, Producto } from './types'

/** Resuelve producto / anaquel / etiqueta de un detalle de carga (guiso o accesorio). */
export function resolverDetalleCarga(
  data: AppData,
  d: DetalleCarga,
): {
  producto: Producto | undefined
  id_tarima: number | null
  etiquetaLote: string
} | null {
  if (d.id_lote_producto != null) {
    const lote = data.lotesProducto.find(
      (l) => l.id_lote_producto === d.id_lote_producto,
    )
    if (!lote) return null
    return {
      producto: data.productos.find((p) => p.id_producto === lote.id_producto),
      id_tarima: lote.id_tarima,
      etiquetaLote: `LP-${lote.id_lote_producto}`,
    }
  }
  if (d.id_lote_insumo != null) {
    const lote = data.lotesInsumo.find(
      (l) => l.id_lote_insumo === d.id_lote_insumo,
    )
    if (!lote) return null
    const producto = data.productos.find(
      (p) =>
        esAccesorio(p) && p.id_ingrediente_origen === lote.id_ingrediente,
    )
    return {
      producto,
      id_tarima: lote.id_tarima,
      etiquetaLote: `LI-${lote.id_lote_insumo}`,
    }
  }
  return null
}

export type EstadoDiffSurtido = 'ok' | 'faltante' | 'sobrante'

export interface DiffSurtidoLinea {
  id_producto: number
  nombre: string
  pedido: number
  surtido: number
  /** surtido − pedido (negativo = faltante) */
  diferencia: number
  estado: EstadoDiffSurtido
}

/** Línea de surtido: guiso (lote producto) o accesorio (lote insumo) */
export type LineaSurtido = {
  id_lote_producto: number | null
  id_lote_insumo: number | null
  cantidad: number
}

export function resumenDiffSurtido(lineas: DiffSurtidoLinea[]) {
  const conDiff = lineas.filter((l) => l.estado !== 'ok')
  return {
    ok: conDiff.length === 0,
    faltantes: conDiff.filter((l) => l.estado === 'faltante'),
    sobrantes: conDiff.filter((l) => l.estado === 'sobrante'),
    totalPedido: lineas.reduce((s, l) => s + l.pedido, 0),
    totalSurtido: lineas.reduce((s, l) => s + l.surtido, 0),
  }
}

function productoIdDesdeLineaSurtido(
  data: AppData,
  linea: LineaSurtido,
): number | null {
  if (linea.id_lote_producto != null) {
    return (
      data.lotesProducto.find(
        (l) => l.id_lote_producto === linea.id_lote_producto,
      )?.id_producto ?? null
    )
  }
  if (linea.id_lote_insumo != null) {
    const lote = data.lotesInsumo.find(
      (l) => l.id_lote_insumo === linea.id_lote_insumo,
    )
    if (!lote) return null
    const prod = data.productos.find(
      (p) =>
        esAccesorio(p) && p.id_ingrediente_origen === lote.id_ingrediente,
    )
    return prod?.id_producto ?? null
  }
  return null
}

/**
 * Compara solicitud vs cantidades surtidas.
 * `lineas` opcionales = borrador del picker antes de confirmar;
 * si no, usa `detallesCarga` de la orden.
 */
export function diffSurtidoOrden(
  data: AppData,
  id_orden_carga: number,
  lineas?: LineaSurtido[],
): DiffSurtidoLinea[] {
  const solicitudes = data.solicitudesCarga.filter(
    (s) => s.id_orden_carga === id_orden_carga,
  )

  const surtidoPorProducto = new Map<number, number>()

  if (lineas) {
    for (const linea of lineas) {
      if (linea.cantidad <= 0) continue
      const id_producto = productoIdDesdeLineaSurtido(data, linea)
      if (id_producto == null) continue
      surtidoPorProducto.set(
        id_producto,
        (surtidoPorProducto.get(id_producto) ?? 0) + linea.cantidad,
      )
    }
  } else {
    for (const d of data.detallesCarga.filter(
      (x) => x.id_orden_carga === id_orden_carga,
    )) {
      const id_producto = productoIdDesdeLineaSurtido(data, {
        id_lote_producto: d.id_lote_producto,
        id_lote_insumo: d.id_lote_insumo,
        cantidad: d.cantidad,
      })
      if (id_producto == null) continue
      surtidoPorProducto.set(
        id_producto,
        (surtidoPorProducto.get(id_producto) ?? 0) + d.cantidad,
      )
    }
  }

  const ids = new Set<number>([
    ...solicitudes.map((s) => s.id_producto),
    ...surtidoPorProducto.keys(),
  ])

  return [...ids]
    .map((id_producto) => {
      const pedido =
        solicitudes
          .filter((s) => s.id_producto === id_producto)
          .reduce((s, x) => s + x.cantidad, 0) || 0
      const surtido = surtidoPorProducto.get(id_producto) ?? 0
      const diferencia = surtido - pedido
      const estado: EstadoDiffSurtido =
        diferencia === 0 ? 'ok' : diferencia < 0 ? 'faltante' : 'sobrante'
      const prod = data.productos.find((p) => p.id_producto === id_producto)
      return {
        id_producto,
        nombre: prod?.nombre ?? `Producto ${id_producto}`,
        pedido,
        surtido,
        diferencia,
        estado,
      }
    })
    .sort((a, b) => a.nombre.localeCompare(b.nombre))
}

export function textoDiffSurtido(lineas: DiffSurtidoLinea[]): string {
  const r = resumenDiffSurtido(lineas)
  if (r.ok) return 'Coincide con lo pedido'
  const parts: string[] = []
  for (const f of r.faltantes) {
    parts.push(`${f.nombre}: faltan ${Math.abs(f.diferencia)}`)
  }
  for (const s of r.sobrantes) {
    parts.push(`${s.nombre}: de más ${s.diferencia}`)
  }
  return parts.join('; ')
}
