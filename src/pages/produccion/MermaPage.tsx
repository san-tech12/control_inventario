import { Link } from 'react-router-dom'
import { useDataStore } from '../../data/DataStore'

/** Historial; el alta de merma de cocina vive en Producciones del día (cierre). */
export function MermaPage() {
  const { data } = useDataStore()
  const mermasProd = data.mermas.filter((m) => m.origen === 'produccion')

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1>Merma de producción</h1>
          <p>Registra merma de cocina al cerrar la jornada en Producciones del día.</p>
        </div>
        <Link to="/produccion" className="btn btn-nav">
          Ir al cierre del día
        </Link>
      </div>

      <div className="card stack">
        <h2>Historial</h2>
        {mermasProd.length === 0 ? (
          <div className="empty">Sin mermas de producción registradas.</div>
        ) : (
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Producción</th>
                  <th>Cantidad</th>
                  <th>Motivo</th>
                </tr>
              </thead>
              <tbody>
                {mermasProd.map((m) => (
                  <tr key={m.id_merma}>
                    <td className="mono">M-{m.id_merma}</td>
                    <td className="mono">
                      {m.id_produccion != null
                        ? `PR-${m.id_produccion}`
                        : '—'}
                    </td>
                    <td>{m.cantidad}</td>
                    <td>{m.motivo}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
