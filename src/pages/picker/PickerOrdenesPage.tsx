import { Link } from 'react-router-dom'
import { useMemo } from 'react'
import { useDataStore } from '../../data/DataStore'
import { InventoryTable } from '../../components/InventoryTable'
import { FlujoPasoBanner } from '../../components/FlujoPasoBanner'
import { stockProductoDisponible } from '../../data/reposicion'

export function PickerOrdenesPage() {
  const { data } = useDataStore()
  const pendientes = data.ordenesCarga.filter(
    (o) => o.estado === 'Pendiente de surtido',
  )
  const enProceso = data.ordenesCarga.filter((o) =>
    ['En surtido', 'En traslado', 'Cargada'].includes(o.estado),
  )

  const inventoryRows = useMemo(
    () =>
      data.productos
        .filter((p) => p.activo)
        .map((p) => {
          const stock = stockProductoDisponible(data, p.id_producto)
          const esEmpaque = /serville|empaque|salsa/i.test(
            p.nombre + p.descripcion,
          )
          return {
            id: p.id_producto,
            producto: p.nombre,
            categoria: esEmpaque ? 'Empaque' : 'Guiso',
            stock,
          }
        }),
    [data],
  )

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1>Órdenes por surtir</h1>
          <p>Confirma el plan FEFO; al guardar se asigna montacargas.</p>
        </div>
      </div>

      <FlujoPasoBanner
        paso={3}
        titulo="Surtir la OV cobrada"
        detalle="Aparece cuando Admin confirma cobro. Siguiente: miguel.monta lleva anaquel → muelle."
      />

      {pendientes.length === 0 ? (
        <div className="empty">
          No hay OV por surtir. Cuando Admin confirme el cobro, el plan FEFO
          aparece aquí automáticamente.
        </div>
      ) : (
        <div className="touch-cards">
          {pendientes.map((orden) => {
            const dist = data.distribuidores.find(
              (d) => d.id_distribuidor === orden.id_distribuidor,
            )
            const sols = data.solicitudesCarga.filter(
              (s) => s.id_orden_carga === orden.id_orden_carga,
            )
            return (
              <article className="touch-card" key={orden.id_orden_carga}>
                <div className="row" style={{ justifyContent: 'space-between' }}>
                  <strong style={{ fontSize: '1.15rem' }}>
                    OV-{orden.id_orden_carga}
                  </strong>
                  <span className="badge warning">Por surtir</span>
                </div>

                <div>
                  <div className="dim" style={{ fontSize: '0.8rem' }}>
                    Distribuidor
                  </div>
                  <div style={{ fontWeight: 700 }}>{dist?.nombre ?? '—'}</div>
                </div>

                <div className="stack" style={{ gap: 6 }}>
                  <div className="dim" style={{ fontSize: '0.8rem' }}>
                    Solicitud
                  </div>
                  {sols.map((s) => {
                    const p = data.productos.find(
                      (x) => x.id_producto === s.id_producto,
                    )
                    return (
                      <div
                        key={s.id_solicitud}
                        className="row"
                        style={{
                          justifyContent: 'space-between',
                          padding: '8px 10px',
                          borderRadius: 10,
                          background: 'var(--bg)',
                        }}
                      >
                        <span>{p?.nombre}</span>
                        <strong>{s.cantidad} u.</strong>
                      </div>
                    )
                  })}
                </div>

                <Link
                  className="btn btn-nav"
                  to={`/picker/ordenes/${orden.id_orden_carga}`}
                >
                  Surtir ahora
                </Link>
              </article>
            )
          })}
        </div>
      )}

      {enProceso.length > 0 ? (
        <div className="card stack">
          <h2>Ya surtidas / en proceso</h2>
          <div className="touch-cards">
            {enProceso.map((o) => (
              <div
                key={o.id_orden_carga}
                className="touch-card"
                style={{ borderTopColor: 'var(--success)' }}
              >
                <strong>OV-{o.id_orden_carga}</strong>
                <span className="badge success">{o.estado}</span>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      <details className="details-panel">
        <summary>Ver stock disponible (InventoryTable)</summary>
        <div className="details-body">
          <InventoryTable
            rows={inventoryRows}
            title="Inventario disponible"
            subtitle="Consulta rápida de stock · no interrumpe el surtido"
          />
        </div>
      </details>
    </div>
  )
}
