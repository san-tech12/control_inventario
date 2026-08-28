import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useDataStore } from '../../data/DataStore'
import { useAuth } from '../../auth/AuthContext'
import { OrdenBadge } from '../../components/StatusBadge'
import { esAccesorio, loteNoCaducado } from '../../data/reposicion'
import {
  diffSurtidoOrden,
  resumenDiffSurtido,
  type LineaSurtido,
} from '../../data/surtido'
import { resumenPlanCarga } from '../../data/planCarga'

type LoteCard =
  | {
      kind: 'producto'
      id: number
      id_producto: number
      nombre: string
      cantidad_disponible: number
      fecha_caducidad: string
      tarimaLabel: string
    }
  | {
      kind: 'insumo'
      id: number
      id_producto: number
      nombre: string
      cantidad_disponible: number
      fecha_caducidad: string
      tarimaLabel: string
    }

export function PickerDetallePage() {
  const { id } = useParams()
  const { user } = useAuth()
  const { data, surtirOrden } = useDataStore()
  const ordenId = Number(id)
  const orden = data.ordenesCarga.find((o) => o.id_orden_carga === ordenId)
  const [msg, setMsg] = useState('')
  const [error, setError] = useState('')
  const [lineas, setLineas] = useState<LineaSurtido[]>([])

  const solicitudes = useMemo(
    () => data.solicitudesCarga.filter((s) => s.id_orden_carga === ordenId),
    [data.solicitudesCarga, ordenId],
  )

  const diffs = useMemo(
    () => diffSurtidoOrden(data, ordenId, lineas),
    [data, ordenId, lineas],
  )
  const resumen = useMemo(() => resumenDiffSurtido(diffs), [diffs])

  const lotesFefo = useMemo(() => {
    const cards: LoteCard[] = []
    const productoIds = new Set(solicitudes.map((s) => s.id_producto))

    for (const sol of solicitudes) {
      const prod = data.productos.find((p) => p.id_producto === sol.id_producto)
      if (!prod || !productoIds.has(sol.id_producto)) continue

      if (esAccesorio(prod) && prod.id_ingrediente_origen != null) {
        const lotes = [...data.lotesInsumo]
          .filter(
            (l) =>
              l.id_ingrediente === prod.id_ingrediente_origen &&
              l.cantidad_disponible > 0 &&
              loteNoCaducado(l.fecha_caducidad),
          )
          .sort((a, b) => a.fecha_caducidad.localeCompare(b.fecha_caducidad))
        for (const lote of lotes) {
          const tarima = data.tarimas.find((t) => t.id_tarima === lote.id_tarima)
          cards.push({
            kind: 'insumo',
            id: lote.id_lote_insumo,
            id_producto: prod.id_producto,
            nombre: prod.nombre,
            cantidad_disponible: lote.cantidad_disponible,
            fecha_caducidad: lote.fecha_caducidad,
            tarimaLabel: tarima
              ? `${tarima.codigo} · ${tarima.nombre}`
              : 'Sin anaquel',
          })
        }
      } else {
        const lotes = [...data.lotesProducto]
          .filter(
            (l) =>
              l.id_producto === sol.id_producto &&
              l.estado_ubicacion === 'ubicado' &&
              l.cantidad_disponible > 0 &&
              loteNoCaducado(l.fecha_caducidad),
          )
          .sort((a, b) =>
            (a.fecha_caducidad ?? '').localeCompare(b.fecha_caducidad ?? ''),
          )
        for (const lote of lotes) {
          if (!lote.fecha_caducidad) continue
          const tarima = data.tarimas.find((t) => t.id_tarima === lote.id_tarima)
          cards.push({
            kind: 'producto',
            id: lote.id_lote_producto,
            id_producto: prod.id_producto,
            nombre: prod.nombre,
            cantidad_disponible: lote.cantidad_disponible,
            fecha_caducidad: lote.fecha_caducidad,
            tarimaLabel: tarima
              ? `${tarima.codigo} · ${tarima.nombre}`
              : 'Sin anaquel',
          })
        }
      }
    }

    return cards.sort((a, b) =>
      a.fecha_caducidad.localeCompare(b.fecha_caducidad),
    )
  }, [data, solicitudes])

  useEffect(() => {
    if (!orden) return
    const plan = data.planCarga.filter(
      (p) => p.id_orden_carga === orden.id_orden_carga,
    )
    if (plan.length > 0) {
      setLineas(
        plan.map((p) => ({
          id_lote_producto: p.id_lote_producto,
          id_lote_insumo: p.id_lote_insumo,
          cantidad: p.cantidad,
        })),
      )
      return
    }
    const sugeridas: LineaSurtido[] = []
    for (const sol of solicitudes) {
      let pendiente = sol.cantidad
      const prod = data.productos.find((p) => p.id_producto === sol.id_producto)
      if (!prod) continue

      if (esAccesorio(prod) && prod.id_ingrediente_origen != null) {
        const lotes = [...data.lotesInsumo]
          .filter(
            (l) =>
              l.id_ingrediente === prod.id_ingrediente_origen &&
              l.cantidad_disponible > 0 &&
              loteNoCaducado(l.fecha_caducidad),
          )
          .sort((a, b) => a.fecha_caducidad.localeCompare(b.fecha_caducidad))
        for (const lote of lotes) {
          if (pendiente <= 0) break
          const cantidad = Math.min(lote.cantidad_disponible, pendiente)
          sugeridas.push({
            id_lote_producto: null,
            id_lote_insumo: lote.id_lote_insumo,
            cantidad,
          })
          pendiente -= cantidad
        }
      } else {
        const lotes = [...data.lotesProducto]
          .filter(
            (l) =>
              l.id_producto === sol.id_producto &&
              l.estado_ubicacion === 'ubicado' &&
              l.cantidad_disponible > 0 &&
              loteNoCaducado(l.fecha_caducidad),
          )
          .sort((a, b) =>
            (a.fecha_caducidad ?? '').localeCompare(b.fecha_caducidad ?? ''),
          )
        for (const lote of lotes) {
          if (pendiente <= 0) break
          const cantidad = Math.min(lote.cantidad_disponible, pendiente)
          sugeridas.push({
            id_lote_producto: lote.id_lote_producto,
            id_lote_insumo: null,
            cantidad,
          })
          pendiente -= cantidad
        }
      }
    }
    setLineas(sugeridas)
  }, [orden?.id_orden_carga, solicitudes.length, data.planCarga])

  if (!orden) {
    return <div className="empty">Orden no encontrada</div>
  }

  if (orden.estado !== 'Pendiente de surtido') {
    const yaSurtida = [
      'En surtido',
      'En traslado',
      'Cargada',
      'En ruta',
      'Cerrada',
    ].includes(orden.estado)
    return (
      <div className="page">
        <div className={`alert ${yaSurtida ? 'info' : 'warning'}`}>
          {yaSurtida ? (
            <>
              OV-{orden.id_orden_carga} ya se surtió (estado “{orden.estado}”).
              Aquí no se vuelve a surtir
              {orden.estado === 'En traslado' || orden.estado === 'En surtido'
                ? ': el montacargas tiene (o tendrá) la misión; almacén solo supervisa.'
                : '.'}{' '}
              Solo se confirman OV en <strong>Pendiente de surtido</strong>{' '}
              (tras el cobro del admin).
            </>
          ) : (
            <>
              OV-{orden.id_orden_carga} está en “{orden.estado}”. Solo se surten
              las que quedan en <strong>Pendiente de surtido</strong> después del
              cobro (plan auto).
            </>
          )}
        </div>
        <Link to="/picker" className="btn btn-nav">
          Volver a mis OV
        </Link>
      </div>
    )
  }

  function isSelected(card: LoteCard) {
    return lineas.some((l) =>
      card.kind === 'producto'
        ? l.id_lote_producto === card.id
        : l.id_lote_insumo === card.id,
    )
  }

  function updateLinea(index: number, cantidad: number) {
    setLineas((prev) =>
      prev.map((l, i) => (i === index ? { ...l, cantidad } : l)),
    )
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (!user || !orden) return
    setError('')
    setMsg('')
    if (!resumen.ok) {
      const ok = window.confirm(
        `Hay desajuste con lo pedido:\n${diffs
          .filter((d) => d.estado !== 'ok')
          .map(
            (d) =>
              `· ${d.nombre}: pedido ${d.pedido}, a surtir ${d.surtido} (${
                d.estado === 'faltante' ? 'faltante' : 'de más'
              })`,
          )
          .join('\n')}\n\n¿Confirmar de todos modos? Almacén y vendedor serán avisados.`,
      )
      if (!ok) return
    }
    const result = await surtirOrden({
      id_orden_carga: orden.id_orden_carga,
      id_usuario: user.id_usuario,
      lineas: lineas.filter((l) => l.cantidad > 0),
    })
    if (!result.ok) {
      setError(result.error)
      return
    }
    setMsg(
      resumen.ok
        ? 'Surtido OK. El sistema ya asignó la misión al montacargas; almacén solo supervisa.'
        : 'Surtido con desajuste. Almacén/vendedor avisados; si hay MC libre, la misión ya salió.',
    )
  }

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1>Surtido OV-{orden.id_orden_carga}</h1>
          <p>Guisos desde lotes de producto; accesorios desde insumos · FEFO.</p>
        </div>
        <OrdenBadge estado={orden.estado} />
      </div>

      {(() => {
        const plan = resumenPlanCarga(data, orden.id_orden_carga)
        if (plan.lineas.length === 0) return null
        return (
          <section className="card stack" style={{ marginBottom: '1rem' }}>
            <strong>Plan de almacén (sigue estas anaqueles → muelle)</strong>
            <p style={{ margin: 0 }}>{plan.texto}</p>
            <ul className="plan-list">
              {plan.lineas.map((l, i) => (
                <li
                  key={i}
                  style={{
                    borderLeft: `4px solid ${l.bodegaColor}`,
                    paddingLeft: 8,
                  }}
                >
                  <strong>
                    {l.cantidad} {l.producto}
                  </strong>
                  <span className="dim">
                    {' '}
                    · {l.bahia} · {l.loteTag}
                  </span>
                </li>
              ))}
            </ul>
            <p className="muted" style={{ margin: 0 }}>
              Acomoda según el plan; el montacargas dejará en {plan.destino}.
            </p>
          </section>
        )
      })()}

      <div className="touch-cards">
        {solicitudes.map((s) => {
          const p = data.productos.find((x) => x.id_producto === s.id_producto)
          const d = diffs.find((x) => x.id_producto === s.id_producto)
          return (
            <div className="touch-card" key={s.id_solicitud}>
              <span className={`badge ${esAccesorio(p) ? 'neutral' : ''}`}>
                {esAccesorio(p) ? 'Accesorio' : 'Solicitud'}
              </span>
              <strong style={{ fontSize: '1.2rem' }}>{p?.nombre}</strong>
              <div className="muted">Pedida / a surtir</div>
              <div style={{ fontSize: '1.4rem', fontWeight: 800 }}>
                {s.cantidad} → {d?.surtido ?? 0}
              </div>
              {d && d.estado !== 'ok' ? (
                <span
                  className={`badge ${
                    d.estado === 'faltante' ? 'warning' : 'danger'
                  }`}
                >
                  {d.estado === 'faltante'
                    ? `Faltan ${Math.abs(d.diferencia)}`
                    : `De más ${d.diferencia}`}
                </span>
              ) : (
                <span className="badge success">OK</span>
              )}
            </div>
          )
        })}
      </div>

      {!resumen.ok ? (
        <div className="alert warning" style={{ marginBottom: '1rem' }}>
          Desajuste: pedido {resumen.totalPedido} u. · a surtir{' '}
          {resumen.totalSurtido} u. Ajusta cantidades o confirma sabiendo que
          almacén/vendedor serán avisados.
        </div>
      ) : (
        <div className="alert success" style={{ marginBottom: '1rem' }}>
          Las cantidades coinciden con lo pedido ({resumen.totalPedido} u.).
        </div>
      )}

      <h2>Lotes FEFO</h2>
      <div className="touch-cards">
        {lotesFefo.map((lote, idx) => {
          const selected = isSelected(lote)
          const border =
            lote.cantidad_disponible <= 20
              ? 'var(--danger)'
              : lote.cantidad_disponible <= 80
                ? 'var(--warning)'
                : 'var(--success)'

          return (
            <button
              key={`${lote.kind}-${lote.id}`}
              type="button"
              className="touch-card"
              style={{
                borderTopColor: border,
                textAlign: 'left',
                cursor: 'pointer',
                outline: selected ? '2px solid var(--accent)' : undefined,
              }}
              onClick={() => {
                if (selected) {
                  setLineas((prev) =>
                    prev.filter((l) =>
                      lote.kind === 'producto'
                        ? l.id_lote_producto !== lote.id
                        : l.id_lote_insumo !== lote.id,
                    ),
                  )
                  return
                }
                const sol = solicitudes.find(
                  (s) => s.id_producto === lote.id_producto,
                )
                const ya = lineas
                  .filter((l) => {
                    if (lote.kind === 'producto') {
                      const lp = data.lotesProducto.find(
                        (x) => x.id_lote_producto === l.id_lote_producto,
                      )
                      return lp?.id_producto === lote.id_producto
                    }
                    const li = data.lotesInsumo.find(
                      (x) => x.id_lote_insumo === l.id_lote_insumo,
                    )
                    const prod = data.productos.find(
                      (p) => p.id_producto === lote.id_producto,
                    )
                    return (
                      li != null &&
                      prod?.id_ingrediente_origen === li.id_ingrediente
                    )
                  })
                  .reduce((s, l) => s + l.cantidad, 0)
                const falta = Math.max(0, (sol?.cantidad ?? 0) - ya)
                setLineas((prev) => [
                  ...prev,
                  {
                    id_lote_producto:
                      lote.kind === 'producto' ? lote.id : null,
                    id_lote_insumo: lote.kind === 'insumo' ? lote.id : null,
                    cantidad: Math.min(falta || 20, lote.cantidad_disponible),
                  },
                ])
              }}
            >
              <div className="row" style={{ justifyContent: 'space-between' }}>
                <span className="badge neutral">
                  {lote.kind === 'insumo' ? 'Insumo' : 'Prioridad'} {idx + 1}
                </span>
                {selected ? (
                  <span className="badge success">Seleccionado</span>
                ) : null}
              </div>
              <strong style={{ fontSize: '1.1rem' }}>{lote.nombre}</strong>
              <div className="muted">
                {lote.kind === 'producto' ? `LP-${lote.id}` : `LI-${lote.id}`} ·{' '}
                {lote.tarimaLabel}
              </div>
              <div className="row" style={{ justifyContent: 'space-between' }}>
                <span>Caduca {lote.fecha_caducidad}</span>
                <strong style={{ color: border }}>
                  {lote.cantidad_disponible} disp.
                </strong>
              </div>
            </button>
          )
        })}
      </div>

      <form className="card stack" onSubmit={onSubmit}>
        <h2>Cantidades a surtir</h2>
        {lineas.length === 0 ? (
          <p className="muted">Toca una tarjeta de lote para agregarla.</p>
        ) : (
          lineas.map((linea, index) => {
            const loteProd =
              linea.id_lote_producto != null
                ? data.lotesProducto.find(
                    (l) => l.id_lote_producto === linea.id_lote_producto,
                  )
                : null
            const loteIns =
              linea.id_lote_insumo != null
                ? data.lotesInsumo.find(
                    (l) => l.id_lote_insumo === linea.id_lote_insumo,
                  )
                : null
            const prod = loteProd
              ? data.productos.find((p) => p.id_producto === loteProd.id_producto)
              : data.productos.find(
                  (p) =>
                    esAccesorio(p) &&
                    p.id_ingrediente_origen === loteIns?.id_ingrediente,
                )
            const max =
              loteProd?.cantidad_disponible ??
              loteIns?.cantidad_disponible ??
              0
            const label = loteProd
              ? `${prod?.nombre} · LP-${linea.id_lote_producto}`
              : `${prod?.nombre} · LI-${linea.id_lote_insumo}`
            return (
              <div
                className="form-grid"
                key={`${linea.id_lote_producto}-${linea.id_lote_insumo}-${index}`}
              >
                <div className="field">
                  <label>{label}</label>
                  <div className="dim">Máx. {max}</div>
                </div>
                <div className="field">
                  <label>Cantidad</label>
                  <input
                    inputMode="decimal"
                    value={linea.cantidad}
                    onChange={(e) => {
                      const n = Number(e.target.value.replace(',', '.'))
                      if (!Number.isNaN(n)) updateLinea(index, n)
                    }}
                  />
                </div>
              </div>
            )
          })
        )}

        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>Producto</th>
                <th>Pedido</th>
                <th>A surtir</th>
                <th>Diferencia</th>
              </tr>
            </thead>
            <tbody>
              {diffs.map((d) => (
                <tr key={d.id_producto}>
                  <td>{d.nombre}</td>
                  <td>{d.pedido}</td>
                  <td>{d.surtido}</td>
                  <td>
                    <span
                      className={`badge ${
                        d.estado === 'ok'
                          ? 'success'
                          : d.estado === 'faltante'
                            ? 'warning'
                            : 'danger'
                      }`}
                    >
                      {d.estado === 'ok'
                        ? '0'
                        : d.estado === 'faltante'
                          ? `−${Math.abs(d.diferencia)}`
                          : `+${d.diferencia}`}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {error ? <div className="alert danger">{error}</div> : null}
        {msg ? <div className="alert success">{msg}</div> : null}

        <div className="form-actions">
          <button
            type="submit"
            className={`btn ${resumen.ok ? 'btn-primary' : 'btn-secondary'}`}
            disabled={!!msg || lineas.length === 0}
          >
            {resumen.ok
              ? 'Confirmar surtido y salida'
              : 'Confirmar con desajuste'}
          </button>
          <Link to="/picker" className="btn btn-nav">
            Volver a tarjetas
          </Link>
        </div>
      </form>
    </div>
  )
}
