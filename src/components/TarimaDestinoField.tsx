import { useEffect, useMemo } from 'react'
import { useDataStore } from '../data/DataStore'
import {
  loteProductoEnStock,
  sugerirTarimaDestino,
  sugerirTarimaProducto,
} from '../data/reposicion'
import { labelTarima } from '../data/tarimas'
import type { Ingrediente } from '../data/types'
import './TarimaDestinoField.css'

function tempLabel(min: number | null, max: number | null) {
  if (min == null && max == null) return 'Sin rango'
  if (min != null && max != null) return `${min}–${max} °C`
  if (min != null) return `≥ ${min} °C`
  return `≤ ${max} °C`
}

export function TarimaDestinoField({
  value,
  onChange,
  idIngrediente,
  idProducto,
  autoSugerir = true,
  hintPendiente = false,
}: {
  value: number
  onChange: (id: number) => void
  idIngrediente?: number
  /** Si se pasa, sugiere anaquel para producto terminado */
  idProducto?: number
  autoSugerir?: boolean
  /** Texto: prevista hasta que almacén confirme */
  hintPendiente?: boolean
}) {
  const { data } = useDataStore()

  const ingrediente: Ingrediente | undefined = data.ingredientes.find(
    (i) => i.id_ingrediente === idIngrediente,
  )
  const producto = data.productos.find((p) => p.id_producto === idProducto)

  const sugerencia = useMemo(() => {
    if (idProducto) return sugerirTarimaProducto(data, idProducto)
    if (!idIngrediente) return null
    return sugerirTarimaDestino(data, idIngrediente)
  }, [data, idIngrediente, idProducto])

  useEffect(() => {
    if (!autoSugerir || !sugerencia) return
    onChange(sugerencia.id_tarima)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idIngrediente, idProducto, sugerencia?.id_tarima, autoSugerir])

  const porBodega = useMemo(() => {
    return data.bodegas.map((b) => {
      const tarimas = data.tarimas
        .filter((t) => t.id_bodega === b.id_bodega)
        .map((t) => {
          const stockInsumo = data.lotesInsumo
            .filter((l) => l.id_tarima === t.id_tarima)
            .reduce((s, l) => s + l.cantidad_disponible, 0)
          const stockProducto = data.lotesProducto
            .filter((l) => l.id_tarima === t.id_tarima && loteProductoEnStock(l))
            .reduce((s, l) => s + l.cantidad_disponible, 0)
          const porUbicar = data.lotesProducto.filter(
            (l) =>
              l.id_tarima === t.id_tarima && l.estado_ubicacion === 'por_ubicar',
          ).length
          return { tarima: t, stockInsumo, stockProducto, porUbicar }
        })
        .sort((a, b) => {
          if (a.tarima.estado !== b.tarima.estado) {
            return a.tarima.estado === 'disponible' ? -1 : 1
          }
          return a.tarima.codigo.localeCompare(b.tarima.codigo)
        })
      return { bodega: b, tarimas }
    })
  }, [data])

  const seleccion = useMemo(() => {
    const tarima = data.tarimas.find((t) => t.id_tarima === value)
    if (!tarima) return null
    const bodega = data.bodegas.find((b) => b.id_bodega === tarima.id_bodega)
    const stockInsumo = data.lotesInsumo
      .filter((l) => l.id_tarima === tarima.id_tarima)
      .reduce((s, l) => s + l.cantidad_disponible, 0)
    const stockProducto = data.lotesProducto
      .filter((l) => l.id_tarima === tarima.id_tarima && loteProductoEnStock(l))
      .reduce((s, l) => s + l.cantidad_disponible, 0)
    return { tarima, bodega, stockInsumo, stockProducto }
  }, [data, value])

  const esSugerida = sugerencia?.id_tarima === value
  const avisoFrio =
    !idProducto &&
    ingrediente?.tipo === 'materia_prima' &&
    seleccion?.bodega &&
    seleccion.bodega.tipo !== 'frio'
  const avisoAmbienteProd =
    idProducto &&
    seleccion?.bodega &&
    seleccion.bodega.tipo !== 'frio'

  return (
    <div className="tarima-destino">
      {sugerencia ? (
        <div
          className="tarima-sugerencia"
          style={{ borderColor: sugerencia.color }}
        >
          <div>
            <strong>
              Anaquel previsto: {sugerencia.codigo} · {sugerencia.bodegaNombre}
            </strong>
            <p>{sugerencia.razon}</p>
          </div>
          {!esSugerida ? (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => onChange(sugerencia.id_tarima)}
            >
              Usar sugerida
            </button>
          ) : (
            <span className="tarima-sugerencia-ok">Aplicada</span>
          )}
        </div>
      ) : null}

      <div className="field">
        <label htmlFor="tarima-destino">
          {idProducto ? 'Anaquel previsto' : 'Anaquel destino'}
        </label>
        <select
          id="tarima-destino"
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
        >
          {porBodega.map(({ bodega, tarimas }) => (
            <optgroup
              key={bodega.id_bodega}
              label={`${bodega.nombre} · ${tempLabel(bodega.temp_min, bodega.temp_max)} · ${bodega.tipo}`}
            >
              {tarimas.length === 0 ? (
                <option disabled value="">
                  Sin anaqueles
                </option>
              ) : (
                tarimas.map(({ tarima, stockInsumo, stockProducto, porUbicar }) => {
                  const carga =
                    stockInsumo > 0 || stockProducto > 0
                      ? ` · ${Math.round(stockInsumo)} ins / ${Math.round(stockProducto)} prod`
                      : ' · vacía'
                  const pend =
                    porUbicar > 0 ? ` · ${porUbicar} por ubicar` : ''
                  const mark =
                    sugerencia?.id_tarima === tarima.id_tarima
                      ? ' ★ sugerida'
                      : ''
                  return (
                    <option key={tarima.id_tarima} value={tarima.id_tarima}>
                      {labelTarima(tarima, null, { short: true })} ·{' '}
                      {tarima.estado}
                      {carga}
                      {pend}
                      {mark}
                    </option>
                  )
                })
              )}
            </optgroup>
          ))}
        </select>
      </div>

      {seleccion?.bodega ? (
        <aside
          className="tarima-destino-card"
          style={{ borderTopColor: seleccion.bodega.color }}
        >
          <div className="tarima-destino-head">
            <span
              className="tarima-destino-swatch"
              style={{ background: seleccion.bodega.color }}
              aria-hidden
            />
            <div>
              <strong>
                {labelTarima(seleccion.tarima, seleccion.bodega)}
                {esSugerida ? ' · sugerida' : ''}
              </strong>
              <span>
                {seleccion.bodega.ubicacion} ·{' '}
                {tempLabel(seleccion.bodega.temp_min, seleccion.bodega.temp_max)}
              </span>
            </div>
          </div>
          <div className="tarima-destino-meta">
            <span>
              Estado: <strong>{seleccion.tarima.estado}</strong>
            </span>
            <span>
              Ya hay:{' '}
              <strong>
                {Math.round(seleccion.stockInsumo)} ins ·{' '}
                {Math.round(seleccion.stockProducto)} prod
              </strong>
            </span>
          </div>
          {esSugerida && sugerencia ? (
            <p className="tarima-destino-hint ok">{sugerencia.razon}</p>
          ) : avisoFrio ? (
            <p className="tarima-destino-hint warn">
              Este insumo es materia prima y la bodega no es de frío. Confirma
              si conviene guardarlo aquí.
            </p>
          ) : avisoAmbienteProd ? (
            <p className="tarima-destino-hint warn">
              {producto?.nombre ?? 'El producto'} suele ir a frío. Confirma si
              esta bodega ambiente es correcta.
            </p>
          ) : hintPendiente ? (
            <p className="tarima-destino-hint">
              Queda como anaquel previsto. Almacén confirma y libera el stock
              vendible.
            </p>
          ) : (
            <p className="tarima-destino-hint">
              Al guardar, el lote quedará ubicado en este anaquel.
            </p>
          )}
        </aside>
      ) : null}
    </div>
  )
}
