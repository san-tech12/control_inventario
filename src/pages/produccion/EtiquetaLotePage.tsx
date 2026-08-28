import { useEffect } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useDataStore } from '../../data/DataStore'
import { labelTarima } from '../../data/tarimas'
import './EtiquetaLotePage.css'

export function EtiquetaLotePage() {
  const { id } = useParams()
  const { data, marcarEtiquetaGenerada } = useDataStore()
  const lote = data.lotesProducto.find(
    (l) => l.id_lote_producto === Number(id),
  )

  useEffect(() => {
    if (!lote?.fecha_caducidad || lote.etiqueta_generada) return
    void marcarEtiquetaGenerada({ id_lote_producto: lote.id_lote_producto })
  }, [
    lote?.id_lote_producto,
    lote?.fecha_caducidad,
    lote?.etiqueta_generada,
    marcarEtiquetaGenerada,
  ])

  if (!lote) {
    return <div className="empty">Lote no encontrado</div>
  }

  const prod = data.productos.find((p) => p.id_producto === lote.id_producto)
  const tarima =
    lote.id_tarima != null
      ? data.tarimas.find((t) => t.id_tarima === lote.id_tarima)
      : null
  const bodega = tarima
    ? data.bodegas.find((b) => b.id_bodega === tarima.id_bodega)
    : null
  const produccion = data.producciones.find(
    (p) => p.id_produccion === lote.id_produccion,
  )
  const responsable = produccion
    ? data.usuarios.find((u) => u.id_usuario === produccion.id_usuario)
    : null
  const ubicador = lote.id_usuario_ubicacion
    ? data.usuarios.find((u) => u.id_usuario === lote.id_usuario_ubicacion)
    : null
  const etiquetaBahia =
    lote.estado_ubicacion === 'ubicado' && tarima
      ? labelTarima(tarima, bodega)
      : null

  const estadoBadge =
    lote.estado_ubicacion === 'ubicado'
      ? { className: 'success', label: 'Ubicado' }
      : lote.estado_ubicacion === 'por_ubicar'
        ? { className: 'warning', label: 'Por ubicar' }
        : { className: 'neutral', label: 'En cierre' }

  const ayuda =
    lote.estado_ubicacion === 'en_cierre'
      ? 'Cierre del día: imprime y pega en la canasta. Luego libera a Almacén desde Producciones del día.'
      : lote.estado_ubicacion === 'por_ubicar'
        ? 'Lote liberado: Almacén recoge y asigna anaquel.'
        : 'Lote ubicado. El código del anaquel físico debe coincidir con el del sistema.'

  return (
    <div className="page">
      <div className="page-header no-print">
        <div>
          <h1>Etiqueta LP-{lote.id_lote_producto}</h1>
          <p>{ayuda}</p>
        </div>
        <div className="form-actions">
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => window.print()}
          >
            Imprimir etiqueta
          </button>
          <Link to="/produccion" className="btn btn-nav">
            Volver al cierre
          </Link>
        </div>
      </div>

      <article className="etiqueta-lote">
        <header>
          <span className="etiqueta-id">LP-{lote.id_lote_producto}</span>
          <span className={`badge ${estadoBadge.className}`}>
            {estadoBadge.label}
          </span>
        </header>
        <h2>{prod?.nombre ?? 'Producto'}</h2>
        <dl>
          <div>
            <dt>Cantidad</dt>
            <dd>{lote.cantidad_disponible} u.</dd>
          </div>
          <div>
            <dt>Caducidad</dt>
            <dd>{lote.fecha_caducidad ?? 'Pendiente de cierre'}</dd>
          </div>
          <div>
            <dt>Anaquel</dt>
            <dd className="mono">
              {etiquetaBahia ??
                (lote.estado_ubicacion === 'en_cierre'
                  ? 'Pendiente — cierre / Almacén'
                  : 'Pendiente — Almacén asigna')}
            </dd>
          </div>
          <div>
            <dt>Bodega</dt>
            <dd>
              {bodega ? (
                <>
                  <span
                    className="etiqueta-swatch"
                    style={{ background: bodega.color }}
                  />
                  {bodega.nombre} ({bodega.tipo})
                  {bodega.ubicacion ? ` · ${bodega.ubicacion}` : ''}
                </>
              ) : (
                'Pendiente de ubicación'
              )}
            </dd>
          </div>
          <div>
            <dt>Producción</dt>
            <dd>
              PR-{lote.id_produccion}
              {produccion ? ` · ${produccion.fecha}` : ''}
              {responsable ? ` · ${responsable.nombre}` : ''}
            </dd>
          </div>
          <div>
            <dt>Ubicó (almacén)</dt>
            <dd>
              {ubicador
                ? `${ubicador.nombre}${
                    lote.fecha_ubicacion ? ` · ${lote.fecha_ubicacion}` : ''
                  }`
                : lote.estado_ubicacion === 'en_cierre'
                  ? 'Aún en cierre de producción'
                  : 'Pendiente — Almacén recoge y ubica'}
            </dd>
          </div>
        </dl>
        <p className="etiqueta-foot">
          {etiquetaBahia
            ? `Anaquel físico = ${etiquetaBahia}.`
            : lote.estado_ubicacion === 'en_cierre'
              ? 'Tras liberar, Almacén asignará anaquel.'
              : 'Almacén asignará anaquel al confirmar ubicación.'}
        </p>
      </article>
    </div>
  )
}
