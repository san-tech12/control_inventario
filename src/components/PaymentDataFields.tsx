/** Normaliza CLABE a solo dígitos (máx. 18). */
export function normalizeClabe(raw: string): string {
  return raw.replace(/\D/g, '').slice(0, 18)
}

export function formatClabeInput(digits: string): string {
  const d = normalizeClabe(digits)
  return d.replace(/(\d{4})(?=\d)/g, '$1 ').trim()
}

export function PaymentDataFields({
  title = 'Datos de pago',
  hint,
  nombre,
  clabe,
  referencia,
  onNombre,
  onClabe,
  onReferencia,
}: {
  title?: string
  hint?: string
  nombre: string
  clabe: string
  referencia: string
  onNombre: (v: string) => void
  onClabe: (normalized: string) => void
  onReferencia: (v: string) => void
}) {
  return (
    <section className="stack">
      <strong>{title}</strong>
      {hint ? (
        <p className="muted" style={{ margin: 0, fontSize: '0.9em' }}>
          {hint}
        </p>
      ) : null}
      <div className="form-grid">
        <div className="field">
          <label>Nombre del beneficiario</label>
          <input
            value={nombre}
            onChange={(e) => onNombre(e.target.value)}
            placeholder="Razón social o titular"
            autoComplete="name"
          />
        </div>
        <div className="field">
          <label>CLABE</label>
          <input
            inputMode="numeric"
            autoComplete="off"
            placeholder="012 345 6789 0123 4567"
            value={formatClabeInput(clabe)}
            onChange={(e) => onClabe(normalizeClabe(e.target.value))}
            maxLength={22}
          />
          <span className="dim">
            {clabe.length}/18 dígitos
            {clabe.length > 0 && clabe.length < 18 ? ' · incompleta' : ''}
          </span>
        </div>
        <div className="field">
          <label>Referencia</label>
          <input
            value={referencia}
            onChange={(e) => onReferencia(e.target.value)}
            placeholder="Concepto / folio de transferencia"
          />
        </div>
      </div>
    </section>
  )
}

export function PaymentDataReadonly({
  nombre,
  clabe,
  referencia,
  title,
  hint,
  variant = 'neutral',
}: {
  nombre: string | null
  clabe: string | null
  referencia: string | null
  title?: string
  hint?: string
  /** cobro = ingreso (venta); egreso = pago a proveedor */
  variant?: 'cobro' | 'egreso' | 'neutral'
}) {
  if (!nombre && !clabe && !referencia) {
    return (
      <div className="muted" style={{ fontSize: '0.9em' }}>
        Sin datos bancarios capturados.
      </div>
    )
  }
  return (
    <div className={`pago-datos-box pago-datos-${variant}`}>
      {title ? (
        <div className="row" style={{ gap: '0.5rem', flexWrap: 'wrap' }}>
          <span
            className={`badge ${
              variant === 'cobro'
                ? 'success'
                : variant === 'egreso'
                  ? 'warning'
                  : 'neutral'
            }`}
          >
            {variant === 'cobro'
              ? 'COBRO'
              : variant === 'egreso'
                ? 'PAGO'
                : 'BANCO'}
          </span>
          <strong>{title}</strong>
        </div>
      ) : null}
      {hint ? (
        <p className="muted" style={{ margin: 0, fontSize: '0.85em' }}>
          {hint}
        </p>
      ) : null}
      <div className="pago-datos">
        <div>
          <span className="dim">Beneficiario</span>
          <strong>{nombre || '—'}</strong>
        </div>
        <div>
          <span className="dim">CLABE</span>
          <strong className="mono">
            {clabe ? formatClabeInput(clabe) : '—'}
          </strong>
        </div>
        <div>
          <span className="dim">Referencia</span>
          <strong className="mono">{referencia || '—'}</strong>
        </div>
      </div>
    </div>
  )
}
