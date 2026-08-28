import type { CSSProperties, ReactNode } from 'react'

/** Paleta de prueba (prompt Copilot) */
export const INVENTORY_PALETTE = {
  fondo: '#F5F5F5',
  texto: '#333333',
  suficiente: '#4CAF50',
  alerta: '#FF9800',
  critico: '#F44336',
  categoria: '#2196F3',
  empaque: '#FFEB3B',
  blanco: '#FFFFFF',
  borde: '#E0E0E0',
} as const

export type StockEstado = 'suficiente' | 'bajo' | 'critico'
export type InventoryCategoria = 'general' | 'empaque' | string

export interface InventoryRow {
  id: string | number
  producto: string
  categoria: InventoryCategoria
  stock: number
}

function resolveEstado(stock: number): StockEstado {
  if (stock <= 20) return 'critico'
  if (stock <= 80) return 'bajo'
  return 'suficiente'
}

function estadoColor(estado: StockEstado): string {
  if (estado === 'suficiente') return INVENTORY_PALETTE.suficiente
  if (estado === 'bajo') return INVENTORY_PALETTE.alerta
  return INVENTORY_PALETTE.critico
}

function estadoLabel(estado: StockEstado): string {
  if (estado === 'suficiente') return 'Suficiente'
  if (estado === 'bajo') return 'Bajo'
  return 'Crítico'
}

function categoriaColor(categoria: InventoryCategoria): string {
  const key = String(categoria).toLowerCase()
  if (key.includes('empaque')) return INVENTORY_PALETTE.empaque
  return INVENTORY_PALETTE.categoria
}

const styles = {
  wrap: {
    background: INVENTORY_PALETTE.fondo,
    color: INVENTORY_PALETTE.texto,
    borderRadius: 16,
    border: `1px solid ${INVENTORY_PALETTE.borde}`,
    overflow: 'hidden',
    boxShadow: '0 8px 24px rgba(51, 51, 51, 0.08)',
  } satisfies CSSProperties,
  header: {
    padding: '14px 18px',
    background: INVENTORY_PALETTE.blanco,
    borderBottom: `1px solid ${INVENTORY_PALETTE.borde}`,
  } satisfies CSSProperties,
  title: {
    margin: 0,
    fontSize: '1.05rem',
    fontWeight: 700,
    color: INVENTORY_PALETTE.texto,
  } satisfies CSSProperties,
  subtitle: {
    margin: '4px 0 0',
    fontSize: '0.85rem',
    color: '#666666',
  } satisfies CSSProperties,
  scroll: {
    overflowX: 'auto',
  } satisfies CSSProperties,
  table: {
    width: '100%',
    borderCollapse: 'collapse',
    minWidth: 520,
    background: INVENTORY_PALETTE.blanco,
  } satisfies CSSProperties,
  th: {
    textAlign: 'left',
    padding: '12px 16px',
    fontSize: '0.75rem',
    textTransform: 'uppercase',
    letterSpacing: '0.04em',
    color: '#666666',
    background: '#FAFAFA',
    borderBottom: `1px solid ${INVENTORY_PALETTE.borde}`,
  } satisfies CSSProperties,
  td: {
    padding: '14px 16px',
    borderBottom: `1px solid ${INVENTORY_PALETTE.borde}`,
    verticalAlign: 'middle',
    fontSize: '0.95rem',
  } satisfies CSSProperties,
  stock: {
    fontWeight: 700,
    fontVariantNumeric: 'tabular-nums',
  } satisfies CSSProperties,
  empty: {
    padding: 24,
    textAlign: 'center',
    color: '#777777',
    background: INVENTORY_PALETTE.blanco,
  } satisfies CSSProperties,
} as const

function Badge({
  children,
  background,
  color = INVENTORY_PALETTE.texto,
}: {
  children: ReactNode
  background: string
  color?: string
}) {
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        padding: '4px 10px',
        borderRadius: 999,
        fontSize: '0.78rem',
        fontWeight: 700,
        background,
        color,
        border: `1px solid ${background === INVENTORY_PALETTE.empaque ? '#E6D600' : 'transparent'}`,
      }}
    >
      {children}
    </span>
  )
}

export function InventoryTable({
  rows,
  title = 'Inventario disponible',
  subtitle = 'Vista de prueba con paleta clara',
}: {
  rows: InventoryRow[]
  title?: string
  subtitle?: string
}) {
  return (
    <section style={styles.wrap}>
      <div style={styles.header}>
        <h2 style={styles.title}>{title}</h2>
        <p style={styles.subtitle}>{subtitle}</p>
      </div>

      {rows.length === 0 ? (
        <div style={styles.empty}>Sin productos en inventario</div>
      ) : (
        <div style={styles.scroll}>
          <table style={styles.table}>
            <thead>
              <tr>
                <th style={styles.th}>Producto</th>
                <th style={styles.th}>Categoría</th>
                <th style={styles.th}>Stock</th>
                <th style={styles.th}>Estado</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const estado = resolveEstado(row.stock)
                const catBg = categoriaColor(row.categoria)
                const catText =
                  catBg === INVENTORY_PALETTE.empaque
                    ? INVENTORY_PALETTE.texto
                    : '#FFFFFF'
                return (
                  <tr key={row.id}>
                    <td style={styles.td}>
                      <strong>{row.producto}</strong>
                    </td>
                    <td style={styles.td}>
                      <Badge background={catBg} color={catText}>
                        {row.categoria}
                      </Badge>
                    </td>
                    <td style={{ ...styles.td, ...styles.stock }}>{row.stock}</td>
                    <td style={styles.td}>
                      <Badge
                        background={`${estadoColor(estado)}22`}
                        color={estadoColor(estado)}
                      >
                        {estadoLabel(estado)}
                      </Badge>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
