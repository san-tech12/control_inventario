import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../auth/AuthContext'
import { useDataStore } from '../../data/DataStore'
import { buildCapacidadBodegas } from '../../data/reposicion'
import { TarimaDestinoField } from '../../components/TarimaDestinoField'
import { labelTarima } from '../../data/tarimas'
import { DecimalField } from '../../components/DecimalField'

const ESTADO_LABEL = {
  pedida: 'Pedida',
  en_transito: 'En tránsito',
  recibida: 'Recibida',
  cancelada: 'Cancelada',
} as const

type RecvLinea = {
  id_tarima: number
  fecha_caducidad: string
  cantidad: number
}

export function EntradaInsumoPage() {
  const { user } = useAuth()
  const { data, recibirCompra } = useDataStore()
  const [msg, setMsg] = useState('')
  const [error, setError] = useState('')
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [recv, setRecv] = useState<Record<number, RecvLinea>>({})

  const pendientes = useMemo(
    () =>
      data.compras
        .filter(
          (c) =>
            c.estado_pago === 'pagada' &&
            (c.estado === 'pedida' || c.estado === 'en_transito'),
        )
        .sort((a, b) => {
          if (a.estado !== b.estado) {
            return a.estado === 'en_transito' ? -1 : 1
          }
          return b.id_compra - a.id_compra
        }),
    [data.compras],
  )

  const compra =
    pendientes.find((c) => c.id_compra === selectedId) ?? pendientes[0] ?? null

  const lineas = useMemo(() => {
    if (!compra) return []
    return data.detallesCompra.filter((d) => d.id_compra === compra.id_compra)
  }, [compra, data.detallesCompra])

  useEffect(() => {
    if (!compra) {
      setRecv({})
      return
    }
    const next: Record<number, RecvLinea> = {}
    for (const d of lineas) {
      next[d.id_detalle_compra] = {
        id_tarima:
          d.id_tarima_sugerida ??
          data.tarimas.find((t) => t.estado === 'disponible')?.id_tarima ??
          data.tarimas[0]?.id_tarima ??
          0,
        fecha_caducidad: new Date().toISOString().slice(0, 10),
        cantidad: d.cantidad,
      }
    }
    setRecv(next)
  }, [compra, lineas, data.tarimas])

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (!user || !compra) return
    setError('')
    setMsg('')
    const result = await recibirCompra({
      id_compra: compra.id_compra,
      id_usuario: user.id_usuario,
      lineas: lineas.map((d) => ({
        id_detalle_compra: d.id_detalle_compra,
        id_tarima: recv[d.id_detalle_compra]?.id_tarima ?? 0,
        fecha_caducidad:
          recv[d.id_detalle_compra]?.fecha_caducidad ??
          new Date().toISOString().slice(0, 10),
        cantidad_recibida: recv[d.id_detalle_compra]?.cantidad,
      })),
    })
    if (!result.ok) {
      setError(result.error)
      return
    }
    setMsg(`C-${compra.id_compra} recibida. Lotes creados y stock actualizado.`)
    setSelectedId(null)
  }

  const capacidad = useMemo(() => buildCapacidadBodegas(data), [data])
  const saturas = capacidad.filter((c) => c.saturada)
  const proveedor = data.proveedores.find(
    (p) => p.id_proveedor === compra?.id_proveedor,
  )

  if (pendientes.length === 0) {
    return (
      <div className="page">
        <div className="page-header">
          <div>
            <h1>Por recibir</h1>
            <p>No hay compras pagadas pendientes de recepción.</p>
          </div>
          <Link to="/almacen" className="btn btn-nav">
            Torre
          </Link>
        </div>
        {msg ? <div className="alert success">{msg}</div> : null}
        <div className="empty">Sin pedidos pendientes de verificación.</div>
      </div>
    )
  }

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1>Por recibir</h1>
          <p>Solo compras pagadas: verifica cantidad, anaquel y caducidad al confirmar.</p>
        </div>
        <Link to="/almacen" className="btn btn-nav">
          Torre
        </Link>
      </div>

      {saturas.length > 0 ? (
        <div className="alert warning" style={{ marginBottom: '1rem' }}>
          <strong>Cupo ajustado</strong>
          <p style={{ margin: '0.35rem 0 0' }}>
            {saturas.map((s) => `${s.nombre}: ${s.detalle}`).join(' ')} Prioriza
            liberar con órdenes de carga o reubica la recepción.
          </p>
        </div>
      ) : null}

      <div className="table-wrap" style={{ marginBottom: '1rem' }}>
        <table className="data">
          <thead>
            <tr>
              <th>Compra</th>
              <th>Estado</th>
              <th>Proveedor</th>
              <th>ETA</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {pendientes.map((c) => {
              const prov = data.proveedores.find(
                (p) => p.id_proveedor === c.id_proveedor,
              )
              return (
                <tr key={c.id_compra}>
                  <td className="mono">C-{c.id_compra}</td>
                  <td>{ESTADO_LABEL[c.estado]}</td>
                  <td>{prov?.nombre}</td>
                  <td>{c.fecha_estimada_llegada ?? c.fecha}</td>
                  <td>
                    <button
                      type="button"
                      className={`btn btn-sm ${
                        compra?.id_compra === c.id_compra
                          ? 'btn-primary'
                          : 'btn-ghost'
                      }`}
                      onClick={() => setSelectedId(c.id_compra)}
                    >
                      Verificar
                    </button>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      {compra ? (
        <form className="card stack" onSubmit={onSubmit}>
          <div>
            <h2 style={{ margin: 0 }}>Verificar C-{compra.id_compra}</h2>
            <p style={{ margin: '0.35rem 0 0' }}>
              {proveedor?.nombre} · {ESTADO_LABEL[compra.estado]} · llegada{' '}
              {compra.fecha_estimada_llegada ?? compra.fecha}
            </p>
          </div>

          {lineas.map((d) => {
            const ing = data.ingredientes.find(
              (i) => i.id_ingrediente === d.id_ingrediente,
            )
            const sugTarima = data.tarimas.find(
              (t) => t.id_tarima === d.id_tarima_sugerida,
            )
            const sugBodega = sugTarima
              ? data.bodegas.find((b) => b.id_bodega === sugTarima.id_bodega)
              : null
            const row = recv[d.id_detalle_compra]
            return (
              <div
                key={d.id_detalle_compra}
                className="stack"
                style={{
                  borderTop: '1px solid var(--border, #3333)',
                  paddingTop: '1rem',
                }}
              >
                <strong>
                  {ing?.nombre} · pedido {d.cantidad} {ing?.unidad_medida}
                </strong>
                <p style={{ margin: 0, opacity: 0.85, fontSize: '0.9em' }}>
                  Anaquel previsto:{' '}
                  {sugTarima
                    ? labelTarima(sugTarima, sugBodega)
                    : 'sin asignar'}
                </p>
                <div className="form-grid">
                  <DecimalField
                    label="Cantidad recibida"
                    value={row?.cantidad ?? d.cantidad}
                    min={0.01}
                    onChange={(v) =>
                      setRecv((prev) => ({
                        ...prev,
                        [d.id_detalle_compra]: {
                          id_tarima: prev[d.id_detalle_compra]?.id_tarima ?? 0,
                          fecha_caducidad:
                            prev[d.id_detalle_compra]?.fecha_caducidad ?? '',
                          cantidad: v,
                        },
                      }))
                    }
                  />
                  <div className="field">
                    <label>Caducidad (al ingresar a stock)</label>
                    <input
                      type="date"
                      value={row?.fecha_caducidad ?? ''}
                      onChange={(e) =>
                        setRecv((prev) => ({
                          ...prev,
                          [d.id_detalle_compra]: {
                            id_tarima: prev[d.id_detalle_compra]?.id_tarima ?? 0,
                            cantidad:
                              prev[d.id_detalle_compra]?.cantidad ?? d.cantidad,
                            fecha_caducidad: e.target.value,
                          },
                        }))
                      }
                    />
                  </div>
                  <TarimaDestinoField
                    value={row?.id_tarima ?? 0}
                    onChange={(id) =>
                      setRecv((prev) => ({
                        ...prev,
                        [d.id_detalle_compra]: {
                          fecha_caducidad:
                            prev[d.id_detalle_compra]?.fecha_caducidad ?? '',
                          cantidad:
                            prev[d.id_detalle_compra]?.cantidad ?? d.cantidad,
                          id_tarima: id,
                        },
                      }))
                    }
                    idIngrediente={d.id_ingrediente}
                    autoSugerir={false}
                  />
                </div>
              </div>
            )
          })}

          {error ? <div className="alert danger">{error}</div> : null}
          {msg ? <div className="alert success">{msg}</div> : null}

          <div className="form-actions">
            <button type="submit" className="btn btn-primary">
              Confirmar recepción
            </button>
          </div>
        </form>
      ) : null}
    </div>
  )
}
