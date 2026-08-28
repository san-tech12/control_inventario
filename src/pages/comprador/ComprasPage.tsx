import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { useDataStore } from '../../data/DataStore'
import { buildNecesidadesCompra } from '../../data/reposicion'
import './ComprasPage.css'

const PRIO_LABEL = {
  urgente: 'Urgente',
  alta: 'Alta',
  media: 'Media',
} as const

const ESTADO_LABEL = {
  pedida: 'Pedida',
  en_transito: 'En tránsito',
  recibida: 'Recibida',
  cancelada: 'Cancelada',
} as const

export function ComprasPage() {
  const { data } = useDataStore()
  const necesidades = useMemo(() => buildNecesidadesCompra(data), [data])
  const porPagar = useMemo(
    () => data.compras.filter((c) => c.estado_pago === 'por_pagar'),
    [data.compras],
  )
  const enCamino = useMemo(
    () =>
      data.compras.filter(
        (c) =>
          c.estado_pago === 'pagada' &&
          (c.estado === 'pedida' || c.estado === 'en_transito'),
      ),
    [data.compras],
  )

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1>Órdenes de compra</h1>
          <p>Pedido → pago → tránsito → recepción; el stock nace al verificar anaquel.</p>
        </div>
        <Link
          to={
            necesidades[0]
              ? `/comprador/nueva?insumo=${necesidades[0].id_ingrediente}&cantidad=${necesidades[0].sugerido}`
              : '/comprador/nueva'
          }
          className="btn btn-primary"
        >
          {necesidades.length > 0
            ? `Reponer (${necesidades.length})`
            : 'Nueva compra'}
        </Link>
      </div>

      <section className="card stack reponer-card">
        <div className="page-header" style={{ margin: 0 }}>
          <div>
            <h2>Hay que comprar</h2>
            <p>Faltantes y lo que producción necesitaría según recetas.</p>
          </div>
        </div>

        {necesidades.length === 0 ? (
          <p className="reponer-ok">Sin faltantes críticos. Stock en rango.</p>
        ) : (
          <ul className="reponer-list">
            {necesidades.map((n) => (
              <li key={n.id_ingrediente} className={`reponer-item prio-${n.prioridad}`}>
                <div>
                  <span className="reponer-prio">{PRIO_LABEL[n.prioridad]}</span>
                  <strong>
                    <Link
                      className="linkish"
                      to={`/comprador/insumos?insumo=${n.id_ingrediente}`}
                    >
                      {n.nombre}
                    </Link>{' '}
                    <span className="reponer-tipo">
                      ({n.tipo.replace('_', ' ')})
                    </span>
                  </strong>
                  <p>{n.motivo}</p>
                  <span className="reponer-nums">
                    Stock {n.stock.toFixed(1)} {n.unidad} · mínimo {n.minimo} ·
                    comprar ~{n.sugerido} {n.unidad}
                  </span>
                </div>
                <div className="reponer-actions">
                  <Link
                    className="btn btn-nav btn-sm"
                    to={`/comprador/insumos?insumo=${n.id_ingrediente}`}
                  >
                    Ver stock
                  </Link>
                  <Link
                    className="btn btn-primary btn-sm"
                    to={`/comprador/nueva?insumo=${n.id_ingrediente}&cantidad=${n.sugerido}`}
                  >
                    Comprar
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {porPagar.length > 0 ? (
        <section className="card stack" style={{ marginBottom: '1rem' }}>
          <h2 style={{ margin: 0 }}>Esperando pago ({porPagar.length})</h2>
          <p style={{ margin: 0 }}>
            El administrador debe autorizar el pago antes del tránsito.
          </p>
          <ul className="reponer-list">
            {porPagar.map((c) => {
              const proveedor = data.proveedores.find(
                (p) => p.id_proveedor === c.id_proveedor,
              )
              const dets = data.detallesCompra.filter(
                (d) => d.id_compra === c.id_compra,
              )
              const total = dets.reduce(
                (s, d) => s + d.cantidad * d.costo_unitario,
                0,
              )
              return (
                <li key={c.id_compra} className="reponer-item prio-alta">
                  <div>
                    <span className="reponer-prio">Por pagar</span>
                    <strong>
                      C-{c.id_compra} · {proveedor?.nombre}
                    </strong>
                    <p>
                      ETA propuesta {c.fecha_estimada_llegada ?? c.fecha} · $
                      {Math.round(total).toLocaleString('es-MX')}
                    </p>
                  </div>
                  <Link
                    className="btn btn-nav btn-sm"
                    to={`/comprador/compras/${c.id_compra}`}
                  >
                    Ver
                  </Link>
                </li>
              )
            })}
          </ul>
        </section>
      ) : null}

      {enCamino.length > 0 ? (
        <section className="card stack" style={{ marginBottom: '1rem' }}>
          <h2 style={{ margin: 0 }}>Pagadas en camino ({enCamino.length})</h2>
          <p style={{ margin: 0 }}>
            Anaquel previsto reservada. Stock al verificar recepción en almacén.
          </p>
          <ul className="reponer-list">
            {enCamino.map((c) => {
              const proveedor = data.proveedores.find(
                (p) => p.id_proveedor === c.id_proveedor,
              )
              const dets = data.detallesCompra.filter(
                (d) => d.id_compra === c.id_compra,
              )
              const bahias = dets
                .map((d) => {
                  const t = data.tarimas.find(
                    (x) => x.id_tarima === d.id_tarima_sugerida,
                  )
                  return t ? `${t.codigo} · ${t.nombre}` : null
                })
                .filter(Boolean)
                .join(', ')
              return (
                <li key={c.id_compra} className="reponer-item prio-media">
                  <div>
                    <span className="reponer-prio">
                      {ESTADO_LABEL[c.estado]}
                    </span>
                    <strong>
                      C-{c.id_compra} · {proveedor?.nombre}
                    </strong>
                    <p>
                      ETA {c.fecha_estimada_llegada ?? c.fecha}
                      {bahias ? ` · anaquel previsto ${bahias}` : ''}
                    </p>
                  </div>
                  <Link
                    className="btn btn-nav btn-sm"
                    to={`/comprador/compras/${c.id_compra}`}
                  >
                    Ver
                  </Link>
                </li>
              )
            })}
          </ul>
        </section>
      ) : null}

      <div className="table-wrap">
        <table className="data">
          <thead>
            <tr>
              <th>Compra</th>
              <th>Pago</th>
              <th>Estado</th>
              <th>Proveedor</th>
              <th>Fecha</th>
              <th>Líneas</th>
              <th>Total</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {[...data.compras].reverse().map((c) => {
              const proveedor = data.proveedores.find(
                (p) => p.id_proveedor === c.id_proveedor,
              )
              const lineas = data.detallesCompra.filter(
                (d) => d.id_compra === c.id_compra,
              )
              const total = lineas.reduce(
                (s, d) => s + d.cantidad * d.costo_unitario,
                0,
              )
              return (
                <tr key={c.id_compra}>
                  <td className="mono">C-{c.id_compra}</td>
                  <td>
                    {c.estado_pago === 'pagada' ? 'Pagada' : 'Por pagar'}
                  </td>
                  <td>{ESTADO_LABEL[c.estado]}</td>
                  <td>{proveedor?.nombre}</td>
                  <td>{c.fecha}</td>
                  <td>{lineas.length}</td>
                  <td>${total.toLocaleString()}</td>
                  <td>
                    <Link
                      className="linkish"
                      to={`/comprador/compras/${c.id_compra}`}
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
    </div>
  )
}
