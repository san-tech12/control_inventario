import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../auth/AuthContext'
import { useDataStore } from '../../data/DataStore'
import {
  esAccesorio,
  loteNoCaducado,
  loteProductoEnPiso,
} from '../../data/reposicion'
import { formatCodigoMuelle } from '../../data/planCarga'
import { labelTarima } from '../../data/tarimas'
import type { AppData, Bodega, Muelle, Tarima } from '../../data/types'
import { ordenEstadoColor, TarimaBadge } from '../../components/StatusBadge'
import './MapaPlantaPage.css'

type Selection =
  | { kind: 'bodega'; id: number }
  | { kind: 'tarima'; id: number }
  | { kind: 'muelle'; id: number }
  | null

type Box = { x: number; y: number; w: number; h: number }
type Pt = { x: number; y: number }

/**
 * Planta arquitectónica (vista cenital).
 * viewBox 0–1100 × 0–900 — calle · patio · bodegas · admin.
 */
const PLANT = {
  street: { x: 48, y: 52, w: 960, h: 36 },
  access: { x: 500, y: 88, w: 72, h: 30 },
  yard: { x: 48, y: 118, w: 1004, h: 86 },
  building: { x: 48, y: 220, w: 1004, h: 400 },
  admin: { x: 48, y: 640, w: 1004, h: 110 },
  wall: 10,
}

const BODEGA_LAYOUT: Record<number, Box> = {
  1: { x: 58, y: 230, w: 300, h: 380 },
  2: { x: 368, y: 230, w: 360, h: 380 },
  3: { x: 738, y: 230, w: 304, h: 380 },
}

const MUELLE_LAYOUT: Record<number, Box> = {
  4: { x: 130, y: 160, w: 78, h: 42 },
  2: { x: 430, y: 160, w: 78, h: 42 },
  1: { x: 570, y: 160, w: 78, h: 42 },
  3: { x: 830, y: 160, w: 78, h: 42 },
}

function layoutBodega(id: number, index: number): Box {
  if (BODEGA_LAYOUT[id]) return BODEGA_LAYOUT[id]
  const col = index % 3
  return { x: 58 + col * 330, y: 230, w: 300, h: 380 }
}

function layoutMuelle(id: number, index: number): Box {
  if (MUELLE_LAYOUT[id]) return MUELLE_LAYOUT[id]
  return { x: 130 + index * 150, y: 160, w: 78, h: 42 }
}

/** Salida patio → acceso → calle pública. */
function pathDockToStreet(dock: Pt) {
  const ax = PLANT.access.x + PLANT.access.w / 2
  const streetY = PLANT.street.y + PLANT.street.h / 2
  const yardTop = PLANT.yard.y + 10
  const exitX = PLANT.street.x + PLANT.street.w - 48
  return `M ${dock.x} ${dock.y} L ${dock.x} ${yardTop} L ${ax} ${yardTop} L ${ax} ${streetY} L ${exitX} ${streetY}`
}

function contenidoAnaquel(data: AppData, id_tarima: number) {
  const rows: Array<{
    key: string
    tipo: string
    nombre: string
    cantidad: number
    unidad: string
    caducado: boolean
  }> = []

  for (const lote of data.lotesProducto.filter(
    (l) => l.id_tarima === id_tarima && loteProductoEnPiso(l),
  )) {
    const prod = data.productos.find((p) => p.id_producto === lote.id_producto)
    rows.push({
      key: `lp-${lote.id_lote_producto}`,
      tipo: esAccesorio(prod) ? 'Accesorio' : 'Producto',
      nombre: prod?.nombre ?? `Producto ${lote.id_producto}`,
      cantidad: lote.cantidad_disponible,
      unidad: 'u.',
      caducado: Boolean(
        lote.fecha_caducidad && !loteNoCaducado(lote.fecha_caducidad),
      ),
    })
  }

  for (const lote of data.lotesInsumo.filter(
    (l) => l.id_tarima === id_tarima && l.cantidad_disponible > 0,
  )) {
    const ing = data.ingredientes.find(
      (i) => i.id_ingrediente === lote.id_ingrediente,
    )
    rows.push({
      key: `li-${lote.id_lote_insumo}`,
      tipo: 'Insumo',
      nombre: ing?.nombre ?? `Insumo ${lote.id_ingrediente}`,
      cantidad: lote.cantidad_disponible,
      unidad: ing?.unidad_medida ?? 'u.',
      caducado: !loteNoCaducado(lote.fecha_caducidad),
    })
  }

  return rows
}

function muelleTone(estado: Muelle['estado']) {
  if (estado === 'ocupado') return 'busy'
  if (estado === 'mantenimiento') return 'maint'
  return 'free'
}

function gridAnaqueles(tarimas: Tarima[], box: Box) {
  const wall = 22
  const aisle = 36
  const rackW = 50
  const cols = Math.max(
    2,
    Math.min(3, Math.ceil(Math.sqrt(tarimas.length || 1))),
  )
  const usableW = box.w - wall * 2
  const usableH = box.h - wall * 2 - 56
  const gapX = Math.max(
    aisle,
    (usableW - cols * rackW) / Math.max(1, cols - 1),
  )
  const rows = Math.ceil(tarimas.length / cols) || 1
  const rackH = Math.min(
    68,
    (usableH - aisle * Math.max(0, rows - 1)) / rows,
  )

  return tarimas.map((t, i) => {
    const c = i % cols
    const r = Math.floor(i / cols)
    const x = box.x + wall + c * (rackW + gapX)
    const y = box.y + wall + 52 + r * (rackH + aisle)
    return {
      tarima: t,
      x,
      y,
      w: rackW,
      h: rackH,
      cx: x + rackW / 2,
      cy: y + rackH / 2,
      col: c,
      cols,
    }
  })
}

/** Pasillo principal (camino vertical) + conexiones a todos los muelles + tramos a racks. */
function bayGeometry(
  box: Box,
  anaqueles: ReturnType<typeof gridAnaqueles>,
  docks: Box[],
) {
  const spineX = box.x + box.w / 2
  const spineTop = box.y + 56
  const spineBot = box.y + box.h - 24
  const dockPts: Pt[] = docks.map((d) => ({
    x: d.x + d.w / 2,
    y: d.y + d.h,
  }))

  /** Tramo horizontal que une todos los andenes con la columna de pasillo. */
  const dockRail =
    dockPts.length === 0
      ? null
      : {
          y: spineTop,
          xMin: Math.min(spineX, ...dockPts.map((p) => p.x)),
          xMax: Math.max(spineX, ...dockPts.map((p) => p.x)),
        }

  const feeders = anaqueles.map((a) => ({
    id_tarima: a.tarima.id_tarima,
    from: { x: a.cx, y: a.cy },
    to: { x: spineX, y: a.cy },
  }))

  function pathToDock(d: Pt) {
    return `M ${d.x} ${d.y} L ${d.x} ${spineTop} L ${spineX} ${spineTop} L ${spineX} ${spineBot}`
  }

  return {
    spineX,
    spineTop,
    spineBot,
    dockPts,
    dockRail,
    feeders,
    /** Todos los caminos andén → pasillo (base del plano). */
    allDockPaths() {
      if (dockPts.length === 0) {
        return [`M ${spineX} ${spineTop} L ${spineX} ${spineBot}`]
      }
      return dockPts.map((d) => pathToDock(d))
    },
    /** Path SVG: andén concreto → spine → abajo */
    mainPath(d: Pt | null = dockPts[0] ?? null) {
      if (d) return pathToDock(d)
      return `M ${spineX} ${spineTop} L ${spineX} ${spineBot}`
    },
    feederPath(id_tarima: number, dock?: Pt | null) {
      const f = feeders.find((x) => x.id_tarima === id_tarima)
      if (!f) return null
      const target = dock ?? dockPts[0] ?? null
      return `M ${f.from.x} ${f.from.y} L ${f.to.x} ${f.to.y} L ${spineX} ${spineTop}${
        target ? ` L ${target.x} ${spineTop} L ${target.x} ${target.y}` : ''
      }`
    },
  }
}

/** Código corto de pasillo (p. ej. "Pasillo A1" → "A1") para el plano. */
function shortPasillo(pasillo: string | null | undefined) {
  if (!pasillo?.trim()) return null
  const t = pasillo.trim()
  const m = t.match(/^pasillo\s+(.+)$/i)
  return (m?.[1] ?? t).toUpperCase()
}

/** Etiqueta de circulación de una bodega a partir de sus anaqueles. */
function pasilloLabelForBodega(
  anaqueles: Array<{ tarima: { pasillo: string } }>,
) {
  const codes = [
    ...new Set(
      anaqueles
        .map((a) => shortPasillo(a.tarima.pasillo))
        .filter((x): x is string => Boolean(x)),
    ),
  ].sort()
  if (codes.length === 0) return 'Pasillo'
  if (codes.length === 1) return `Pasillo ${codes[0]}`
  return `Pasillo ${codes.join(' · ')}`
}

type ActivityItem = {
  key: string
  kind: 'mc' | 'picker' | 'truck'
  title: string
  sub: string
  href?: string
}

type MapActor = {
  key: string
  kind: 'picker' | 'mc' | 'truck'
  x: number
  y: number
  label: string
  /** Código corto en plano (MC-01, MU-01). */
  code?: string
  color: string
  select: Selection
}

function spreadActors(actors: MapActor[], minDist = 38): MapActor[] {
  const out = actors.map((a) => ({ ...a }))
  for (let i = 0; i < out.length; i++) {
    for (let j = 0; j < i; j++) {
      const dx = out[i].x - out[j].x
      const dy = out[i].y - out[j].y
      const d = Math.hypot(dx, dy)
      if (d >= minDist || d < 0.01) continue
      const push = (minDist - d) / 2 + 2
      const nx = dx / d
      const ny = dy / d
      out[i].x += nx * push
      out[i].y += ny * push
      out[j].x -= nx * push
      out[j].y -= ny * push
    }
  }
  return out
}

function resolveMuelleId(
  data: AppData,
  orden: { id_orden_carga: number; id_muelle: number | null; id_distribuidor: number },
) {
  if (orden.id_muelle != null) return orden.id_muelle
  const dist = data.distribuidores.find(
    (d) => d.id_distribuidor === orden.id_distribuidor,
  )
  return dist?.id_muelle ?? null
}

function buildActividad(data: AppData): ActivityItem[] {
  const items: ActivityItem[] = []

  const movActivos = data.movimientosCarga.filter(
    (m) => m.hora_inicio && !m.hora_fin,
  )
  for (const mov of movActivos) {
    const mc = data.montacargas.find(
      (m) => m.id_montacargas === mov.id_montacargas,
    )
    items.push({
      key: `mov-${mov.id_movimiento}`,
      kind: 'mc',
      title: `Montacargas ${mc?.codigo ?? `MC-${mov.id_montacargas}`}`,
      sub: `OV-${mov.id_orden_carga} en traslado`,
      href: `/almacen/ordenes/${mov.id_orden_carga}`,
    })
  }

  for (const mc of data.montacargas.filter((m) => m.estado === 'en_uso')) {
    if (
      items.some(
        (i) =>
          i.kind === 'mc' &&
          (i.title === mc.codigo || i.title === `Montacargas ${mc.codigo}`),
      )
    )
      continue
    const mov = data.movimientosCarga
      .filter((m) => m.id_montacargas === mc.id_montacargas)
      .at(-1)
    items.push({
      key: `mc-${mc.id_montacargas}`,
      kind: 'mc',
      title: `Montacargas ${mc.codigo}`,
      sub: mov
        ? `OV-${mov.id_orden_carga} · en uso`
        : 'En uso en planta',
      href: mov ? `/almacen/ordenes/${mov.id_orden_carga}` : '/montacargas',
    })
  }

  for (const o of data.ordenesCarga.filter(
    (x) =>
      x.estado === 'Pendiente de surtido' || x.estado === 'En surtido',
  )) {
    items.push({
      key: `pk-${o.id_orden_carga}`,
      kind: 'picker',
      title: `OV-${o.id_orden_carga}`,
      sub:
        o.estado === 'En surtido'
          ? 'Picker surtiendo'
          : 'Pendiente de picker',
      href: `/almacen/ordenes/${o.id_orden_carga}`,
    })
  }

  const truckEstados = new Set(['En traslado', 'Cargada', 'En ruta'])
  for (const o of data.ordenesCarga.filter((x) => truckEstados.has(x.estado))) {
    const idM = resolveMuelleId(data, o)
    const muelle = idM
      ? data.muelles.find((m) => m.id_muelle === idM)
      : null
    items.push({
      key: `tr-${o.id_orden_carga}`,
      kind: 'truck',
      title: muelle ? formatCodigoMuelle(muelle.codigo) : `OV-${o.id_orden_carga}`,
      sub:
        o.estado === 'En ruta'
          ? `Camión · OV-${o.id_orden_carga} en ruta`
          : `Carga · OV-${o.id_orden_carga}`,
      href: `/almacen/ordenes/${o.id_orden_carga}`,
    })
  }

  for (const m of data.muelles.filter((x) => x.estado === 'ocupado')) {
    const code = formatCodigoMuelle(m.codigo)
    if (
      items.some(
        (i) =>
          i.kind === 'truck' &&
          (i.title === m.codigo ||
            i.title === code ||
            i.title === `Muelle ${m.codigo}` ||
            i.title === `Muelle ${code}`),
      )
    )
      continue
    items.push({
      key: `dock-${m.id_muelle}`,
      kind: 'truck',
      title: code,
      sub: m.id_orden_carga
        ? `Andén · OV-${m.id_orden_carga}`
        : 'Andén ocupado',
      href: m.id_orden_carga
        ? `/almacen/ordenes/${m.id_orden_carga}`
        : undefined,
    })
  }

  return items.slice(0, 4)
}

type NodeBay = {
  bodega: { id_bodega: number; color: string }
  box: Box
  anaqueles: ReturnType<typeof gridAnaqueles>
  docks: Array<{ muelle: Muelle; box: Box }>
  bay: ReturnType<typeof bayGeometry>
}

function buildMapActors(
  data: AppData,
  nodes: NodeBay[],
  dockNodes: Array<{ muelle: Muelle; box: Box }>,
): MapActor[] {
  const actors: MapActor[] = []
  const usedBodegaPicker = new Set<number>()
  const usedDockLoad = new Set<number>()
  const streetY = PLANT.street.y + PLANT.street.h / 2
  let streetSlot = 0

  const pickers = data.ordenesCarga.filter(
    (o) =>
      o.estado === 'Pendiente de surtido' || o.estado === 'En surtido',
  )
  for (const o of pickers.slice(0, 2)) {
    const idM = resolveMuelleId(data, o)
    const dock = idM
      ? dockNodes.find((d) => d.muelle.id_muelle === idM)
      : null
    const node =
      (dock
        ? nodes.find((n) => n.bodega.id_bodega === dock.muelle.id_bodega)
        : null) ?? nodes[1] ?? nodes[0]
    if (!node || usedBodegaPicker.has(node.bodega.id_bodega)) continue
    usedBodegaPicker.add(node.bodega.id_bodega)
    const rack = node.anaqueles[Math.min(1, node.anaqueles.length - 1)]
    actors.push({
      key: `actor-pk-${o.id_orden_carga}`,
      kind: 'picker',
      x: rack ? rack.cx + 26 : node.bay.spineX + 26,
      y: rack ? rack.cy : (node.bay.spineTop + node.bay.spineBot) / 2,
      label: `Picker · OV-${o.id_orden_carga} · ${o.estado}`,
      color: ordenEstadoColor(o.estado),
      select: { kind: 'bodega', id: node.bodega.id_bodega },
    })
  }

  const movActivos = data.movimientosCarga.filter(
    (m) => m.hora_inicio && !m.hora_fin,
  )
  const mcIds = new Set<number>()
  const mcJobs: Array<{
    id_montacargas: number
    id_orden_carga: number | null
  }> = []
  for (const mov of movActivos) {
    mcIds.add(mov.id_montacargas)
    mcJobs.push({
      id_montacargas: mov.id_montacargas,
      id_orden_carga: mov.id_orden_carga,
    })
  }
  for (const mc of data.montacargas.filter((m) => m.estado === 'en_uso')) {
    if (mcIds.has(mc.id_montacargas)) continue
    const mov = data.movimientosCarga
      .filter((m) => m.id_montacargas === mc.id_montacargas)
      .at(-1)
    mcJobs.push({
      id_montacargas: mc.id_montacargas,
      id_orden_carga: mov?.id_orden_carga ?? null,
    })
  }

  for (const job of mcJobs.slice(0, 2)) {
    const orden = job.id_orden_carga
      ? data.ordenesCarga.find((o) => o.id_orden_carga === job.id_orden_carga)
      : null
    const idM = orden ? resolveMuelleId(data, orden) : null
    const dock = idM
      ? dockNodes.find((d) => d.muelle.id_muelle === idM)
      : null
    const node =
      (dock
        ? nodes.find((n) => n.bodega.id_bodega === dock.muelle.id_bodega)
        : null) ?? nodes[0]
    if (!node) continue
    // Mitad del pasillo (no junto al andén ni a racks)
    const x = node.bay.spineX
    const y = node.bay.spineTop + (node.bay.spineBot - node.bay.spineTop) * 0.35
    const mc = data.montacargas.find(
      (m) => m.id_montacargas === job.id_montacargas,
    )
    actors.push({
      key: `actor-mc-${job.id_montacargas}`,
      kind: 'mc',
      x,
      y,
      label: `Montacargas ${mc?.codigo ?? 'MC'} · traslado`,
      code: mc?.codigo ?? 'MC',
      color: ordenEstadoColor(orden?.estado ?? 'En traslado'),
      select: dock
        ? { kind: 'muelle', id: dock.muelle.id_muelle }
        : { kind: 'bodega', id: node.bodega.id_bodega },
    })
  }

  function placeLoadingTruck(
    key: string,
    id_muelle: number,
    label: string,
    color: string,
    code?: string,
  ) {
    if (usedDockLoad.has(id_muelle)) return
    const dock = dockNodes.find((d) => d.muelle.id_muelle === id_muelle)
    if (!dock) return
    usedDockLoad.add(id_muelle)
    actors.push({
      key,
      kind: 'truck',
      x: dock.box.x + dock.box.w / 2,
      y: dock.box.y - 48,
      label,
      code,
      color,
      select: { kind: 'muelle', id: id_muelle },
    })
  }

  for (const m of data.muelles.filter((x) => x.estado === 'ocupado')) {
    const orden = m.id_orden_carga
      ? data.ordenesCarga.find((o) => o.id_orden_carga === m.id_orden_carga)
      : null
    placeLoadingTruck(
      `actor-tr-dock-${m.id_muelle}`,
      m.id_muelle,
      `${formatCodigoMuelle(m.codigo)} · cargando`,
      ordenEstadoColor(orden?.estado ?? 'En traslado'),
      formatCodigoMuelle(m.codigo),
    )
  }

  for (const o of data.ordenesCarga.filter(
    (x) => x.estado === 'En traslado' || x.estado === 'Cargada',
  )) {
    const idM = resolveMuelleId(data, o)
    if (idM == null) continue
    const mu = data.muelles.find((m) => m.id_muelle === idM)
    const code = mu ? formatCodigoMuelle(mu.codigo) : undefined
    placeLoadingTruck(
      `actor-tr-ov-${o.id_orden_carga}`,
      idM,
      code
        ? `${code} · OV-${o.id_orden_carga}`
        : `OV-${o.id_orden_carga}`,
      ordenEstadoColor(o.estado),
      code,
    )
  }

  // En ruta → calle pública (espaciados, no encima del andén)
  const enRuta = data.ordenesCarga.filter((x) => x.estado === 'En ruta')
  for (const o of enRuta.slice(0, 3)) {
    const idM = resolveMuelleId(data, o)
    const x = PLANT.street.x + 100 + streetSlot * 150
    streetSlot += 1
    actors.push({
      key: `actor-tr-ruta-${o.id_orden_carga}`,
      kind: 'truck',
      x: Math.min(x, PLANT.street.x + PLANT.street.w - 60),
      y: streetY,
      label: `En ruta · OV-${o.id_orden_carga}`,
      color: ordenEstadoColor(o.estado),
      select: idM
        ? { kind: 'muelle', id: idM }
        : { kind: 'bodega', id: nodes[0]?.bodega.id_bodega ?? 1 },
    })
  }

  return spreadActors(actors, 40)
}

function ActivityIcon({ kind }: { kind: ActivityItem['kind'] }) {
  if (kind === 'mc') {
    return (
      <span className="mapa-act-icon mc" aria-hidden title="Montacargas">
        <svg viewBox="0 0 24 24" width="18" height="18">
          <IconMontacargas fill="currentColor" />
        </svg>
      </span>
    )
  }
  if (kind === 'picker') {
    return (
      <span className="mapa-act-icon picker" aria-hidden title="Picker">
        <svg viewBox="0 0 24 24" width="18" height="18">
          <IconPicker fill="currentColor" />
        </svg>
      </span>
    )
  }
  return (
    <span className="mapa-act-icon truck" aria-hidden title="Camión de carga">
      <svg viewBox="0 0 24 24" width="18" height="18">
        <IconCamionCarga fill="currentColor" />
      </svg>
    </span>
  )
}

/** Iconos top-view / perfil claros (mapa + simbología). */
function IconPicker({ fill }: { fill: string }) {
  return (
    <g fill={fill}>
      <circle cx="12" cy="7" r="3.2" />
      <path
        d="M5.5 20c0-3.4 2.9-5.2 6.5-5.2S18.5 16.6 18.5 20"
        fill="none"
        stroke={fill}
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </g>
  )
}

function IconMontacargas({ fill }: { fill: string }) {
  return (
    <g fill={fill} stroke={fill} strokeWidth="0.6" strokeLinejoin="round">
      {/* mástil */}
      <rect x="3.5" y="4" width="2.2" height="14" rx="0.4" />
      {/* horquillas */}
      <path
        d="M5.7 7.2h6.5M5.7 9.6h5.2"
        fill="none"
        stroke={fill}
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      {/* cabina / cuerpo */}
      <rect x="9.5" y="10" width="9" height="7.2" rx="1.1" />
      <rect x="11" y="11.2" width="4.2" height="3" rx="0.4" fill="#fff" opacity="0.9" />
      {/* ruedas */}
      <circle cx="12.2" cy="18.6" r="1.7" fill={fill} />
      <circle cx="17.2" cy="18.6" r="1.7" fill={fill} />
      <circle cx="12.2" cy="18.6" r="0.65" fill="#fff" />
      <circle cx="17.2" cy="18.6" r="0.65" fill="#fff" />
    </g>
  )
}

function IconCamionCarga({ fill }: { fill: string }) {
  return (
    <g fill={fill} stroke={fill} strokeWidth="0.5" strokeLinejoin="round">
      {/* caja de carga */}
      <rect x="2" y="7.5" width="12.5" height="7.5" rx="0.8" />
      <path
        d="M4 9.2h8.5M4 11.2h8.5M4 13.2h8.5"
        fill="none"
        stroke="#fff"
        strokeWidth="0.9"
        opacity="0.55"
      />
      {/* cabina */}
      <path d="M14.5 9.2h4.2l2.6 4.2v1.6H14.5V9.2z" />
      <rect x="15.4" y="10" width="3.2" height="2.4" rx="0.35" fill="#fff" opacity="0.9" />
      {/* ruedas */}
      <circle cx="6" cy="17.2" r="1.75" />
      <circle cx="11.2" cy="17.2" r="1.75" />
      <circle cx="18.2" cy="17.2" r="1.75" />
      <circle cx="6" cy="17.2" r="0.65" fill="#fff" />
      <circle cx="11.2" cy="17.2" r="0.65" fill="#fff" />
      <circle cx="18.2" cy="17.2" r="0.65" fill="#fff" />
    </g>
  )
}

function PlanActorGlyph({
  actor,
  onSelect,
}: {
  actor: MapActor
  onSelect: (s: NonNullable<Selection>) => void
}) {
  const fill = actor.color
  const iconScale = 0.78

  return (
    <g
      className={`mapa-actor mapa-actor-${actor.kind}`}
      transform={`translate(${actor.x}, ${actor.y})`}
      role="button"
      tabIndex={0}
      onClick={(e) => {
        e.stopPropagation()
        if (actor.select) onSelect(actor.select)
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          e.stopPropagation()
          if (actor.select) onSelect(actor.select)
        }
      }}
    >
      <title>{actor.label}</title>
      <circle r="10.5" fill="#fff" stroke={fill} strokeWidth="1.5" opacity="0.97" />
      {actor.kind === 'picker' ? (
        <g transform={`translate(-9.5,-9.5) scale(${iconScale})`}>
          <IconPicker fill={fill} />
        </g>
      ) : null}
      {actor.kind === 'mc' ? (
        <g transform={`translate(-9.5,-9.5) scale(${iconScale})`}>
          <IconMontacargas fill={fill} />
        </g>
      ) : null}
      {actor.kind === 'truck' ? (
        <g transform={`translate(-9.5,-9.5) scale(${iconScale})`}>
          <IconCamionCarga fill={fill} />
        </g>
      ) : null}
    </g>
  )
}

export function MapaPlantaPage() {
  const { user } = useAuth()
  const { data } = useDataStore()
  const [selected, setSelected] = useState<Selection>(null)
  const [hoverId, setHoverId] = useState<string | null>(null)
  const layoutRef = useRef<HTMLDivElement>(null)

  const esAlmacen = user?.rol === 'Encargado de Almacén'
  const linkInicio = esAlmacen ? '/almacen' : '/admin/bodegas'
  const labelInicio = esAlmacen ? 'Torre de almacén' : 'Bodegas'

  const bodegas = data.bodegas
  const muelles = data.muelles
  const tarimas = data.tarimas

  const dockNodes = useMemo(
    () =>
      muelles.map((m, i) => ({
        muelle: m,
        box: layoutMuelle(m.id_muelle, i),
      })),
    [muelles],
  )

  const nodes = useMemo(() => {
    return bodegas.map((b, index) => {
      const box = layoutBodega(b.id_bodega, index)
      const anaqueles = gridAnaqueles(
        tarimas.filter((t) => t.id_bodega === b.id_bodega),
        box,
      )
      const docks = dockNodes.filter((d) => d.muelle.id_bodega === b.id_bodega)
      const bay = bayGeometry(
        box,
        anaqueles,
        docks.map((d) => d.box),
      )
      return { bodega: b, box, anaqueles, docks, bay }
    })
  }, [bodegas, tarimas, dockNodes])

  const pathHighlight = useMemo(() => {
    if (!selected) return null

    if (selected.kind === 'bodega') {
      const n = nodes.find((x) => x.bodega.id_bodega === selected.id)
      if (!n) return null
      const streetPaths = n.docks.map((d) =>
        pathDockToStreet({
          x: d.box.x + d.box.w / 2,
          y: d.box.y,
        }),
      )
      return {
        color: n.bodega.color,
        paths: [
          ...n.bay.allDockPaths(),
          ...n.bay.feeders.map(
            (f) =>
              `M ${f.from.x} ${f.from.y} L ${f.to.x} ${f.to.y}`,
          ),
          ...streetPaths,
        ],
      }
    }

    if (selected.kind === 'tarima') {
      const n = nodes.find((x) =>
        x.anaqueles.some((a) => a.tarima.id_tarima === selected.id),
      )
      if (!n) return null
      const p = n.bay.feederPath(selected.id)
      const dock = n.docks[0]
      const streetPath = dock
        ? pathDockToStreet({
            x: dock.box.x + dock.box.w / 2,
            y: dock.box.y,
          })
        : null
      return p
        ? {
            color: n.bodega.color,
            paths: streetPath ? [p, streetPath] : [p],
          }
        : null
    }

    const dock = dockNodes.find((d) => d.muelle.id_muelle === selected.id)
    if (!dock) return null
    const n = nodes.find((x) => x.bodega.id_bodega === dock.muelle.id_bodega)
    if (!n) return null
    const dockPt = {
      x: dock.box.x + dock.box.w / 2,
      y: dock.box.y + dock.box.h,
    }
    return {
      color: n.bodega.color,
      paths: [
        n.bay.mainPath(dockPt),
        pathDockToStreet({
          x: dock.box.x + dock.box.w / 2,
          y: dock.box.y,
        }),
      ],
    }
  }, [selected, nodes, dockNodes])

  const detail = useMemo(() => {
    if (!selected) return null

    if (selected.kind === 'bodega') {
      const b = bodegas.find((x) => x.id_bodega === selected.id)
      if (!b) return null
      const ts = tarimas.filter((t) => t.id_bodega === b.id_bodega)
      const ms = muelles.filter((m) => m.id_bodega === b.id_bodega)
      const ocupados = ts.filter((t) => t.estado === 'ocupada').length
      const trabajos = ms
        .map((m) => {
          const orden = m.id_orden_carga
            ? data.ordenesCarga.find(
                (o) => o.id_orden_carga === m.id_orden_carga,
              )
            : null
          return { muelle: m, orden }
        })
        .filter((x) => x.orden)
      return {
        kind: 'bodega' as const,
        bodega: b,
        tarimas: ts,
        muelles: ms,
        ocupados,
        trabajos,
      }
    }

    if (selected.kind === 'tarima') {
      const t = tarimas.find((x) => x.id_tarima === selected.id)
      if (!t) return null
      const b = bodegas.find((x) => x.id_bodega === t.id_bodega) ?? null
      return {
        kind: 'tarima' as const,
        tarima: t,
        bodega: b,
        contenido: contenidoAnaquel(data, t.id_tarima),
      }
    }

    const m = muelles.find((x) => x.id_muelle === selected.id)
    if (!m) return null
    const b = bodegas.find((x) => x.id_bodega === m.id_bodega) ?? null
    const orden = m.id_orden_carga
      ? data.ordenesCarga.find((o) => o.id_orden_carga === m.id_orden_carga)
      : null
    return { kind: 'muelle' as const, muelle: m, bodega: b, orden }
  }, [selected, bodegas, tarimas, muelles, data])

  const actividad = useMemo(() => buildActividad(data), [data])
  const mapActors = useMemo(
    () => buildMapActors(data, nodes, dockNodes),
    [data, nodes, dockNodes],
  )

  useEffect(() => {
    if (!selected) return
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setSelected(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [selected])

  useEffect(() => {
    if (!selected) return
    function onDoc(e: MouseEvent) {
      if (!layoutRef.current?.contains(e.target as Node)) setSelected(null)
    }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [selected])

  function isSelected(
    kind: NonNullable<Selection>['kind'],
    id: number,
  ) {
    return selected?.kind === kind && selected.id === id
  }

  function accentFor(bodega: Bodega | null | undefined, fallback = '#334155') {
    return bodega?.color ?? fallback
  }

  const { building, wall, yard, street, access, admin } = PLANT

  return (
    <div className="page mapa-page">
      <div className="page-header">
        <div>
          <h1>Mapa en planta</h1>
          <p>
            Bodegas, anaqueles, pasillos y muelles. Selecciona un punto para ver
            detalle.
          </p>
        </div>
        <Link to={linkInicio} className="btn btn-nav">
          {labelInicio}
        </Link>
      </div>

      <div className="mapa-layout" ref={layoutRef}>
        <div className="mapa-stage card">
          <div className="mapa-legend">
            <strong className="mapa-legend-title">Simbología</strong>
            <span>
              <i className="swatch muro" /> Muro
            </span>
            <span>
              <i className="swatch bay" /> Pasillo
            </span>
            <span>
              <i className="swatch rack" /> Anaquel
            </span>
            <span>
              <i className="swatch admin" /> Torre de almacén
            </span>
            <span>
              <i className="swatch muelle free" /> MU · Muelle
            </span>
            <span className="mapa-legend-icon">
              <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden>
                <IconPicker fill="#1976d2" />
              </svg>
              Picker
            </span>
            <span className="mapa-legend-icon">
              <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden>
                <IconMontacargas fill="#7b1fa2" />
              </svg>
              Montacargas (MC)
            </span>
            <span className="mapa-legend-icon">
              <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden>
                <IconCamionCarga fill="#1976d2" />
              </svg>
              Camión
            </span>
            <span>
              <i className="swatch street" /> Calle
            </span>
            <span className="mapa-legend-nomen">
              MU-01 = muelle · MC-01 = montacargas · F-001 / N-004 = anaquel ·
              pasillo = misma clave que anaqueles
            </span>
          </div>

          <svg
            className={`mapa-svg${selected ? ' has-selection' : ''}`}
            viewBox="0 0 1100 900"
            role="img"
            aria-label="Plano de bodegas, muelles y torre de almacén"
          >
            <defs>
              <pattern
                id="plan-grid"
                width="20"
                height="20"
                patternUnits="userSpaceOnUse"
              >
                <path
                  d="M 20 0 L 0 0 0 20"
                  fill="none"
                  stroke="#c5cdd6"
                  strokeWidth="0.6"
                />
              </pattern>
              <pattern
                id="rack-hatch"
                width="6"
                height="6"
                patternUnits="userSpaceOnUse"
                patternTransform="rotate(45)"
              >
                <line
                  x1="0"
                  y1="0"
                  x2="0"
                  y2="6"
                  stroke="#5a6570"
                  strokeWidth="1.2"
                />
              </pattern>
              <pattern
                id="yard-hatch"
                width="12"
                height="12"
                patternUnits="userSpaceOnUse"
              >
                <path
                  d="M0 12 L12 0"
                  stroke="#9aa5b0"
                  strokeWidth="0.7"
                  opacity="0.45"
                />
              </pattern>
              <pattern
                id="bay-fill"
                width="10"
                height="10"
                patternUnits="userSpaceOnUse"
              >
                <rect width="10" height="10" fill="#eef2f6" />
                <path
                  d="M0 10 L10 0"
                  stroke="#cbd5e1"
                  strokeWidth="0.8"
                  opacity="0.7"
                />
              </pattern>
            </defs>

            <rect
              width="1100"
              height="900"
              fill="#f4f6f8"
              className="mapa-backdrop"
              onClick={() => setSelected(null)}
            />
            <rect
              width="1100"
              height="900"
              fill="url(#plan-grid)"
              pointerEvents="none"
            />

            <text x="48" y="28" className="plan-sheet-title">
              PLANTA BAJA — PATIO DE CARGA
            </text>

            <g
              className="plan-north"
              transform="translate(1055, 26)"
              pointerEvents="none"
            >
              <circle
                cx="0"
                cy="0"
                r="12"
                fill="#fff"
                stroke="#334155"
                strokeWidth="1.25"
              />
              <polygon points="0,-9 3.5,2.5 0,0.5 -3.5,2.5" fill="#334155" />
              <text x="0" y="22" textAnchor="middle" className="plan-north-label">
                N
              </text>
            </g>

            <g className="plan-street" pointerEvents="none">
              <rect
                x={street.x}
                y={street.y}
                width={street.w}
                height={street.h}
                fill="#4b5563"
                stroke="#1f2937"
                strokeWidth="1.25"
              />
              <line
                x1={street.x + 16}
                y1={street.y + street.h / 2}
                x2={street.x + street.w - 16}
                y2={street.y + street.h / 2}
                stroke="#fbbf24"
                strokeWidth="2"
                strokeDasharray="14 10"
              />
            </g>

            <g pointerEvents="none">
              <rect
                x={access.x}
                y={access.y}
                width={access.w}
                height={access.h}
                fill="#6b7280"
                stroke="#374151"
                strokeWidth="1"
              />
              <line
                x1={access.x + access.w / 2}
                y1={access.y + 4}
                x2={access.x + access.w / 2}
                y2={access.y + access.h - 4}
                stroke="#fbbf24"
                strokeWidth="1.5"
                strokeDasharray="6 5"
              />
            </g>

            <g pointerEvents="none">
              <rect
                x={yard.x}
                y={yard.y}
                width={yard.w}
                height={yard.h}
                fill="url(#yard-hatch)"
                stroke="#64748b"
                strokeWidth="1.25"
              />
            </g>

            <rect
              x={building.x}
              y={building.y}
              width={building.w}
              height={building.h}
              fill="#ffffff"
              stroke="none"
              onClick={() => setSelected(null)}
            />

            <rect
              x={building.x}
              y={building.y}
              width={building.w}
              height={building.h}
              fill="none"
              stroke="#1e293b"
              strokeWidth={wall}
              pointerEvents="none"
            />
            <rect
              x={building.x + wall / 2 + 3}
              y={building.y + wall / 2 + 3}
              width={building.w - wall - 6}
              height={building.h - wall - 6}
              fill="none"
              stroke="#334155"
              strokeWidth="1.25"
              pointerEvents="none"
            />

            {nodes.length > 1
              ? nodes.slice(0, -1).map((n) => {
                  const px = n.box.x + n.box.w
                  return (
                    <g key={`part-${n.bodega.id_bodega}`} pointerEvents="none">
                      <line
                        x1={px}
                        y1={building.y + wall / 2}
                        x2={px}
                        y2={building.y + building.h - wall / 2}
                        stroke="#1e293b"
                        strokeWidth="6"
                      />
                      <line
                        x1={px}
                        y1={building.y + wall / 2}
                        x2={px}
                        y2={building.y + building.h - wall / 2}
                        stroke="#fff"
                        strokeWidth="1.5"
                      />
                      <rect
                        x={px - 10}
                        y={building.y + building.h / 2 - 28}
                        width={20}
                        height={56}
                        fill="#fff"
                        stroke="#1e293b"
                        strokeWidth="1.5"
                      />
                    </g>
                  )
                })
              : null}

            {/* Pasillos base (caminos) + conexión a todos los muelles */}
            {nodes.map(({ bodega, box, bay, anaqueles }) => (
              <g key={`bay-${bodega.id_bodega}`} pointerEvents="none">
                <rect
                  x={bay.spineX - 14}
                  y={bay.spineTop}
                  width={28}
                  height={bay.spineBot - bay.spineTop}
                  fill="url(#bay-fill)"
                  stroke="#94a3b8"
                  strokeWidth="1"
                  strokeDasharray="5 4"
                  opacity={0.9}
                />
                {/* Riel norte que une andenes de esta bodega con el pasillo */}
                {bay.dockRail ? (
                  <rect
                    x={bay.dockRail.xMin - 6}
                    y={bay.dockRail.y - 6}
                    width={bay.dockRail.xMax - bay.dockRail.xMin + 12}
                    height={12}
                    fill="url(#bay-fill)"
                    stroke="#94a3b8"
                    strokeWidth="1"
                    strokeDasharray="5 4"
                    opacity={0.85}
                  />
                ) : null}
                {bay.dockPts.map((pt, i) => (
                  <path
                    key={`dock-link-${bodega.id_bodega}-${i}`}
                    d={`M ${pt.x} ${pt.y} L ${pt.x} ${bay.spineTop}`}
                    fill="none"
                    stroke="#94a3b8"
                    strokeWidth="10"
                    strokeLinecap="square"
                    opacity="0.28"
                  />
                ))}
                <rect
                  x={box.x + 4}
                  y={box.y + 4}
                  width={box.w - 8}
                  height={box.h - 8}
                  fill={`${bodega.color}0d`}
                  stroke="none"
                />
                {(() => {
                  const label = pasilloLabelForBodega(anaqueles)
                  const approxW = Math.min(box.w - 24, Math.max(72, label.length * 7.2))
                  const lx = bay.spineX - approxW / 2
                  const ly = bay.spineBot + 2
                  return (
                    <g className="plan-bay-label-group" pointerEvents="none">
                      <rect
                        x={lx}
                        y={ly - 11}
                        width={approxW}
                        height={16}
                        rx={3}
                        className="plan-bay-label-bg"
                      />
                      <text
                        x={bay.spineX}
                        y={ly + 1}
                        textAnchor="middle"
                        className="plan-bay-label"
                      >
                        {label}
                      </text>
                    </g>
                  )
                })()}
              </g>
            ))}

            {/* Resalte de camino seleccionado */}
            {pathHighlight
              ? pathHighlight.paths.map((d, i) => (
                  <path
                    key={`hl-${i}`}
                    d={d}
                    className="plan-path-active"
                    fill="none"
                    stroke={pathHighlight.color}
                    strokeWidth="7"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    opacity="0.55"
                    pointerEvents="none"
                  />
                ))
              : null}

            {nodes.map(({ bodega, box, anaqueles }) => {
              const active = isSelected('bodega', bodega.id_bodega)
              const hover = hoverId === `b-${bodega.id_bodega}`
              const accent = bodega.color
              return (
                <g key={bodega.id_bodega}>
                  <g
                    className={`mapa-hit bodega-node ${active ? 'selected' : ''} ${hover ? 'hover' : ''}`}
                    role="button"
                    tabIndex={0}
                    onClick={(e) => {
                      e.stopPropagation()
                      setSelected({ kind: 'bodega', id: bodega.id_bodega })
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        setSelected({ kind: 'bodega', id: bodega.id_bodega })
                      }
                    }}
                    onMouseEnter={() => setHoverId(`b-${bodega.id_bodega}`)}
                    onMouseLeave={() => setHoverId(null)}
                  >
                    <rect
                      x={box.x + 4}
                      y={box.y + 4}
                      width={box.w - 8}
                      height={box.h - 8}
                      fill={active || hover ? `${accent}18` : 'transparent'}
                      stroke={active || hover ? accent : 'transparent'}
                      strokeWidth={active ? 2.75 : hover ? 2 : 0}
                    />
                    <text
                      x={box.x + box.w / 2}
                      y={box.y + 28}
                      textAnchor="middle"
                      className="plan-room-name"
                      fill={accent}
                    >
                      {bodega.nombre.toUpperCase()}
                    </text>
                    <text
                      x={box.x + box.w / 2}
                      y={box.y + 46}
                      textAnchor="middle"
                      className="plan-room-meta"
                    >
                      {bodega.ubicacion} · {bodega.tipo}
                    </text>
                  </g>

                  {anaqueles.map(({ tarima, x, y, w, h }) => {
                    const sel = isSelected('tarima', tarima.id_tarima)
                    const hov = hoverId === `t-${tarima.id_tarima}`
                    const stroke = sel || hov ? accent : '#334155'
                    return (
                      <g
                        key={tarima.id_tarima}
                        className={`mapa-hit anaquel-node ${tarima.estado} ${sel ? 'selected' : ''} ${hov ? 'hover' : ''}`}
                        role="button"
                        tabIndex={0}
                        aria-label={`Anaquel ${tarima.codigo}${tarima.pasillo ? ` · ${tarima.pasillo}` : ''}`}
                        onClick={(e) => {
                          e.stopPropagation()
                          setSelected({
                            kind: 'tarima',
                            id: tarima.id_tarima,
                          })
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault()
                            e.stopPropagation()
                            setSelected({
                              kind: 'tarima',
                              id: tarima.id_tarima,
                            })
                          }
                        }}
                        onMouseEnter={() =>
                          setHoverId(`t-${tarima.id_tarima}`)
                        }
                        onMouseLeave={() => setHoverId(null)}
                      >
                        <rect
                          x={x}
                          y={y}
                          width={w}
                          height={h}
                          fill="url(#rack-hatch)"
                          stroke={stroke}
                          strokeWidth={sel ? 2.75 : hov ? 2.25 : 1.5}
                        />
                        <text
                          x={x + w / 2}
                          y={y + h / 2 - (shortPasillo(tarima.pasillo) ? 2 : 4)}
                          textAnchor="middle"
                          className="plan-rack-code"
                          fill={sel || hov ? accent : '#0f172a'}
                        >
                          {tarima.codigo}
                        </text>
                        {shortPasillo(tarima.pasillo) ? (
                          <text
                            x={x + w / 2}
                            y={y + h / 2 + 11}
                            textAnchor="middle"
                            className="plan-rack-pasillo"
                            fill={sel || hov ? accent : '#334155'}
                          >
                            {shortPasillo(tarima.pasillo)}
                          </text>
                        ) : null}
                      </g>
                    )
                  })}
                </g>
              )
            })}

            {dockNodes.map(({ muelle: m, box }) => {
              const active = isSelected('muelle', m.id_muelle)
              const hover = hoverId === `m-${m.id_muelle}`
              const tone = muelleTone(m.estado)
              const bodega = bodegas.find((b) => b.id_bodega === m.id_bodega)
              const accent = accentFor(bodega)
              return (
                <g
                  key={m.id_muelle}
                  className={`mapa-hit muelle-node ${tone} ${active ? 'selected' : ''} ${hover ? 'hover' : ''}`}
                  role="button"
                  tabIndex={0}
                  onClick={(e) => {
                    e.stopPropagation()
                    setSelected({ kind: 'muelle', id: m.id_muelle })
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      setSelected({ kind: 'muelle', id: m.id_muelle })
                    }
                  }}
                  onMouseEnter={() => setHoverId(`m-${m.id_muelle}`)}
                  onMouseLeave={() => setHoverId(null)}
                >
                  <rect
                    x={box.x - 2}
                    y={building.y - wall / 2 - 1}
                    width={box.w + 4}
                    height={wall + 4}
                    fill="#f4f6f8"
                    stroke="none"
                  />
                  <rect
                    x={box.x}
                    y={box.y}
                    width={box.w}
                    height={box.h}
                    rx="2"
                    stroke={active || hover ? accent : undefined}
                    strokeWidth={active || hover ? 3 : undefined}
                  />
                  <polyline
                    points={`${box.x + 14},${box.y + 11} ${box.x + box.w / 2},${box.y + 5} ${box.x + box.w - 14},${box.y + 11}`}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.25"
                    opacity="0.55"
                    pointerEvents="none"
                  />
                  <text
                    x={box.x + box.w / 2}
                    y={box.y + box.h / 2 + 6}
                    textAnchor="middle"
                    className="plan-dock-code"
                    fill={active || hover ? accent : 'currentColor'}
                  >
                    {formatCodigoMuelle(m.codigo)}
                  </text>
                </g>
              )
            })}

            {/* Torre de almacén / recepción / administración (representativo) */}
            <g className="plan-admin" pointerEvents="none">
              <rect
                x={admin.x}
                y={admin.y}
                width={admin.w}
                height={admin.h}
                fill="#f8fafc"
                stroke="#1e293b"
                strokeWidth={wall}
              />
              <rect
                x={admin.x + wall / 2 + 3}
                y={admin.y + wall / 2 + 3}
                width={admin.w - wall - 6}
                height={admin.h - wall - 6}
                fill="none"
                stroke="#64748b"
                strokeWidth="1.25"
              />
              {/* Tabiques internos */}
              <line
                x1={admin.x + 280}
                y1={admin.y + wall / 2}
                x2={admin.x + 280}
                y2={admin.y + admin.h - wall / 2}
                stroke="#1e293b"
                strokeWidth="5"
              />
              <line
                x1={admin.x + 620}
                y1={admin.y + wall / 2}
                x2={admin.x + 620}
                y2={admin.y + admin.h - wall / 2}
                stroke="#1e293b"
                strokeWidth="5"
              />
              {/* Pasillo desde bodegas */}
              <rect
                x={admin.x + admin.w / 2 - 22}
                y={building.y + building.h - wall / 2 - 2}
                width={44}
                height={wall + 8}
                fill="#f8fafc"
                stroke="#1e293b"
                strokeWidth="1.5"
              />
              <text
                x={admin.x + 140}
                y={admin.y + 36}
                textAnchor="middle"
                className="plan-room-name"
                fill="#475569"
              >
                RECEPCIÓN
              </text>
              <text
                x={admin.x + 140}
                y={admin.y + 54}
                textAnchor="middle"
                className="plan-room-meta"
              >
                Acceso personal
              </text>
              <text
                x={admin.x + 450}
                y={admin.y + 36}
                textAnchor="middle"
                className="plan-room-name"
                fill="#475569"
              >
                ADMINISTRACIÓN
              </text>
              <text
                x={admin.x + 450}
                y={admin.y + 54}
                textAnchor="middle"
                className="plan-room-meta"
              >
                Oficinas · RR.HH. · Compras
              </text>
              <text
                x={admin.x + 812}
                y={admin.y + 36}
                textAnchor="middle"
                className="plan-room-name"
                fill="#475569"
              >
                TORRE DE ALMACÉN
              </text>
              <text
                x={admin.x + 812}
                y={admin.y + 54}
                textAnchor="middle"
                className="plan-room-meta"
              >
                Monitoreo · despacho
              </text>
              {/* Mesas / monitores simbólicos en ops */}
              <rect
                x={admin.x + 700}
                y={admin.y + 68}
                width={48}
                height={22}
                rx="2"
                fill="#e2e8f0"
                stroke="#64748b"
                strokeWidth="1"
              />
              <rect
                x={admin.x + 770}
                y={admin.y + 68}
                width={48}
                height={22}
                rx="2"
                fill="#e2e8f0"
                stroke="#64748b"
                strokeWidth="1"
              />
              <rect
                x={admin.x + 840}
                y={admin.y + 68}
                width={48}
                height={22}
                rx="2"
                fill="#e2e8f0"
                stroke="#64748b"
                strokeWidth="1"
              />
              <rect
                x={admin.x + 910}
                y={admin.y + 68}
                width={48}
                height={22}
                rx="2"
                fill="#e2e8f0"
                stroke="#64748b"
                strokeWidth="1"
              />
            </g>

            {/* Actividad en planta: picker / montacargas / camiones */}
            {mapActors.map((actor) => (
              <PlanActorGlyph
                key={actor.key}
                actor={actor}
                onSelect={setSelected}
              />
            ))}

            <g
              className="plan-scale"
              transform="translate(48, 820)"
              pointerEvents="none"
            >
              <line
                x1="0"
                y1="0"
                x2="160"
                y2="0"
                stroke="#1e293b"
                strokeWidth="1.5"
              />
              <line
                x1="0"
                y1="-6"
                x2="0"
                y2="6"
                stroke="#1e293b"
                strokeWidth="1.5"
              />
              <line
                x1="80"
                y1="-4"
                x2="80"
                y2="4"
                stroke="#1e293b"
                strokeWidth="1.25"
              />
              <line
                x1="160"
                y1="-6"
                x2="160"
                y2="6"
                stroke="#1e293b"
                strokeWidth="1.5"
              />
              <text x="0" y="18" className="plan-scale-label">
                0
              </text>
              <text
                x="80"
                y="18"
                textAnchor="middle"
                className="plan-scale-label"
              >
                10 m
              </text>
              <text x="160" y="18" textAnchor="end" className="plan-scale-label">
                20 m
              </text>
            </g>

            <text x="240" y="838" className="plan-footnote">
              Selecciona bodega, anaquel o muelle · Escape para limpiar
            </text>
          </svg>
        </div>

        <aside className="mapa-side">
          <div className="mapa-panel card">
            <div className="mapa-panel-body">
            {!detail ? (
              <div className="mapa-empty">
                <strong>Sin selección</strong>
                <p>
                  Elige una bodega, anaquel o muelle para ver contenido y trabajo
                  en curso.
                </p>
              </div>
            ) : null}

            {detail?.kind === 'bodega' ? (
              <div className="mapa-detail stack">
                <header>
                  <span
                    className="mapa-chip"
                    style={{ background: detail.bodega.color }}
                  />
                  <div>
                    <h2>{detail.bodega.nombre}</h2>
                    <p>
                      {detail.bodega.ubicacion} · tipo {detail.bodega.tipo}
                    </p>
                  </div>
                </header>

                <div className="mapa-stats">
                  <div>
                    <span>Anaqueles</span>
                    <strong>{detail.tarimas.length}</strong>
                  </div>
                  <div>
                    <span>Ocupados</span>
                    <strong>{detail.ocupados}</strong>
                  </div>
                  <div>
                    <span>Cupo</span>
                    <strong>{detail.bodega.capacidad_tarimas}</strong>
                  </div>
                </div>

                <h3>En trabajo</h3>
                {detail.trabajos.length === 0 ? (
                  <p className="muted">
                    Sin OV activa en muelles de esta bodega.
                  </p>
                ) : (
                  <ul className="mapa-list">
                    {detail.trabajos.map(({ muelle, orden }) => (
                      <li key={muelle.id_muelle}>
                        <div>
                          <strong>
                            {formatCodigoMuelle(muelle.codigo)} · OV-
                            {orden!.id_orden_carga}
                          </strong>
                          <span className="muted">{orden!.estado}</span>
                        </div>
                        <Link
                          className="linkish"
                          to={`/almacen/ordenes/${orden!.id_orden_carga}`}
                        >
                          Ver
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}

                <h3>Anaqueles</h3>
                <ul className="mapa-list">
                  {detail.tarimas.map((t) => (
                    <li key={t.id_tarima}>
                      <button
                        type="button"
                        className="linkish"
                        onClick={() =>
                          setSelected({ kind: 'tarima', id: t.id_tarima })
                        }
                      >
                        {labelTarima(t, detail.bodega)}
                      </button>
                      <TarimaBadge estado={t.estado} />
                    </li>
                  ))}
                </ul>

                <h3>Muelles</h3>
                <ul className="mapa-list">
                  {detail.muelles.length === 0 ? (
                    <li className="muted">Sin muelles ligados</li>
                  ) : (
                    detail.muelles.map((m) => (
                      <li key={m.id_muelle}>
                        <button
                          type="button"
                          className="linkish"
                          onClick={() =>
                            setSelected({ kind: 'muelle', id: m.id_muelle })
                          }
                        >
                          {formatCodigoMuelle(m.codigo)} · {m.nombre}
                        </button>
                        <span className={`pill ${m.estado}`}>{m.estado}</span>
                      </li>
                    ))
                  )}
                </ul>
              </div>
            ) : null}

            {detail?.kind === 'tarima' ? (
              <div className="mapa-detail stack">
                <header>
                  <div>
                    <p className="mapa-kind-label">Anaquel</p>
                    <h2>{detail.tarima.codigo}</h2>
                    <p>
                      {detail.tarima.nombre}
                      {detail.bodega ? ` · ${detail.bodega.nombre}` : ''}
                      {detail.tarima.pasillo
                        ? ` · ${detail.tarima.pasillo}`
                        : ''}
                    </p>
                  </div>
                  <TarimaBadge estado={detail.tarima.estado} />
                </header>

                <h3>Qué hay dentro</h3>
                {detail.contenido.length === 0 ? (
                  <p className="muted">Anaquel vacío en sistema.</p>
                ) : (
                  <ul className="mapa-list content">
                    {detail.contenido.map((row) => (
                      <li key={row.key}>
                        <div>
                          <strong>{row.nombre}</strong>
                          <span className="muted">
                            {row.tipo}
                            {row.caducado ? ' · caducado' : ''}
                          </span>
                        </div>
                        <span>
                          {row.cantidad} {row.unidad}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}

                {detail.bodega ? (
                  <div className="mapa-actions">
                    <button
                      type="button"
                      className="btn btn-ghost"
                      onClick={() =>
                        setSelected({
                          kind: 'bodega',
                          id: detail.bodega!.id_bodega,
                        })
                      }
                    >
                      Ver bodega
                    </button>
                  </div>
                ) : null}
              </div>
            ) : null}

            {detail?.kind === 'muelle' ? (
              <div className="mapa-detail stack">
                <header>
                  <div>
                    <h2>
                      {formatCodigoMuelle(detail.muelle.codigo)} ·{' '}
                      {detail.muelle.nombre}
                    </h2>
                    <p>
                      {detail.bodega
                        ? `Ligado a ${detail.bodega.nombre}`
                        : 'Sin bodega'}
                    </p>
                  </div>
                  <span className={`pill ${detail.muelle.estado}`}>
                    {detail.muelle.estado}
                  </span>
                </header>

                <h3>Qué se está trabajando</h3>
                <div className="mapa-stats mapa-stats-2">
                  <div>
                    <span>OV en muelle</span>
                    <strong>
                      {detail.orden
                        ? `OV-${detail.orden.id_orden_carga}`
                        : '—'}
                    </strong>
                  </div>
                  <div>
                    <span>Estado OV</span>
                    <strong>{detail.orden?.estado ?? 'Libre'}</strong>
                  </div>
                </div>

                {detail.orden ? (
                  <Link
                    className="btn btn-nav"
                    to={`/almacen/ordenes/${detail.orden.id_orden_carga}`}
                  >
                    Ver orden
                  </Link>
                ) : (
                  <p className="muted">Ninguna orden ocupando este muelle.</p>
                )}

                {detail.bodega ? (
                  <div className="mapa-actions">
                    <button
                      type="button"
                      className="btn btn-ghost"
                      onClick={() =>
                        setSelected({
                          kind: 'bodega',
                          id: detail.bodega!.id_bodega,
                        })
                      }
                    >
                      Ver bodega
                    </button>
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>

        <div className="mapa-actividad card">
          <h2>Actividad en planta</h2>
          <p className="mapa-actividad-hint">
            Misma actividad que en el plano.
          </p>
          {actividad.length === 0 ? (
            <p className="mapa-actividad-empty">Sin movimiento ahora</p>
          ) : (
            <ul>
              {actividad.map((item) => (
                <li key={item.key}>
                  <ActivityIcon kind={item.kind} />
                  <div className="mapa-actividad-text">
                    <strong>{item.title}</strong>
                    <span>{item.sub}</span>
                  </div>
                  {item.href ? (
                    <Link className="linkish" to={item.href}>
                      →
                    </Link>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </div>
        </aside>
      </div>
    </div>
  )
}
