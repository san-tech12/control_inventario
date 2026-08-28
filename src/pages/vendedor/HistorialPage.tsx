import { useMemo, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { FlujoPasoBanner } from '../../components/FlujoPasoBanner'
import { ListFilter } from '../../components/ListFilter'
import { useDataStore } from '../../data/DataStore'
import { OrdenBadge } from '../../components/StatusBadge'
import {
  formatoPagoOrden,
  formatMoneyMx,
  labelEstadoPagoOrden,
} from '../../data/ordenPago'
import { matchesSearch } from '../../utils/search'

export function HistorialPage() {
  const { data } = useDataStore()
  const location = useLocation()
  const createdId = (location.state as { createdId?: number } | null)?.createdId
  const [q, setQ] = useState('')
  const [chip, setChip] = useState('all')

  const ordenes = useMemo(() => {
    return [...data.ordenesCarga]
      .reverse()
      .filter((o) => {
        if (chip === 'por_pagar' && o.estado_pago !== 'por_pagar') return false
        if (chip === 'credito' && o.estado_pago !== 'credito') return false
        if (chip === 'pagada' && o.estado_pago !== 'pagada') return false
        const dist = data.distribuidores.find(
          (d) => d.id_distribuidor === o.id_distribuidor,
        )
        return matchesSearch(
          q,
          `OV-${o.id_orden_carga}`,
          o.id_orden_carga,
          dist?.nombre,
          o.estado,
          o.estado_pago,
          o.fecha,
          o.condiciones_credito,
        )
      })
  }, [data.ordenesCarga, data.distribuidores, q, chip])

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1>Historial de órdenes</h1>
          <p>Seguimiento de órdenes de venta y su estado logístico.</p>
        </div>
      </div>

      <FlujoPasoBanner
        paso={1}
        titulo="OV enviada a Admin"
        detalle="Cierra sesión e entra como ana.admin → Ingresos · clientes (cobro o crédito)."
      />

      {createdId ? (
        <div className="alert success">
          OV-{createdId} creada · por autorizar. Admin confirma cobro o autoriza
          crédito.
        </div>
      ) : null}

      <ListFilter
        value={q}
        onChange={setQ}
        placeholder="Buscar OV, cliente o estado…"
        chips={[
          { id: 'all', label: 'Todas' },
          { id: 'por_pagar', label: 'Por autorizar' },
          { id: 'credito', label: 'Crédito' },
          { id: 'pagada', label: 'Pagadas' },
        ]}
        chip={chip}
        onChipChange={setChip}
        resultCount={ordenes.length}
        totalCount={data.ordenesCarga.length}
      />

      <div className="table-wrap">
        <table className="data">
          <thead>
            <tr>
              <th>Orden</th>
              <th>Distribuidor</th>
              <th>Fecha</th>
              <th>Pago</th>
              <th>Estado</th>
              <th>Soporte</th>
              <th>Total</th>
            </tr>
          </thead>
          <tbody>
            {ordenes.length === 0 ? (
              <tr>
                <td colSpan={7} className="muted">
                  Sin resultados.
                </td>
              </tr>
            ) : (
              ordenes.map((o) => {
                const dist = data.distribuidores.find(
                  (d) => d.id_distribuidor === o.id_distribuidor,
                )
                const formato = formatoPagoOrden(data, o.id_orden_carga)
                return (
                  <tr key={o.id_orden_carga}>
                    <td className="mono">OV-{o.id_orden_carga}</td>
                    <td>{dist?.nombre}</td>
                    <td>{o.fecha}</td>
                    <td>
                      <span
                        className={`badge ${
                          o.estado_pago === 'pagada'
                            ? 'success'
                            : o.estado_pago === 'credito'
                              ? 'neutral'
                              : 'warning'
                        }`}
                      >
                        {labelEstadoPagoOrden(o.estado_pago)}
                      </span>
                    </td>
                    <td>
                      <OrdenBadge estado={o.estado} />
                    </td>
                    <td>
                      {o.soporte_nombre ? (
                        <span className="badge neutral">Adjunto</span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="mono">
                      {formatMoneyMx(formato.totalImporte)}
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
