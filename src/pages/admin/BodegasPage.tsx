import { useCallback, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ListFilter } from '../../components/ListFilter'
import { Modal } from '../../components/Modal'
import { TarimaBadge } from '../../components/StatusBadge'
import { useDataStore } from '../../data/DataStore'
import {
  esAccesorio,
  loteNoCaducado,
  loteProductoEnPiso,
} from '../../data/reposicion'
import { labelTarima } from '../../data/tarimas'
import type { AppData, Bodega, EstadoTarima, Tarima } from '../../data/types'
import { matchesSearch } from '../../utils/search'
import './BodegasPage.css'

const ROL_ALMACEN = 'Encargado de Almacén' as const

function markerCaducadoAnaquel(id_tarima: number) {
  return `[anaquel:${id_tarima}]`
}

function avisoCaducadoPendiente(
  data: AppData,
  id_tarima: number,
): boolean {
  const marker = markerCaducadoAnaquel(id_tarima)
  return data.notificaciones.some(
    (n) =>
      n.rol_destino === ROL_ALMACEN &&
      !n.leida &&
      n.mensaje.includes(marker),
  )
}

type LineaContenido = {
  key: string
  tipo: 'Producto' | 'Accesorio' | 'Insumo'
  nombre: string
  cantidad: number
  unidad: string
  caducidad: string
  caducado: boolean
}

function tempLabel(b: Bodega) {
  if (b.temp_min == null && b.temp_max == null) return 'Sin rango'
  if (b.temp_min != null && b.temp_max != null) {
    return `${b.temp_min}–${b.temp_max} °C`
  }
  if (b.temp_min != null) return `≥ ${b.temp_min} °C`
  return `≤ ${b.temp_max} °C`
}

function ocupacionTone(pct: number): 'ok' | 'warn' | 'critical' {
  if (pct >= 90) return 'critical'
  if (pct >= 70) return 'warn'
  return 'ok'
}

function estaCaducado(fecha: string | null | undefined) {
  return Boolean(fecha) && !loteNoCaducado(fecha)
}

/** Contenido físico en anaquel (incluye caducados; no solo stock vendible). */
function contenidoAnaquel(data: AppData, id_tarima: number): LineaContenido[] {
  const rows: LineaContenido[] = []

  for (const lote of data.lotesProducto.filter(
    (l) => l.id_tarima === id_tarima && loteProductoEnPiso(l),
  )) {
    const prod = data.productos.find((p) => p.id_producto === lote.id_producto)
    const caducado = estaCaducado(lote.fecha_caducidad)
    rows.push({
      key: `lp-${lote.id_lote_producto}`,
      tipo: esAccesorio(prod) ? 'Accesorio' : 'Producto',
      nombre: prod?.nombre ?? `Producto ${lote.id_producto}`,
      cantidad: lote.cantidad_disponible,
      unidad: 'u.',
      caducidad: lote.fecha_caducidad
        ? caducado
          ? `${lote.fecha_caducidad} (caducado)`
          : lote.fecha_caducidad
        : '—',
      caducado,
    })
  }

  for (const lote of data.lotesInsumo.filter(
    (l) => l.id_tarima === id_tarima && l.cantidad_disponible > 0,
  )) {
    const ing = data.ingredientes.find(
      (i) => i.id_ingrediente === lote.id_ingrediente,
    )
    const prodAcc = data.productos.find(
      (p) =>
        esAccesorio(p) && p.id_ingrediente_origen === lote.id_ingrediente,
    )
    const caducado = estaCaducado(lote.fecha_caducidad)
    rows.push({
      key: `li-${lote.id_lote_insumo}`,
      tipo: prodAcc ? 'Accesorio' : 'Insumo',
      nombre: prodAcc
        ? prodAcc.nombre
        : (ing?.nombre ?? `Insumo ${lote.id_ingrediente}`),
      cantidad: lote.cantidad_disponible,
      unidad: ing?.unidad_medida ?? 'u.',
      caducidad: caducado
        ? `${lote.fecha_caducidad} (caducado)`
        : lote.fecha_caducidad,
      caducado,
    })
  }

  return rows.sort(
    (a, b) =>
      a.tipo.localeCompare(b.tipo) || a.nombre.localeCompare(b.nombre),
  )
}

function agruparContenido(lineas: LineaContenido[]) {
  const byName = new Map<
    string,
    { cant: number; unidad: string; caducado: boolean }
  >()
  for (const l of lineas) {
    const prev = byName.get(l.nombre)
    if (prev) {
      prev.cant += l.cantidad
      prev.caducado = prev.caducado || l.caducado
    } else {
      byName.set(l.nombre, {
        cant: l.cantidad,
        unidad: l.unidad,
        caducado: l.caducado,
      })
    }
  }
  return byName
}

/** Resumen corto en tabla; el detalle completo va en el modal. */
function resumenContenido(lineas: LineaContenido[]): string {
  if (lineas.length === 0) return 'Vacío'
  const grupos = agruparContenido(lineas)
  const entries = [...grupos.entries()]
  if (entries.length === 1) {
    const [nombre, { cant, unidad, caducado }] = entries[0]
    const u = unidad === 'u.' ? '' : ` ${unidad}`
    return `${nombre} (${Math.round(cant)}${u}${caducado ? ' · caducado' : ''})`
  }
  return `${entries.length} productos / insumos`
}

/** Estado mostrado = hay mercancía en piso, no solo el flag del seed. */
function estadoEfectivo(
  _tarima: Tarima,
  lineas: LineaContenido[],
): EstadoTarima {
  return lineas.length > 0 ? 'ocupada' : 'disponible'
}

export function BodegasPage() {
  const { data, enviarNotificacion } = useDataStore()
  const [q, setQ] = useState('')
  const [chip, setChip] = useState('all')
  const [detalleId, setDetalleId] = useState<number | null>(null)
  const [avisoMsg, setAvisoMsg] = useState('')

  const filas = useMemo(() => {
    return data.tarimas.map((t) => {
      const b = data.bodegas.find((x) => x.id_bodega === t.id_bodega)
      const lineas = contenidoAnaquel(data, t.id_tarima)
      const estado = estadoEfectivo(t, lineas)
      return {
        tarima: t,
        bodega: b,
        lineas,
        resumen: resumenContenido(lineas),
        estado,
      }
    })
  }, [data])

  const resumen = useMemo(() => {
    return data.bodegas.map((b) => {
      const tarimas = data.tarimas.filter((t) => t.id_bodega === b.id_bodega)
      const ids = new Set(tarimas.map((t) => t.id_tarima))
      const ocupadas = filas.filter(
        (f) => f.tarima.id_bodega === b.id_bodega && f.estado === 'ocupada',
      ).length
      const stockProducto = data.lotesProducto
        .filter(
          (l) =>
            l.id_tarima != null &&
            ids.has(l.id_tarima) &&
            loteProductoEnPiso(l),
        )
        .reduce((s, l) => s + l.cantidad_disponible, 0)
      const stockInsumo = data.lotesInsumo
        .filter((l) => ids.has(l.id_tarima) && l.cantidad_disponible > 0)
        .reduce((s, l) => s + l.cantidad_disponible, 0)
      const capacidad = Math.max(b.capacidad_tarimas, tarimas.length, 1)
      const pctTarimas = Math.round((ocupadas / capacidad) * 100)
      return {
        bodega: b,
        tarimas: tarimas.length,
        ocupadas,
        disponibles: tarimas.length - ocupadas,
        capacidad,
        pctTarimas,
        stockProducto,
        stockInsumo,
      }
    })
  }, [data, filas])

  const filterChips = useMemo(
    () => [
      { id: 'all', label: 'Todos' },
      { id: 'con_stock', label: 'Con stock' },
      { id: 'vacio', label: 'Vacíos' },
      { id: 'ocupada', label: 'Ocupados' },
      { id: 'disponible', label: 'Libres' },
      ...data.bodegas.map((b) => ({
        id: `bodega-${b.id_bodega}`,
        label: b.nombre,
      })),
    ],
    [data.bodegas],
  )

  const filtrados = useMemo(() => {
    return filas.filter(({ tarima, bodega, lineas, resumen, estado }) => {
      if (chip === 'ocupada' && estado !== 'ocupada') return false
      if (chip === 'disponible' && estado !== 'disponible') return false
      if (chip === 'con_stock' && lineas.length === 0) return false
      if (chip === 'vacio' && lineas.length > 0) return false
      if (chip.startsWith('bodega-')) {
        const id = Number(chip.replace('bodega-', ''))
        if (tarima.id_bodega !== id) return false
      }
      return matchesSearch(
        q,
        tarima.codigo,
        tarima.nombre,
        tarima.pasillo,
        bodega?.nombre,
        estado,
        resumen,
        ...lineas.map((l) => l.nombre),
      )
    })
  }, [filas, q, chip])

  const fefoLotes = useMemo(() => {
    const hoy = new Date().toISOString().slice(0, 10)
    return [...data.lotesProducto]
      .filter(
        (l): l is typeof l & { fecha_caducidad: string; id_tarima: number } =>
          loteProductoEnPiso(l) &&
          l.id_tarima != null &&
          l.fecha_caducidad != null,
      )
      .sort((a, b) => a.fecha_caducidad.localeCompare(b.fecha_caducidad))
      .map((l) => {
        const prod = data.productos.find((p) => p.id_producto === l.id_producto)
        const tarima = data.tarimas.find((t) => t.id_tarima === l.id_tarima)
        const bodega = tarima
          ? data.bodegas.find((b) => b.id_bodega === tarima.id_bodega)
          : undefined
        const caducado = !loteNoCaducado(l.fecha_caducidad, hoy)
        return {
          lote: l,
          producto: prod?.nombre ?? `Producto ${l.id_producto}`,
          tarima,
          bodega,
          ubicacion: tarima
            ? [
                bodega?.nombre,
                labelTarima(tarima, null, { short: true }),
                tarima.pasillo || null,
              ]
                .filter(Boolean)
                .join(' · ')
            : 'Sin ubicación',
          caducado,
        }
      })
  }, [data])

  const detalle = filas.find((f) => f.tarima.id_tarima === detalleId)

  const closeDetalle = useCallback(() => {
    setDetalleId(null)
    setAvisoMsg('')
  }, [])

  const caducadosDetalle = detalle?.lineas.filter((l) => l.caducado) ?? []
  const vendiblesDetalle = detalle?.lineas.filter((l) => !l.caducado) ?? []
  const yaAvisadoCaducado =
    detalle != null && avisoCaducadoPendiente(data, detalle.tarima.id_tarima)

  function avisarAlmacenCaducados() {
    if (!detalle || caducadosDetalle.length === 0) return
    if (avisoCaducadoPendiente(data, detalle.tarima.id_tarima)) {
      setAvisoMsg('Ya hay un aviso pendiente para Almacén sobre esta ubicación.')
      return
    }
    const anaquel = labelTarima(detalle.tarima, detalle.bodega, { short: true })
    const nombres = [...agruparContenido(caducadosDetalle).keys()].join(', ')
    const marker = markerCaducadoAnaquel(detalle.tarima.id_tarima)
    void enviarNotificacion({
      rol_destino: ROL_ALMACEN,
      mensaje: `${marker} Caducados en ${anaquel} (${detalle.bodega?.nombre ?? 'bodega'}): ${nombres}. No son vendibles; retirar en Retiros / caducidad.`,
      href: '/almacen/retiros',
    })
    setAvisoMsg('Aviso enviado a Encargado de Almacén (una sola vez mientras esté pendiente).')
  }

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1>Bodegas</h1>
          <p>Ocupación por bodega y contenido por ubicación (anaquel / pasillo).</p>
        </div>
        <Link to="/admin/mapa" className="btn btn-nav">
          Mapa en planta
        </Link>
      </div>

      <div className="bodega-grid">
        {resumen.map((r) => {
          const tone = ocupacionTone(r.pctTarimas)
          return (
            <article
              key={r.bodega.id_bodega}
              className="bodega-card"
              style={{ borderTopColor: r.bodega.color }}
            >
              <header className="bodega-card-head">
                <span
                  className="bodega-swatch"
                  style={{ background: r.bodega.color }}
                  aria-hidden
                />
                <div>
                  <strong>{r.bodega.nombre}</strong>
                  <span className="bodega-meta">
                    {r.bodega.ubicacion} · {r.bodega.tipo}
                  </span>
                </div>
              </header>

              <div className="bodega-temp">
                <span className="bodega-label">Temperatura</span>
                <strong>{tempLabel(r.bodega)}</strong>
              </div>

              <div className="bodega-ocupacion">
                <div className="bodega-ocupacion-meta">
                  <span className="bodega-label">Ocupación</span>
                  <strong className={`tone-${tone}`}>{r.pctTarimas}%</strong>
                </div>
                <div className="bodega-bar" aria-hidden>
                  <div
                    className={`bodega-bar-fill tone-${tone}`}
                    style={{ width: `${Math.min(100, r.pctTarimas)}%` }}
                  />
                </div>
                <p className="bodega-hint">
                  {r.ocupadas}/{r.capacidad} con stock · {r.disponibles} libres ·{' '}
                  {r.tarimas} ubicaciones
                </p>
              </div>

              <div className="bodega-stock">
                <Link className="bodega-stock-link" to="/admin/productos">
                  <span className="bodega-label">Producto</span>
                  <strong>{Math.round(r.stockProducto)} u.</strong>
                  <span className="bodega-go">Ver productos →</span>
                </Link>
                <Link className="bodega-stock-link" to="/admin/ingredientes">
                  <span className="bodega-label">Insumos</span>
                  <strong>{Math.round(r.stockInsumo)}</strong>
                  <span className="bodega-go">Ver insumos →</span>
                </Link>
              </div>
            </article>
          )
        })}
      </div>

      <div className="bodega-section-head">
        <h2 className="bodega-section-title">Ubicaciones</h2>
        <p className="bodega-section-sub">
          Consulta por anaquel, pasillo o bodega y abre el detalle de lo que hay en
          cada espacio.
        </p>
      </div>

      <ListFilter
        value={q}
        onChange={setQ}
        placeholder="Buscar anaquel, pasillo, bodega o producto…"
        chips={filterChips}
        chip={chip}
        onChipChange={setChip}
        resultCount={filtrados.length}
        totalCount={filas.length}
      />

      <div className="table-wrap">
        <table className="data">
          <thead>
            <tr>
              <th>Anaquel</th>
              <th>Pasillo</th>
              <th>Bodega</th>
              <th>Estado</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {filtrados.length === 0 ? (
              <tr>
                <td colSpan={5} className="muted">
                  Sin resultados.
                </td>
              </tr>
            ) : (
              filtrados.map(({ tarima: t, bodega: b, lineas, estado }) => (
                <tr key={t.id_tarima}>
                  <td className="mono">
                    {labelTarima(t, null, { short: true })}
                  </td>
                  <td>{t.pasillo || '—'}</td>
                  <td>
                    <span className="bodega-row">
                      <span
                        className="bodega-dot"
                        style={{ background: b?.color ?? '#999' }}
                        aria-hidden
                      />
                      {b?.nombre}
                    </span>
                  </td>
                  <td>
                    <TarimaBadge estado={estado} />
                  </td>
                  <td className="col-actions">
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => setDetalleId(t.id_tarima)}
                    >
                      Detalles
                      {lineas.length > 0
                        ? ` (${agruparContenido(lineas).size})`
                        : ''}
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="bodega-section-head">
        <h2 className="bodega-section-title">Próximos a caducar (FEFO)</h2>
        <p className="bodega-section-sub">
          Prioriza qué sacar primero: lotes con caducidad más cercana, con su
          bodega, anaquel y pasillo.
        </p>
      </div>

      <section className="card stack bodega-fefo">
        {fefoLotes.length === 0 ? (
          <p className="muted" style={{ margin: 0 }}>
            No hay lotes ubicados con fecha de caducidad.
          </p>
        ) : (
          <div className="table-wrap" style={{ boxShadow: 'none' }}>
            <table className="data">
              <thead>
                <tr>
                  <th>Lote</th>
                  <th>Producto</th>
                  <th>Caducidad</th>
                  <th>Disponible</th>
                </tr>
              </thead>
              <tbody>
                {fefoLotes.map(
                  ({ lote: l, producto, ubicacion, caducado }) => (
                    <tr
                      key={l.id_lote_producto}
                      className={caducado ? 'bodega-row-caducado' : undefined}
                    >
                      <td className="mono">LP-{l.id_lote_producto}</td>
                      <td>
                        <strong>{producto}</strong>
                        <div className="bodega-fefo-ubicacion muted">
                          {ubicacion}
                        </div>
                        {caducado ? (
                          <span className="badge danger">Caducado</span>
                        ) : null}
                      </td>
                      <td>{l.fecha_caducidad}</td>
                      <td className="mono">{l.cantidad_disponible} u.</td>
                    </tr>
                  ),
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <Modal
        open={detalle != null}
        title={
          detalle
            ? labelTarima(detalle.tarima, detalle.bodega, { short: true })
            : 'Anaquel'
        }
        subtitle={
          detalle
            ? `${detalle.bodega?.nombre ?? '—'} · ${detalle.tarima.pasillo || 'Sin pasillo'} · ${detalle.estado === 'ocupada' ? 'Ocupado' : 'Libre'}`
            : undefined
        }
        onClose={closeDetalle}
      >
        {detalle ? (
          detalle.lineas.length === 0 ? (
            <p className="muted" style={{ margin: 0 }}>
              Esta ubicación no tiene producto ni insumos.
            </p>
          ) : (
            <div className="stack bodega-modal-body">
              <p className="bodega-modal-resumen muted">
                Vendible: <strong>{vendiblesDetalle.length}</strong>
                {' · '}
                Caducado (no vendible):{' '}
                <strong>{caducadosDetalle.length}</strong>
                . Solo el stock en buen estado cuenta para venta / surtido.
              </p>

              {caducadosDetalle.length > 0 ? (
                <div className="alert warning bodega-caducado-aviso">
                  <p>
                    Hay mercancía caducada en esta ubicación. No es vendible: hay
                    que retirarla para no saturar el piso ni mezclarla con stock
                    bueno.
                  </p>
                  <div className="bodega-caducado-actions">
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      disabled={yaAvisadoCaducado}
                      onClick={avisarAlmacenCaducados}
                    >
                      {yaAvisadoCaducado
                        ? 'Aviso ya enviado'
                        : 'Avisar a Almacén'}
                    </button>
                    <Link
                      to="/almacen/retiros"
                      className="btn btn-nav btn-sm"
                      onClick={closeDetalle}
                    >
                      Ir a retiros
                    </Link>
                  </div>
                  {avisoMsg ? (
                    <p className="bodega-aviso-msg">{avisoMsg}</p>
                  ) : yaAvisadoCaducado ? (
                    <p className="bodega-aviso-msg">
                      Ya existe un aviso pendiente para Encargado de Almacén.
                    </p>
                  ) : null}
                </div>
              ) : (
                <div className="alert success">
                  Todo el contenido de esta ubicación está vigente y es vendible.
                </div>
              )}

              <div className="table-wrap" style={{ boxShadow: 'none' }}>
                <table className="data">
                  <thead>
                    <tr>
                      <th>Tipo</th>
                      <th>Nombre</th>
                      <th>Cantidad</th>
                      <th>Caducidad</th>
                      <th>Vendible</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detalle.lineas.map((l) => (
                      <tr
                        key={l.key}
                        className={l.caducado ? 'bodega-row-caducado' : undefined}
                      >
                        <td>
                          <span
                            className={`badge ${
                              l.tipo === 'Producto'
                                ? 'success'
                                : l.tipo === 'Accesorio'
                                  ? 'neutral'
                                  : 'warning'
                            }`}
                          >
                            {l.tipo}
                          </span>
                        </td>
                        <td>
                          {l.nombre}
                          {l.caducado ? (
                            <>
                              {' '}
                              <span className="badge danger">Caducado</span>
                            </>
                          ) : null}
                        </td>
                        <td className="mono">
                          {l.cantidad} {l.unidad}
                        </td>
                        <td>{l.caducidad}</td>
                        <td>
                          {l.caducado ? (
                            <span className="badge danger">No</span>
                          ) : (
                            <span className="badge success">Sí</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )
        ) : null}
      </Modal>
    </div>
  )
}
