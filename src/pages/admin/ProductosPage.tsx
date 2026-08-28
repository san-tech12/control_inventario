import { useCallback, useMemo, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { ListFilter } from '../../components/ListFilter'
import { Modal } from '../../components/Modal'
import { useDataStore } from '../../data/DataStore'
import type { Producto } from '../../data/types'
import { esAccesorio, stockProductoDisponible } from '../../data/reposicion'
import { focusAltaRow, onAltaFormKeyDown } from '../../utils/altaFormKeyboard'
import { matchesSearch } from '../../utils/search'
import './ProductosPage.css'

type PrecioDraft = {
  precio_mayoreo: number
  precio_menudeo: number
  activo: boolean
  descripcion: string
}

type FiltroTipo = 'all' | 'guiso' | 'accesorio'
type FiltroEstado = 'all' | 'activo' | 'inactivo'
type HubStep = 'hub' | 'precio' | 'accesorio' | 'guiso' | null

type AltaAccesorio = {
  key: string
  nombre: string
  precioMayoreo: number
  precioMenudeo: number
  tipoNuevo: 'empaque' | 'equipo'
}

function emptyAccesorio(): AltaAccesorio {
  return {
    key: crypto.randomUUID(),
    nombre: '',
    precioMayoreo: 85,
    precioMenudeo: 110,
    tipoNuevo: 'empaque',
  }
}

function money(n: number) {
  return `$${n.toLocaleString('es-MX', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`
}

export function ProductosPage() {
  const { data, actualizarProducto, addProductoAccesorio } = useDataStore()
  const [msg, setMsg] = useState('')
  const [error, setError] = useState('')
  const [q, setQ] = useState('')
  const [filtroTipo, setFiltroTipo] = useState<FiltroTipo>('all')
  const [filtroEstado, setFiltroEstado] = useState<FiltroEstado>('activo')
  const [detalleId, setDetalleId] = useState<number | null>(null)
  const [draft, setDraft] = useState<PrecioDraft | null>(null)
  const [modalError, setModalError] = useState('')

  const [hubStep, setHubStep] = useState<HubStep>(null)
  const [precioQ, setPrecioQ] = useState('')
  const [accRows, setAccRows] = useState<AltaAccesorio[]>([emptyAccesorio()])
  const [accError, setAccError] = useState('')

  const productosFiltrados = useMemo(() => {
    return data.productos.filter((p) => {
      const accesorio = esAccesorio(p)
      if (filtroTipo === 'guiso' && accesorio) return false
      if (filtroTipo === 'accesorio' && !accesorio) return false
      if (filtroEstado === 'activo' && !p.activo) return false
      if (filtroEstado === 'inactivo' && p.activo) return false
      return matchesSearch(
        q,
        p.nombre,
        p.descripcion,
        accesorio ? 'accesorio' : 'guiso',
      )
    })
  }, [data.productos, q, filtroTipo, filtroEstado])

  const insumosAccesorio = useMemo(
    () =>
      data.ingredientes.filter(
        (i) => i.tipo === 'empaque' || i.tipo === 'equipo',
      ),
    [data.ingredientes],
  )

  const usadosPorInsumo = useMemo(() => {
    const map = new Map<number, string>()
    for (const p of data.productos) {
      if (esAccesorio(p) && p.id_ingrediente_origen != null) {
        map.set(p.id_ingrediente_origen, p.nombre)
      }
    }
    return map
  }, [data.productos])

  const paraAjustarPrecio = useMemo(() => {
    return data.productos
      .filter((p) =>
        matchesSearch(
          precioQ,
          p.nombre,
          p.descripcion,
          esAccesorio(p) ? 'accesorio' : 'guiso',
        ),
      )
      .slice(0, 40)
  }, [data.productos, precioQ])

  const productoDetalle = data.productos.find(
    (p) => p.id_producto === detalleId,
  )

  const closeDetalle = useCallback(() => {
    setDetalleId(null)
    setDraft(null)
    setModalError('')
  }, [])

  const closeHub = useCallback(() => {
    setHubStep(null)
    setPrecioQ('')
    setAccRows([emptyAccesorio()])
    setAccError('')
  }, [])

  function openDetalle(p: Producto) {
    setDetalleId(p.id_producto)
    setDraft({
      precio_mayoreo: p.precio_mayoreo,
      precio_menudeo: p.precio_menudeo,
      activo: p.activo,
      descripcion: p.descripcion,
    })
    setModalError('')
    setMsg('')
    setError('')
  }

  function openDetalleDesdeHub(p: Producto) {
    closeHub()
    openDetalle(p)
  }

  function guardarDetalle() {
    if (!draft || detalleId == null) return
    if (draft.precio_mayoreo < 0 || draft.precio_menudeo < 0) {
      setModalError('Los precios no pueden ser negativos.')
      return
    }
    actualizarProducto(detalleId, {
      precio_mayoreo: draft.precio_mayoreo,
      precio_menudeo: draft.precio_menudeo,
      activo: draft.activo,
      descripcion: draft.descripcion.trim(),
    })
    setMsg('Producto actualizado.')
    closeDetalle()
  }

  function detalleInsumoOReceta(p: Producto) {
    if (esAccesorio(p)) {
      const ing = data.ingredientes.find(
        (i) => i.id_ingrediente === p.id_ingrediente_origen,
      )
      return {
        titulo: 'Origen de stock',
        lineas: ing
          ? [
              `Nombre: ${ing.nombre}`,
              `Tipo: ${ing.tipo}`,
              `Unidad: ${ing.unidad_medida}`,
            ]
          : ['Sin origen de stock'],
      }
    }
    const items = data.recetas.filter((r) => r.id_producto === p.id_producto)
    return {
      titulo: 'Receta (insumos)',
      lineas:
        items.length === 0
          ? ['Sin receta']
          : items.map((r) => {
              const i = data.ingredientes.find(
                (x) => x.id_ingrediente === r.id_ingrediente,
              )
              return `${i?.nombre ?? '?'} · ${r.cantidad_requerida} ${i?.unidad_medida ?? ''}`
            }),
    }
  }

  function updateAccRow(key: string, patch: Partial<AltaAccesorio>) {
    setAccRows((prev) =>
      prev.map((r) => (r.key === key ? { ...r, ...patch } : r)),
    )
  }

  function rowBlocked(row: AltaAccesorio) {
    const nombreNorm = row.nombre.trim().toLowerCase()
    if (!nombreNorm) return true
    const ingMatch =
      insumosAccesorio.find(
        (i) => i.nombre.trim().toLowerCase() === nombreNorm,
      ) ?? null
    return ingMatch != null && usadosPorInsumo.has(ingMatch.id_ingrediente)
  }

  const validAccRows = accRows.filter(
    (r) =>
      r.nombre.trim() &&
      !rowBlocked(r) &&
      r.precioMayoreo >= 0 &&
      r.precioMenudeo >= 0,
  )

  function onAltaAccesorio(e: FormEvent) {
    e.preventDefault()
    setAccError('')
    setError('')
    if (validAccRows.length === 0) {
      setAccError('Completa al menos un accesorio válido.')
      return
    }

    const usedInsumoIds = new Set(usadosPorInsumo.keys())
    const usedNames = new Set(
      data.productos
        .filter((p) => esAccesorio(p))
        .map((p) => p.nombre.trim().toLowerCase()),
    )
    const okNames: string[] = []

    for (const row of validAccRows) {
      const nombreCat = row.nombre.trim()
      const nombreNorm = nombreCat.toLowerCase()
      if (usedNames.has(nombreNorm)) {
        setAccError(`“${nombreCat}” está duplicado o ya existe.`)
        return
      }
      const ingMatch =
        insumosAccesorio.find(
          (i) => i.nombre.trim().toLowerCase() === nombreNorm,
        ) ?? null

      let result:
        | { ok: true; producto: Producto }
        | { ok: false; error: string }

      if (ingMatch) {
        if (usedInsumoIds.has(ingMatch.id_ingrediente)) {
          setAccError(
            `“${ingMatch.nombre}” ya está en catálogo. Elige otro nombre.`,
          )
          return
        }
        result = addProductoAccesorio({
          nombre: nombreCat,
          precio_mayoreo: row.precioMayoreo,
          precio_menudeo: row.precioMenudeo,
          id_ingrediente_origen: ingMatch.id_ingrediente,
        })
      } else {
        result = addProductoAccesorio({
          nombre: nombreCat,
          precio_mayoreo: row.precioMayoreo,
          precio_menudeo: row.precioMenudeo,
          nuevo_insumo: {
            nombre: nombreCat,
            unidad_medida: 'pza',
            tipo: row.tipoNuevo,
          },
        })
      }

      if (!result.ok) {
        setAccError(result.error)
        return
      }
      usedNames.add(nombreNorm)
      if (result.producto.id_ingrediente_origen != null) {
        usedInsumoIds.add(result.producto.id_ingrediente_origen)
      }
      okNames.push(result.producto.nombre)
    }

    setMsg(
      okNames.length === 1
        ? `${okNames[0]} en catálogo. Sin stock aún: pendiente compra → recepción.`
        : `${okNames.length} accesorios en catálogo.`,
    )
    closeHub()
  }

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1>Catálogo de productos</h1>
          <p>
            Consulta stock y precios. Usa + para ajustar o dar de alta un
            accesorio; los guisos se definen en Producción.
          </p>
        </div>
      </div>

      {error ? <div className="alert danger">{error}</div> : null}
      {msg ? <div className="alert success">{msg}</div> : null}

      <ListFilter
        value={q}
        onChange={setQ}
        placeholder="Buscar producto…"
        chips={[
          { id: 'all', label: 'Todos' },
          { id: 'guiso', label: 'Guisos' },
          { id: 'accesorio', label: 'Accesorios' },
        ]}
        chip={filtroTipo}
        onChipChange={(id) => setFiltroTipo(id as FiltroTipo)}
        resultCount={productosFiltrados.length}
        totalCount={data.productos.length}
        action={
          <button
            type="button"
            className="btn btn-primary"
            aria-label="Modificar catálogo"
            onClick={() => setHubStep('hub')}
          >
            +
          </button>
        }
      />

      <div className="productos-estado-bar" role="group" aria-label="Estado">
        <span className="productos-estado-label">Estado</span>
        {(
          [
            { id: 'all', label: 'Todos' },
            { id: 'activo', label: 'Activos' },
            { id: 'inactivo', label: 'Inactivos' },
          ] as const
        ).map((opt) => (
          <button
            key={opt.id}
            type="button"
            className={`productos-estado-chip${filtroEstado === opt.id ? ' active' : ''}`}
            onClick={() => setFiltroEstado(opt.id)}
          >
            {opt.label}
          </button>
        ))}
      </div>

      <div className="table-wrap">
        <table className="data">
          <thead>
            <tr>
              <th>Producto</th>
              <th>Tipo</th>
              <th>Stock</th>
              <th>Mayoreo</th>
              <th>Menudeo</th>
              <th>Estado</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {productosFiltrados.length === 0 ? (
              <tr>
                <td colSpan={7} className="muted">
                  Sin resultados.
                </td>
              </tr>
            ) : (
              productosFiltrados.map((p) => {
                const accesorio = esAccesorio(p)
                const stock = stockProductoDisponible(data, p.id_producto)
                return (
                  <tr key={p.id_producto}>
                    <td>
                      <strong>{p.nombre}</strong>
                      <div className="muted productos-desc">{p.descripcion}</div>
                    </td>
                    <td>
                      <span
                        className={`badge ${accesorio ? 'neutral' : 'success'}`}
                      >
                        {accesorio ? 'Accesorio' : 'Guiso'}
                      </span>
                    </td>
                    <td className="mono">
                      {stock}
                      {accesorio && stock <= 0 ? (
                        <>
                          <br />
                          <span className="badge danger">Sin stock</span>
                        </>
                      ) : null}
                    </td>
                    <td className="mono">{money(p.precio_mayoreo)}</td>
                    <td className="mono">{money(p.precio_menudeo)}</td>
                    <td>
                      <span
                        className={`badge ${p.activo ? 'success' : 'danger'}`}
                      >
                        {p.activo ? 'activo' : 'inactivo'}
                      </span>
                    </td>
                    <td className="col-actions">
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => openDetalle(p)}
                      >
                        Detalles
                      </button>
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Hub de intención */}
      <Modal
        open={hubStep === 'hub'}
        title="Modificar catálogo"
        subtitle="Elige qué quieres hacer"
        onClose={closeHub}
        footer={
          <button type="button" className="btn btn-ghost" onClick={closeHub}>
            Cancelar
          </button>
        }
      >
        <div className="productos-hub">
          <button
            type="button"
            className="productos-hub-card"
            onClick={() => setHubStep('precio')}
          >
            <strong>Ajustar precio</strong>
            <span>Mayoreo, menudeo o estado de un producto existente</span>
          </button>
          <button
            type="button"
            className="productos-hub-card"
            onClick={() => setHubStep('accesorio')}
          >
            <strong>Añadir accesorio</strong>
            <span>Canasta, anafre u otro ítem de venta con precio</span>
          </button>
          <button
            type="button"
            className="productos-hub-card"
            onClick={() => setHubStep('guiso')}
          >
            <strong>Añadir guiso / taco</strong>
            <span>Se define en Producción (receta); aquí solo el precio</span>
          </button>
        </div>
      </Modal>

      {/* Elegir producto para precio */}
      <Modal
        open={hubStep === 'precio'}
        title="Ajustar precio"
        subtitle="Elige el producto a editar"
        onClose={closeHub}
        footer={
          <>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => setHubStep('hub')}
            >
              Atrás
            </button>
            <button type="button" className="btn btn-ghost" onClick={closeHub}>
              Cancelar
            </button>
          </>
        }
      >
        <div className="stack" style={{ gap: '0.75rem' }}>
          <div className="field">
            <label htmlFor="precio-buscar">Buscar</label>
            <input
              id="precio-buscar"
              type="search"
              value={precioQ}
              onChange={(e) => setPrecioQ(e.target.value)}
              placeholder="Nombre del guiso o accesorio…"
              autoFocus
            />
          </div>
          <ul className="productos-pick-list">
            {paraAjustarPrecio.length === 0 ? (
              <li className="muted">Sin coincidencias.</li>
            ) : (
              paraAjustarPrecio.map((p) => (
                <li key={p.id_producto}>
                  <button
                    type="button"
                    className="productos-pick-item"
                    onClick={() => openDetalleDesdeHub(p)}
                  >
                    <span>
                      <strong>{p.nombre}</strong>
                      <span className="muted">
                        {' '}
                        · {esAccesorio(p) ? 'Accesorio' : 'Guiso'} ·{' '}
                        {money(p.precio_menudeo)}
                      </span>
                    </span>
                    <span className="productos-pick-go">Editar →</span>
                  </button>
                </li>
              ))
            )}
          </ul>
        </div>
      </Modal>

      {/* Alta accesorio */}
      <Modal
        open={hubStep === 'accesorio'}
        title="Añadir accesorio"
        subtitle="Producto de venta con precio · stock interno automático"
        onClose={closeHub}
        footer={
          <>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => setHubStep('hub')}
            >
              Atrás
            </button>
            <button
              type="submit"
              form="alta-accesorio-hub"
              className="btn btn-primary"
              disabled={validAccRows.length === 0}
            >
              Guardar
              {validAccRows.length > 1 ? ` (${validAccRows.length})` : ''}
            </button>
          </>
        }
      >
        <form
          id="alta-accesorio-hub"
          className="alta-rows"
          onSubmit={onAltaAccesorio}
          onKeyDown={onAltaFormKeyDown}
        >
          {accError ? <div className="alert danger">{accError}</div> : null}
          {accRows.map((row, idx) => {
            const nombreNorm = row.nombre.trim().toLowerCase()
            const esNombreNuevo =
              Boolean(nombreNorm) &&
              !insumosAccesorio.some(
                (i) => i.nombre.trim().toLowerCase() === nombreNorm,
              )
            const blocked = rowBlocked(row) && Boolean(nombreNorm)
            return (
              <div key={row.key} className="alta-row" data-alta-row={row.key}>
                <div className="alta-row-head">
                  <p className="alta-row-title">Accesorio {idx + 1}</p>
                  <div className="alta-row-actions">
                    {accRows.length > 1 ? (
                      <button
                        type="button"
                        className="btn btn-ghost btn-icon"
                        aria-label="Quitar fila"
                        onClick={() =>
                          setAccRows((prev) =>
                            prev.filter((r) => r.key !== row.key),
                          )
                        }
                      >
                        −
                      </button>
                    ) : null}
                    {idx === accRows.length - 1 ? (
                      <button
                        type="button"
                        className="btn btn-primary btn-icon"
                        aria-label="Agregar otro"
                        onClick={() => {
                          const next = emptyAccesorio()
                          setAccRows((prev) => [...prev, next])
                          focusAltaRow(next.key)
                        }}
                      >
                        +
                      </button>
                    ) : null}
                  </div>
                </div>
                <div className="form-grid accesorio-alta-grid">
                  <div className="field">
                    <label>Nombre</label>
                    <input
                      list={`acc-nombres-${row.key}`}
                      value={row.nombre}
                      onChange={(e) =>
                        updateAccRow(row.key, { nombre: e.target.value })
                      }
                      placeholder="Canasta, Anafre…"
                      autoComplete="off"
                      required
                    />
                    <datalist id={`acc-nombres-${row.key}`}>
                      {insumosAccesorio.map((i) => (
                        <option key={i.id_ingrediente} value={i.nombre} />
                      ))}
                    </datalist>
                    {blocked ? (
                      <span className="dim">Ya existe en catálogo.</span>
                    ) : esNombreNuevo ? (
                      <span className="dim">
                        Nombre nuevo: se crea el accesorio en este catálogo.
                      </span>
                    ) : nombreNorm ? (
                      <span className="dim">Se vincula al stock existente.</span>
                    ) : null}
                  </div>
                  {esNombreNuevo ? (
                    <div className="field">
                      <label>Tipo</label>
                      <select
                        value={row.tipoNuevo}
                        onChange={(e) =>
                          updateAccRow(row.key, {
                            tipoNuevo: e.target.value as 'empaque' | 'equipo',
                          })
                        }
                      >
                        <option value="empaque">Empaque</option>
                        <option value="equipo">Equipo</option>
                      </select>
                    </div>
                  ) : (
                    <div className="field accesorio-alta-spacer" aria-hidden />
                  )}
                  <div className="field">
                    <label>Mayoreo</label>
                    <input
                      type="number"
                      min={0}
                      step={0.5}
                      value={row.precioMayoreo}
                      onChange={(e) =>
                        updateAccRow(row.key, {
                          precioMayoreo: Number(e.target.value) || 0,
                        })
                      }
                    />
                  </div>
                  <div className="field">
                    <label>Menudeo</label>
                    <input
                      type="number"
                      min={0}
                      step={0.5}
                      value={row.precioMenudeo}
                      onChange={(e) =>
                        updateAccRow(row.key, {
                          precioMenudeo: Number(e.target.value) || 0,
                        })
                      }
                    />
                  </div>
                </div>
              </div>
            )
          })}
        </form>
      </Modal>

      {/* Guiso → Producción */}
      <Modal
        open={hubStep === 'guiso'}
        title="Añadir guiso / taco"
        subtitle="La receta y el alta viven en Producción"
        onClose={closeHub}
        footer={
          <>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => setHubStep('hub')}
            >
              Atrás
            </button>
            <Link
              className="btn btn-primary"
              to="/produccion/productos"
              onClick={closeHub}
            >
              Ir a Guisos / recetas
            </Link>
          </>
        }
      >
        <p style={{ margin: 0, lineHeight: 1.45 }}>
          Producción registra el guiso y su receta. Cuando aparezca en este
          catálogo, usa <strong>Ajustar precio</strong> (o Detalles) para fijar
          mayoreo y menudeo.
        </p>
      </Modal>

      <Modal
        open={productoDetalle != null && draft != null}
        title={productoDetalle?.nombre ?? 'Producto'}
        subtitle={
          productoDetalle
            ? esAccesorio(productoDetalle)
              ? 'Accesorio'
              : 'Guiso'
            : undefined
        }
        onClose={closeDetalle}
        footer={
          <>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={closeDetalle}
            >
              Cancelar
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={guardarDetalle}
            >
              Guardar
            </button>
          </>
        }
      >
        {productoDetalle && draft ? (
          <div className="stack productos-detalle" style={{ gap: '1.1rem' }}>
            {modalError ? (
              <div className="alert danger">{modalError}</div>
            ) : null}

            <section className="productos-detalle-block">
              <h3>Identidad</h3>
              <div className="productos-detalle-stats">
                <div>
                  <span className="dim">Tipo</span>
                  <strong>
                    {esAccesorio(productoDetalle) ? 'Accesorio' : 'Guiso'}
                  </strong>
                </div>
                <div>
                  <span className="dim">Stock</span>
                  <strong className="mono">
                    {stockProductoDisponible(data, productoDetalle.id_producto)}{' '}
                    u.
                  </strong>
                </div>
              </div>
            </section>

            <section className="productos-detalle-block">
              {(() => {
                const info = detalleInsumoOReceta(productoDetalle)
                return (
                  <>
                    <h3>{info.titulo}</h3>
                    <ul className="productos-detalle-list">
                      {info.lineas.map((line) => (
                        <li key={line}>{line}</li>
                      ))}
                    </ul>
                  </>
                )
              })()}
            </section>

            <section className="productos-detalle-block">
              <h3>Precios y estado</h3>
              <div className="form-grid">
                <div className="field" style={{ gridColumn: '1 / -1' }}>
                  <label>Descripción</label>
                  <input
                    value={draft.descripcion}
                    onChange={(e) =>
                      setDraft({ ...draft, descripcion: e.target.value })
                    }
                  />
                </div>
                <div className="field">
                  <label>Precio mayoreo</label>
                  <input
                    type="number"
                    min={0}
                    step={0.5}
                    value={draft.precio_mayoreo}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        precio_mayoreo: Number(e.target.value) || 0,
                      })
                    }
                  />
                </div>
                <div className="field">
                  <label>Precio menudeo</label>
                  <input
                    type="number"
                    min={0}
                    step={0.5}
                    value={draft.precio_menudeo}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        precio_menudeo: Number(e.target.value) || 0,
                      })
                    }
                  />
                </div>
                <div className="field">
                  <label>Estado</label>
                  <select
                    value={draft.activo ? 'activo' : 'inactivo'}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        activo: e.target.value === 'activo',
                      })
                    }
                  >
                    <option value="activo">Activo</option>
                    <option value="inactivo">Inactivo</option>
                  </select>
                </div>
              </div>
            </section>
          </div>
        ) : null}
      </Modal>
    </div>
  )
}
