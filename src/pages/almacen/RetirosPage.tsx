import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useAuth } from '../../auth/AuthContext'
import { useDataStore } from '../../data/DataStore'
import {
  hoyISO,
  loteNoCaducado,
  loteProductoEnPiso,
} from '../../data/reposicion'
import { labelTarima } from '../../data/tarimas'

type MotivoRetiro = 'Caducidad' | 'Daño / merma' | 'Otro'

export function RetirosPage() {
  const { user } = useAuth()
  const { data, retirarLoteAlmacen } = useDataStore()
  const [params] = useSearchParams()
  const lpParam = Number(params.get('lp') || 0) || null
  const liParam = Number(params.get('li') || 0) || null

  const [kind, setKind] = useState<'producto' | 'insumo'>(
    liParam ? 'insumo' : 'producto',
  )
  const [idLoteProd, setIdLoteProd] = useState(lpParam ?? 0)
  const [idLoteIns, setIdLoteIns] = useState(liParam ?? 0)
  const [cantidad, setCantidad] = useState(0)
  const [motivo, setMotivo] = useState<MotivoRetiro>('Caducidad')
  const [motivoOtro, setMotivoOtro] = useState('')
  const [msg, setMsg] = useState('')
  const [error, setError] = useState('')

  const lotesProd = useMemo(
    () =>
      data.lotesProducto
        .filter(loteProductoEnPiso)
        .sort((a, b) =>
          (a.fecha_caducidad ?? '').localeCompare(b.fecha_caducidad ?? ''),
        ),
    [data.lotesProducto],
  )

  const lotesIns = useMemo(
    () =>
      data.lotesInsumo
        .filter((l) => l.cantidad_disponible > 0)
        .sort((a, b) => a.fecha_caducidad.localeCompare(b.fecha_caducidad)),
    [data.lotesInsumo],
  )

  const caducados = useMemo(
    () => lotesProd.filter((l) => !loteNoCaducado(l.fecha_caducidad)),
    [lotesProd],
  )

  useEffect(() => {
    if (lpParam) {
      setKind('producto')
      setIdLoteProd(lpParam)
    }
    if (liParam) {
      setKind('insumo')
      setIdLoteIns(liParam)
    }
  }, [lpParam, liParam])

  useEffect(() => {
    if (kind === 'producto') {
      const lote = lotesProd.find((l) => l.id_lote_producto === idLoteProd)
      if (lote) {
        setCantidad(lote.cantidad_disponible)
        if (!loteNoCaducado(lote.fecha_caducidad)) setMotivo('Caducidad')
      } else if (lotesProd[0]) {
        setIdLoteProd(lotesProd[0].id_lote_producto)
      }
    } else {
      const lote = lotesIns.find((l) => l.id_lote_insumo === idLoteIns)
      if (lote) setCantidad(lote.cantidad_disponible)
      else if (lotesIns[0]) setIdLoteIns(lotesIns[0].id_lote_insumo)
    }
  }, [kind, idLoteProd, idLoteIns, lotesProd, lotesIns])

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (!user) return
    setMsg('')
    setError('')
    const texto =
      motivo === 'Otro'
        ? motivoOtro.trim() || 'Otro'
        : motivo
    const result = await retirarLoteAlmacen({
      id_usuario: user.id_usuario,
      id_lote_producto: kind === 'producto' ? idLoteProd : null,
      id_lote_insumo: kind === 'insumo' ? idLoteIns : null,
      cantidad,
      motivo: texto,
    })
    if (!result.ok) {
      setError(result.error)
      return
    }
    setMsg(
      `Retiro M-${result.id_merma} registrado por ${user.nombre}. Stock bajado · admin avisado.`,
    )
  }

  const hoy = hoyISO()

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1>Retiros · merma / caducidad</h1>
          <p>Baja del sistema lo no vendible; el picker no surte lotes caducados.</p>
        </div>
        <Link to="/almacen" className="btn btn-nav">
          Torre
        </Link>
      </div>

      {caducados.length > 0 ? (
        <div className="alert danger">
          <strong>{caducados.length} lote(s) caducado(s) en piso.</strong>{' '}
          Retíralos para que dejen de aparecer en alertas.
          <div className="row" style={{ flexWrap: 'wrap', gap: '0.5rem', marginTop: '0.5rem' }}>
            {caducados.map((l) => {
              const prod = data.productos.find(
                (p) => p.id_producto === l.id_producto,
              )
              return (
                <button
                  key={l.id_lote_producto}
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => {
                    setKind('producto')
                    setIdLoteProd(l.id_lote_producto)
                    setMotivo('Caducidad')
                  }}
                >
                  LP-{l.id_lote_producto} · {prod?.nombre} · venció{' '}
                  {l.fecha_caducidad}
                </button>
              )
            })}
          </div>
        </div>
      ) : (
        <div className="alert info">
          No hay lotes de producto caducados en piso (hoy {hoy}).
        </div>
      )}

      {error ? <div className="alert danger">{error}</div> : null}
      {msg ? <div className="alert success">{msg}</div> : null}

      <form className="card stack" onSubmit={onSubmit}>
        <div className="form-grid">
          <div className="field">
            <label>Tipo</label>
            <select
              value={kind}
              onChange={(e) =>
                setKind(e.target.value === 'insumo' ? 'insumo' : 'producto')
              }
            >
              <option value="producto">Producto (guiso)</option>
              <option value="insumo">Insumo / accesorio</option>
            </select>
          </div>
          {kind === 'producto' ? (
            <div className="field">
              <label>Lote producto</label>
              <select
                value={idLoteProd}
                onChange={(e) => setIdLoteProd(Number(e.target.value))}
              >
                {lotesProd.map((l) => {
                  const prod = data.productos.find(
                    (p) => p.id_producto === l.id_producto,
                  )
                  const tarima = data.tarimas.find(
                    (t) => t.id_tarima === l.id_tarima,
                  )
                  const bodega = tarima
                    ? data.bodegas.find((b) => b.id_bodega === tarima.id_bodega)
                    : null
                  const vencido = !loteNoCaducado(l.fecha_caducidad)
                  return (
                    <option
                      key={l.id_lote_producto}
                      value={l.id_lote_producto}
                    >
                      LP-{l.id_lote_producto} · {prod?.nombre} ·{' '}
                      {l.cantidad_disponible} u. · cad {l.fecha_caducidad}
                      {vencido ? ' · CADUCADO' : ''} ·{' '}
                      {labelTarima(tarima, bodega, { short: true })}
                    </option>
                  )
                })}
              </select>
            </div>
          ) : (
            <div className="field">
              <label>Lote insumo</label>
              <select
                value={idLoteIns}
                onChange={(e) => setIdLoteIns(Number(e.target.value))}
              >
                {lotesIns.map((l) => {
                  const ing = data.ingredientes.find(
                    (i) => i.id_ingrediente === l.id_ingrediente,
                  )
                  const vencido = !loteNoCaducado(l.fecha_caducidad)
                  return (
                    <option key={l.id_lote_insumo} value={l.id_lote_insumo}>
                      LI-{l.id_lote_insumo} · {ing?.nombre} ·{' '}
                      {l.cantidad_disponible} {ing?.unidad_medida ?? 'u.'} · cad{' '}
                      {l.fecha_caducidad}
                      {vencido ? ' · CADUCADO' : ''}
                    </option>
                  )
                })}
              </select>
            </div>
          )}
          <div className="field">
            <label>Cantidad a retirar</label>
            <input
              type="number"
              min={0.01}
              step="0.01"
              value={cantidad}
              onChange={(e) => setCantidad(Number(e.target.value))}
            />
          </div>
          <div className="field">
            <label>Motivo</label>
            <select
              value={motivo}
              onChange={(e) => setMotivo(e.target.value as MotivoRetiro)}
            >
              <option value="Caducidad">Caducidad</option>
              <option value="Daño / merma">Daño / merma</option>
              <option value="Otro">Otro</option>
            </select>
          </div>
          {motivo === 'Otro' ? (
            <div className="field">
              <label>Detalle</label>
              <input
                value={motivoOtro}
                onChange={(e) => setMotivoOtro(e.target.value)}
                placeholder="Describe el retiro"
              />
            </div>
          ) : null}
        </div>
        <p className="muted" style={{ margin: 0 }}>
          Supervisa: <strong>{user?.nombre ?? '—'}</strong>
        </p>
        <button type="submit" className="btn btn-primary">
          Registrar retiro
        </button>
      </form>

      <div className="card stack">
        <h2>Últimas mermas de almacén</h2>
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>ID</th>
                <th>Cantidad</th>
                <th>Motivo</th>
              </tr>
            </thead>
            <tbody>
              {[...data.mermas]
                .filter((m) => m.origen === 'almacen')
                .reverse()
                .slice(0, 12)
                .map((m) => (
                  <tr key={m.id_merma}>
                    <td className="mono">M-{m.id_merma}</td>
                    <td>{m.cantidad}</td>
                    <td>{m.motivo}</td>
                  </tr>
                ))}
              {data.mermas.every((m) => m.origen !== 'almacen') ? (
                <tr>
                  <td colSpan={3} className="muted">
                    Aún no hay retiros de almacén.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
