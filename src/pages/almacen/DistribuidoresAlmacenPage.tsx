import { Link } from 'react-router-dom'
import { useDataStore } from '../../data/DataStore'
import { labelMuelle, muellesLibres } from '../../data/planCarga'
import type { EstadoOrdenCarga } from '../../data/types'

const ESTADOS_EN_CARGA: EstadoOrdenCarga[] = [
  'Pendiente de surtido',
  'En surtido',
  'En traslado',
  'Cargada',
]

export function DistribuidoresAlmacenPage() {
  const { data } = useDataStore()
  const libres = muellesLibres(data)

  const ovEnCarga = data.ordenesCarga
    .filter((o) => ESTADOS_EN_CARGA.includes(o.estado))
    .sort((a, b) => b.id_orden_carga - a.id_orden_carga)

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1>Muelles y rutas</h1>
          <p>Rampas y OV en carga hoy; el muelle se asigna al despacho de cada OV.</p>
        </div>
        <Link to="/almacen" className="btn btn-nav">
          Volver
        </Link>
      </div>

      <h2 style={{ marginBottom: '0.5rem' }}>1 · Estado de muelles</h2>
      <div className="muelle-grid">
        {data.muelles.map((m) => {
          const bodega = m.id_bodega
            ? data.bodegas.find((b) => b.id_bodega === m.id_bodega)
            : null
          const orden = m.id_orden_carga
            ? data.ordenesCarga.find((o) => o.id_orden_carga === m.id_orden_carga)
            : null
          const dist = orden
            ? data.distribuidores.find(
                (d) => d.id_distribuidor === orden.id_distribuidor,
              )
            : null
          const nivel =
            m.estado === 'libre'
              ? 'ok'
              : m.estado === 'ocupado'
                ? 'busy'
                : 'off'
          return (
            <div key={m.id_muelle} className={`muelle-card muelle-${nivel}`}>
              <div className="muelle-card-top">
                <span
                  className={`badge ${
                    nivel === 'ok'
                      ? 'success'
                      : nivel === 'busy'
                        ? 'warning'
                        : 'neutral'
                  }`}
                >
                  {m.estado === 'libre'
                    ? 'Libre'
                    : m.estado === 'ocupado'
                      ? 'Ocupado'
                      : 'Mantenimiento'}
                </span>
                <strong className="mono">{m.codigo}</strong>
              </div>
              <div className="muelle-card-name">{m.nombre}</div>
              <div className="dim">
                {bodega ? (
                  <>
                    <span
                      style={{
                        display: 'inline-block',
                        width: 8,
                        height: 8,
                        borderRadius: 2,
                        background: bodega.color,
                        marginRight: 6,
                      }}
                    />
                    {bodega.nombre}
                  </>
                ) : (
                  'Sin bodega'
                )}
              </div>
              {m.estado === 'ocupado' && orden ? (
                <div className="muelle-card-meta">
                  OV-{orden.id_orden_carga} · {dist?.nombre ?? 'ruta'}
                  <br />
                  <span className="muted">{orden.estado}</span>
                  <br />
                  <Link to={`/almacen/ordenes/${orden.id_orden_carga}`}>
                    Ver plan →
                  </Link>
                </div>
              ) : m.estado === 'libre' ? (
                <div className="muelle-card-meta dim">
                  Libre · se asigna al publicar el plan de una OV
                </div>
              ) : (
                <div className="muelle-card-meta dim">Fuera de servicio</div>
              )}
            </div>
          )
        })}
      </div>

      <p className="muted" style={{ marginTop: '1rem' }}>
        {libres.length} libre(s) ·{' '}
        {data.muelles.filter((m) => m.estado === 'ocupado').length} ocupado(s)
      </p>

      <h2 style={{ margin: '1.25rem 0 0.5rem' }}>2 · Rutas en carga hoy</h2>
      <p className="muted" style={{ marginTop: 0 }}>
        Órdenes con muelle (o por asignar) en surtido / traslado / muelle.
      </p>
      {ovEnCarga.length === 0 ? (
        <div className="empty">No hay OV en carga ahora.</div>
      ) : (
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>OV</th>
                <th>Ruta / cliente</th>
                <th>Estado</th>
                <th>Muelle de esta carga</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {ovEnCarga.map((o) => {
                const dist = data.distribuidores.find(
                  (d) => d.id_distribuidor === o.id_distribuidor,
                )
                const muelle = o.id_muelle
                  ? data.muelles.find((m) => m.id_muelle === o.id_muelle)
                  : null
                return (
                  <tr key={o.id_orden_carga}>
                    <td className="mono">OV-{o.id_orden_carga}</td>
                    <td>{dist?.nombre ?? '—'}</td>
                    <td>
                      <span className="badge warning">{o.estado}</span>
                    </td>
                    <td>
                      {muelle ? (
                        labelMuelle(muelle)
                      ) : (
                        <span className="badge neutral">
                          Se asigna al publicar plan
                        </span>
                      )}
                    </td>
                    <td>
                      <Link
                        className="btn btn-nav btn-sm"
                        to={`/almacen/ordenes/${o.id_orden_carga}`}
                      >
                        Detalle
                      </Link>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
