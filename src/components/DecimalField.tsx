import { useState } from 'react'
import { parseDecimal } from '../utils/format'

export function DecimalField({
  label,
  value,
  onChange,
  min = 0,
  step = '0.01',
}: {
  label: string
  value: number
  onChange: (n: number) => void
  min?: number
  step?: string
}) {
  const [text, setText] = useState(String(value))

  return (
    <div className="field">
      <label>{label}</label>
      <input
        type="text"
        inputMode="decimal"
        step={step}
        value={text}
        onChange={(e) => {
          const raw = e.target.value
          if (!/^\d*[.,]?\d*$/.test(raw) && raw !== '') return
          setText(raw)
          const parsed = parseDecimal(raw)
          if (parsed !== null && parsed >= min) onChange(parsed)
        }}
        onBlur={() => {
          const parsed = parseDecimal(text)
          if (parsed === null || parsed < min) {
            setText(String(value))
            return
          }
          setText(String(parsed))
          onChange(parsed)
        }}
      />
    </div>
  )
}
