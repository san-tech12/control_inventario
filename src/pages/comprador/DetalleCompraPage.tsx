import { useMemo } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useDataStore } from '../../data/DataStore'
import { useAuth } from '../../auth/AuthContext'
import { PaymentDataReadonly } from '../../components/PaymentDataFields'

const ESTADO_LABEL = {
  pedida: 'Pedida',
  en_transito: 'En tránsito',
  recibida: 'Recibida',
  cancelada: 'Cancelada',
} as const

export function DetalleCompraPage() {
  const { id } = useParams()
  const { user } = useAuth()
  const { data, marcarCompraEnTransito } = useDataStore()
  const compra = data.compras.find((c) => c.id_compra === Number(id))

  const lineas = useMemo(() => {
    if (!compra) return []
    return data.detallesCompra.filter((d) => d.id_compra === compra.id_compra)
  }, [compra, data.detallesCompra])

  const recepciones = useMemo(() => {
    if (!compra) return []
    return lineas.flatMap((d) => {
      const lote = data.lotesInsumo.find(
        (l) => l.id_detalle_compra === d.id_detalle_compra,
      )
      if (!lote) return []
      const mov = data.movimientosInventario.find(
        (m) =>
          m.tipo === 'entrada_insumo' &&
          m.id_lote_insumo === lote.id_lote_insumo,
      )
      const ing = data.ingredientes.find(
        (i) => i.id_ingrediente === d.id_ingrediente,
      )
      const tarima = data.tarimas.find((t) => t.id_tarima === lote.id_tarima)
      const bodega = tarima
        ? data.bodegas.find((b) => b.id_bodega === tarima.id_bodega)
        : null
      return [
        {
          detalle: d,
          lote,
          mov,
          ing,
          tarima,
          bodega,
        },
      ]
    })
  }, [compra, lineas, data])

  const historialInsumos = useMemo(() => {
    if (!compra) return []
    const ids = [...new Set(lineas.map((d) => d.id_ingrediente))]
    return ids.flatMap((idIng) => {
      const ing = data.ingredientes.find((i) => i.id_ingrediente === idIng)
      const lotes = data.lotesInsumo
        .filter((l) => l.id_ingrediente === idIng)
        .map((lote) => {
          const det = data.detallesCompra.find(
            (d) => d.id_detalle_compra === lote.id_detalle_compra,
          )
          const mov = data.movimientosInventario.find(
            (m) =>
              m.tipo === 'entrada_insumo' &&
              m.id_lote_insumo === lote.id_lote_insumo,
          )
          const compraOrigen = det
            ? data.compras.find((c) => c.id_compra === det.id_compra)
            : null
          const tarima = data.tarimas.find((t) => t.id_tarima === lote.id_tarima)
          const bodega = tarima
            ? data.bodegas.find((b) => b.id_bodega === tarima.id_bodega)
            : null
          return {
            lote,
            id_compra: det?.id_compra ?? null,
            movFecha: mov?.fecha ?? compraOrigen?.fecha ?? null,
            tarima,
            bodega,
            ing,
          }
        })
        .sort((a, b) =>
          (b.movFecha ?? '').localeCompare(a.movFecha ?? ''),
        )
      return lotes
    })
  }, [compra, lineas, data])

  if (!compra) {
    return <div className="empty">Compra no encontrada</div>
  }

  const proveedor = data.proveedores.find(
    (p) => p.id_proveedor === compra.id_proveedor,
  )
  const usuario = data.usuarios.find((u) => u.id_usuario === compra.id_usuario)
  const pagador = data.usuarios.find(
    (u) => u.id_usuario === compra.id_usuario_pago,
  )
  const puedeMarcarTransito =
    compra.estado === 'pedida' &&
    compra.estado_pago === 'pagada' &&
    user?.rol === 'Comprador'

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1>Compra C-{compra.id_compra}</h1>
          <p>
            {proveedor?.nombre} · {compra.fecha} ·{' '}
            {ESTADO_LABEL[compra.estado]} · registrada por {usuario?.nombre}
            {compra.fecha_estimada_llegada
              ? ` · ETA ${compra.fecha_estimada_llegada}`
              : ''}
          </p>
        </div>
        <div className="form-actions">
          {puedeMarcarTransito ? (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => void marcarCompraEnTransito(compra.id_compra)}
            >
              Marcar en tránsito
            </button>
          ) : null}
          <Link to="/comprador" className="btn btn-nav">
            Volver
          </Link>
        </div>
      </div>

      {compra.estado_pago === 'por_pagar' ? (
        <div className="alert warning" style={{ marginBottom: '1rem' }}>
          <strong>Por pagar</strong>
          <p style={{ margin: '0.35rem 0 0' }}>
            El administrador debe registrar el pago en Egresos · proveedores antes de
            tránsito o recepción.
          </p>
        </div>
      ) : (
        <div className="alert success" style={{ marginBottom: '1rem' }}>
          <strong>Pagada</strong>
          <p style={{ margin: '0.35rem 0 0' }}>
            {pagador?.nombre ?? 'Admin'} el {compra.fecha_pago ?? '—'}
            {compra.fecha_estimada_llegada
              ? ` · ETA confirmada ${compra.fecha_estimada_llegada}`
              : ''}
            .
          </p>
        </div>
      )}

      {(compra.presupuesto_data ||
        compra.presupuesto_notas ||
        compra.pago_nombre ||
        compra.pago_clabe) && (
        <section className="card stack" style={{ marginBottom: '1rem' }}>
          <h2 style={{ margin: 0 }}>Presupuesto y datos de pago</h2>
          {compra.presupuesto_notas ? (
            <p style={{ margin: 0 }}>{compra.presupuesto_notas}</p>
          ) : null}
          {compra.presupuesto_data && compra.presupuesto_nombre ? (
            <a
              className="btn btn-ghost btn-sm"
              href={compra.presupuesto_data}
              download={compra.presupuesto_nombre}
              target="_blank"
              rel="noreferrer"
            >
              Ver / descargar {compra.presupuesto_nombre}
            </a>
          ) : null}
          <PaymentDataReadonly
            variant="egreso"
            title="Cuenta del proveedor"
            hint="Datos para la transferencia (egreso)."
            nombre={compra.pago_nombre}
            clabe={compra.pago_clabe}
            referencia={compra.pago_referencia}
          />
        </section>
      )}

      {compra.estado_pago === 'pagada' && compra.estado !== 'recibida' ? (
        <div className="alert info" style={{ marginBottom: '1rem' }}>
          Aún no hay stock. La caducidad se captura cuando almacén vincula lote y anaquel.
        </div>
      ) : null}

      <div className="table-wrap" style={{ marginBottom: '1rem' }}>
        <table className="data">
          <thead>
            <tr>
              <th>Ingrediente</th>
              <th>Cantidad pedida</th>
              <th>Costo unitario</th>
              <th>Subtotal</th>
              <th>Anaquel previsto</th>
              <th>Estado stock</th>
            </tr>
          </thead>
          <tbody>
            {lineas.map((d) => {
              const ing = data.ingredientes.find(
                (i) => i.id_ingrediente === d.id_ingrediente,
              )
              const lote = data.lotesInsumo.find(
                (l) => l.id_detalle_compra === d.id_detalle_compra,
              )
              const tarima = data.tarimas.find(
                (t) => t.id_tarima === (lote?.id_tarima ?? d.id_tarima_sugerida),
              )
              const bodega = tarima
                ? data.bodegas.find((b) => b.id_bodega === tarima.id_bodega)
                : null
              return (
                <tr key={d.id_detalle_compra}>
                  <td>{ing?.nombre}</td>
                  <td>
                    {d.cantidad} {ing?.unidad_medida}
                  </td>
                  <td>${d.costo_unitario}</td>
                  <td>${(d.cantidad * d.costo_unitario).toLocaleString()}</td>
                  <td className="mono">
                    {tarima
                      ? `${tarima.codigo} · ${tarima.nombre}${bodega ? ` · ${bodega.nombre}` : ''}`
                      : '—'}
                    {!lote && tarima ? ' (prevista)' : ''}
                  </td>
                  <td className="mono">
                    {lote
                      ? `En stock LI-${lote.id_lote_insumo}`
                      : compra.estado_pago === 'por_pagar'
                        ? 'Espera pago'
                        : 'Pendiente recepción'}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      <section className="card stack" style={{ marginBottom: '1rem' }}>
        <h2 style={{ margin: 0 }}>Recepción de esta compra</h2>
        {recepciones.length === 0 ? (
          <p style={{ margin: 0, opacity: 0.85 }}>
            Todavía no se ha vinculado lote/anaquel. La caducidad aparecerá aquí
            al recibir.
          </p>
        ) : (
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>Fecha llegada</th>
                  <th>Insumo</th>
                  <th>Lote</th>
                  <th>Anaquel</th>
                  <th>Recibió</th>
                  <th>Caducidad</th>
                  <th>Cantidad</th>
                </tr>
              </thead>
              <tbody>
                {recepciones.map((r) => {
                  const recibio = r.lote.id_usuario_recepcion
                    ? data.usuarios.find(
                        (u) => u.id_usuario === r.lote.id_usuario_recepcion,
                      )
                    : null
                  return (
                  <tr key={r.lote.id_lote_insumo}>
                    <td>{r.lote.fecha_recepcion ?? r.mov?.fecha ?? '—'}</td>
                    <td>{r.ing?.nombre}</td>
                    <td className="mono">LI-{r.lote.id_lote_insumo}</td>
                    <td className="mono">
                      {r.tarima
                        ? `${r.tarima.codigo} · ${r.tarima.nombre}`
                        : '—'}
                      {r.bodega ? ` · ${r.bodega.nombre}` : ''}
                    </td>
                    <td>{recibio?.nombre ?? '—'}</td>
                    <td>{r.lote.fecha_caducidad}</td>
                    <td>
                      {r.lote.cantidad_disponible} {r.ing?.unidad_medida}
                    </td>
                  </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="card stack">
        <h2 style={{ margin: 0 }}>Historial de llegadas (mismos insumos)</h2>
        <p style={{ margin: 0, opacity: 0.85 }}>
          Otras entradas a stock del mismo producto, para ver cuándo llegó más
          mercancía.
        </p>
        {historialInsumos.length === 0 ? (
          <p style={{ margin: 0 }}>Sin lotes registrados aún.</p>
        ) : (
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Compra</th>
                  <th>Insumo</th>
                  <th>Lote</th>
                  <th>Anaquel</th>
                  <th>Caducidad</th>
                  <th>Disponible</th>
                </tr>
              </thead>
              <tbody>
                {historialInsumos.map((h) => (
                  <tr
                    key={h.lote.id_lote_insumo}
                    style={
                      h.id_compra === compra.id_compra
                        ? {
                            background:
                              'color-mix(in srgb, var(--accent) 12%, transparent)',
                          }
                        : undefined
                    }
                  >
                    <td>{h.movFecha ?? '—'}</td>
                    <td className="mono">
                      {h.id_compra ? (
                        h.id_compra === compra.id_compra ? (
                          `C-${h.id_compra} (esta)`
                        ) : (
                          <Link
                            className="linkish"
                            to={`/comprador/compras/${h.id_compra}`}
                          >
                            C-{h.id_compra}
                          </Link>
                        )
                      ) : (
                        '—'
                      )}
                    </td>
                    <td>{h.ing?.nombre}</td>
                    <td className="mono">LI-{h.lote.id_lote_insumo}</td>
                    <td className="mono">
                      {h.tarima
                        ? `${h.tarima.codigo} · ${h.tarima.nombre}`
                        : '—'}
                      {h.bodega ? ` · ${h.bodega.nombre}` : ''}
                    </td>
                    <td>{h.lote.fecha_caducidad}</td>
                    <td>
                      {h.lote.cantidad_disponible} {h.ing?.unidad_medida}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
