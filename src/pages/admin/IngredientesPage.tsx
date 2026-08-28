import { useCallback, useMemo, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { ListFilter } from '../../components/ListFilter'
import { Modal } from '../../components/Modal'
import { useDataStore } from '../../data/DataStore'
import { focusAltaRow, onAltaFormKeyDown } from '../../utils/altaFormKeyboard'
import { matchesSearch } from '../../utils/search'
import './IngredientesPage.css'

type AltaInsumo = {
  key: string
  nombre: string
  unidad: string
}

function emptyInsumo(): AltaInsumo {
  return {
    key: crypto.randomUUID(),
    nombre: '',
    unidad: 'kg',
  }
}

/** Admin: solo materia prima. Empaque/equipo de venta se gestiona en Catálogo de productos. */
export function IngredientesPage() {
  const { data, addIngrediente } = useDataStore()
  const [rows, setRows] = useState<AltaInsumo[]>([emptyInsumo()])
  const [q, setQ] = useState('')
  const [altaOpen, setAltaOpen] = useState(false)

  const materiaPrima = useMemo(
    () => data.ingredientes.filter((i) => i.tipo === 'materia_prima'),
    [data.ingredientes],
  )

  const filtrados = useMemo(() => {
    return materiaPrima.filter((ing) =>
      matchesSearch(q, ing.nombre, ing.unidad_medida, 'materia prima'),
    )
  }, [materiaPrima, q])

  const validRows = rows.filter((r) => r.nombre.trim())

  const closeAlta = useCallback(() => {
    setAltaOpen(false)
    setRows([emptyInsumo()])
  }, [])

  function updateRow(key: string, patch: Partial<AltaInsumo>) {
    setRows((prev) =>
      prev.map((r) => (r.key === key ? { ...r, ...patch } : r)),
    )
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (validRows.length === 0) return
    for (const r of validRows) {
      addIngrediente({
        nombre: r.nombre.trim(),
        unidad_medida: r.unidad,
        tipo: 'materia_prima',
      })
    }
    closeAlta()
  }

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1>Insumos</h1>
          <p>
            Materia prima para recetas y producción. Canasta, anafre y demás
            accesorios de venta solo en{' '}
            <Link className="linkish" to="/admin/productos">
              Catálogo de productos
            </Link>
            .
          </p>
        </div>
      </div>

      <ListFilter
        value={q}
        onChange={setQ}
        placeholder="Buscar materia prima…"
        resultCount={filtrados.length}
        totalCount={materiaPrima.length}
        action={
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setAltaOpen(true)}
          >
            Agregar insumo
          </button>
        }
      />

      <div className="table-wrap">
        <table className="data">
          <thead>
            <tr>
              <th>Nombre</th>
              <th>Unidad</th>
              <th>Stock disponible</th>
            </tr>
          </thead>
          <tbody>
            {filtrados.length === 0 ? (
              <tr>
                <td colSpan={3} className="muted">
                  Sin resultados.
                </td>
              </tr>
            ) : (
              filtrados.map((ing) => {
                const stock = data.lotesInsumo
                  .filter((l) => l.id_ingrediente === ing.id_ingrediente)
                  .reduce((s, l) => s + l.cantidad_disponible, 0)
                return (
                  <tr key={ing.id_ingrediente}>
                    <td>{ing.nombre}</td>
                    <td>{ing.unidad_medida}</td>
                    <td>{stock}</td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>

      <Modal
        open={altaOpen}
        title="Agregar materia prima"
        subtitle="Para canasta, anafre u otro accesorio de venta → Catálogo de productos"
        onClose={closeAlta}
        footer={
          <>
            <button type="button" className="btn btn-ghost" onClick={closeAlta}>
              Cancelar
            </button>
            <button
              type="submit"
              form="alta-insumo-form"
              className="btn btn-primary"
              disabled={validRows.length === 0}
            >
              Guardar{validRows.length > 1 ? ` (${validRows.length})` : ''}
            </button>
          </>
        }
      >
        <form
          id="alta-insumo-form"
          className="alta-rows"
          onSubmit={onSubmit}
          onKeyDown={onAltaFormKeyDown}
        >
          {rows.map((row, idx) => (
            <div key={row.key} className="alta-row" data-alta-row={row.key}>
              <div className="alta-row-head">
                <p className="alta-row-title">Insumo {idx + 1}</p>
                <div className="alta-row-actions">
                  {rows.length > 1 ? (
                    <button
                      type="button"
                      className="btn btn-ghost btn-icon"
                      aria-label="Quitar fila"
                      onClick={() =>
                        setRows((prev) => prev.filter((r) => r.key !== row.key))
                      }
                    >
                      −
                    </button>
                  ) : null}
                  {idx === rows.length - 1 ? (
                    <button
                      type="button"
                      className="btn btn-primary btn-icon"
                      aria-label="Agregar otro insumo"
                      onClick={() => {
                        const next = emptyInsumo()
                        setRows((prev) => [...prev, next])
                        focusAltaRow(next.key)
                      }}
                    >
                      +
                    </button>
                  ) : null}
                </div>
              </div>
              <div className="form-grid">
                <div className="field">
                  <label>Nombre</label>
                  <input
                    value={row.nombre}
                    onChange={(e) =>
                      updateRow(row.key, { nombre: e.target.value })
                    }
                    placeholder="Papa, frijol, cebolla…"
                  />
                </div>
                <div className="field">
                  <label>Unidad</label>
                  <select
                    value={row.unidad}
                    onChange={(e) =>
                      updateRow(row.key, { unidad: e.target.value })
                    }
                  >
                    <option value="kg">kg</option>
                    <option value="L">L</option>
                    <option value="pza">pza</option>
                  </select>
                </div>
              </div>
            </div>
          ))}
        </form>
      </Modal>
    </div>
  )
}
