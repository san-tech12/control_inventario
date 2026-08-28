import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ListFilter } from '../../components/ListFilter'
import { useDataStore } from '../../data/DataStore'
import {
  esAccesorio,
  loteProductoEnStock,
  stockProductoDisponible,
} from '../../data/reposicion'
import { matchesSearch } from '../../utils/search'

export function CatalogoPage() {
  const { data } = useDataStore()
  const [q, setQ] = useState('')
  const [chip, setChip] = useState('all')

  const activos = useMemo(
    () => data.productos.filter((p) => p.activo),
    [data.productos],
  )

  const filtrados = useMemo(() => {
    return activos.filter((p) => {
      const accesorio = esAccesorio(p)
      if (chip === 'guiso' && accesorio) return false
      if (chip === 'accesorio' && !accesorio) return false
      return matchesSearch(
        q,
        p.nombre,
        p.descripcion,
        accesorio ? 'accesorio' : 'guiso',
      )
    })
  }, [activos, q, chip])

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1>Catálogo disponible</h1>
          <p>Guisos (producción) y accesorios (canasta/anafre desde insumos).</p>
        </div>
        <Link to="/vendedor/nueva-orden" className="btn btn-primary">
          Generar orden de venta
        </Link>
      </div>

      <ListFilter
        value={q}
        onChange={setQ}
        placeholder="Buscar producto…"
        chips={[
          { id: 'all', label: 'Todos' },
          { id: 'guiso', label: 'Guisos' },
          { id: 'accesorio', label: 'Accesorios' },
        ]}
        chip={chip}
        onChipChange={setChip}
        resultCount={filtrados.length}
        totalCount={activos.length}
      />

      {filtrados.length === 0 ? (
        <div className="empty">Sin resultados.</div>
      ) : (
        <div className="card-grid">
          {filtrados.map((p) => {
            const stock = stockProductoDisponible(data, p.id_producto)
            const accesorio = esAccesorio(p)
            const proxima = accesorio
              ? null
              : [...data.lotesProducto]
                  .filter(
                    (l) =>
                      l.id_producto === p.id_producto && loteProductoEnStock(l),
                  )
                  .sort((a, b) =>
                    (a.fecha_caducidad ?? '').localeCompare(
                      b.fecha_caducidad ?? '',
                    ),
                  )[0]
            const ing = accesorio
              ? data.ingredientes.find(
                  (i) => i.id_ingrediente === p.id_ingrediente_origen,
                )
              : null
            return (
              <div className="kpi" key={p.id_producto}>
                <div className="label">
                  <span className={`badge ${accesorio ? 'neutral' : 'success'}`}>
                    {accesorio ? 'Accesorio' : 'Guiso'}
                  </span>{' '}
                  {accesorio && stock <= 0 ? (
                    <span className="badge danger">
                      Sin stock / pendiente compra
                    </span>
                  ) : null}{' '}
                  {p.descripcion}
                </div>
                <div className="value" style={{ fontSize: '1.35rem' }}>
                  {p.nombre}
                </div>
                <div className="hint">
                  {stock} disponibles · mayoreo ${p.precio_mayoreo} · menudeo ${p.precio_menudeo}
                  {proxima ? ` · caduca ${proxima.fecha_caducidad}` : ''}
                  {accesorio && ing
                    ? ` · stock desde insumo ${ing.tipo}`
                    : ''}
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
