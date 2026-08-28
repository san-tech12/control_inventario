import { useMemo, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useDataStore } from '../../data/DataStore'
import type { LoteProducto } from '../../data/types'
import { labelTarima } from '../../data/tarimas'

function badgeEstado(estado: string) {
  if (estado === 'ubicado') return { className: 'success', label: 'Ubicado' }
  if (estado === 'por_ubicar')
    return { className: 'warning', label: 'En Almacén · por ubicar' }
  return { className: 'neutral', label: 'En cierre' }
}

/** 0 = pendiente etiquetar · 1 = etiquetada (2º) · 2 = en almacén · 3 = ubicada */
function prioridadLista(lote: LoteProducto | undefined): number {
  if (!lote) return 99
  if (lote.estado_ubicacion === 'en_cierre' && !lote.etiqueta_generada) return 0
  if (lote.estado_ubicacion === 'en_cierre' && lote.etiqueta_generada) return 1
  if (lote.estado_ubicacion === 'por_ubicar') return 2
  return 3
}

export function ProduccionesPage() {
  const {
    data,
    addMermaProduccion,
    definirCaducidadLote,
    liberarProduccionAAlmacen,
  } = useDataStore()
  const today = new Date().toISOString().slice(0, 10)
  const delDia = useMemo(() => {
    const loteDe = (id_produccion: number) =>
      data.lotesProducto.find((l) => l.id_produccion === id_produccion)
    return data.producciones
      .filter((p) => p.fecha === today)
      .sort((a, b) => {
        const pa = prioridadLista(loteDe(a.id_produccion))
        const pb = prioridadLista(loteDe(b.id_produccion))
        if (pa !== pb) return pa - pb
        return b.id_produccion - a.id_produccion
      })
  }, [data.producciones, data.lotesProducto, today])
  const enCierre = data.lotesProducto.filter(
    (l) => l.estado_ubicacion === 'en_cierre',
  )
  const porUbicar = data.lotesProducto.filter(
    (l) => l.estado_ubicacion === 'por_ubicar',
  )

  const [abiertoId, setAbiertoId] = useState<number | null>(
    enCierre[0]?.id_produccion ?? null,
  )
  const [mermaCant, setMermaCant] = useState(0)
  const [mermaMotivo, setMermaMotivo] = useState('Tacos quemados')
  const [caducidad, setCaducidad] = useState('2026-08-10')
  const [msg, setMsg] = useState('')
  const [error, setError] = useState('')

  function toggleCierre(id: number) {
    setAbiertoId((prev) => (prev === id ? null : id))
    setMsg('')
    setError('')
  }

  async function onMerma(e: FormEvent, id_produccion: number) {
    e.preventDefault()
    setError('')
    setMsg('')
    const result = await addMermaProduccion({
      id_produccion,
      cantidad: mermaCant,
      motivo: mermaMotivo,
    })
    if (!result.ok) {
      setError(result.error)
      return
    }
    setMsg(
      mermaCant === 0
        ? 'Sin merma. Siguiente: define caducidad del lote.'
        : 'Merma registrada. Siguiente: define caducidad del lote.',
    )
  }

  async function onCaducidad(e: FormEvent, id_lote_producto: number) {
    e.preventDefault()
    setError('')
    setMsg('')
    const result = await definirCaducidadLote({
      id_lote_producto,
      fecha_caducidad: caducidad,
    })
    if (!result.ok) {
      setError(result.error)
      return
    }
    setMsg('Caducidad guardada. Ya puedes generar la etiqueta.')
  }

  async function onLiberar(id_lote_producto: number) {
    setError('')
    setMsg('')
    const result = await liberarProduccionAAlmacen({ id_lote_producto })
    if (!result.ok) {
      setError(result.error)
      return
    }
    setMsg(
      `LP-${id_lote_producto} liberado a Almacén. Ya pueden asignar anaquel.`,
    )
    setAbiertoId(null)
  }

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1>Producciones del día</h1>
          <p>Merma → caducidad → etiqueta → Almacén; pendientes de etiquetar primero.</p>
        </div>
        <div className="row">
          <Link to="/produccion/nueva" className="btn btn-primary">
            Nueva producción
          </Link>
          <Link to="/produccion/productos" className="btn btn-nav">
            Guisos / recetas
          </Link>
        </div>
      </div>

      {enCierre.length > 0 ? (
        <div className="alert warning" style={{ marginBottom: '1rem' }}>
          {enCierre.length} lote(s) en cierre. Completa merma → caducidad →
          etiqueta → Listo para Almacén.
        </div>
      ) : null}
      {porUbicar.length > 0 ? (
        <div className="alert info" style={{ marginBottom: '1rem' }}>
          {porUbicar.length} lote(s) ya en Almacén (por ubicar):{' '}
          {porUbicar.map((l, i) => (
            <span key={l.id_lote_producto}>
              {i > 0 ? ', ' : ''}
              <Link
                className="linkish"
                to={`/produccion/lote/${l.id_lote_producto}`}
              >
                LP-{l.id_lote_producto}
              </Link>
            </span>
          ))}
        </div>
      ) : null}

      {error ? <div className="alert danger">{error}</div> : null}
      {msg ? <div className="alert success">{msg}</div> : null}

      {delDia.length === 0 ? (
        <div className="empty">
          Aún no hay producciones registradas hoy.{' '}
          <Link className="linkish" to="/produccion/nueva">
            Revisar insumos y registrar
          </Link>
        </div>
      ) : (
        <div className="stack" style={{ gap: '1rem' }}>
          {delDia.map((p) => {
            const prod = data.productos.find(
              (x) => x.id_producto === p.id_producto,
            )
            const user = data.usuarios.find(
              (u) => u.id_usuario === p.id_usuario,
            )
            const lotes = data.lotesProducto.filter(
              (l) => l.id_produccion === p.id_produccion,
            )
            const lote = lotes[0]
            const consumos = data.consumosProduccion.filter(
              (c) => c.id_produccion === p.id_produccion,
            )
            const mermas = data.mermas.filter(
              (m) => m.id_produccion === p.id_produccion,
            )
            const abierto = abiertoId === p.id_produccion
            const enCierreLote = lote?.estado_ubicacion === 'en_cierre'
            const pasoMerma = enCierreLote && lote && !lote.merma_revisada
            const pasoCaducidad =
              enCierreLote &&
              lote &&
              lote.merma_revisada &&
              !lote.fecha_caducidad
            const pasoEtiqueta =
              enCierreLote &&
              lote &&
              lote.merma_revisada &&
              !!lote.fecha_caducidad &&
              !lote.etiqueta_generada
            const pasoLiberar =
              enCierreLote &&
              lote &&
              lote.merma_revisada &&
              !!lote.fecha_caducidad &&
              lote.etiqueta_generada

            return (
              <section key={p.id_produccion} className="card stack">
                <div
                  className="row"
                  style={{
                    justifyContent: 'space-between',
                    alignItems: 'flex-start',
                    flexWrap: 'wrap',
                    gap: '0.75rem',
                  }}
                >
                  <div>
                    <h2 style={{ margin: 0 }}>
                      PR-{p.id_produccion} · {prod?.nombre}
                    </h2>
                    <p style={{ margin: '0.35rem 0 0' }}>
                      Planeado: {p.cantidad_producida} u.
                      {lote ? (
                        <>
                          {' '}
                          · Lote LP-{lote.id_lote_producto}:{' '}
                          {lote.cantidad_disponible} u.
                          {lote.fecha_caducidad
                            ? ` · cad ${lote.fecha_caducidad}`
                            : ' · cad pendiente'}
                        </>
                      ) : null}
                      {user ? <> · {user.nombre}</> : null}
                    </p>
                    {lote ? (
                      <span
                        className={`badge ${badgeEstado(lote.estado_ubicacion).className}`}
                        style={{ marginTop: '0.35rem' }}
                      >
                        {(() => {
                          const b = badgeEstado(lote.estado_ubicacion)
                          if (lote.estado_ubicacion === 'ubicado') {
                            const tarima = data.tarimas.find(
                              (t) => t.id_tarima === lote.id_tarima,
                            )
                            return (
                              labelTarima(tarima, null, { short: true }) ||
                              b.label
                            )
                          }
                          if (pasoMerma) return 'En cierre · paso 1 merma'
                          if (pasoCaducidad)
                            return 'En cierre · paso 2 caducidad'
                          if (pasoEtiqueta)
                            return 'En cierre · paso 3 etiqueta'
                          if (pasoLiberar)
                            return 'Etiquetada · liberar a Almacén'
                          return b.label
                        })()}
                      </span>
                    ) : null}
                  </div>
                  <div className="row">
                    {lote && lote.etiqueta_generada ? (
                      <Link
                        to={`/produccion/lote/${lote.id_lote_producto}`}
                        className="btn btn-nav"
                      >
                        Ver etiqueta
                      </Link>
                    ) : null}
                    {enCierreLote ? (
                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={() => toggleCierre(p.id_produccion)}
                      >
                        {abierto ? 'Ocultar cierre' : 'Cerrar jornada'}
                      </button>
                    ) : null}
                  </div>
                </div>

                {abierto && lote && enCierreLote ? (
                  <div className="stack" style={{ marginTop: '0.5rem' }}>
                    <div>
                      <h3 style={{ margin: '0 0 0.5rem' }}>
                        Insumos consumidos
                      </h3>
                      {consumos.length === 0 ? (
                        <p className="muted" style={{ margin: 0 }}>
                          Sin detalle de consumos.
                        </p>
                      ) : (
                        <div className="table-wrap">
                          <table className="data">
                            <thead>
                              <tr>
                                <th>Insumo</th>
                                <th>Lote</th>
                                <th>Cantidad</th>
                              </tr>
                            </thead>
                            <tbody>
                              {consumos.map((c) => {
                                const li = data.lotesInsumo.find(
                                  (l) => l.id_lote_insumo === c.id_lote_insumo,
                                )
                                const ing = li
                                  ? data.ingredientes.find(
                                      (i) =>
                                        i.id_ingrediente === li.id_ingrediente,
                                    )
                                  : null
                                return (
                                  <tr key={c.id_consumo}>
                                    <td>{ing?.nombre ?? '—'}</td>
                                    <td className="mono">
                                      LI-{c.id_lote_insumo}
                                    </td>
                                    <td>
                                      {c.cantidad_consumida}
                                      {ing?.unidad_medida
                                        ? ` ${ing.unidad_medida}`
                                        : ''}
                                    </td>
                                  </tr>
                                )
                              })}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>

                    {pasoMerma ? (
                      <form
                        className="stack"
                        onSubmit={(e) => onMerma(e, p.id_produccion)}
                      >
                        <h3 style={{ margin: 0 }}>1 · Merma</h3>
                        <p className="muted" style={{ margin: 0 }}>
                          Indica unidades malas (0 si no hubo merma) antes de
                          fijar caducidad y etiqueta.
                        </p>
                        <div className="form-grid">
                          <div className="field">
                            <label>Cantidad a descontar</label>
                            <input
                              type="number"
                              min={0}
                              max={lote.cantidad_disponible}
                              value={mermaCant}
                              onChange={(e) =>
                                setMermaCant(Number(e.target.value))
                              }
                            />
                          </div>
                          <div className="field">
                            <label>Motivo (si hay merma)</label>
                            <input
                              value={mermaMotivo}
                              onChange={(e) => setMermaMotivo(e.target.value)}
                              disabled={mermaCant === 0}
                            />
                          </div>
                        </div>
                        <button type="submit" className="btn btn-primary">
                          Confirmar merma
                        </button>
                      </form>
                    ) : null}

                    {pasoCaducidad ? (
                      <form
                        className="stack"
                        onSubmit={(e) => onCaducidad(e, lote.id_lote_producto)}
                      >
                        <h3 style={{ margin: 0 }}>2 · Caducidad del lote</h3>
                        <p className="muted" style={{ margin: 0 }}>
                          Cantidad buena: {lote.cantidad_disponible} u.
                          {mermas.length > 0
                            ? ` · Merma: ${mermas.map((m) => m.cantidad).join('+')} u.`
                            : ' · Sin merma.'}
                        </p>
                        <div className="field">
                          <label>Fecha de caducidad</label>
                          <input
                            type="date"
                            value={caducidad}
                            onChange={(e) => setCaducidad(e.target.value)}
                            required
                          />
                        </div>
                        <button type="submit" className="btn btn-primary">
                          Guardar caducidad
                        </button>
                      </form>
                    ) : null}

                    {pasoEtiqueta ? (
                      <div className="stack">
                        <h3 style={{ margin: 0 }}>3 · Generar etiqueta</h3>
                        <p className="muted" style={{ margin: 0 }}>
                          LP-{lote.id_lote_producto} · {lote.cantidad_disponible}{' '}
                          u. · caduca {lote.fecha_caducidad}. Al abrirla, esta
                          producción pasa a segundo lugar en la lista.
                        </p>
                        <div className="form-actions">
                          <Link
                            to={`/produccion/lote/${lote.id_lote_producto}`}
                            className="btn btn-primary"
                          >
                            Generar / imprimir etiqueta
                          </Link>
                        </div>
                      </div>
                    ) : null}

                    {pasoLiberar ? (
                      <div className="stack">
                        <h3 style={{ margin: 0 }}>
                          4 · Etiquetada · liberar a Almacén
                        </h3>
                        <p className="muted" style={{ margin: 0 }}>
                          LP-{lote.id_lote_producto} · {lote.cantidad_disponible}{' '}
                          u. · caduca {lote.fecha_caducidad}
                        </p>
                        <div className="form-actions">
                          <Link
                            to={`/produccion/lote/${lote.id_lote_producto}`}
                            className="btn btn-nav"
                          >
                            Reimprimir etiqueta
                          </Link>
                          <button
                            type="button"
                            className="btn btn-primary"
                            onClick={() => onLiberar(lote.id_lote_producto)}
                            disabled={lote.cantidad_disponible <= 0}
                          >
                            Listo para Almacén
                          </button>
                        </div>
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </section>
            )
          })}
        </div>
      )}
    </div>
  )
}
