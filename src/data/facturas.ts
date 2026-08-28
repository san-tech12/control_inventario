import type { AppData, FacturaDistribuidor } from './types'

const KEY = 'ci_facturas'

export function loadSavedFacturas(): FacturaDistribuidor[] {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as FacturaDistribuidor[]
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

export function persistFacturas(facturas: FacturaDistribuidor[]): void {
  localStorage.setItem(KEY, JSON.stringify(facturas))
}

export function mergeFacturas(
  seed: FacturaDistribuidor[],
  saved: FacturaDistribuidor[],
): FacturaDistribuidor[] {
  const byId = new Map<number, FacturaDistribuidor>()
  for (const f of seed) byId.set(f.id_factura, f)
  for (const f of saved) byId.set(f.id_factura, f)
  return [...byId.values()].sort((a, b) => a.id_factura - b.id_factura)
}

/** Resumen de líneas pedidas (solicitudes) o surtidas (detalles). */
export function resumenPedidoOrden(
  data: AppData,
  id_orden_carga: number,
): { lineas: Array<{ producto: string; cantidad: number; importe: number }>; totalUnidades: number; totalImporte: number; texto: string } {
  const solicitudes = data.solicitudesCarga.filter(
    (s) => s.id_orden_carga === id_orden_carga,
  )
  const detalles = data.detallesCarga.filter(
    (d) => d.id_orden_carga === id_orden_carga,
  )

  if (detalles.length > 0) {
    const lineas = detalles.map((d) => {
      const resolved = (() => {
        if (d.id_lote_producto != null) {
          const lote = data.lotesProducto.find(
            (l) => l.id_lote_producto === d.id_lote_producto,
          )
          return data.productos.find((p) => p.id_producto === lote?.id_producto)
        }
        if (d.id_lote_insumo != null) {
          const lote = data.lotesInsumo.find(
            (l) => l.id_lote_insumo === d.id_lote_insumo,
          )
          return data.productos.find(
            (p) =>
              p.tipo_producto === 'accesorio' &&
              p.id_ingrediente_origen === lote?.id_ingrediente,
          )
        }
        return undefined
      })()
      const precio = (() => {
        const prodId = resolved?.id_producto
        if (prodId == null) return resolved?.precio_menudeo ?? 0
        const sol = solicitudes.find((s) => s.id_producto === prodId)
        return sol?.precio_aplicado ?? resolved?.precio_menudeo ?? 0
      })()
      return {
        producto: resolved?.nombre ?? 'Producto',
        cantidad: d.cantidad,
        importe: d.cantidad * precio,
      }
    })
    const totalUnidades = lineas.reduce((s, l) => s + l.cantidad, 0)
    const totalImporte = lineas.reduce((s, l) => s + l.importe, 0)
    return {
      lineas,
      totalUnidades,
      totalImporte,
      texto: lineas.map((l) => `${l.cantidad} ${l.producto}`).join(' · '),
    }
  }

  const lineas = solicitudes.map((s) => {
    const prod = data.productos.find((p) => p.id_producto === s.id_producto)
    const precio = s.precio_aplicado
    return {
      producto: prod?.nombre ?? `Producto ${s.id_producto}`,
      cantidad: s.cantidad,
      importe: s.cantidad * precio,
    }
  })
  const totalUnidades = lineas.reduce((s, l) => s + l.cantidad, 0)
  const totalImporte = lineas.reduce((s, l) => s + l.importe, 0)
  return {
    lineas,
    totalUnidades,
    totalImporte,
    texto: lineas.map((l) => `${l.cantidad} ${l.producto}`).join(' · ') || 'Sin líneas',
  }
}

export function buildFacturaFromOrden(
  data: AppData,
  id_orden_carga: number,
  nextId: number,
): FacturaDistribuidor | null {
  const orden = data.ordenesCarga.find((o) => o.id_orden_carga === id_orden_carga)
  if (!orden) return null
  const resumen = resumenPedidoOrden(data, id_orden_carga)
  return {
    id_factura: nextId,
    folio: `FAC-${String(nextId).padStart(4, '0')}`,
    id_distribuidor: orden.id_distribuidor,
    id_orden_carga,
    fecha: orden.fecha,
    total_unidades: resumen.totalUnidades,
    total_importe: resumen.totalImporte,
    resumen: resumen.texto,
    estado: 'pendiente',
  }
}
