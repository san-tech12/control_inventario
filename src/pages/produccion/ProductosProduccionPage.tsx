import { useMemo, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useDataStore } from '../../data/DataStore'
import { DecimalField } from '../../components/DecimalField'
import type { TipoInsumo } from '../../data/types'

/** Precio lo define Admin en Catálogo; Producción solo crea guiso + receta. */
const PRECIO_PENDIENTE_ADMIN = 0

type LineaReceta = {
  id_ingrediente: number
  cantidad_requerida: number
}

export function ProductosProduccionPage() {
  const { data, addProductoConReceta, addIngrediente } = useDataStore()
  const [nombre, setNombre] = useState('')
  const [descripcion, setDescripcion] = useState('')
  const materiasPrimas = useMemo(
    () => data.ingredientes.filter((i) => i.tipo === 'materia_prima'),
    [data.ingredientes],
  )
  const primerInsumo = materiasPrimas[0]?.id_ingrediente ?? 0

  const [lineas, setLineas] = useState<LineaReceta[]>(() => {
    const base = data.ingredientes.filter((i) => i.tipo === 'materia_prima')
    if (base.length === 0) return []
    return base.slice(0, 2).map((i) => ({
      id_ingrediente: i.id_ingrediente,
      cantidad_requerida: 0.04,
    }))
  })
  const [msg, setMsg] = useState('')
  const [error, setError] = useState('')
  const [nuevoEnLinea, setNuevoEnLinea] = useState<number | null>(null)
  const [ingNombre, setIngNombre] = useState('')
  const [ingUnidad, setIngUnidad] = useState('kg')
  const [ingTipo, setIngTipo] = useState<TipoInsumo>('materia_prima')

  function cerrarNuevoInsumo() {
    setNuevoEnLinea(null)
    setIngNombre('')
    setIngUnidad('kg')
    setIngTipo('materia_prima')
  }

  function guardarInsumoRapido(): number | null {
    if (!ingNombre.trim()) {
      setError('Escribe el nombre del nuevo insumo o cancela.')
      return null
    }
    const creado = addIngrediente({
      nombre: ingNombre.trim(),
      unidad_medida: ingUnidad,
      tipo: ingTipo,
    })
    const idx = nuevoEnLinea
    if (idx != null && creado.tipo === 'materia_prima') {
      setLineas((prev) =>
        prev.map((l, i) =>
          i === idx ? { ...l, id_ingrediente: creado.id_ingrediente } : l,
        ),
      )
      cerrarNuevoInsumo()
      setError('')
      setMsg(`${creado.nombre} añadido al catálogo y a la receta.`)
      return creado.id_ingrediente
    }
    cerrarNuevoInsumo()
    setError(
      `${creado.nombre} quedó en Insumos, pero la receta solo usa materia prima. Elige un tipo materia prima o selecciónalo en Insumos.`,
    )
    return null
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError('')
    setMsg('')

    if (!nombre.trim()) {
      setError('Escribe el nombre del producto.')
      return
    }

    const lineaNuevo = nuevoEnLinea
    let recetaActual = [...lineas]

    // Si dejaron abierto el alta de insumo, intentar guardarlo y seguir
    if (lineaNuevo != null) {
      if (ingNombre.trim()) {
        const idNuevo = guardarInsumoRapido()
        if (idNuevo == null) return
        recetaActual = recetaActual.map((l, i) =>
          i === lineaNuevo ? { ...l, id_ingrediente: idNuevo } : l,
        )
      } else {
        cerrarNuevoInsumo()
      }
    }

    const receta = recetaActual.filter(
      (l) => l.cantidad_requerida > 0 && l.id_ingrediente > 0,
    )
    if (receta.length === 0) {
      setError(
        'La receta necesita al menos un ingrediente con cantidad mayor a 0.',
      )
      return
    }
    const ids = receta.map((l) => l.id_ingrediente)
    if (new Set(ids).size !== ids.length) {
      setError(
        'Hay ingredientes duplicados en la receta. Elimina la línea de más o cámbiala.',
      )
      return
    }

    const producto = addProductoConReceta({
      producto: {
        nombre: nombre.trim(),
        descripcion: descripcion.trim() || nombre.trim(),
        precio_mayoreo: PRECIO_PENDIENTE_ADMIN,
        precio_menudeo: PRECIO_PENDIENTE_ADMIN,
        activo: true,
      },
      receta,
    })
    setMsg(
      `Guiso "${producto.nombre}" registrado. Ya puedes producirlo. Admin define el precio en Catálogo.`,
    )
    setNombre('')
    setDescripcion('')
    setLineas(
      materiasPrimas.slice(0, 2).map((i) => ({
        id_ingrediente: i.id_ingrediente,
        cantidad_requerida: 0.04,
      })),
    )
  }

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1>Guisos / recetas</h1>
          <p>Defines guiso y receta; el precio lo fija Admin en Catálogo.</p>
        </div>
        <Link to="/produccion/nueva" className="btn btn-primary">
          Ir a producir
        </Link>
      </div>

      <form className="card stack" onSubmit={onSubmit}>
        <div className="form-grid">
          <div className="field">
            <label>Nombre</label>
            <input
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              placeholder="Taco rajas"
              required
            />
          </div>
          <div className="field">
            <label>Descripción</label>
            <input
              value={descripcion}
              onChange={(e) => setDescripcion(e.target.value)}
            />
          </div>
        </div>

        <h2>Receta (por unidad)</h2>
        {lineas.length === 0 ? (
          <p className="alert warning" style={{ margin: 0 }}>
            No hay materias primas en insumos. Añade una línea y crea el
            ingrediente, o ve al catálogo de insumos.
          </p>
        ) : null}

        {lineas.map((linea, index) => {
          const valueSelect =
            nuevoEnLinea === index
              ? '__nuevo__'
              : String(linea.id_ingrediente || primerInsumo || '')
          const duplicado =
            linea.id_ingrediente > 0 &&
            lineas.some(
              (l, i) =>
                i !== index && l.id_ingrediente === linea.id_ingrediente,
            )
          return (
            <div className="stack" key={index}>
              <div className="form-grid">
                <div className="field">
                  <label>Ingrediente (insumo)</label>
                  <select
                    value={valueSelect}
                    onChange={(e) => {
                      const v = e.target.value
                      if (v === '__nuevo__') {
                        setNuevoEnLinea(index)
                        setIngTipo('materia_prima')
                        setError('')
                        return
                      }
                      if (nuevoEnLinea === index) cerrarNuevoInsumo()
                      setLineas((prev) =>
                        prev.map((l, i) =>
                          i === index
                            ? { ...l, id_ingrediente: Number(v) }
                            : l,
                        ),
                      )
                    }}
                  >
                    {materiasPrimas.map((ing) => (
                      <option
                        key={ing.id_ingrediente}
                        value={String(ing.id_ingrediente)}
                      >
                        {ing.nombre} ({ing.unidad_medida})
                      </option>
                    ))}
                    <option value="__nuevo__">
                      ＋ Añadir nuevo ingrediente…
                    </option>
                  </select>
                  {duplicado ? (
                    <span
                      style={{
                        fontSize: '0.8em',
                        color: 'var(--danger)',
                        marginTop: '0.25rem',
                      }}
                    >
                      Duplicado: elimina esta línea o cambia el ingrediente.
                    </span>
                  ) : null}
                </div>
                <DecimalField
                  label="Cantidad requerida"
                  value={linea.cantidad_requerida}
                  min={0}
                  onChange={(n) =>
                    setLineas((prev) =>
                      prev.map((l, i) =>
                        i === index ? { ...l, cantidad_requerida: n } : l,
                      ),
                    )
                  }
                />
                <div className="field" style={{ justifyContent: 'flex-end' }}>
                  <label>&nbsp;</label>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    disabled={lineas.length <= 1}
                    title={
                      lineas.length <= 1
                        ? 'Deja al menos una línea en la receta'
                        : 'Quitar de la receta'
                    }
                    onClick={() => {
                      setLineas((prev) => prev.filter((_, i) => i !== index))
                      setNuevoEnLinea((cur) => {
                        if (cur == null) return null
                        if (cur === index) return null
                        if (cur > index) return cur - 1
                        return cur
                      })
                      setError('')
                    }}
                  >
                    Eliminar línea
                  </button>
                </div>
              </div>

              {nuevoEnLinea === index ? (
                <div className="alert info stack" style={{ margin: 0 }}>
                  <strong>Nuevo insumo (queda en catálogo Insumos)</strong>
                  <div className="form-grid">
                    <div className="field">
                      <label>Nombre</label>
                      <input
                        value={ingNombre}
                        onChange={(e) => setIngNombre(e.target.value)}
                        placeholder="Ej. Rajas, Queso…"
                        autoFocus
                        onKeyDown={(ev) => {
                          if (ev.key === 'Enter') {
                            ev.preventDefault()
                            guardarInsumoRapido()
                          }
                        }}
                      />
                    </div>
                    <div className="field">
                      <label>Unidad</label>
                      <select
                        value={ingUnidad}
                        onChange={(e) => setIngUnidad(e.target.value)}
                      >
                        <option value="kg">kg</option>
                        <option value="L">L</option>
                        <option value="pza">pza</option>
                      </select>
                    </div>
                    <div className="field">
                      <label>Tipo</label>
                      <select
                        value={ingTipo}
                        onChange={(e) =>
                          setIngTipo(e.target.value as TipoInsumo)
                        }
                      >
                        <option value="materia_prima">
                          Materia prima (receta)
                        </option>
                        <option value="empaque">Empaque</option>
                        <option value="equipo">Equipo</option>
                      </select>
                    </div>
                  </div>
                  <div className="form-actions">
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      disabled={!ingNombre.trim()}
                      onClick={() => guardarInsumoRapido()}
                    >
                      Guardar insumo
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => {
                        cerrarNuevoInsumo()
                        setError('')
                      }}
                    >
                      Cancelar
                    </button>
                  </div>
                </div>
              ) : null}
            </div>
          )
        })}

        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={() => {
            if (primerInsumo) {
              setLineas((prev) => [
                ...prev,
                { id_ingrediente: primerInsumo, cantidad_requerida: 0.01 },
              ])
              return
            }
            const nextIndex = lineas.length
            setLineas((prev) => [
              ...prev,
              { id_ingrediente: 0, cantidad_requerida: 0.01 },
            ])
            setNuevoEnLinea(nextIndex)
            setIngTipo('materia_prima')
          }}
        >
          Agregar línea a receta
        </button>

        {error ? <div className="alert danger">{error}</div> : null}
        {msg ? <div className="alert success">{msg}</div> : null}
        <button type="submit" className="btn btn-primary">
          Guardar guiso
        </button>
      </form>

      <div className="table-wrap">
        <table className="data">
          <thead>
            <tr>
              <th>Producto</th>
              <th>Receta</th>
              <th>Estado</th>
            </tr>
          </thead>
          <tbody>
            {data.productos
              .filter((p) => p.tipo_producto === 'guiso')
              .map((p) => {
              const items = data.recetas.filter(
                (r) => r.id_producto === p.id_producto,
              )
              return (
                <tr key={p.id_producto}>
                  <td>{p.nombre}</td>
                  <td>{items.length} insumos</td>
                  <td>
                    <span
                      className={`badge ${p.activo ? 'success' : 'neutral'}`}
                    >
                      {p.activo ? 'activo' : 'inactivo'}
                    </span>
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
