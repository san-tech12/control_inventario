/** Banner corto para narrar el flujo central OV en demos en vivo. */
export function FlujoPasoBanner({
  paso,
  de = 5,
  titulo,
  detalle,
}: {
  paso: number
  de?: number
  titulo: string
  detalle: string
}) {
  return (
    <div className="flujo-banner flujo-banner-paso">
      <span className="badge neutral">
        Paso {paso}/{de}
      </span>
      <div>
        <strong>{titulo}</strong>
        <div className="muted" style={{ fontSize: '0.9em' }}>
          {detalle}
        </div>
      </div>
    </div>
  )
}
