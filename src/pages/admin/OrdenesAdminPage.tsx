import { Fragment, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../auth/AuthContext'
import { useDataStore } from '../../data/DataStore'
import { OrdenBadge } from '../../components/StatusBadge'
import {
  esCreditoOv,
  fechaVenceCredito,
  formatoPagoOrden,
  formatMoneyMx,
} from '../../data/ordenPago'
import { FlujoPasoBanner } from '../../components/FlujoPasoBanner'
import { ListFilter } from '../../components/ListFilter'
import { Modal } from '../../components/Modal'
import { OrdenDetalleBody } from '../../components/OrdenDetalleBody'
import { displayCondicionesPago } from '../../utils/format'
import { matchesSearch } from '../../utils/search'

export function OrdenesAdminPage() {
  const { user } = useAuth()
  const { data, pagarOrdenCarga, autorizarCreditoOrdenCarga } = useDataStore()
  const [msg, setMsg] = useState('')
  const [error, setError] = useState('')
  /** Por autorizar: todas abiertas por defecto; Set vacío = ninguna colapsada */
  const [colapsadas, setColapsadas] = useState<Set<number>>(() => new Set())
  const [detalleReciente, setDetalleReciente] = useState<number | null>(null)
  const [q, setQ] = useState('')
  const [chip, setChip] = useState('all')

  const porAutorizarBase = useMemo(
    () =>
      data.ordenesCarga
        .filter((o) => o.estado_pago === 'por_pagar' && o.estado === 'Borrador')
        .sort((a, b) => b.id_orden_carga - a.id_orden_carga),
    [data.ordenesCarga],
  )

  const porAutorizar = useMemo(
    () =>
      porAutorizarBase.filter((o) => {
        const dist = data.distribuidores.find(
          (d) => d.id_distribuidor === o.id_distribuidor,
        )
        const vend = data.usuarios.find((u) => u.id_usuario === o.id_usuario)
        return matchesSearch(
          q,
          `OV-${o.id_orden_carga}`,
          o.id_orden_carga,
          dist?.nombre,
          vend?.nombre,
          o.pago_referencia,
          o.condiciones_credito,
        )
      }),
    [porAutorizarBase, data.distribuidores, data.usuarios, q],
  )

  const carteraBase = useMemo(
    () =>
      data.ordenesCarga
        .filter((o) => o.estado_pago === 'credito')
        .sort((a, b) => b.id_orden_carga - a.id_orden_carga),
    [data.ordenesCarga],
  )

  const cartera = useMemo(
    () =>
      carteraBase.filter((o) => {
        const dist = data.distribuidores.find(
          (d) => d.id_distribuidor === o.id_distribuidor,
        )
        return matchesSearch(
          q,
          `OV-${o.id_orden_carga}`,
          o.id_orden_carga,
          dist?.nombre,
          o.condiciones_credito,
        )
      }),
    [carteraBase, data.distribuidores, q],
  )

  const cobrosRecientes = useMemo(
    () =>
      data.ordenesCarga
        .filter((o) => o.estado_pago === 'pagada')
        .filter((o) => {
          const dist = data.distribuidores.find(
            (d) => d.id_distribuidor === o.id_distribuidor,
          )
          return matchesSearch(
            q,
            `OV-${o.id_orden_carga}`,
            o.id_orden_carga,
            dist?.nombre,
          )
        })
        .sort((a, b) => (b.fecha_pago ?? '').localeCompare(a.fecha_pago ?? ''))
        .slice(0, 8),
    [data.ordenesCarga, data.distribuidores, q],
  )

  const ordenReciente = data.ordenesCarga.find(
    (o) => o.id_orden_carga === detalleReciente,
  )

  const showAutorizar = chip === 'all' || chip === 'autorizar'
  const showCartera = chip === 'all' || chip === 'cartera'
  const showConfirmados = chip === 'all' || chip === 'confirmados'
  const vistaCount =
    (showAutorizar ? porAutorizar.length : 0) +
    (showCartera ? cartera.length : 0) +
    (showConfirmados ? cobrosRecientes.length : 0)
  const vistaTotal =
    porAutorizarBase.length + carteraBase.length + cobrosRecientes.length

  function toggleColapsada(id: number) {
    setColapsadas((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  async function onConfirmarCobro(id_orden_carga: number) {
    if (!user) return
    setMsg('')
    setError('')
    const formato = formatoPagoOrden(data, id_orden_carga)
    const o = data.ordenesCarga.find((x) => x.id_orden_carga === id_orden_carga)
    const eraCredito = o?.estado_pago === 'credito'
    const result = await pagarOrdenCarga({
      id_orden_carga,
      id_usuario_pago: user.id_usuario,
    })
    if (!result.ok) {
      setError(result.error)
      return
    }
    setMsg(
      eraCredito
        ? `OV-${id_orden_carga}: cobro de crédito OK (${formatMoneyMx(formato.totalImporte)}).`
        : `OV-${id_orden_carga}: cobro OK (${formatMoneyMx(formato.totalImporte)}) · plan auto · siguiente: pedro.picker surte.`,
    )
  }

  async function onAutorizarCredito(id_orden_carga: number) {
    if (!user) return
    setMsg('')
    setError('')
    const o = data.ordenesCarga.find((x) => x.id_orden_carga === id_orden_carga)
    const result = await autorizarCreditoOrdenCarga({
      id_orden_carga,
      id_usuario: user.id_usuario,
    })
    if (!result.ok) {
      setError(result.error)
      return
    }
    const vence = fechaVenceCredito(o?.fecha ?? '', o?.dias_credito)
    setMsg(
      `OV-${id_orden_carga}: crédito autorizado · plan auto · picker puede surtir. Cobro pendiente${vence ? ` · vence ${vence}` : ''}.`,
    )
  }

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1>Ingresos · clientes</h1>
          <p>Contado libera el plan; crédito autoriza despacho y cobro después en cartera.</p>
        </div>
        <Link to="/admin/compras" className="btn btn-nav">
          Ir a egresos
        </Link>
      </div>

      <FlujoPasoBanner
        paso={2}
        titulo="Autoriza despacho de la OV"
        detalle="Cobro contado o crédito autorizado → plan auto. Siguiente: Picker."
      />

      <div className="flujo-banner flujo-banner-cobro">
        <span className="badge success">INGRESO</span>
        <div>
          <strong>Cobro / crédito de cliente (OV)</strong>
          <div className="muted" style={{ fontSize: '0.9em' }}>
            Dos caminos: <strong>Confirmar cobro</strong> (ya depositó) o, si hay
            días de crédito, <strong>Autorizar crédito</strong> (sale
            ya; cobras en Cartera). Egresos van en{' '}
            <Link className="linkish" to="/admin/compras">
              proveedores
            </Link>
            .
          </div>
        </div>
      </div>

      {error ? <div className="alert danger">{error}</div> : null}
      {msg ? <div className="alert success">{msg}</div> : null}

      <ListFilter
        value={q}
        onChange={setQ}
        placeholder="Buscar OV, cliente, vendedora o referencia…"
        chips={[
          { id: 'all', label: 'Todos' },
          { id: 'autorizar', label: 'Por autorizar' },
          { id: 'cartera', label: 'Cartera crédito' },
          { id: 'confirmados', label: 'Confirmados' },
        ]}
        chip={chip}
        onChipChange={setChip}
        resultCount={vistaCount}
        totalCount={vistaTotal}
      />

      {showAutorizar ? (
      <section className="card stack" style={{ marginBottom: '1rem' }}>
        <h2 style={{ margin: 0 }}>
          Por autorizar ({porAutorizar.length})
        </h2>
        <p className="muted" style={{ margin: 0, fontSize: '0.9em' }}>
          OV en borrador esperando tu decisión (cobro o crédito).
        </p>
        {porAutorizar.length === 0 ? (
          <div className="empty">No hay OV pendientes de autorizar.</div>
        ) : (
          <div className="stack">
            {porAutorizar.map((o) => {
              const dist = data.distribuidores.find(
                (d) => d.id_distribuidor === o.id_distribuidor,
              )
              const formato = formatoPagoOrden(data, o.id_orden_carga)
              const abierta = !colapsadas.has(o.id_orden_carga)
              const credito = esCreditoOv(o)
              return (
                <article
                  key={o.id_orden_carga}
                  className="stack"
                  style={{
                    borderTop: '1px solid var(--border)',
                    paddingTop: '1rem',
                  }}
                >
                  <div
                    className="row"
                    style={{
                      justifyContent: 'space-between',
                      flexWrap: 'wrap',
                      gap: '0.5rem',
                      alignItems: 'center',
                    }}
                  >
                    <div>
                      <span className="badge success">
                        {credito ? 'CRÉDITO / COBRO' : 'COBRO'}
                      </span>{' '}
                      <strong className="mono">OV-{o.id_orden_carga}</strong>
                      {' · '}
                      {dist?.nombre}
                      <div className="muted" style={{ fontSize: '0.85em' }}>
                        {formato.totalUnidades} u. · {o.fecha}
                        {' · '}
                        {displayCondicionesPago(
                          o.condiciones_credito,
                          o.dias_credito,
                        )}
                      </div>
                    </div>
                    <div
                      className="row"
                      style={{ gap: '0.45rem', alignItems: 'center', flexWrap: 'wrap' }}
                    >
                      <strong style={{ fontSize: '1.15rem' }}>
                        {formatMoneyMx(formato.totalImporte)}
                      </strong>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => toggleColapsada(o.id_orden_carga)}
                      >
                        {abierta ? 'Ocultar ▴' : 'Detalles ▾'}
                      </button>
                      {credito ? (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => onAutorizarCredito(o.id_orden_carga)}
                        >
                          Autorizar crédito
                        </button>
                      ) : null}
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => onConfirmarCobro(o.id_orden_carga)}
                      >
                        Confirmar cobro
                      </button>
                    </div>
                  </div>

                  {abierta ? <OrdenDetalleBody orden={o} /> : null}
                </article>
              )
            })}
          </div>
        )}
      </section>
      ) : null}

      {showCartera ? (
      <section className="card stack" style={{ marginBottom: '1rem' }}>
        <h2 style={{ margin: 0 }}>Cartera · crédito ({cartera.length})</h2>
        <p className="muted" style={{ margin: 0, fontSize: '0.9em' }}>
          Despacho ya autorizado; el dinero sigue pendiente. Aquí registras el
          cobro cuando el cliente paga.
        </p>
        {cartera.length === 0 ? (
          <div className="empty">Sin OV en crédito por cobrar.</div>
        ) : (
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>OV</th>
                  <th>Cliente</th>
                  <th>Importe</th>
                  <th>Condiciones</th>
                  <th>Vence</th>
                  <th>Logística</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {cartera.map((o) => {
                  const dist = data.distribuidores.find(
                    (d) => d.id_distribuidor === o.id_distribuidor,
                  )
                  const formato = formatoPagoOrden(data, o.id_orden_carga)
                  const vence = fechaVenceCredito(o.fecha, o.dias_credito)
                  return (
                    <tr key={o.id_orden_carga}>
                      <td className="mono">OV-{o.id_orden_carga}</td>
                      <td>{dist?.nombre ?? '—'}</td>
                      <td>{formatMoneyMx(formato.totalImporte)}</td>
                      <td>
                        {displayCondicionesPago(
                          o.condiciones_credito,
                          o.dias_credito,
                        )}
                      </td>
                      <td className="mono">{vence ?? '—'}</td>
                      <td>
                        <OrdenBadge estado={o.estado} />
                      </td>
                      <td className="col-actions">
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => onConfirmarCobro(o.id_orden_carga)}
                        >
                          Registrar cobro
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
      ) : null}

      {showConfirmados ? (
      <section className="card stack">
        <h2 style={{ margin: 0 }}>Ingresos confirmados recientes</h2>
        {cobrosRecientes.length === 0 ? (
          <div className="empty">Aún no hay ingresos de cliente confirmados.</div>
        ) : (
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>Orden venta</th>
                  <th>Cliente</th>
                  <th>Total cobrado</th>
                  <th>Confirmó</th>
                  <th>Estado logística</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {cobrosRecientes.map((o) => {
                  const dist = data.distribuidores.find(
                    (d) => d.id_distribuidor === o.id_distribuidor,
                  )
                  const pagador = o.id_usuario_pago
                    ? data.usuarios.find(
                        (u) => u.id_usuario === o.id_usuario_pago,
                      )
                    : null
                  const formato = formatoPagoOrden(data, o.id_orden_carga)
                  return (
                    <Fragment key={o.id_orden_carga}>
                      <tr>
                        <td className="mono">OV-{o.id_orden_carga}</td>
                        <td>{dist?.nombre}</td>
                        <td>{formatMoneyMx(formato.totalImporte)}</td>
                        <td>
                          {o.fecha_pago}
                          {pagador ? ` · ${pagador.nombre}` : ''}
                        </td>
                        <td>
                          <OrdenBadge estado={o.estado} />
                        </td>
                        <td className="col-actions">
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() => setDetalleReciente(o.id_orden_carga)}
                          >
                            Detalles
                          </button>
                        </td>
                      </tr>
                    </Fragment>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
      ) : null}

      <Modal
        open={ordenReciente != null}
        title={
          ordenReciente
            ? `OV-${ordenReciente.id_orden_carga}`
            : 'Orden'
        }
        subtitle="Detalle del ingreso confirmado"
        onClose={() => setDetalleReciente(null)}
      >
        {ordenReciente ? <OrdenDetalleBody orden={ordenReciente} /> : null}
      </Modal>
    </div>
  )
}
