import { useEffect, useMemo, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { ListFilter } from '../../components/ListFilter'
import { Modal } from '../../components/Modal'
import { OrdenDetalleBody } from '../../components/OrdenDetalleBody'
import { OrdenBadge } from '../../components/StatusBadge'
import { useDataStore } from '../../data/DataStore'
import { formatDuracion } from '../../data/alerts'
import { resumenPedidoOrden } from '../../data/facturas'
import { loteProductoEnStock } from '../../data/reposicion'
import type { EstadoFactura, EstadoOrdenCarga } from '../../data/types'
import { matchesSearch } from '../../utils/search'
import './AdminDashboard.css'

/** Menor = más urgente para el admin */
const ORDEN_IMPORTANCIA: Record<EstadoOrdenCarga, number> = {
  'Pendiente de surtido': 0,
  'En surtido': 1,
  'En traslado': 2,
  Cargada: 3,
  'En ruta': 4,
  Borrador: 5,
  Cerrada: 6,
  Conciliada: 7,
}

type DotTone = 'ok' | 'warn' | 'critical'

function toneForStock(value: number, low: number, critical: number): DotTone {
  if (value <= critical) return 'critical'
  if (value <= low) return 'warn'
  return 'ok'
}

function money(n: number) {
  return `$${Math.round(n).toLocaleString('es-MX')}`
}

function AdminKpi({
  label,
  value,
  hint,
  tone,
  to,
}: {
  label: string
  value: string | number
  hint: string
  tone: DotTone
  /** Destino al hacer clic (ruta o ancla del dashboard) */
  to: string
}) {
  return (
    <Link to={to} className="kpi-admin kpi-admin-link">
      <span className={`kpi-dot ${tone}`} aria-hidden />
      <div className="label">{label}</div>
      <div className="value">{value}</div>
      <div className="hint">{hint}</div>
      <span className="kpi-admin-go">Ver →</span>
    </Link>
  )
}

const FACTURA_LABEL: Record<EstadoFactura, string> = {
  pendiente: 'Pendiente',
  registrada: 'Registrada',
  pagada: 'Pagada',
}

function formatNow(d: Date) {
  return d.toLocaleTimeString('es-MX', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })
}

export function AdminDashboard() {
  const { data, actualizarFactura } = useDataStore()
  const location = useLocation()
  const [openDist, setOpenDist] = useState<number | null>(null)
  const [now, setNow] = useState(() => new Date())
  const [cargasQ, setCargasQ] = useState('')
  const [cargasChip, setCargasChip] = useState('all')
  const [detalleOrdenId, setDetalleOrdenId] = useState<number | null>(null)

  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 1000)
    return () => window.clearInterval(t)
  }, [])

  useEffect(() => {
    if (!location.hash) return
    const id = location.hash.slice(1)
    const el = document.getElementById(id)
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }, [location.hash, location.pathname])

  const kpis = useMemo(() => {
    const stockProducto = data.lotesProducto
      .filter(loteProductoEnStock)
      .reduce((s, l) => s + l.cantidad_disponible, 0)
    const stockInsumo = data.lotesInsumo.reduce(
      (s, l) => s + l.cantidad_disponible,
      0,
    )
    const mermas = data.mermas.reduce((s, m) => s + m.cantidad, 0)
    const ordenesActivas = data.ordenesCarga.filter((o) =>
      [
        'Borrador',
        'Pendiente de surtido',
        'En surtido',
        'En traslado',
        'Cargada',
        'En ruta',
      ].includes(o.estado),
    ).length
    const pendientesSurtir = data.ordenesCarga.filter(
      (o) => o.estado === 'Pendiente de surtido',
    ).length
    const costoCompras = data.detallesCompra.reduce(
      (s, d) => s + d.cantidad * d.costo_unitario,
      0,
    )
    const ingresosEstimados = data.detallesCarga.reduce((s, d) => {
      let prod =
        d.id_lote_producto != null
          ? data.productos.find((p) => {
              const lote = data.lotesProducto.find(
                (l) => l.id_lote_producto === d.id_lote_producto,
              )
              return p.id_producto === lote?.id_producto
            })
          : undefined
      if (!prod && d.id_lote_insumo != null) {
        const lote = data.lotesInsumo.find(
          (l) => l.id_lote_insumo === d.id_lote_insumo,
        )
        prod = data.productos.find(
          (p) =>
            p.tipo_producto === 'accesorio' &&
            p.id_ingrediente_origen === lote?.id_ingrediente,
        )
      }
      return s + d.cantidad * (prod?.precio_menudeo ?? 0)
    }, 0)
    const margen = ingresosEstimados - costoCompras * 0.15
    const porCobrar = data.facturas
      .filter((f) => f.estado !== 'pagada')
      .reduce((s, f) => s + f.total_importe, 0)
    const comprasPorPagar = data.compras.filter(
      (c) => c.estado_pago === 'por_pagar',
    )
    const montoPorPagar = comprasPorPagar.reduce((s, c) => {
      return (
        s +
        data.detallesCompra
          .filter((d) => d.id_compra === c.id_compra)
          .reduce((ss, d) => ss + d.cantidad * d.costo_unitario, 0)
      )
    }, 0)
    const ventasPorCobrar = data.ordenesCarga.filter(
      (o) => o.estado_pago === 'por_pagar' && o.estado === 'Borrador',
    )
    const montoVentasPorCobrar = ventasPorCobrar.reduce((s, o) => {
      return (
        s +
        data.solicitudesCarga
          .filter((sol) => sol.id_orden_carga === o.id_orden_carga)
          .reduce((ss, sol) => {
            const prod = data.productos.find(
              (p) => p.id_producto === sol.id_producto,
            )
            return ss + sol.cantidad * (prod?.precio_menudeo ?? 0)
          }, 0)
      )
    }, 0)

    return {
      stockProducto,
      stockInsumo,
      mermas,
      ordenesActivas,
      pendientesSurtir,
      margen,
      ingresosEstimados,
      porCobrar,
      comprasPorPagar: comprasPorPagar.length,
      montoPorPagar,
      ventasPorCobrar: ventasPorCobrar.length,
      montoVentasPorCobrar,
    }
  }, [data])

  const cargasEnCurso = useMemo(() => {
    const estadosCarga = [
      'Pendiente de surtido',
      'En surtido',
      'En traslado',
      'Cargada',
    ] as const
    return data.ordenesCarga
      .filter((o) =>
        (estadosCarga as readonly string[]).includes(o.estado),
      )
      .map((o) => {
        const dist = data.distribuidores.find(
          (d) => d.id_distribuidor === o.id_distribuidor,
        )
        const movs = data.movimientosCarga.filter(
          (m) => m.id_orden_carga === o.id_orden_carga,
        )
        const activo =
          movs.find((m) => m.hora_inicio && !m.hora_fin) ??
          movs[movs.length - 1] ??
          null
        const mc = activo
          ? data.montacargas.find((m) => m.id_montacargas === activo.id_montacargas)
          : null
        const operador = activo
          ? data.usuarios.find((u) => u.id_usuario === activo.id_usuario)
          : null
        return {
          orden: o,
          dist,
          mov: activo,
          mc,
          operador,
          duracion: formatDuracion(
            activo?.hora_inicio ?? null,
            activo?.hora_fin ?? null,
            now,
          ),
        }
      })
      .sort((a, b) => {
        const ia = a.orden.imprevisto_tipo ? 0 : 1
        const ib = b.orden.imprevisto_tipo ? 0 : 1
        if (ia !== ib) return ia - ib
        const ha = a.mov?.hora_inicio ?? '99:99'
        const hb = b.mov?.hora_inicio ?? '99:99'
        return ha.localeCompare(hb)
      })
  }, [data, now])

  const cargasFiltradas = useMemo(() => {
    const chipEstado: Record<string, EstadoOrdenCarga | null> = {
      all: null,
      pendiente: 'Pendiente de surtido',
      surtido: 'En surtido',
      traslado: 'En traslado',
      cargada: 'Cargada',
    }
    const estadoFiltro = chipEstado[cargasChip] ?? null
    return cargasEnCurso.filter((c) => {
      if (estadoFiltro && c.orden.estado !== estadoFiltro) return false
      return matchesSearch(
        cargasQ,
        `OV-${c.orden.id_orden_carga}`,
        c.orden.id_orden_carga,
        c.dist?.nombre,
        c.orden.estado,
        c.mc?.codigo,
        c.operador?.nombre,
        c.orden.imprevisto_tipo,
      )
    })
  }, [cargasEnCurso, cargasQ, cargasChip])

  const detalleOrden = useMemo(() => {
    if (detalleOrdenId == null) return null
    return (
      data.ordenesCarga.find((o) => o.id_orden_carga === detalleOrdenId) ?? null
    )
  }, [data.ordenesCarga, detalleOrdenId])

  const detalleCargaOps = useMemo(() => {
    if (detalleOrdenId == null) return null
    return (
      cargasEnCurso.find((c) => c.orden.id_orden_carga === detalleOrdenId) ??
      null
    )
  }, [cargasEnCurso, detalleOrdenId])

  const ordenesRecientes = useMemo(() => {
    return [...data.ordenesCarga]
      .map((o) => {
        const dist = data.distribuidores.find(
          (d) => d.id_distribuidor === o.id_distribuidor,
        )
        const solicitante = data.usuarios.find(
          (u) => u.id_usuario === o.id_usuario,
        )
        return { orden: o, dist, solicitante }
      })
      .sort((a, b) => {
        const ia = ORDEN_IMPORTANCIA[a.orden.estado]
        const ib = ORDEN_IMPORTANCIA[b.orden.estado]
        if (ia !== ib) return ia - ib
        return b.orden.id_orden_carga - a.orden.id_orden_carga
      })
      .slice(0, 8)
  }, [data])

  const porDistribuidor = useMemo(() => {
    return data.distribuidores.map((dist) => {
      const ordenes = data.ordenesCarga.filter(
        (o) => o.id_distribuidor === dist.id_distribuidor,
      )
      const activas = ordenes.filter((o) =>
        ![
          'Cerrada',
          'Conciliada',
        ].includes(o.estado),
      )
      const pedidos = activas.map((o) => {
        const resumen = resumenPedidoOrden(data, o.id_orden_carga)
        return {
          orden: o,
          ...resumen,
        }
      })
      const facturas = data.facturas
        .filter((f) => f.id_distribuidor === dist.id_distribuidor)
        .sort((a, b) => b.id_factura - a.id_factura)
      const totalPedidoUnidades = pedidos.reduce((s, p) => s + p.totalUnidades, 0)
      const totalPedidoImporte = pedidos.reduce((s, p) => s + p.totalImporte, 0)
      const totalFacturado = facturas.reduce((s, f) => s + f.total_importe, 0)
      const pendienteCobro = facturas
        .filter((f) => f.estado !== 'pagada')
        .reduce((s, f) => s + f.total_importe, 0)

      return {
        dist,
        activas: activas.length,
        pedidos,
        facturas,
        totalPedidoUnidades,
        totalPedidoImporte,
        totalFacturado,
        pendienteCobro,
      }
    })
  }, [data])

  return (
    <div className="page">
      <div className="page-header dash-header">
        <div>
          <h1>Dashboard general</h1>
          <p>Horarios, pedidos por distribuidor y órdenes por prioridad · alertas arriba.</p>
        </div>
        <div className="dash-clock" aria-live="polite">
          <span className="dash-clock-label">Hora actual</span>
          <strong>{formatNow(now)}</strong>
        </div>
      </div>

      <div className="card-grid dash-kpi-grid">
        <AdminKpi
          label="Stock producto"
          value={kpis.stockProducto}
          hint="Catálogo productos"
          tone={toneForStock(kpis.stockProducto, 250, 120)}
          to="/admin/productos"
        />
        <AdminKpi
          label="Stock insumos"
          value={Math.round(kpis.stockInsumo)}
          hint="Insumos / ingredientes"
          tone={toneForStock(kpis.stockInsumo, 200, 80)}
          to="/admin/ingredientes"
        />
        <AdminKpi
          label="Órdenes activas"
          value={kpis.ordenesActivas}
          hint="Cargas en curso (abajo)"
          tone={
            kpis.ordenesActivas >= 6
              ? 'critical'
              : kpis.ordenesActivas >= 3
                ? 'warn'
                : 'ok'
          }
          to="/admin#cargas-en-curso"
        />
        <AdminKpi
          label="Por surtir"
          value={kpis.pendientesSurtir}
          hint="Prioridad en reportes"
          tone={
            kpis.pendientesSurtir >= 3
              ? 'critical'
              : kpis.pendientesSurtir >= 1
                ? 'warn'
                : 'ok'
          }
          to="/admin/reportes"
        />
        <AdminKpi
          label="Mermas"
          value={kpis.mermas}
          hint="Detalle en reportes"
          tone={
            kpis.mermas >= 20 ? 'critical' : kpis.mermas >= 5 ? 'warn' : 'ok'
          }
          to="/admin/reportes"
        />
        <AdminKpi
          label="Ingresos por autorizar"
          value={money(kpis.montoVentasPorCobrar)}
          hint={`${kpis.ventasPorCobrar} OV · cobro o crédito`}
          tone={
            kpis.ventasPorCobrar >= 3
              ? 'critical'
              : kpis.ventasPorCobrar >= 1
                ? 'warn'
                : 'ok'
          }
          to="/admin/ordenes"
        />
        <AdminKpi
          label="Egresos por autorizar"
          value={money(kpis.montoPorPagar)}
          hint={`${kpis.comprasPorPagar} C- · Egresos · proveedores`}
          tone={
            kpis.comprasPorPagar >= 3
              ? 'critical'
              : kpis.comprasPorPagar >= 1
                ? 'warn'
                : 'ok'
          }
          to="/admin/compras"
        />
        <AdminKpi
          label="Facturas abiertas"
          value={money(kpis.porCobrar)}
          hint="Por distribuidor (abajo)"
          tone={
            kpis.porCobrar >= 2000
              ? 'critical'
              : kpis.porCobrar >= 500
                ? 'warn'
                : 'ok'
          }
          to="/admin#pedidos-distribuidor"
        />
      </div>

      <p className="dash-kpi-legend" aria-label="Leyenda de colores KPI">
        <span>
          <i className="kpi-dot ok" aria-hidden /> Verde = dentro de rango
        </span>
        <span>
          <i className="kpi-dot warn" aria-hidden /> Naranja = atención
        </span>
        <span>
          <i className="kpi-dot critical" aria-hidden /> Rojo = crítico
        </span>
      </p>

      <section id="cargas-en-curso" className="card stack">
        <div className="page-header" style={{ margin: 0 }}>
          <div>
            <h2>Cargas en curso</h2>
            <p>Usa + en la orden para ver el detalle de la OV.</p>
          </div>
        </div>
        <ListFilter
          value={cargasQ}
          onChange={setCargasQ}
          placeholder="Buscar OV, distribuidor, montacargas u operador…"
          chips={[
            { id: 'all', label: 'Todos' },
            { id: 'pendiente', label: 'Pendiente' },
            { id: 'surtido', label: 'En surtido' },
            { id: 'traslado', label: 'En traslado' },
            { id: 'cargada', label: 'Cargada' },
          ]}
          chip={cargasChip}
          onChipChange={setCargasChip}
          resultCount={cargasFiltradas.length}
          totalCount={cargasEnCurso.length}
        />
        {cargasEnCurso.length === 0 ? (
          <p className="muted">No hay órdenes en carga o traslado.</p>
        ) : cargasFiltradas.length === 0 ? (
          <p className="muted">Sin resultados para el filtro o búsqueda.</p>
        ) : (
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>Orden</th>
                  <th>Distribuidor</th>
                  <th>Estado</th>
                  <th>Inicio</th>
                  <th>Fin</th>
                  <th>Duración</th>
                  <th>Equipo</th>
                  <th>Imprevisto</th>
                </tr>
              </thead>
              <tbody>
                {cargasFiltradas.map((c) => (
                  <tr key={c.orden.id_orden_carga}>
                    <td>
                      <div className="carga-orden-cell">
                        <span className="mono">
                          OV-{c.orden.id_orden_carga}
                        </span>
                        <button
                          type="button"
                          className="btn btn-ghost btn-icon carga-detail-btn"
                          aria-label={`Ver detalle OV-${c.orden.id_orden_carga}`}
                          title="Ver detalle"
                          onClick={() =>
                            setDetalleOrdenId(c.orden.id_orden_carga)
                          }
                        >
                          +
                        </button>
                      </div>
                    </td>
                    <td>{c.dist?.nombre ?? '—'}</td>
                    <td>
                      <OrdenBadge estado={c.orden.estado} />
                    </td>
                    <td className="mono">
                      {c.mov?.hora_inicio ?? 'Sin iniciar'}
                    </td>
                    <td className="mono">
                      {c.mov?.hora_fin ??
                        (c.mov?.hora_inicio ? 'En curso' : '—')}
                    </td>
                    <td>{c.duracion}</td>
                    <td>
                      {c.mc ? (
                        <span>
                          {c.mc.codigo}
                          {c.operador ? (
                            <span className="muted-inline">
                              {' '}
                              · {c.operador.nombre.split(' ')[0]}
                            </span>
                          ) : null}
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td>
                      {c.orden.imprevisto_tipo ? (
                        <div>
                          <span className="badge danger">
                            {c.orden.imprevisto_tipo}
                          </span>
                          <div
                            className="dim"
                            style={{ fontSize: '0.8rem', marginTop: 4 }}
                          >
                            {c.orden.imprevisto_nota}
                          </div>
                        </div>
                      ) : (
                        <span className="muted">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <Modal
        open={detalleOrden != null}
        title={
          detalleOrden ? `OV-${detalleOrden.id_orden_carga}` : 'Orden'
        }
        subtitle={
          detalleCargaOps
            ? 'Detalle de orden de venta en curso'
            : 'Detalle de orden de venta'
        }
        onClose={() => setDetalleOrdenId(null)}
      >
        {detalleOrden ? (
          <div className="stack" style={{ gap: '0.85rem' }}>
            {detalleCargaOps ? (
              <div className="form-grid" style={{ gap: '0.65rem' }}>
                <div>
                  <div className="dim">Operación</div>
                  <strong>{detalleCargaOps.duracion}</strong>
                  <div className="muted" style={{ fontSize: '0.85em' }}>
                    {detalleCargaOps.mov?.hora_inicio
                      ? `Inicio ${detalleCargaOps.mov.hora_inicio}`
                      : 'Sin viaje iniciado'}
                    {detalleCargaOps.mov?.hora_fin
                      ? ` · Fin ${detalleCargaOps.mov.hora_fin}`
                      : detalleCargaOps.mov?.hora_inicio
                        ? ' · En curso'
                        : ''}
                  </div>
                </div>
                <div>
                  <div className="dim">Equipo</div>
                  <strong>{detalleCargaOps.mc?.codigo ?? '—'}</strong>
                  <div className="muted" style={{ fontSize: '0.85em' }}>
                    {detalleCargaOps.operador?.nombre ?? 'Sin operador'}
                  </div>
                </div>
                {detalleCargaOps.orden.imprevisto_tipo ? (
                  <div>
                    <div className="dim">Imprevisto</div>
                    <span className="badge danger">
                      {detalleCargaOps.orden.imprevisto_tipo}
                    </span>
                    {detalleCargaOps.orden.imprevisto_nota ? (
                      <div className="muted" style={{ fontSize: '0.85em' }}>
                        {detalleCargaOps.orden.imprevisto_nota}
                      </div>
                    ) : null}
                  </div>
                ) : (
                  <div>
                    <div className="dim">Imprevisto</div>
                    <strong className="muted">Ninguno</strong>
                  </div>
                )}
              </div>
            ) : null}
            <OrdenDetalleBody orden={detalleOrden} />
            <Link
              className="btn btn-nav"
              to={`/admin/ordenes`}
              onClick={() => setDetalleOrdenId(null)}
            >
              Ir a ingresos
            </Link>
          </div>
        ) : null}
      </Modal>

      <section id="pedidos-distribuidor" className="card stack dist-summary">
        <div className="page-header" style={{ margin: 0 }}>
          <div>
            <h2>Pedidos por distribuidor</h2>
            <p>Pedidos por ruta e historial de facturas / montos.</p>
          </div>
        </div>

        <div className="dist-list">
          {porDistribuidor.map((row) => {
            const isOpen = openDist === row.dist.id_distribuidor
            return (
              <article key={row.dist.id_distribuidor} className="dist-card">
                <button
                  type="button"
                  className="dist-card-head"
                  onClick={() =>
                    setOpenDist(isOpen ? null : row.dist.id_distribuidor)
                  }
                  aria-expanded={isOpen}
                >
                  <div>
                    <strong>{row.dist.nombre}</strong>
                    <span className="dist-meta">
                      {row.activas} activas · {row.totalPedidoUnidades} u.
                      pedidas · {money(row.pendienteCobro)} por cobrar
                    </span>
                  </div>
                  <span className="dist-chevron">{isOpen ? '−' : '+'}</span>
                </button>

                {isOpen ? (
                  <div className="dist-card-body">
                    <div>
                      <h3>Pedidos actuales</h3>
                      {row.pedidos.length === 0 ? (
                        <p className="muted">Sin pedidos activos.</p>
                      ) : (
                        <ul className="pedido-list">
                          {row.pedidos.map((p) => (
                            <li key={p.orden.id_orden_carga}>
                              <div className="pedido-line">
                                <span className="mono">
                                  OC-{p.orden.id_orden_carga}
                                </span>
                                <OrdenBadge estado={p.orden.estado} />
                                <span className="pedido-fecha">
                                  {p.orden.fecha}
                                </span>
                              </div>
                              <p>{p.texto}</p>
                              <span className="pedido-total">
                                {p.totalUnidades} u. · {money(p.totalImporte)}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>

                    <div>
                      <h3>Facturas almacenadas</h3>
                      {row.facturas.length === 0 ? (
                        <p className="muted">
                          Aún no hay facturas. Se registran al finalizar una
                          orden.
                        </p>
                      ) : (
                        <div className="table-wrap">
                          <table className="data">
                            <thead>
                              <tr>
                                <th>Folio</th>
                                <th>Orden</th>
                                <th>Resumen</th>
                                <th>Importe</th>
                                <th>Estado</th>
                              </tr>
                            </thead>
                            <tbody>
                              {row.facturas.map((f) => (
                                <tr key={f.id_factura}>
                                  <td className="mono">{f.folio}</td>
                                  <td className="mono">OC-{f.id_orden_carga}</td>
                                  <td>
                                    <span className="factura-resumen">
                                      {f.resumen}
                                    </span>
                                    <span className="factura-fecha">
                                      {f.fecha} · {f.total_unidades} u.
                                    </span>
                                  </td>
                                  <td>{money(f.total_importe)}</td>
                                  <td>
                                    <select
                                      className="factura-estado"
                                      value={f.estado}
                                      onChange={(e) =>
                                        actualizarFactura(f.id_factura, {
                                          estado: e.target
                                            .value as EstadoFactura,
                                        })
                                      }
                                    >
                                      {(
                                        Object.keys(
                                          FACTURA_LABEL,
                                        ) as EstadoFactura[]
                                      ).map((st) => (
                                        <option key={st} value={st}>
                                          {FACTURA_LABEL[st]}
                                        </option>
                                      ))}
                                    </select>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                      <p className="dist-foot">
                        Facturado acumulado: {money(row.totalFacturado)}
                      </p>
                    </div>
                  </div>
                ) : null}
              </article>
            )
          })}
        </div>
      </section>

      <div className="card stack">
        <div className="page-header" style={{ margin: 0 }}>
          <div>
            <h2>Órdenes recientes</h2>
            <p>Usa + en la orden para ver el detalle. Prioridad operativa primero.</p>
          </div>
        </div>
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>Orden</th>
                <th>Distribuidor</th>
                <th>Levantó el pedido</th>
                <th>Estado</th>
                <th>Fecha</th>
              </tr>
            </thead>
            <tbody>
              {ordenesRecientes.map(({ orden, dist, solicitante }) => (
                <tr key={orden.id_orden_carga}>
                  <td>
                    <div className="carga-orden-cell">
                      <span className="mono">OV-{orden.id_orden_carga}</span>
                      <button
                        type="button"
                        className="btn btn-ghost btn-icon carga-detail-btn"
                        aria-label={`Ver detalle OV-${orden.id_orden_carga}`}
                        title="Ver detalle"
                        onClick={() => setDetalleOrdenId(orden.id_orden_carga)}
                      >
                        +
                      </button>
                    </div>
                  </td>
                  <td>{dist?.nombre ?? '—'}</td>
                  <td>
                    <span className="solicitante">
                      <strong>
                        {solicitante?.nombre ?? 'Usuario no encontrado'}
                      </strong>
                      {solicitante ? (
                        <span className="solicitante-rol">
                          {solicitante.rol}
                        </span>
                      ) : null}
                    </span>
                  </td>
                  <td>
                    <OrdenBadge estado={orden.estado} />
                  </td>
                  <td>{orden.fecha}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
