import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { FlujoPasoBanner } from '../../components/FlujoPasoBanner'
import { useDataStore } from '../../data/DataStore'
import { OrdenBadge } from '../../components/StatusBadge'
import { filaTorreAlmacen } from '../../data/torreAlmacen'
import { pagoAutorizaDespacho } from '../../data/ordenPago'

function NivelBadge({
  label,
  level,
}: {
  label: string
  level: 'ok' | 'wait' | 'warn' | 'off'
}) {
  const cls =
    level === 'ok'
      ? 'success'
      : level === 'wait'
        ? 'warning'
        : level === 'warn'
          ? 'danger'
          : 'neutral'
  return <span className={`badge ${cls}`}>{label}</span>
}

export function AlmacenOrdenesPage() {
  const { data, publicarPlanesPendientes, cerrarDespacho } = useDataStore()
  const [msg, setMsg] = useState('')
  const [error, setError] = useState('')

  const filas = useMemo(
    () =>
      [...data.ordenesCarga]
        .sort((a, b) => b.id_orden_carga - a.id_orden_carga)
        .map((o) => filaTorreAlmacen(data, o)),
    [data],
  )

  const pendientesPlan = data.ordenesCarga.filter(
    (o) => o.estado === 'Borrador' && pagoAutorizaDespacho(o.estado_pago),
  )
  const enCurso = data.ordenesCarga.filter((o) =>
    ['Pendiente de surtido', 'En surtido', 'En traslado', 'Cargada'].includes(
      o.estado,
    ),
  )
  const mcLibres = data.montacargas.filter((m) => m.estado === 'disponible').length
  const mcUso = data.montacargas.filter((m) => m.estado === 'en_uso').length
  const pickersPend = data.ordenesCarga.filter(
    (o) => o.estado === 'Pendiente de surtido',
  ).length
  const muellesLibres = data.muelles.filter((m) => m.estado === 'libre').length

  function onPublicarTodas() {
    setError('')
    const r = publicarPlanesPendientes()
    if (r.ok === 0 && r.fallidas.length > 0) {
      setError(
        r.fallidas.map((f) => `OV-${f.id}: ${f.error}`).join(' · ') ||
          'No se pudo publicar ningún plan',
      )
      return
    }
    setMsg(
      r.fallidas.length === 0
        ? `${r.ok} plan(es) publicados. Picker notificado.`
        : `${r.ok} ok · ${r.fallidas.length} con problema (ver detalle).`,
    )
  }

  async function onCerrar(id: number) {
    setError('')
    const r = await cerrarDespacho(id)
    if (!r.ok) {
      setError(r.error)
      return
    }
    setMsg(`OV-${id}: despacho cerrado · muelle liberado · vendedora avisada.`)
  }

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1>Torre de almacén</h1>
          <p>Supervisión de picker, montacargas y ruta; plan al cobrar, MC tras picker.</p>
        </div>
        {pendientesPlan.length > 0 ? (
          <button
            type="button"
            className="btn btn-primary"
            onClick={onPublicarTodas}
          >
            Publicar {pendientesPlan.length} plan(es) pendientes
          </button>
        ) : null}
      </div>

      <FlujoPasoBanner
        paso={5}
        titulo="Supervisa y cierra despacho"
        detalle="Cuando el MC llega al muelle (Cargada / En traslado), pulsa Cerrar despacho — libera muelle y factura."
      />

      {error ? <div className="alert danger">{error}</div> : null}
      {msg ? <div className="alert success">{msg}</div> : null}

      <div className="muelle-grid" style={{ marginBottom: '1rem' }}>
        <div className="muelle-card muelle-ok">
          <div className="dim">En curso</div>
          <div className="muelle-card-name">{enCurso.length}</div>
          <div className="dim">OV activas en piso</div>
        </div>
        <div className="muelle-card muelle-busy">
          <div className="dim">Picker</div>
          <div className="muelle-card-name">{pickersPend}</div>
          <div className="dim">por confirmar plan</div>
        </div>
        <div className="muelle-card muelle-ok">
          <div className="dim">Montacargas</div>
          <div className="muelle-card-name">
            {mcUso} / {mcLibres + mcUso}
          </div>
          <div className="dim">{mcUso} en uso · {mcLibres} libres</div>
        </div>
        <div className="muelle-card muelle-ok">
          <div className="dim">Muelles</div>
          <div className="muelle-card-name">{muellesLibres}</div>
          <div className="dim">
            libres ·{' '}
            <Link to="/almacen/distribuidores">tablero</Link>
          </div>
        </div>
      </div>

      <div className="action-cards" style={{ marginBottom: '1rem' }}>
        <Link className="action-card" to="/almacen/entrada">
          <strong>Por recibir</strong>
          <span>Compras en camino → lotes en anaquel.</span>
        </Link>
        <Link
          className="action-card"
          to="/almacen/ubicar"
          style={{ borderTopColor: 'var(--accent)' }}
        >
          <strong>Por ubicar</strong>
          <span>Producción pendiente de anaquel.</span>
        </Link>
        <Link
          className="action-card"
          to="/almacen/distribuidores"
          style={{ borderTopColor: 'var(--accent)' }}
        >
          <strong>Muelles / rutas</strong>
          <span>Rampas + OV en carga hoy.</span>
        </Link>
        <Link
          className="action-card"
          to="/almacen/conteo"
          style={{ borderTopColor: 'var(--warning)' }}
        >
          <strong>Conteo</strong>
          <span>Sistema vs físico.</span>
        </Link>
        <Link
          className="action-card"
          to="/almacen/retiros"
          style={{ borderTopColor: 'var(--danger)' }}
        >
          <strong>Retiros</strong>
          <span>Caducidad / merma en anaquel.</span>
        </Link>
      </div>

      <div className="table-wrap">
        <table className="data">
          <thead>
            <tr>
              <th>OV</th>
              <th>Ruta</th>
              <th>Estado</th>
              <th>Picker</th>
              <th>Montacargas</th>
              <th>Ruta enviada</th>
              <th>Muelle</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {filas.map((f) => (
              <tr key={f.orden.id_orden_carga}>
                <td className="mono">OV-{f.orden.id_orden_carga}</td>
                <td>
                  {f.rutaNombre}
                  <div className="dim" style={{ fontSize: '0.8em' }}>
                    {f.pago}
                  </div>
                </td>
                <td>
                  <OrdenBadge estado={f.orden.estado} />
                </td>
                <td>
                  <NivelBadge label={f.picker.label} level={f.picker.level} />
                </td>
                <td>
                  <NivelBadge
                    label={f.montacargas.label}
                    level={f.montacargas.level}
                  />
                </td>
                <td style={{ maxWidth: 220, fontSize: '0.88rem' }}>
                  {f.rutaEnviada.level === 'ok' ? (
                    <span className="badge success">Enviada</span>
                  ) : (
                    <NivelBadge
                      label={f.rutaEnviada.label}
                      level={f.rutaEnviada.level}
                    />
                  )}
                  {f.rutaEnviada.level === 'ok' ? (
                    <div className="dim" style={{ marginTop: 4 }}>
                      {f.rutaEnviada.label}
                    </div>
                  ) : null}
                </td>
                <td className="mono" style={{ fontSize: '0.85rem' }}>
                  {f.muelle}
                </td>
                <td>
                  <div className="row" style={{ gap: '0.35rem', flexWrap: 'wrap' }}>
                    {(f.orden.estado === 'En traslado' ||
                      f.orden.estado === 'Cargada') && (
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => onCerrar(f.orden.id_orden_carga)}
                      >
                        Cerrar despacho
                      </button>
                    )}
                    <Link
                      className="btn btn-nav btn-sm"
                      to={`/almacen/ordenes/${f.orden.id_orden_carga}`}
                    >
                      {f.accion}
                    </Link>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
