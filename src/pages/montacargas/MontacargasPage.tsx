import { useMemo, useState } from 'react'
import { useAuth } from '../../auth/AuthContext'
import { FlujoPasoBanner } from '../../components/FlujoPasoBanner'
import { useDataStore } from '../../data/DataStore'
import { OrdenBadge, MontacargasBadge } from '../../components/StatusBadge'
import { TIPOS_IMPREVISTO } from '../../data/imprevisto'
import { instruccionesViaje } from '../../data/viajes'
import { displayPhone } from '../../utils/format'

export function MontacargasPage() {
  const { user } = useAuth()
  const { data, iniciarViaje, finalizarViaje, reportarImprevistoCarga } =
    useDataStore()
  const [soloMios, setSoloMios] = useState(true)
  const [impOrdenId, setImpOrdenId] = useState<number | null>(null)
  const [impTipo, setImpTipo] = useState<string>(TIPOS_IMPREVISTO[0])
  const [impNota, setImpNota] = useState('')
  const [impMsg, setImpMsg] = useState('')
  const [impError, setImpError] = useState('')

  const movimientos = useMemo(() => {
    const all = data.movimientosCarga
    if (!soloMios || !user) return all
    return all.filter((m) => m.id_usuario === user.id_usuario)
  }, [data.movimientosCarga, soloMios, user])

  const pendientes = movimientos.filter((m) => !m.hora_fin)
  const completados = movimientos.filter((m) => m.hora_fin)

  const misEquipos = data.montacargas.filter(
    (m) => user && m.id_usuario === user.id_usuario,
  )

  async function onReportar(id_orden_carga: number) {
    if (!user) return
    setImpMsg('')
    setImpError('')
    const r = await reportarImprevistoCarga({
      id_orden_carga,
      id_usuario: user.id_usuario,
      tipo: impTipo,
      nota: impNota,
    })
    if (!r.ok) {
      setImpError(r.error)
      return
    }
    setImpMsg(
      `OV-${id_orden_carga}: imprevisto reportado · Almacén y Admin avisados.`,
    )
    setImpOrdenId(null)
    setImpNota('')
    setImpTipo(TIPOS_IMPREVISTO[0])
  }

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1>Movimientos asignados</h1>
          <p>Recoge en anaqueles y lleva al muelle; reporta imprevisto si hay demora.</p>
        </div>
        <label className="row" style={{ gap: '0.5rem', alignItems: 'center' }}>
          <input
            type="checkbox"
            checked={soloMios}
            onChange={(e) => setSoloMios(e.target.checked)}
          />
          Solo mis viajes
        </label>
      </div>

      <FlujoPasoBanner
        paso={4}
        titulo="Inicia y cierra el viaje en muelle"
        detalle="Si hay imprevisto, repórtalo. Luego luis.almacen cierra despacho en Torre."
      />

      {impError ? <div className="alert danger">{impError}</div> : null}
      {impMsg ? <div className="alert success">{impMsg}</div> : null}

      {pendientes.length === 0 ? (
        <div className="empty" style={{ marginBottom: '1rem' }}>
          Sin viajes activos. Cuando el picker confirme surtido, el MC se
          asigna solo y aparece aquí.
        </div>
      ) : null}

      <div className="card-grid">
        {data.montacargas.map((m) => {
          const op = m.id_usuario
            ? data.usuarios.find((u) => u.id_usuario === m.id_usuario)
            : null
          const mio = user && m.id_usuario === user.id_usuario
          return (
            <div
              className="kpi"
              key={m.id_montacargas}
              style={
                mio
                  ? { outline: '2px solid var(--accent)' }
                  : undefined
              }
            >
              <div className="label">
                {m.codigo}
                {mio ? ' · tuyo' : ''}
              </div>
              <div className="value" style={{ fontSize: '1.05rem' }}>
                <MontacargasBadge estado={m.estado} />
              </div>
              <div className="hint">{op?.nombre ?? 'Sin operador fijo'}</div>
            </div>
          )
        })}
      </div>

      {misEquipos.length > 0 ? (
        <p className="muted" style={{ marginTop: 0 }}>
          Tus equipos: {misEquipos.map((m) => m.codigo).join(', ')}
        </p>
      ) : null}

      {pendientes.length === 0 ? (
        <div className="empty">
          {soloMios
            ? 'Sin viajes asignados a ti. Desactiva “Solo mis viajes” para ver la cola completa.'
            : 'Sin viajes pendientes por ahora.'}
        </div>
      ) : (
        <div className="touch-cards">
          {pendientes.map((mov) => {
            const orden = data.ordenesCarga.find(
              (o) => o.id_orden_carga === mov.id_orden_carga,
            )
            const mc = data.montacargas.find(
              (m) => m.id_montacargas === mov.id_montacargas,
            )
            const op = data.usuarios.find((u) => u.id_usuario === mov.id_usuario)
            const inst = instruccionesViaje(data, mov.id_orden_carga)
            const puedeImp =
              Boolean(mov.hora_inicio) &&
              orden &&
              !orden.imprevisto_tipo &&
              ['En traslado', 'Cargada', 'En surtido'].includes(orden.estado)
            return (
              <article className="touch-card" key={mov.id_movimiento}>
                <div className="row" style={{ justifyContent: 'space-between' }}>
                  <strong style={{ fontSize: '1.15rem' }}>
                    OV-{mov.id_orden_carga} · {mc?.codigo}
                  </strong>
                  {orden ? <OrdenBadge estado={orden.estado} /> : null}
                </div>
                <div className="muted" style={{ fontSize: '0.85rem' }}>
                  Operador: {op?.nombre ?? '—'} · MV-{mov.id_movimiento}
                </div>

                {orden?.imprevisto_tipo ? (
                  <div className="alert danger" style={{ margin: 0 }}>
                    <strong>Imprevisto: {orden.imprevisto_tipo}</strong>
                    {orden.imprevisto_nota
                      ? ` — ${orden.imprevisto_nota}`
                      : ''}
                  </div>
                ) : null}

                {inst ? (
                  <>
                    <div
                      className="stack"
                      style={{
                        gap: '0.35rem',
                        padding: '0.65rem',
                        borderRadius: 8,
                        background:
                          'color-mix(in srgb, var(--accent) 12%, transparent)',
                      }}
                    >
                      <div className="dim" style={{ fontSize: '0.75rem' }}>
                        DESTINO (muelle)
                      </div>
                      <strong style={{ fontSize: '1.2rem' }}>
                        {inst.muelle}
                      </strong>
                      <span>
                        {inst.distribuidorNombre}
                        {inst.contacto
                          ? ` · ${displayPhone(inst.contacto)}`
                          : ''}
                      </span>
                      <span className="muted">
                        {inst.totalUnidades} u. a trasladar
                      </span>
                    </div>

                    <div>
                      <div className="dim" style={{ fontSize: '0.75rem' }}>
                        RECOGER EN (anaqueles)
                      </div>
                      {inst.recogidas.length === 0 ? (
                        <p className="muted" style={{ margin: '0.25rem 0 0' }}>
                          Sin detalle de surtido; confirma con almacén.
                        </p>
                      ) : (
                        <ul
                          style={{
                            listStyle: 'none',
                            padding: 0,
                            margin: '0.35rem 0 0',
                          }}
                        >
                          {inst.recogidas.map((r) => (
                            <li
                              key={r.id_tarima}
                              style={{
                                marginBottom: '0.5rem',
                                paddingLeft: '0.5rem',
                                borderLeft: `4px solid ${r.bodegaColor}`,
                              }}
                            >
                              <strong className="mono">{r.etiqueta}</strong>
                              <div
                                className="muted"
                                style={{ fontSize: '0.85rem' }}
                              >
                                {r.lineas
                                  .map((l) => {
                                    const tag =
                                      l.id_lote_producto != null
                                        ? `LP-${l.id_lote_producto}`
                                        : `LI-${l.id_lote_insumo}`
                                    return `${l.cantidad} ${l.producto} (${tag})`
                                  })
                                  .join(' · ')}
                              </div>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </>
                ) : null}

                <div className="row">
                  <span className="badge neutral">
                    Inicio: {mov.hora_inicio ?? '—'}
                  </span>
                  <span className="badge neutral">
                    Fin: {mov.hora_fin ?? '—'}
                  </span>
                </div>
                {!mov.hora_inicio ? (
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => void iniciarViaje(mov.id_movimiento)}
                  >
                    Iniciar viaje
                  </button>
                ) : (
                  <div className="stack" style={{ gap: '0.5rem' }}>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => void finalizarViaje(mov.id_movimiento)}
                    >
                      Finalizar en muelle
                    </button>
                    {puedeImp ? (
                      impOrdenId === mov.id_orden_carga ? (
                        <div className="stack" style={{ gap: 6 }}>
                          <strong style={{ fontSize: '0.9rem' }}>
                            Reportar imprevisto
                          </strong>
                          <select
                            value={impTipo}
                            onChange={(e) => setImpTipo(e.target.value)}
                          >
                            {TIPOS_IMPREVISTO.map((t) => (
                              <option key={t} value={t}>
                                {t}
                              </option>
                            ))}
                          </select>
                          <input
                            placeholder="Nota breve (opcional)"
                            value={impNota}
                            onChange={(e) => setImpNota(e.target.value)}
                          />
                          <div className="row" style={{ gap: 6 }}>
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              onClick={() => onReportar(mov.id_orden_carga)}
                            >
                              Guardar
                            </button>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              onClick={() => setImpOrdenId(null)}
                            >
                              Cancelar
                            </button>
                          </div>
                        </div>
                      ) : (
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => {
                            setImpOrdenId(mov.id_orden_carga)
                            setImpError('')
                            setImpMsg('')
                          }}
                        >
                          Reportar imprevisto
                        </button>
                      )
                    ) : null}
                  </div>
                )}
              </article>
            )
          })}
        </div>
      )}

      {completados.length > 0 ? (
        <div className="card stack">
          <h2>Completados</h2>
          <div className="touch-cards">
            {completados.map((mov) => {
              const inst = instruccionesViaje(data, mov.id_orden_carga)
              const mc = data.montacargas.find(
                (m) => m.id_montacargas === mov.id_montacargas,
              )
              const orden = data.ordenesCarga.find(
                (o) => o.id_orden_carga === mov.id_orden_carga,
              )
              return (
                <div
                  key={mov.id_movimiento}
                  className="touch-card"
                  style={{ borderTopColor: 'var(--success)' }}
                >
                  <strong>
                    OV-{mov.id_orden_carga} · {mc?.codigo}
                  </strong>
                  <span className="muted">
                    {mov.hora_inicio} → {mov.hora_fin}
                    {inst ? ` · ${inst.muelle}` : ''}
                  </span>
                  {orden?.imprevisto_tipo ? (
                    <span className="badge danger">{orden.imprevisto_tipo}</span>
                  ) : (
                    <span className="badge success">Completado</span>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      ) : null}
    </div>
  )
}
