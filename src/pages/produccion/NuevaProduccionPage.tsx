import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../../auth/AuthContext'
import { useDataStore } from '../../data/DataStore'
import { sugerirCantidadProduccion } from '../../data/reposicion'

export function NuevaProduccionPage() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const { data, createProduccion } = useDataStore()
  const productosActivos = data.productos.filter(
    (p) =>
      p.activo &&
      p.tipo_producto === 'guiso' &&
      data.recetas.some((r) => r.id_producto === p.id_producto),
  )
  const [idProducto, setIdProducto] = useState(
    productosActivos[0]?.id_producto ?? 0,
  )
  const [cantidad, setCantidad] = useState(0)
  const [error, setError] = useState('')

  const sugerencia = useMemo(
    () =>
      idProducto > 0
        ? sugerirCantidadProduccion(data, idProducto)
        : null,
    [data, idProducto],
  )

  useEffect(() => {
    if (idProducto > 0) {
      setCantidad(sugerirCantidadProduccion(data, idProducto).sugerido)
    }
    // Solo al cambiar de guiso; si el usuario edita, no pisar.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intencional
  }, [idProducto])

  const validacion = useMemo(() => {
    const receta = data.recetas.filter((r) => r.id_producto === idProducto)
    return receta.map((r) => {
      const ing = data.ingredientes.find(
        (i) => i.id_ingrediente === r.id_ingrediente,
      )
      const requerido = r.cantidad_requerida * cantidad
      const disponible = data.lotesInsumo
        .filter((l) => l.id_ingrediente === r.id_ingrediente)
        .reduce((s, l) => s + l.cantidad_disponible, 0)
      return {
        nombre: ing?.nombre ?? '—',
        requerido,
        disponible,
        ok: cantidad <= 0 ? true : disponible >= requerido,
      }
    })
  }, [data, idProducto, cantidad])

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (!user) return
    if (cantidad < 1) {
      setError('Indica una cantidad mayor a 0')
      return
    }
    const result = await createProduccion({
      id_producto: idProducto,
      id_usuario: user.id_usuario,
      cantidad_producida: cantidad,
    })
    if (!result.ok) {
      setError(result.error)
      return
    }
    navigate('/produccion')
  }

  const insumosOk =
    cantidad >= 1 && validacion.length > 0 && validacion.every((v) => v.ok)

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1>Nueva producción</h1>
          <p>Cantidad sugerida e insumos; caducidad y etiqueta van en el cierre del día.</p>
        </div>
      </div>

      {productosActivos.length === 0 ? (
        <div className="alert warning" style={{ marginBottom: '1rem' }}>
          No hay guisos activos con receta.{' '}
          <Link className="linkish" to="/produccion/productos">
            Crear guiso / receta
          </Link>
        </div>
      ) : null}

      <form className="card stack" onSubmit={onSubmit}>
        <div className="form-grid">
          <div className="field">
            <label>Producto / guiso</label>
            <select
              value={idProducto}
              onChange={(e) => setIdProducto(Number(e.target.value))}
              disabled={productosActivos.length === 0}
            >
              {productosActivos.map((p) => (
                <option key={p.id_producto} value={p.id_producto}>
                  {p.nombre}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label>Cantidad a producir</label>
            <input
              type="number"
              min={0}
              value={cantidad}
              onChange={(e) => setCantidad(Number(e.target.value))}
            />
          </div>
        </div>

        {sugerencia ? (
          <div
            className={`alert ${sugerencia.sugerido > 0 ? 'info' : 'success'}`}
            style={{ margin: 0 }}
          >
            <strong>Sugerido: {sugerencia.sugerido} u.</strong>
            <br />
            Stock vendible {sugerencia.stock_ubicado} · Pedidos abiertos{' '}
            {sugerencia.pedidos_abiertos} · En pipeline (cierre/ubicar){' '}
            {sugerencia.en_pipeline} · Objetivo piso{' '}
            {sugerencia.objetivo_minimo}
            <br />
            <span className="muted">{sugerencia.detalle}</span>
            {cantidad !== sugerencia.sugerido ? (
              <>
                <br />
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  style={{ marginTop: '0.5rem' }}
                  onClick={() => setCantidad(sugerencia.sugerido)}
                >
                  Usar sugerido ({sugerencia.sugerido})
                </button>
              </>
            ) : null}
          </div>
        ) : null}

        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>Insumo</th>
                <th>Requerido</th>
                <th>Disponible</th>
                <th>Estado</th>
              </tr>
            </thead>
            <tbody>
              {validacion.map((v) => (
                <tr key={v.nombre}>
                  <td>{v.nombre}</td>
                  <td>{v.requerido.toFixed(2)}</td>
                  <td>{v.disponible.toFixed(2)}</td>
                  <td>
                    <span
                      className={`badge ${
                        cantidad < 1
                          ? 'neutral'
                          : v.ok
                            ? 'success'
                            : 'danger'
                      }`}
                    >
                      {cantidad < 1
                        ? '—'
                        : v.ok
                          ? 'OK'
                          : 'Insuficiente'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {error ? <div className="alert error">{error}</div> : null}
        <div className="form-actions">
          <button
            type="submit"
            className="btn btn-primary"
            disabled={productosActivos.length === 0 || !insumosOk}
          >
            Registrar producción
          </button>
          <Link to="/produccion" className="btn btn-nav">
            Cancelar
          </Link>
        </div>
      </form>
    </div>
  )
}
