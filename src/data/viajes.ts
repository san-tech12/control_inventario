import { labelMuelle, resumenPlanCarga } from './planCarga'
import { labelTarima } from './tarimas'
import type { AppData } from './types'

export interface RecogidaViaje {
  id_tarima: number
  etiqueta: string
  bodegaNombre: string
  bodegaColor: string
  lineas: Array<{
    id_lote_producto: number | null
    id_lote_insumo: number | null
    producto: string
    cantidad: number
  }>
}

export interface InstruccionesViaje {
  id_orden_carga: number
  distribuidorNombre: string
  muelle: string
  contacto: string
  totalUnidades: number
  recogidas: RecogidaViaje[]
  /** Texto corto para notificaciones */
  resumen: string
}

function recogidasDesdeDetalles(
  data: AppData,
  id_orden_carga: number,
): RecogidaViaje[] {
  const detalles = data.detallesCarga.filter(
    (d) => d.id_orden_carga === id_orden_carga,
  )
  const byTarima = new Map<number, RecogidaViaje>()

  for (const d of detalles) {
    let idTarima: number | null = null
    let productoNombre = 'Producto'
    let id_lote_producto: number | null = d.id_lote_producto
    let id_lote_insumo: number | null = d.id_lote_insumo

    if (d.id_lote_producto != null) {
      const lote = data.lotesProducto.find(
        (l) => l.id_lote_producto === d.id_lote_producto,
      )
      if (!lote) continue
      idTarima = lote.id_tarima
      productoNombre =
        data.productos.find((p) => p.id_producto === lote.id_producto)?.nombre ??
        'Producto'
    } else if (d.id_lote_insumo != null) {
      const lote = data.lotesInsumo.find(
        (l) => l.id_lote_insumo === d.id_lote_insumo,
      )
      if (!lote) continue
      idTarima = lote.id_tarima
      const prod = data.productos.find(
        (p) =>
          p.tipo_producto === 'accesorio' &&
          p.id_ingrediente_origen === lote.id_ingrediente,
      )
      const ing = data.ingredientes.find(
        (i) => i.id_ingrediente === lote.id_ingrediente,
      )
      productoNombre = prod?.nombre ?? ing?.nombre ?? 'Accesorio'
    } else {
      continue
    }

    if (idTarima == null) continue

    const tarima = data.tarimas.find((t) => t.id_tarima === idTarima)
    const bodega = tarima
      ? data.bodegas.find((b) => b.id_bodega === tarima.id_bodega)
      : null
    let rec = byTarima.get(idTarima)
    if (!rec) {
      rec = {
        id_tarima: idTarima,
        etiqueta: labelTarima(tarima, bodega),
        bodegaNombre: bodega?.nombre ?? '—',
        bodegaColor: bodega?.color ?? '#999',
        lineas: [],
      }
      byTarima.set(idTarima, rec)
    }
    rec.lineas.push({
      id_lote_producto,
      id_lote_insumo,
      producto: productoNombre,
      cantidad: d.cantidad,
    })
  }

  return [...byTarima.values()].sort((a, b) =>
    a.etiqueta.localeCompare(b.etiqueta),
  )
}

function recogidasDesdePlan(
  data: AppData,
  id_orden_carga: number,
): RecogidaViaje[] {
  const plan = data.planCarga.filter((p) => p.id_orden_carga === id_orden_carga)
  const byTarima = new Map<number, RecogidaViaje>()
  for (const p of plan) {
    const tarima = data.tarimas.find((t) => t.id_tarima === p.id_tarima)
    const bodega = tarima
      ? data.bodegas.find((b) => b.id_bodega === tarima.id_bodega)
      : null
    let rec = byTarima.get(p.id_tarima)
    if (!rec) {
      rec = {
        id_tarima: p.id_tarima,
        etiqueta: labelTarima(tarima, bodega),
        bodegaNombre: bodega?.nombre ?? '—',
        bodegaColor: bodega?.color ?? '#999',
        lineas: [],
      }
      byTarima.set(p.id_tarima, rec)
    }
    const prod = data.productos.find((x) => x.id_producto === p.id_producto)
    rec.lineas.push({
      id_lote_producto: p.id_lote_producto,
      id_lote_insumo: p.id_lote_insumo,
      producto: prod?.nombre ?? 'Producto',
      cantidad: p.cantidad,
    })
  }
  return [...byTarima.values()].sort((a, b) =>
    a.etiqueta.localeCompare(b.etiqueta),
  )
}

/** Instrucciones: de qué anaqueles recoger y a qué muelle llevar (plan o surtido real). */
export function instruccionesViaje(
  data: AppData,
  id_orden_carga: number,
): InstruccionesViaje | null {
  const orden = data.ordenesCarga.find((o) => o.id_orden_carga === id_orden_carga)
  if (!orden) return null
  const dist = data.distribuidores.find(
    (d) => d.id_distribuidor === orden.id_distribuidor,
  )

  const desdeDetalles = recogidasDesdeDetalles(data, id_orden_carga)
  const recogidas =
    desdeDetalles.length > 0
      ? desdeDetalles
      : recogidasDesdePlan(data, id_orden_carga)

  const muelleEnt = orden.id_muelle
    ? data.muelles.find((m) => m.id_muelle === orden.id_muelle)
    : null
  const muelle =
    labelMuelle(muelleEnt) !== 'Muelle (sin asignar)'
      ? labelMuelle(muelleEnt)
      : dist?.muelle?.trim() || 'Muelle (sin asignar)'

  const totalUnidades =
    desdeDetalles.length > 0
      ? data.detallesCarga
          .filter((d) => d.id_orden_carga === id_orden_carga)
          .reduce((s, d) => s + d.cantidad, 0)
      : data.planCarga
          .filter((p) => p.id_orden_carga === id_orden_carga)
          .reduce((s, p) => s + p.cantidad, 0)

  const planResumen = resumenPlanCarga(data, id_orden_carga)
  const bahias = recogidas.map((r) => r.etiqueta).join(' · ') || 'sin anaqueles'
  const resumen =
    planResumen.lineas.length > 0
      ? planResumen.texto
      : `Recoger en ${bahias} → ${muelle} (${dist?.nombre ?? 'ruta'})`

  return {
    id_orden_carga,
    distribuidorNombre: dist?.nombre ?? '—',
    muelle,
    contacto: dist?.telefono ?? '',
    totalUnidades,
    recogidas,
    resumen,
  }
}
