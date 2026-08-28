import { useMemo, useState, Fragment } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../auth/AuthContext'
import { ListFilter } from '../../components/ListFilter'
import { Modal } from '../../components/Modal'
import { useDataStore } from '../../data/DataStore'
import { PaymentDataReadonly } from '../../components/PaymentDataFields'
import { hoyISO } from '../../data/reposicion'
import type { Compra } from '../../data/types'
import { displayPhone } from '../../utils/format'
import { matchesSearch } from '../../utils/search'

function money(n: number) {
  return `$${Math.round(n).toLocaleString('es-MX')}`
}

function diasHasta(fecha: string, hoy = hoyISO()) {
  const a = new Date(`${hoy}T12:00:00`)
  const b = new Date(`${fecha}T12:00:00`)
  return Math.round((b.getTime() - a.getTime()) / 86400000)
}

function DetalleCompraBody({ compra }: { compra: Compra }) {
  const { data } = useDataStore()
  const prov = data.proveedores.find(
    (p) => p.id_proveedor === compra.id_proveedor,
  )
  const pagador = compra.id_usuario_pago
    ? data.usuarios.find((u) => u.id_usuario === compra.id_usuario_pago)
    : null
  const dets = data.detallesCompra.filter(
    (d) => d.id_compra === compra.id_compra,
  )
  const total = dets.reduce((s, d) => s + d.cantidad * d.costo_unitario, 0)

  return (
    <div className="stack" style={{ gap: '0.85rem' }}>
      <div className="form-grid" style={{ gap: '0.65rem' }}>
        <div>
          <div className="dim">Proveedor</div>
          <strong>{prov?.nombre ?? '—'}</strong>
          {prov ? (
            <div className="muted" style={{ fontSize: '0.85em' }}>
              {prov.contacto_nombre || '—'} · {displayPhone(prov.telefono)}
            </div>
          ) : null}
        </div>
        <div>
          <div className="dim">Estado logístico</div>
          <strong>{compra.estado}</strong>
          <div className="muted" style={{ fontSize: '0.85em' }}>
            ETA: {compra.fecha_estimada_llegada ?? '—'}
          </div>
        </div>
        <div>
          <div className="dim">Pago</div>
          <strong>
            {compra.estado_pago === 'pagada' ? 'Pagada' : 'Por pagar'}
          </strong>
          <div className="muted" style={{ fontSize: '0.85em' }}>
            {compra.fecha_pago
              ? `${compra.fecha_pago}${pagador ? ` · ${pagador.nombre}` : ''}`
              : '—'}
          </div>
        </div>
      </div>

      <div>
        <strong>Insumos</strong>
        <div
          className="table-wrap"
          style={{ marginTop: '0.45rem', boxShadow: 'none' }}
        >
          <table className="data">
            <thead>
              <tr>
                <th>Insumo</th>
                <th>Cant.</th>
                <th>Costo u.</th>
                <th>Importe</th>
              </tr>
            </thead>
            <tbody>
              {dets.length === 0 ? (
                <tr>
                  <td colSpan={4} className="muted">
                    Sin insumos
                  </td>
                </tr>
              ) : (
                dets.map((d) => {
                  const ing = data.ingredientes.find(
                    (i) => i.id_ingrediente === d.id_ingrediente,
                  )
                  return (
                    <tr key={d.id_detalle_compra}>
                      <td>{ing?.nombre ?? 'Insumo'}</td>
                      <td>
                        {d.cantidad} {ing?.unidad_medida ?? 'u.'}
                      </td>
                      <td>{money(d.costo_unitario)}</td>
                      <td>{money(d.cantidad * d.costo_unitario)}</td>
                    </tr>
                  )
                })
              )}
              <tr>
                <td colSpan={3}>
                  <strong>Total</strong>
                </td>
                <td>
                  <strong>{money(total)}</strong>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <div>
        <strong>Presupuesto / soporte</strong>
        <div style={{ marginTop: '0.35rem' }}>
          {compra.presupuesto_data && compra.presupuesto_nombre ? (
            <a
              className="linkish"
              href={compra.presupuesto_data}
              download={compra.presupuesto_nombre}
              target="_blank"
              rel="noreferrer"
            >
              {compra.presupuesto_nombre}
            </a>
          ) : compra.presupuesto_notas ? (
            <span className="muted">{compra.presupuesto_notas}</span>
          ) : (
            <span className="muted">Sin adjunto</span>
          )}
        </div>
      </div>

      <PaymentDataReadonly
        variant="egreso"
        title="Cuenta del proveedor"
        hint="Transferir a esta CLABE con la referencia indicada."
        nombre={compra.pago_nombre}
        clabe={compra.pago_clabe}
        referencia={compra.pago_referencia}
      />
    </div>
  )
}

export function ComprasAdminPage() {
  const { user } = useAuth()
  const { data, pagarCompra } = useDataStore()
  const [msg, setMsg] = useState('')
  const [error, setError] = useState('')
  const [etaById, setEtaById] = useState<Record<number, string>>({})
  const [transitoById, setTransitoById] = useState<Record<number, boolean>>({})
  const [abierta, setAbierta] = useState<number | null>(null)
  const [detalleReciente, setDetalleReciente] = useState<number | null>(null)
  const [q, setQ] = useState('')
  const [chip, setChip] = useState('all')

  const porPagarBase = useMemo(
    () =>
      data.compras
        .filter((c) => c.estado_pago === 'por_pagar')
        .sort((a, b) => b.id_compra - a.id_compra),
    [data.compras],
  )

  const porPagar = useMemo(
    () =>
      porPagarBase.filter((c) => {
        const prov = data.proveedores.find(
          (p) => p.id_proveedor === c.id_proveedor,
        )
        return matchesSearch(
          q,
          `C-${c.id_compra}`,
          c.id_compra,
          prov?.nombre,
          c.pago_referencia,
          c.pago_nombre,
        )
      }),
    [porPagarBase, data.proveedores, q],
  )

  const pagadasRecientes = useMemo(
    () =>
      data.compras
        .filter((c) => c.estado_pago === 'pagada')
        .filter((c) => {
          const prov = data.proveedores.find(
            (p) => p.id_proveedor === c.id_proveedor,
          )
          return matchesSearch(
            q,
            `C-${c.id_compra}`,
            c.id_compra,
            prov?.nombre,
            c.estado,
          )
        })
        .sort((a, b) => (b.fecha_pago ?? '').localeCompare(a.fecha_pago ?? ''))
        .slice(0, 8),
    [data.compras, data.proveedores, q],
  )

  const compraReciente = data.compras.find(
    (c) => c.id_compra === detalleReciente,
  )

  const showPorPagar = chip === 'all' || chip === 'por_pagar'
  const showPagadas = chip === 'all' || chip === 'pagadas'
  const vistaCount =
    (showPorPagar ? porPagar.length : 0) +
    (showPagadas ? pagadasRecientes.length : 0)
  const vistaTotal = porPagarBase.length + pagadasRecientes.length

  async function onPagar(id_compra: number) {
    if (!user) return
    setMsg('')
    setError('')
    const compra = data.compras.find((c) => c.id_compra === id_compra)
    const eta =
      etaById[id_compra] ?? compra?.fecha_estimada_llegada ?? hoyISO()
    const result = await pagarCompra({
      id_compra,
      id_usuario_pago: user.id_usuario,
      fecha_estimada_llegada: eta,
      marcar_en_transito: Boolean(transitoById[id_compra]),
    })
    if (!result.ok) {
      setError(result.error)
      return
    }
    setMsg(
      `C-${id_compra}: egreso autorizado · ETA ${eta}${
        transitoById[id_compra] ? ' · marcada en tránsito' : ''
      }. Anaquel la confirma Almacén al recibir.`,
    )
    setAbierta(null)
  }

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1>Egresos · proveedores</h1>
          <p>Autoriza la transferencia; el anaquel se confirma al recibir en Almacén.</p>
        </div>
        <Link to="/admin/ordenes" className="btn btn-nav">
          Ir a ingresos
        </Link>
      </div>

      <div className="flujo-banner flujo-banner-egreso">
        <span className="badge warning">EGRESO</span>
        <div>
          <strong>Pago a proveedor (compra C-)</strong>
          <div className="muted" style={{ fontSize: '0.9em' }}>
            Aquí sale dinero. Los depósitos de clientes van en{' '}
            <Link className="linkish" to="/admin/ordenes">
              Ingresos · clientes
            </Link>
            . Abre <strong>Detalles</strong> para ver insumos y CLABE.
          </div>
        </div>
      </div>

      {error ? <div className="alert danger">{error}</div> : null}
      {msg ? <div className="alert success">{msg}</div> : null}

      <ListFilter
        value={q}
        onChange={setQ}
        placeholder="Buscar compra, proveedor o referencia…"
        chips={[
          { id: 'all', label: 'Todos' },
          { id: 'por_pagar', label: 'Por autorizar' },
          { id: 'pagadas', label: 'Egresos recientes' },
        ]}
        chip={chip}
        onChipChange={setChip}
        resultCount={vistaCount}
        totalCount={vistaTotal}
      />

      {showPorPagar ? (
      <section className="card stack" style={{ marginBottom: '1rem' }}>
        <h2 style={{ margin: 0 }}>
          Por autorizar pago ({porPagar.length})
        </h2>
        <p className="muted" style={{ margin: 0 }}>
          Vista compacta: proveedor, total y ETA. Detalles de cuenta e insumos
          al expandir.
        </p>
        {porPagar.length === 0 ? (
          <p className="reponer-ok" style={{ margin: 0 }}>
            Sin compras pendientes de pago al proveedor.
          </p>
        ) : (
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>Compra</th>
                  <th>Proveedor</th>
                  <th>Total</th>
                  <th>ETA llegada</th>
                  <th>En tránsito</th>
                  <th>Detalles</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {porPagar.map((c) => {
                  const prov = data.proveedores.find(
                    (p) => p.id_proveedor === c.id_proveedor,
                  )
                  const dets = data.detallesCompra.filter(
                    (d) => d.id_compra === c.id_compra,
                  )
                  const total = dets.reduce(
                    (s, d) => s + d.cantidad * d.costo_unitario,
                    0,
                  )
                  const etaVal =
                    etaById[c.id_compra] ??
                    c.fecha_estimada_llegada ??
                    c.fecha
                  const dias = diasHasta(etaVal)
                  const open = abierta === c.id_compra
                  return (
                    <Fragment key={c.id_compra}>
                      <tr>
                        <td className="mono">C-{c.id_compra}</td>
                        <td>
                          {prov?.nombre}
                          <div className="dim" style={{ fontSize: '0.75rem' }}>
                            {dets.length} insumo
                            {dets.length === 1 ? '' : 's'}
                          </div>
                        </td>
                        <td>{money(total)}</td>
                        <td>
                          <input
                            type="date"
                            value={etaVal}
                            onChange={(e) =>
                              setEtaById((prev) => ({
                                ...prev,
                                [c.id_compra]: e.target.value,
                              }))
                            }
                          />
                          <div className="dim" style={{ fontSize: '0.75rem' }}>
                            {dias < 0
                              ? 'ETA pasada'
                              : dias === 0
                                ? 'Hoy'
                                : `En ${dias} día(s)`}
                          </div>
                        </td>
                        <td>
                          <label
                            style={{
                              display: 'inline-flex',
                              gap: '0.35rem',
                              alignItems: 'center',
                            }}
                          >
                            <input
                              type="checkbox"
                              checked={Boolean(transitoById[c.id_compra])}
                              onChange={(e) =>
                                setTransitoById((prev) => ({
                                  ...prev,
                                  [c.id_compra]: e.target.checked,
                                }))
                              }
                            />
                            Ya sale
                          </label>
                        </td>
                        <td className="col-actions">
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() =>
                              setAbierta(open ? null : c.id_compra)
                            }
                          >
                            {open ? 'Ocultar ▴' : 'Detalles ▾'}
                          </button>
                        </td>
                        <td className="col-actions">
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() => onPagar(c.id_compra)}
                          >
                            Autorizar egreso
                          </button>
                        </td>
                      </tr>
                      {open ? (
                        <tr>
                          <td colSpan={7}>
                            <div style={{ padding: '0.5rem 0.25rem' }}>
                              <DetalleCompraBody compra={c} />
                            </div>
                          </td>
                        </tr>
                      ) : null}
                    </Fragment>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
      ) : null}

      {showPagadas ? (
      <section className="card stack">
        <h2 style={{ margin: 0 }}>Egresos recientes</h2>
        {pagadasRecientes.length === 0 ? (
          <div className="empty">Aún no hay egresos autorizados.</div>
        ) : (
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>Compra</th>
                  <th>Proveedor</th>
                  <th>Estado logístico</th>
                  <th>Autorizó</th>
                  <th>Fecha pago</th>
                  <th>ETA</th>
                  <th>Total</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {pagadasRecientes.map((c) => {
                  const prov = data.proveedores.find(
                    (p) => p.id_proveedor === c.id_proveedor,
                  )
                  const pagador = data.usuarios.find(
                    (u) => u.id_usuario === c.id_usuario_pago,
                  )
                  const dets = data.detallesCompra.filter(
                    (d) => d.id_compra === c.id_compra,
                  )
                  const total = dets.reduce(
                    (s, d) => s + d.cantidad * d.costo_unitario,
                    0,
                  )
                  return (
                    <tr key={c.id_compra}>
                      <td className="mono">C-{c.id_compra}</td>
                      <td>{prov?.nombre ?? '—'}</td>
                      <td>{c.estado}</td>
                      <td>{pagador?.nombre ?? '—'}</td>
                      <td>{c.fecha_pago ?? '—'}</td>
                      <td>{c.fecha_estimada_llegada ?? '—'}</td>
                      <td>{money(total)}</td>
                      <td className="col-actions">
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => setDetalleReciente(c.id_compra)}
                        >
                          Detalles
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

      <Modal
        open={compraReciente != null}
        title={
          compraReciente ? `C-${compraReciente.id_compra}` : 'Compra'
        }
        subtitle="Detalle del egreso autorizado"
        onClose={() => setDetalleReciente(null)}
      >
        {compraReciente ? (
          <DetalleCompraBody compra={compraReciente} />
        ) : null}
      </Modal>
    </div>
  )
}
