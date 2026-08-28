import { formatPhoneInput, normalizePhone } from '../utils/format'

export function PhoneField({
  label = 'Contacto / teléfono',
  value,
  onChange,
  placeholder = '55 1234 5678',
}: {
  label?: string
  value: string
  onChange: (normalized: string) => void
  placeholder?: string
}) {
  return (
    <div className="field">
      <label>{label}</label>
      <input
        type="tel"
        inputMode="numeric"
        autoComplete="tel"
        placeholder={placeholder}
        value={formatPhoneInput(value)}
        onChange={(e) => onChange(normalizePhone(e.target.value))}
        maxLength={13}
      />
    </div>
  )
}
