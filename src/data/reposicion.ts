import type {
  AppData,
  Compra,
  EstadoOrdenCarga,
  Ingrediente,
  LoteProducto,
  Producto,
  Tarima,
} from './types'
import { labelTarima } from './tarimas'

export const STOCK_INSUMO_MIN = 80
/** Objetivo de piso para guisos (misma idea que alertas de stock bajo). */
export const OBJETIVO_STOCK_GUISO = 100
/** Unidades de producto de referencia para estimar demanda de receta */
const LOTE_PRODUCCION_REF = 50

/** OV que aún pueden generar necesidad de stock (no salieron a ruta). */
const ESTADOS_OV_DEMANDA: EstadoOrdenCarga[] = [
  'Borrador',
  'Pendiente de surtido',
  'En surtido',
  'En traslado',
  'Cargada',
]

export interface SugerenciaProduccion {
  id_producto: number
  stock_ubicado: number
  pedidos_abiertos: number
  en_pipeline: number
  objetivo_minimo: number
  sugerido: number
  detalle: string
}

/**
 * Cuánto producir: pedidos abiertos + objetivo mínimo − stock vendible − pipeline
 * (en_cierre / por_ubicar).
 */
export function sugerirCantidadProduccion(
  data: AppData,
  id_producto: number,
): SugerenciaProduccion {
  const stock_ubicado = stockProductoDisponible(data, id_producto)
  const idsOv = new Set(
    data.ordenesCarga
      .filter((o) => ESTADOS_OV_DEMANDA.includes(o.estado))
      .map((o) => o.id_orden_carga),
  )
  const pedidos_abiertos = data.solicitudesCarga
    .filter(
      (s) => s.id_producto === id_producto && idsOv.has(s.id_orden_carga),
    )
    .reduce((sum, s) => sum + s.cantidad, 0)
  const en_pipeline = data.lotesProducto
    .filter(
      (l) =>
        l.id_producto === id_producto &&
        (l.estado_ubicacion === 'en_cierre' ||
          l.estado_ubicacion === 'por_ubicar') &&
        l.cantidad_disponible > 0,
    )
    .reduce((sum, l) => sum + l.cantidad_disponible, 0)
  const objetivo_minimo = OBJETIVO_STOCK_GUISO
  const sugerido = Math.max(
    0,
    pedidos_abiertos + objetivo_minimo - stock_ubicado - en_pipeline,
  )
  const detalle =
    sugerido === 0
      ? 'Stock + pipeline cubren pedidos y el mínimo de piso.'
      : `Pedidos ${pedidos_abiertos} + mínimo ${objetivo_minimo} − stock ${stock_ubicado} − pipeline ${en_pipeline}.`
  return {
    id_producto,
    stock_ubicado,
    pedidos_abiertos,
    en_pipeline,
    objetivo_minimo,
    sugerido,
    detalle,
  }
}

export function hoyISO(now = new Date()) {
  return now.toISOString().slice(0, 10)
}

/** Vigente si caduca hoy o después (mismo criterio que alerts: dias < 0 = caducado). */
export function loteNoCaducado(
  fecha_caducidad: string | null | undefined,
  hoy = hoyISO(),
) {
  if (!fecha_caducidad) return false
  return fecha_caducidad >= hoy
}

/** Físicamente en piso con unidades (incluye caducados — para retiro / alertas). */
export function loteProductoEnPiso(l: LoteProducto) {
  return l.estado_ubicacion === 'ubicado' && l.cantidad_disponible > 0
}

/** Stock vendible / surtible: ubicado, con stock y no caducado */
export function loteProductoEnStock(l: LoteProducto) {
  return loteProductoEnPiso(l) && loteNoCaducado(l.fecha_caducidad)
}

export function esAccesorio(p: Producto | undefined | null) {
  return p?.tipo_producto === 'accesorio'
}

/** Stock de un accesorio = suma de LoteInsumo vigente del ingrediente origen */
export function stockInsumoOrigen(
  data: AppData,
  id_ingrediente: number | null | undefined,
) {
  if (id_ingrediente == null) return 0
  return data.lotesInsumo
    .filter(
      (l) =>
        l.id_ingrediente === id_ingrediente &&
        l.cantidad_disponible > 0 &&
        loteNoCaducado(l.fecha_caducidad),
    )
    .reduce((s, l) => s + l.cantidad_disponible, 0)
}

/**
 * Stock vendible del producto.
 * Guiso → LoteProducto ubicado; accesorio → LoteInsumo del vínculo.
 */
export function stockProductoDisponible(
  data: AppData,
  id_producto?: number,
): number {
  if (id_producto != null) {
    const p = data.productos.find((x) => x.id_producto === id_producto)
    if (!p) return 0
    if (esAccesorio(p)) {
      return stockInsumoOrigen(data, p.id_ingrediente_origen)
    }
    return data.lotesProducto
      .filter((l) => loteProductoEnStock(l) && l.id_producto === id_producto)
      .reduce((s, l) => s + l.cantidad_disponible, 0)
  }
  let total = 0
  for (const p of data.productos) {
    total += stockProductoDisponible(data, p.id_producto)
  }
  return total
}

export interface NecesidadCompra {
  id_ingrediente: number
  nombre: string
  unidad: string
  tipo: Ingrediente['tipo']
  stock: number
  minimo: number
  sugerido: number
  prioridad: 'urgente' | 'alta' | 'media'
  motivo: string
}

export interface SugerenciaTarima {
  id_tarima: number
  codigo: string
  id_bodega: number
  bodegaNombre: string
  color: string
  razon: string
  score: number
}

function stockInsumo(data: AppData, id_ingrediente: number) {
  return data.lotesInsumo
    .filter((l) => l.id_ingrediente === id_ingrediente)
    .reduce((s, l) => s + l.cantidad_disponible, 0)
}

function demandaPorReceta(data: AppData, id_ingrediente: number) {
  let demanda = 0
  const motivos: string[] = []
  const ing = data.ingredientes.find((i) => i.id_ingrediente === id_ingrediente)

  for (const receta of data.recetas.filter(
    (r) => r.id_ingrediente === id_ingrediente,
  )) {
    const producto = data.productos.find(
      (p) => p.id_producto === receta.id_producto && p.activo,
    )
    if (!producto) continue
    const stockProd = data.lotesProducto
      .filter((l) => l.id_producto === producto.id_producto)
      .reduce((s, l) => s + l.cantidad_disponible, 0)
    if (stockProd < 100) {
      const faltanteProd = Math.max(0, LOTE_PRODUCCION_REF - stockProd)
      const need = faltanteProd * receta.cantidad_requerida
      if (need > 0) {
        demanda += need
        motivos.push(
          `${producto.nombre} bajo (${stockProd} u.): ~${need.toFixed(1)} ${ing?.unidad_medida ?? ''}`,
        )
      }
    }
  }
  return { demanda, motivos }
}

/** Lista de insumos que el comprador debería reponer. */
export function buildNecesidadesCompra(data: AppData): NecesidadCompra[] {
  const list: NecesidadCompra[] = []

  for (const ing of data.ingredientes) {
    const stock = stockInsumo(data, ing.id_ingrediente)
    const { demanda, motivos } = demandaPorReceta(data, ing.id_ingrediente)
    const minimo =
      ing.tipo === 'materia_prima'
        ? STOCK_INSUMO_MIN
        : ing.tipo === 'empaque'
          ? 20
          : 5

    const porStock = stock < minimo
    const porProduccion = demanda > 0 && stock < demanda + minimo * 0.25

    if (!porStock && !porProduccion) continue

    const faltanteStock = Math.max(0, minimo - stock)
    const faltanteProd = Math.max(0, demanda - stock)
    const sugerido = Math.max(
      faltanteStock,
      faltanteProd,
      ing.tipo === 'equipo' ? 2 : 25,
    )

    let prioridad: NecesidadCompra['prioridad'] = 'media'
    let motivo = ''
    if (stock <= 0) {
      prioridad = 'urgente'
      motivo = 'Sin existencias en anaqueles.'
    } else if (porProduccion && faltanteProd > faltanteStock) {
      prioridad = stock < minimo * 0.4 ? 'urgente' : 'alta'
      motivo = `Producción lo necesita: ${motivos[0] ?? 'receta con stock bajo'}.`
    } else {
      prioridad = stock < minimo * 0.4 ? 'alta' : 'media'
      motivo = `Stock ${stock.toFixed(1)} ${ing.unidad_medida} bajo el mínimo (${minimo}).`
    }

    list.push({
      id_ingrediente: ing.id_ingrediente,
      nombre: ing.nombre,
      unidad: ing.unidad_medida,
      tipo: ing.tipo,
      stock,
      minimo,
      sugerido: Math.ceil(sugerido),
      prioridad,
      motivo,
    })
  }

  const rank = { urgente: 0, alta: 1, media: 2 } as const
  return list.sort(
    (a, b) =>
      rank[a.prioridad] - rank[b.prioridad] || b.sugerido - a.sugerido,
  )
}

/** Solo reserva cupo si la llegada es cercana (o ya va en tránsito). */
export const DIAS_VENTANA_RESERVA_BAHIA = 7

function diasHasta(fecha: string, hoy = hoyISO()) {
  const a = new Date(`${hoy}T12:00:00`)
  const b = new Date(`${fecha}T12:00:00`)
  return Math.round((b.getTime() - a.getTime()) / 86400000)
}

/**
 * ¿Esta compra debe contar anaquel previsto en el cupo?
 * Pagar hoy con ETA lejana no congeel anaquel; en tránsito o ETA ≤ 7 días sí.
 */
export function compraReservaBahiaCupo(
  c: Pick<Compra, 'estado_pago' | 'estado' | 'fecha_estimada_llegada'>,
  hoy = hoyISO(),
): boolean {
  if (c.estado_pago !== 'pagada') return false
  if (c.estado === 'recibida' || c.estado === 'cancelada') return false
  if (c.estado === 'en_transito') return true
  if (!c.fecha_estimada_llegada) return false
  return diasHasta(c.fecha_estimada_llegada, hoy) <= DIAS_VENTANA_RESERVA_BAHIA
}

/** Compras cercanas a llegar + producciones por ubicar (cupo soft de anaquel). */
export function reservasTarimaPendientes(data: AppData): Map<number, number> {
  const map = new Map<number, number>()
  for (const c of data.compras) {
    if (!compraReservaBahiaCupo(c)) continue
    for (const d of data.detallesCompra.filter(
      (x) => x.id_compra === c.id_compra,
    )) {
      if (!d.id_tarima_sugerida) continue
      map.set(
        d.id_tarima_sugerida,
        (map.get(d.id_tarima_sugerida) ?? 0) + 1,
      )
    }
  }
  for (const l of data.lotesProducto) {
    if (l.estado_ubicacion !== 'por_ubicar' || l.id_tarima == null) continue
    map.set(l.id_tarima, (map.get(l.id_tarima) ?? 0) + 1)
  }
  return map
}

export interface CapacidadBodegaInfo {
  id_bodega: number
  nombre: string
  capacidad: number
  ocupadas: number
  reservadasLlegada: number
  liberablesCarga: number
  proyectada: number
  saturada: boolean
  detalle: string
}

/** Ocupación vs capacidad, llegadas pagadas y salidas (órdenes activas). */
export function buildCapacidadBodegas(data: AppData): CapacidadBodegaInfo[] {
  const reservas = reservasTarimaPendientes(data)
  const liberablesPorTarima = new Set<number>()
  for (const o of data.ordenesCarga) {
    if (
      !['Pendiente de surtido', 'En surtido', 'En traslado', 'Cargada'].includes(
        o.estado,
      )
    ) {
      continue
    }
    for (const d of data.detallesCarga.filter(
      (x) => x.id_orden_carga === o.id_orden_carga,
    )) {
      if (d.id_lote_producto != null) {
        const lote = data.lotesProducto.find(
          (l) => l.id_lote_producto === d.id_lote_producto,
        )
        if (lote?.id_tarima != null) liberablesPorTarima.add(lote.id_tarima)
      } else if (d.id_lote_insumo != null) {
        const lote = data.lotesInsumo.find(
          (l) => l.id_lote_insumo === d.id_lote_insumo,
        )
        if (lote) liberablesPorTarima.add(lote.id_tarima)
      }
    }
    for (const s of data.solicitudesCarga.filter(
      (x) => x.id_orden_carga === o.id_orden_carga,
    )) {
      const prod = data.productos.find((p) => p.id_producto === s.id_producto)
      if (esAccesorio(prod) && prod?.id_ingrediente_origen != null) {
        for (const lote of data.lotesInsumo.filter(
          (l) =>
            l.id_ingrediente === prod.id_ingrediente_origen &&
            l.cantidad_disponible > 0,
        )) {
          liberablesPorTarima.add(lote.id_tarima)
        }
      } else {
        for (const lote of data.lotesProducto.filter(
          (l) =>
            l.id_producto === s.id_producto &&
            l.id_tarima != null &&
            l.cantidad_disponible > 0,
        )) {
          liberablesPorTarima.add(lote.id_tarima!)
        }
      }
    }
  }

  return data.bodegas.map((b) => {
    const tarimas = data.tarimas.filter((t) => t.id_bodega === b.id_bodega)
    const ocupadas = tarimas.filter((t) => {
      const stockI = data.lotesInsumo
        .filter((l) => l.id_tarima === t.id_tarima)
        .reduce((s, l) => s + l.cantidad_disponible, 0)
      const stockP = data.lotesProducto
        .filter((l) => l.id_tarima === t.id_tarima && loteProductoEnStock(l))
        .reduce((s, l) => s + l.cantidad_disponible, 0)
      return t.estado === 'ocupada' || stockI > 0 || stockP > 0
    }).length
    const reservadasLlegada = tarimas.filter((t) =>
      reservas.has(t.id_tarima),
    ).length
    const liberablesCarga = tarimas.filter((t) =>
      liberablesPorTarima.has(t.id_tarima),
    ).length
    const proyectada = Math.max(
      0,
      ocupadas + reservadasLlegada - liberablesCarga,
    )
    const saturada = proyectada > b.capacidad_tarimas
    const detalle = saturada
      ? `Proyectado ${proyectada}/${b.capacidad_tarimas} (ocupadas ${ocupadas} + llegadas ${reservadasLlegada} − salidas OC ${liberablesCarga}). Liberar anaquel con carga o reubicar llegada.`
      : `Proyectado ${proyectada}/${b.capacidad_tarimas}.`

    return {
      id_bodega: b.id_bodega,
      nombre: b.nombre,
      capacidad: b.capacidad_tarimas,
      ocupadas,
      reservadasLlegada,
      liberablesCarga,
      proyectada,
      saturada,
      detalle,
    }
  })
}

/** Elige el mejor anaquel para ubicar un insumo y explica por qué. */
export function sugerirTarimaDestino(
  data: AppData,
  id_ingrediente: number,
): SugerenciaTarima | null {
  const ing = data.ingredientes.find((i) => i.id_ingrediente === id_ingrediente)
  if (!ing || data.tarimas.length === 0) return null

  const reservas = reservasTarimaPendientes(data)
  const capacidad = buildCapacidadBodegas(data)
  const capByBodega = new Map(capacidad.map((c) => [c.id_bodega, c]))

  let best: {
    tarima: Tarima
    score: number
    razones: string[]
  } | null = null

  for (const tarima of data.tarimas) {
    const bodega = data.bodegas.find((b) => b.id_bodega === tarima.id_bodega)
    if (!bodega) continue

    const stockInsumo = data.lotesInsumo
      .filter((l) => l.id_tarima === tarima.id_tarima)
      .reduce((s, l) => s + l.cantidad_disponible, 0)
    const stockProducto = data.lotesProducto
      .filter((l) => l.id_tarima === tarima.id_tarima && loteProductoEnStock(l))
      .reduce((s, l) => s + l.cantidad_disponible, 0)
    const mismoInsumo = data.lotesInsumo
      .filter(
        (l) =>
          l.id_tarima === tarima.id_tarima &&
          l.id_ingrediente === id_ingrediente,
      )
      .reduce((s, l) => s + l.cantidad_disponible, 0)

    let score = 0
    const razones: string[] = []

    if (ing.tipo === 'materia_prima') {
      if (bodega.tipo === 'frio') {
        score += 40
        razones.push(
          `bodega fría ${bodega.nombre} (${bodega.temp_min}–${bodega.temp_max} °C)`,
        )
      } else {
        score -= 15
      }
    } else if (bodega.tipo === 'normal') {
      score += 25
      razones.push(
        `${bodega.nombre} ambiente (mejor para ${ing.tipo.replace('_', ' ')})`,
      )
    } else {
      score -= 10
    }

    if (
      tarima.estado === 'disponible' &&
      stockInsumo === 0 &&
      stockProducto === 0
    ) {
      score += 30
      razones.push('anaquel libre / vacío')
    } else if (tarima.estado === 'disponible') {
      score += 12
      razones.push('anaquel marcado disponible')
    }

    if (mismoInsumo > 0) {
      score += 35
      razones.push(
        `ya tiene ${Math.round(mismoInsumo)} ${ing.unidad_medida} de ${ing.nombre} (concentra el lote)`,
      )
    }

    if (stockProducto > 0 && ing.tipo === 'materia_prima') {
      score -= 20
    }

    const nReservas = reservas.get(tarima.id_tarima) ?? 0
    if (nReservas > 0) {
      score -= 40 * nReservas
      razones.push(`ya tiene ${nReservas} llegada(s) reservada(s)`)
    }

    const cap = capByBodega.get(bodega.id_bodega)
    if (cap?.saturada) {
      score -= 50
      razones.push('bodega con riesgo de saturación')
    }

    score -= Math.min(25, Math.round((stockInsumo + stockProducto) / 20))

    if (!best || score > best.score) {
      best = { tarima, score, razones }
    }
  }

  if (!best) return null
  const bodega = data.bodegas.find((b) => b.id_bodega === best.tarima.id_bodega)!
  const etiqueta = labelTarima(best.tarima, bodega)
  const top = best.razones.slice(0, 2)
  const razon =
    top.length > 0
      ? `Conviene ${etiqueta} porque ${top.join(' y ')}.`
      : `Sugerencia: ${etiqueta}.`

  return {
    id_tarima: best.tarima.id_tarima,
    codigo: best.tarima.codigo,
    id_bodega: bodega.id_bodega,
    bodegaNombre: bodega.nombre,
    color: bodega.color,
    razon,
    score: best.score,
  }
}

/** Mejor anaquel para producto terminado (guiso) tras producir. */
export function sugerirTarimaProducto(
  data: AppData,
  id_producto: number,
): SugerenciaTarima | null {
  const prod = data.productos.find((p) => p.id_producto === id_producto)
  if (!prod || data.tarimas.length === 0) return null

  const reservas = reservasTarimaPendientes(data)
  const capacidad = buildCapacidadBodegas(data)
  const capByBodega = new Map(capacidad.map((c) => [c.id_bodega, c]))

  let best: {
    tarima: Tarima
    score: number
    razones: string[]
  } | null = null

  for (const tarima of data.tarimas) {
    const bodega = data.bodegas.find((b) => b.id_bodega === tarima.id_bodega)
    if (!bodega) continue

    const stockInsumo = data.lotesInsumo
      .filter((l) => l.id_tarima === tarima.id_tarima)
      .reduce((s, l) => s + l.cantidad_disponible, 0)
    const stockProducto = data.lotesProducto
      .filter((l) => l.id_tarima === tarima.id_tarima && loteProductoEnStock(l))
      .reduce((s, l) => s + l.cantidad_disponible, 0)
    const mismoProducto = data.lotesProducto
      .filter(
        (l) =>
          l.id_tarima === tarima.id_tarima &&
          l.id_producto === id_producto &&
          (loteProductoEnStock(l) || l.estado_ubicacion === 'por_ubicar'),
      )
      .reduce((s, l) => s + l.cantidad_disponible, 0)

    let score = 0
    const razones: string[] = []

    if (bodega.tipo === 'frio') {
      score += 45
      razones.push(
        `bodega fría ${bodega.nombre} (${bodega.temp_min}–${bodega.temp_max} °C)`,
      )
    } else {
      score -= 10
      razones.push(`${bodega.nombre} ambiente`)
    }

    if (
      tarima.estado === 'disponible' &&
      stockInsumo === 0 &&
      stockProducto === 0
    ) {
      score += 30
      razones.push('anaquel libre / vacío')
    } else if (tarima.estado === 'disponible') {
      score += 10
    }

    if (mismoProducto > 0) {
      score += 40
      razones.push(
        `ya tiene ${Math.round(mismoProducto)} u. de ${prod.nombre} (concentra FEFO)`,
      )
    }

    if (stockInsumo > 0) {
      score -= 25
      razones.push('mezcla con insumos')
    }

    const nReservas = reservas.get(tarima.id_tarima) ?? 0
    if (nReservas > 0) {
      score -= 35 * nReservas
      razones.push(`${nReservas} reserva(s) pendientes`)
    }

    const cap = capByBodega.get(bodega.id_bodega)
    if (cap?.saturada) {
      score -= 50
      razones.push('bodega saturada')
    }

    score -= Math.min(20, Math.round(stockProducto / 30))

    if (!best || score > best.score) {
      best = { tarima, score, razones }
    }
  }

  if (!best) return null
  const bodega = data.bodegas.find((b) => b.id_bodega === best.tarima.id_bodega)!
  const etiqueta = labelTarima(best.tarima, bodega)
  const top = best.razones.slice(0, 2)
  const razon =
    top.length > 0
      ? `Conviene ${etiqueta} porque ${top.join(' y ')}.`
      : `Sugerencia: ${etiqueta}.`

  return {
    id_tarima: best.tarima.id_tarima,
    codigo: best.tarima.codigo,
    id_bodega: bodega.id_bodega,
    bodegaNombre: bodega.nombre,
    color: bodega.color,
    razon,
    score: best.score,
  }
}
