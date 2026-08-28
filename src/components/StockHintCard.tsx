/** Tarjeta visual de stock (solo informativa, no bloquea el pedido). */
export function StockHintCard({
  nombre,
  stock,
  unidad = 'u.',
  pedida,
  tipo,
  compact = false,
}: {
  nombre: string
  stock: number
  unidad?: string
  pedida?: number
  tipo?: 'guiso' | 'accesorio'
  /** Versión estrecha (p. ej. al lado de una línea de OV). */
  compact?: boolean
}) {
  const nivel =
    stock <= 0 ? 'critical' : pedida != null && stock < pedida ? 'warn' : 'ok'
  const label =
    stock <= 0
      ? tipo === 'accesorio'
        ? 'Sin stock'
        : 'Sin stock'
      : pedida != null && stock < pedida
        ? 'Insuficiente'
        : 'Disponible'

  const qty = Number.isInteger(stock) ? String(stock) : stock.toFixed(1)

  if (compact) {
    return (
      <div
        className={`stock-hint stock-hint-compact stock-hint-${nivel}`}
        aria-live="polite"
        title={`${nombre}: ${label}`}
      >
        <span
          className={`badge ${
            nivel === 'ok' ? 'success' : nivel === 'warn' ? 'warning' : 'danger'
          }`}
        >
          Stock
        </span>
        <div className="stock-hint-value">
          {qty}
          <span className="dim"> {unidad}</span>
        </div>
        <div className="stock-hint-meta">{label}</div>
        {pedida != null && pedida > 0 && stock < pedida ? (
          <div className="stock-hint-meta">
            Faltan {Math.max(0, Math.ceil(pedida - stock))}
          </div>
        ) : null}
      </div>
    )
  }

  return (
    <div className={`stock-hint stock-hint-${nivel}`} aria-live="polite">
      <div className="stock-hint-top">
        <span
          className={`badge ${
            nivel === 'ok' ? 'success' : nivel === 'warn' ? 'warning' : 'danger'
          }`}
        >
          {tipo === 'accesorio' ? 'Accesorio' : 'Stock'}
        </span>
        <span className="dim">{label}</span>
      </div>
      <div className="stock-hint-name">{nombre}</div>
      <div className="stock-hint-value">
        {qty}
        <span className="dim"> {unidad}</span>
      </div>
      {pedida != null && pedida > 0 ? (
        <div className="stock-hint-meta">
          Pedido: {pedida} ·{' '}
          {stock >= pedida
            ? 'cubre la línea'
            : `faltan ${Math.max(0, Math.ceil(pedida - stock))}`}
        </div>
      ) : null}
    </div>
  )
}
