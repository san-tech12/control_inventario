import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ListFilter } from '../../components/ListFilter'
import { useDataStore } from '../../data/DataStore'
import { STOCK_INSUMO_MIN, buildNecesidadesCompra } from '../../data/reposicion'
import type { TipoInsumo } from '../../data/types'
import { matchesSearch } from '../../utils/search'
import './InsumosCompradorPage.css'

const TIPO_LABEL: Record<TipoInsumo, string> = {
  materia_prima: 'Materia prima',
  empaque: 'Empaque',
  equipo: 'Equipo',
}

export function InsumosCompradorPage() {
  const { data } = useDataStore()
  const [params] = useSearchParams()
  const highlightId = Number(params.get('insumo') || 0)
  const rowRef = useRef<HTMLTableRowElement | null>(null)
  const [q, setQ] = useState('')
  const [chip, setChip] = useState('all')

  const necesidades = useMemo(() => buildNecesidadesCompra(data), [data])
  const necesidadMap = useMemo(() => {
    const m = new Map(necesidades.map((n) => [n.id_ingrediente, n]))
    return m
  }, [necesidades])

  const filas = useMemo(() => {
    return data.ingredientes.map((ing) => {
      const lotes = data.lotesInsumo.filter(
        (l) => l.id_ingrediente === ing.id_ingrediente && l.cantidad_disponible > 0,
      )
      const stock = lotes.reduce((s, l) => s + l.cantidad_disponible, 0)
      const necesidad = necesidadMap.get(ing.id_ingrediente)
      const enCamino = data.detallesCompra.filter((d) => {
        if (d.id_ingrediente !== ing.id_ingrediente) return false
        const c = data.compras.find((x) => x.id_compra === d.id_compra)
        return c?.estado === 'pedida' || c?.estado === 'en_transito'
      })
      return { ing, stock, lotes, necesidad, enCamino }
    })
  }, [data, necesidadMap])

  const filasFiltradas = useMemo(() => {
    return filas.filter(({ ing, necesidad, enCamino }) => {
      if (chip === 'faltante' && !necesidad) return false
      if (chip === 'camino' && enCamino.length === 0) return false
      if (chip === 'ok' && (necesidad || enCamino.length > 0)) return false
      if (
        chip !== 'all' &&
        chip !== 'faltante' &&
        chip !== 'camino' &&
        chip !== 'ok' &&
        ing.tipo !== chip
      ) {
        return false
      }
      return matchesSearch(q, ing.nombre, TIPO_LABEL[ing.tipo])
    })
  }, [filas, q, chip])

  useEffect(() => {
    if (!highlightId || !rowRef.current) return
    rowRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }, [highlightId, filasFiltradas])

  const destacado = filas.find((f) => f.ing.id_ingrediente === highlightId)

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1>Insumos y stock</h1>
          <p>Confirma faltante contra lotes, anaqueles y pedidos en camino.</p>
        </div>
        <Link to="/comprador" className="btn btn-nav">
          Volver a compras
        </Link>
      </div>

      {destacado ? (
        <section className="card stack insumos-destacado">
          <div className="page-header" style={{ margin: 0 }}>
            <div>
              <h2 style={{ margin: 0 }}>{destacado.ing.nombre}</h2>
              <p style={{ margin: '0.35rem 0 0' }}>
                {TIPO_LABEL[destacado.ing.tipo]} · stock{' '}
                <strong>
                  {destacado.stock.toFixed(1)} {destacado.ing.unidad_medida}
                </strong>
                {destacado.stock < STOCK_INSUMO_MIN
                  ? ` · bajo el mínimo (${STOCK_INSUMO_MIN})`
                  : ''}
              </p>
            </div>
            <Link
              className="btn btn-primary"
              to={`/comprador/nueva?insumo=${destacado.ing.id_ingrediente}${
                destacado.necesidad
                  ? `&cantidad=${destacado.necesidad.sugerido}`
                  : ''
              }`}
            >
              Comprar este insumo
            </Link>
          </div>
          {destacado.necesidad ? (
            <p className="insumos-motivo">{destacado.necesidad.motivo}</p>
          ) : (
            <p className="insumos-motivo ok">Sin alerta de reposición crítica.</p>
          )}
          {destacado.enCamino.length > 0 ? (
            <p className="insumos-motivo">
              Ya hay {destacado.enCamino.length} línea(s) pedida(s)/en tránsito
              (C-
              {destacado.enCamino
                .map((d) => d.id_compra)
                .filter((id, i, a) => a.indexOf(id) === i)
                .join(', C-')}
              ).
            </p>
          ) : null}
          {destacado.lotes.length > 0 ? (
            <div className="table-wrap">
              <table className="data">
                <thead>
                  <tr>
                    <th>Lote</th>
                    <th>Anaquel</th>
                    <th>Bodega</th>
                    <th>Caducidad</th>
                    <th>Disponible</th>
                  </tr>
                </thead>
                <tbody>
                  {destacado.lotes.map((l) => {
                    const tarima = data.tarimas.find(
                      (t) => t.id_tarima === l.id_tarima,
                    )
                    const bodega = tarima
                      ? data.bodegas.find((b) => b.id_bodega === tarima.id_bodega)
                      : null
                    return (
                      <tr key={l.id_lote_insumo}>
                        <td className="mono">LI-{l.id_lote_insumo}</td>
                        <td className="mono">
                          {tarima
                            ? `${tarima.codigo} · ${tarima.nombre}`
                            : '—'}
                        </td>
                        <td>{bodega?.nombre ?? '—'}</td>
                        <td>{l.fecha_caducidad}</td>
                        <td>
                          {l.cantidad_disponible} {destacado.ing.unidad_medida}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="insumos-motivo warn">Sin lotes en almacén.</p>
          )}
        </section>
      ) : null}

      <ListFilter
        value={q}
        onChange={setQ}
        placeholder="Buscar insumo…"
        chips={[
          { id: 'all', label: 'Todos' },
          { id: 'faltante', label: 'Faltante' },
          { id: 'camino', label: 'En camino' },
          { id: 'ok', label: 'OK' },
          { id: 'materia_prima', label: 'Materia prima' },
          { id: 'empaque', label: 'Empaque' },
          { id: 'equipo', label: 'Equipo' },
        ]}
        chip={chip}
        onChipChange={setChip}
        resultCount={filasFiltradas.length}
        totalCount={filas.length}
      />

      <div className="table-wrap">
        <table className="data">
          <thead>
            <tr>
              <th>Insumo</th>
              <th>Tipo</th>
              <th>Stock</th>
              <th>Estado</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {filasFiltradas.length === 0 ? (
              <tr>
                <td colSpan={5} className="muted">
                  Sin resultados.
                </td>
              </tr>
            ) : (
              filasFiltradas.map(({ ing, stock, necesidad, enCamino }) => {
                const isHi = ing.id_ingrediente === highlightId
                return (
                  <tr
                    key={ing.id_ingrediente}
                    ref={isHi ? rowRef : undefined}
                    className={isHi ? 'insumo-row-hi' : undefined}
                  >
                    <td>
                      <strong>{ing.nombre}</strong>
                    </td>
                    <td>{TIPO_LABEL[ing.tipo]}</td>
                    <td>
                      {stock.toFixed(1)} {ing.unidad_medida}
                    </td>
                    <td>
                      {necesidad ? (
                        <span
                          className={`insumo-badge prio-${necesidad.prioridad}`}
                        >
                          Faltante
                        </span>
                      ) : enCamino.length > 0 ? (
                        <span className="insumo-badge camino">En camino</span>
                      ) : (
                        <span className="insumo-badge ok">OK</span>
                      )}
                    </td>
                    <td>
                      <div className="reponer-actions">
                        <Link
                          className="btn btn-nav btn-sm"
                          to={`/comprador/insumos?insumo=${ing.id_ingrediente}`}
                        >
                          Detalle
                        </Link>
                        <Link
                          className="btn btn-primary btn-sm"
                          to={`/comprador/nueva?insumo=${ing.id_ingrediente}${
                            necesidad ? `&cantidad=${necesidad.sugerido}` : ''
                          }`}
                        >
                          Comprar
                        </Link>
                      </div>
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
