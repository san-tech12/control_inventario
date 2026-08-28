import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../auth/AuthContext'
import { TarimaDestinoField } from '../../components/TarimaDestinoField'
import { useDataStore } from '../../data/DataStore'
import { sugerirTarimaProducto } from '../../data/reposicion'
import { labelTarima } from '../../data/tarimas'

export function UbicarProduccionPage() {
  const { user } = useAuth()
  const { data, confirmarUbicacionProduccion } = useDataStore()
  const [msg, setMsg] = useState('')
  const [error, setError] = useState('')
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [idTarima, setIdTarima] = useState(0)

  const pendientes = useMemo(
    () =>
      data.lotesProducto
        .filter((l) => l.estado_ubicacion === 'por_ubicar')
        .sort((a, b) => b.id_lote_producto - a.id_lote_producto),
    [data.lotesProducto],
  )

  const lote =
    pendientes.find((l) => l.id_lote_producto === selectedId) ??
    pendientes[0] ??
    null

  useEffect(() => {
    if (!lote) return
    setSelectedId(lote.id_lote_producto)
    const sug = sugerirTarimaProducto(data, lote.id_producto)
    setIdTarima(
      lote.id_tarima ??
        sug?.id_tarima ??
        data.tarimas.find((t) => t.estado === 'disponible')?.id_tarima ??
        data.tarimas[0]?.id_tarima ??
        0,
    )
  }, [lote?.id_lote_producto, data])

  async function confirmar() {
    if (!user || !lote) return
    setError('')
    setMsg('')
    if (!idTarima) {
      setError('Elige bodega / anaquel para ubicar el lote')
      return
    }
    const result = await confirmarUbicacionProduccion({
      id_lote_producto: lote.id_lote_producto,
      id_tarima: idTarima,
      id_usuario: user.id_usuario,
    })
    if (!result.ok) {
      setError(result.error)
      return
    }
    const tarima = data.tarimas.find((t) => t.id_tarima === idTarima)
    const bodega = tarima
      ? data.bodegas.find((b) => b.id_bodega === tarima.id_bodega)
      : null
    setMsg(
      `LP-${lote.id_lote_producto} ubicado por ${user.nombre} en ${labelTarima(tarima, bodega)}. Stock liberado.`,
    )
    setSelectedId(null)
  }

  if (pendientes.length === 0) {
    return (
      <div className="page">
        <div className="page-header">
          <div>
            <h1>Por ubicar (producción)</h1>
            <p>Sin producciones por acomodar; aquí asignas anaquel a lotes nuevos.</p>
          </div>
          <Link to="/almacen" className="btn btn-nav">
            Torre
          </Link>
        </div>
        {msg ? <div className="alert success">{msg}</div> : null}
        <div className="empty">Sin producciones por acomodar.</div>
      </div>
    )
  }

  const prod = lote
    ? data.productos.find((p) => p.id_producto === lote.id_producto)
    : null

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1>Por ubicar (producción)</h1>
          <p>Elige bodega y anaquel; hasta confirmar no es stock vendible.</p>
        </div>
        <Link to="/almacen" className="btn btn-nav">
          Torre
        </Link>
      </div>

      {error ? <div className="alert danger">{error}</div> : null}
      {msg ? <div className="alert success">{msg}</div> : null}

      <div className="table-wrap" style={{ marginBottom: '1rem' }}>
        <table className="data">
          <thead>
            <tr>
              <th>Lote</th>
              <th>Producto</th>
              <th>Cantidad</th>
              <th>Caducidad</th>
              <th>Estado</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {pendientes.map((l) => {
              const p = data.productos.find((x) => x.id_producto === l.id_producto)
              return (
                <tr key={l.id_lote_producto}>
                  <td className="mono">LP-{l.id_lote_producto}</td>
                  <td>{p?.nombre}</td>
                  <td>{l.cantidad_disponible} u.</td>
                  <td>{l.fecha_caducidad}</td>
                  <td>
                    <span className="badge warning">Por recoger / ubicar</span>
                  </td>
                  <td>
                    <button
                      type="button"
                      className={`btn btn-sm ${
                        lote?.id_lote_producto === l.id_lote_producto
                          ? 'btn-primary'
                          : 'btn-ghost'
                      }`}
                      onClick={() => setSelectedId(l.id_lote_producto)}
                    >
                      Ubicar
                    </button>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      {lote ? (
        <section className="card stack">
          <div>
            <h2 style={{ margin: 0 }}>
              Asignar anaquel · LP-{lote.id_lote_producto} · {prod?.nombre}
            </h2>
            <p style={{ margin: '0.35rem 0 0' }}>
              {lote.cantidad_disponible} u. · caduca {lote.fecha_caducidad}
              {user ? (
                <>
                  <br />
                  Registrará: <strong>{user.nombre}</strong>
                </>
              ) : null}
            </p>
          </div>

          <TarimaDestinoField
            value={idTarima}
            onChange={setIdTarima}
            idProducto={lote.id_producto}
            autoSugerir
          />

          <div className="form-actions">
            <button type="button" className="btn btn-primary" onClick={confirmar}>
              Confirmar ubicación
            </button>
          </div>
        </section>
      ) : null}
    </div>
  )
}
