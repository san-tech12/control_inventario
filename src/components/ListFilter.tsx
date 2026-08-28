import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import './ListFilter.css'

export type ListFilterChip = {
  id: string
  label: string
}

export function ListFilter({
  value,
  onChange,
  placeholder = 'Buscar…',
  chips,
  chip = 'all',
  onChipChange,
  resultCount,
  totalCount,
  action,
}: {
  value: string
  onChange: (value: string) => void
  placeholder?: string
  chips?: ListFilterChip[]
  chip?: string
  onChipChange?: (id: string) => void
  resultCount?: number
  totalCount?: number
  /** Botón u acción al lado del buscador (p. ej. Agregar). */
  action?: ReactNode
}) {
  const showCount =
    typeof resultCount === 'number' && typeof totalCount === 'number'
  const hasChips = Boolean(chips && onChipChange && chips.length > 0)
  const filtroActivo = hasChips && chip !== 'all'
  const [open, setOpen] = useState(false)
  const panelId = useId()
  const toggleWrapRef = useRef<HTMLDivElement>(null)

  const activeLabel =
    chips?.find((c) => c.id === chip)?.label ??
    (filtroActivo ? 'Filtro' : null)

  useEffect(() => {
    if (!open) return
    function onDoc(e: MouseEvent) {
      if (!toggleWrapRef.current?.contains(e.target as Node)) setOpen(false)
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onDoc)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDoc)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div className="list-filter">
      <div className="list-filter-bar">
        <div className="list-filter-search">
          <input
            type="search"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder={placeholder}
            aria-label={placeholder}
          />
          {value ? (
            <button
              type="button"
              className="list-filter-clear"
              aria-label="Limpiar búsqueda"
              onClick={() => onChange('')}
            >
              ✕
            </button>
          ) : null}
        </div>

        {action ? (
          <div className="list-filter-action">{action}</div>
        ) : null}

        {hasChips ? (
          <div className="list-filter-toggle-wrap" ref={toggleWrapRef}>
            <button
              type="button"
              className={`list-filter-toggle${open || filtroActivo ? ' active' : ''}`}
              aria-expanded={open}
              aria-haspopup="listbox"
              aria-controls={panelId}
              aria-label={
                filtroActivo ? `Filtro: ${activeLabel}` : 'Abrir filtros'
              }
              onClick={() => setOpen((v) => !v)}
            >
              <span className="list-filter-toggle-label">Filtro</span>
              {filtroActivo ? (
                <span className="list-filter-toggle-badge">{activeLabel}</span>
              ) : null}
              <span className="list-filter-caret" aria-hidden>
                {open ? '▴' : '▾'}
              </span>
            </button>

            {open ? (
              <div
                id={panelId}
                className="list-filter-popover"
                role="listbox"
                aria-label="Filtros"
              >
                <div className="list-filter-chips">
                  {chips!.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      role="option"
                      aria-selected={chip === c.id}
                      className={`list-filter-chip${chip === c.id ? ' active' : ''}`}
                      onClick={() => {
                        onChipChange!(c.id)
                        setOpen(false)
                      }}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>
                {filtroActivo ? (
                  <button
                    type="button"
                    className="list-filter-reset"
                    onClick={() => {
                      onChipChange!('all')
                      setOpen(false)
                    }}
                  >
                    Limpiar filtro
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}

        {showCount ? (
          <span className="list-filter-count">
            {resultCount === totalCount
              ? `${totalCount}`
              : `${resultCount} de ${totalCount}`}
          </span>
        ) : null}
      </div>
    </div>
  )
}
