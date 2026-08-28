import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { useAuth } from '../../auth/AuthContext'
import { useDataStore } from '../../data/DataStore'
import { esAccesorio } from '../../data/reposicion'
import { labelTarima } from '../../data/tarimas'

type LineaConteo = {
  key: string
  tipo: 'Guiso' | 'Accesorio' | 'Insumo'
  nombre: string
  loteTag: string
  caducidad: string
  cantidad: number
  unidad: string
}

export function ConteoPage() {
  const { user } = useAuth()
  const { data, registrarConteo } = useDataStore()
  const [idTarima, setIdTarima] = useState(data.tarimas[0]?.id_tarima ?? 0)
  const [fisica, setFisica] = useState(0)
  const [msg, setMsg] = useState('')
  const [error, setError] = useState('')

  const lineas = useMemo((): LineaConteo[] => {
    const rows: LineaConteo[] = []

    for (const lote of data.lotesProducto.filter(
      (l) => l.id_tarima === idTarima && l.cantidad_disponible > 0,
    )) {
      const prod = data.productos.find((p) => p.id_producto === lote.id_producto)
      rows.push({
        key: `lp-${lote.id_lote_producto}`,
        tipo: 'Guiso',
        nombre: prod?.nombre ?? `Producto ${lote.id_producto}`,
        loteTag: `LP-${lote.id_lote_producto}`,
        caducidad: lote.fecha_caducidad ?? '—',
        cantidad: lote.cantidad_disponible,
        unidad: 'u.',
      })
    }

    for (const lote of data.lotesInsumo.filter(
      (l) => l.id_tarima === idTarima && l.cantidad_disponible > 0,
    )) {
      const ing = data.ingredientes.find(
        (i) => i.id_ingrediente === lote.id_ingrediente,
      )
      const prodAcc = data.productos.find(
        (p) =>
          esAccesorio(p) && p.id_ingrediente_origen === lote.id_ingrediente,
      )
      rows.push({
        key: `li-${lote.id_lote_insumo}`,
        tipo: prodAcc ? 'Accesorio' : 'Insumo',
        nombre: prodAcc
          ? `${prodAcc.nombre} (insumo: ${ing?.nombre ?? '—'})`
          : (ing?.nombre ?? `Insumo ${lote.id_ingrediente}`),
        loteTag: `LI-${lote.id_lote_insumo}`,
        caducidad: lote.fecha_caducidad,
        cantidad: lote.cantidad_disponible,
        unidad: ing?.unidad_medida ?? 'u.',
      })
    }

    return rows.sort((a, b) => a.tipo.localeCompare(b.tipo) || a.nombre.localeCompare(b.nombre))
  }, [data, idTarima])

  const sistema = useMemo(
    () => lineas.reduce((s, l) => s + l.cantidad, 0),
    [lineas],
  )

  useEffect(() => {
    setFisica(Number(sistema.toFixed(2)))
  }, [idTarima, sistema])

  const tarimaSel = data.tarimas.find((t) => t.id_tarima === idTarima)
  const bodegaSel = tarimaSel
    ? data.bodegas.find((b) => b.id_bodega === tarimaSel.id_bodega)
    : null

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (!user) return
    setMsg('')
    setError('')
    const result = await registrarConteo({
      id_tarima: idTarima,
      id_usuario: user.id_usuario,
      cantidad_fisica: fisica,
    })
    if (!result.ok) {
      setError(result.error)
      return
    }
    const conteo = result.conteo
    setMsg(
      `Conteo #${conteo.id_conteo} supervisado por ${user.nombre} · diferencia ${conteo.diferencia > 0 ? '+' : ''}${conteo.diferencia}`,
    )
  }

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1>Conteo de inventario</h1>
          <p>Elige anaquel, revisa contenido y registra el conteo físico.</p>
        </div>
      </div>

      <form className="card stack" onSubmit={onSubmit}>
        <div className="form-grid">
          <div className="field">
            <label>Anaquel</label>
            <select
              value={idTarima}
              onChange={(e) => setIdTarima(Number(e.target.value))}
            >
              {data.tarimas.map((t) => {
                const b = data.bodegas.find((x) => x.id_bodega === t.id_bodega)
                return (
                  <option key={t.id_tarima} value={t.id_tarima}>
                    {labelTarima(t, b)}
                  </option>
                )
              })}
            </select>
          </div>
          <div className="field">
            <label>Cantidad sistema (total)</label>
            <input value={sistema} readOnly />
          </div>
          <div className="field">
            <label>Cantidad física (total)</label>
            <input
              type="number"
              step="0.01"
              value={fisica}
              onChange={(e) => setFisica(Number(e.target.value))}
            />
          </div>
        </div>

        <div>
          <strong>
            Contenido en {labelTarima(tarimaSel, bodegaSel, { short: true })}
          </strong>
          <p className="muted" style={{ margin: '0.25rem 0 0.5rem' }}>
            Esto es lo que estás contando en este anaquel.
          </p>
          {lineas.length === 0 ? (
            <div className="alert info" style={{ margin: 0 }}>
              Anaquel vacío según sistema (sin lotes con stock).
            </div>
          ) : (
            <div className="table-wrap">
              <table className="data">
                <thead>
                  <tr>
                    <th>Tipo</th>
                    <th>Ítem</th>
                    <th>Lote</th>
                    <th>Caducidad</th>
                    <th>Cant. sistema</th>
                  </tr>
                </thead>
                <tbody>
                  {lineas.map((l) => (
                    <tr key={l.key}>
                      <td>
                        <span
                          className={`badge ${
                            l.tipo === 'Guiso'
                              ? 'success'
                              : l.tipo === 'Accesorio'
                                ? 'neutral'
                                : 'warning'
                          }`}
                        >
                          {l.tipo}
                        </span>
                      </td>
                      <td>{l.nombre}</td>
                      <td className="mono">{l.loteTag}</td>
                      <td>{l.caducidad}</td>
                      <td className="mono">
                        {Number.isInteger(l.cantidad)
                          ? l.cantidad
                          : l.cantidad.toFixed(1)}{' '}
                        {l.unidad}
                      </td>
                    </tr>
                  ))}
                  <tr>
                    <td colSpan={4}>
                      <strong>Total sistema</strong>
                    </td>
                    <td className="mono">
                      <strong>{sistema}</strong>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          )}
        </div>

        {error ? <div className="alert danger">{error}</div> : null}
        {msg ? <div className="alert success">{msg}</div> : null}
        <button type="submit" className="btn btn-primary">
          Guardar conteo (supervisa {user?.nombre ?? '…'})
        </button>
      </form>

      <div className="card stack">
        <h2>Historial reciente</h2>
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Anaquel</th>
                <th>Supervisó</th>
                <th>Sistema</th>
                <th>Física</th>
                <th>Diferencia</th>
              </tr>
            </thead>
            <tbody>
              {[...data.conteosInventario].reverse().map((c) => {
                const tarima = data.tarimas.find(
                  (t) => t.id_tarima === c.id_tarima,
                )
                const bodega = tarima
                  ? data.bodegas.find((b) => b.id_bodega === tarima.id_bodega)
                  : null
                const supervisor = data.usuarios.find(
                  (u) => u.id_usuario === c.id_usuario,
                )
                return (
                  <tr key={c.id_conteo}>
                    <td>{c.fecha}</td>
                    <td>{labelTarima(tarima, bodega, { short: true })}</td>
                    <td>{supervisor?.nombre ?? `Usuario #${c.id_usuario}`}</td>
                    <td>{c.cantidad_sistema}</td>
                    <td>{c.cantidad_fisica}</td>
                    <td>
                      <span
                        className={`badge ${c.diferencia === 0 ? 'success' : 'danger'}`}
                      >
                        {c.diferencia > 0 ? '+' : ''}
                        {c.diferencia}
                      </span>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
