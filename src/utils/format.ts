/** Acepta "25.5" o "25,5" y devuelve número o null */
export function parseDecimal(value: string): number | null {
  const cleaned = value.trim().replace(/\s/g, '').replace(',', '.')
  if (!cleaned || cleaned === '.' || cleaned === '-') return null
  const n = Number(cleaned)
  return Number.isFinite(n) ? n : null
}

/** Formatea mientras se escribe: 5512345678 → 55 1234 5678 */
export function formatPhoneInput(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 10)
  if (digits.length <= 2) return digits
  if (digits.length <= 6) return `${digits.slice(0, 2)} ${digits.slice(2)}`
  return `${digits.slice(0, 2)} ${digits.slice(2, 6)} ${digits.slice(6)}`
}

/** Guarda contacto normalizado (solo dígitos, 10) o vacío */
export function normalizePhone(raw: string): string {
  return raw.replace(/\D/g, '').slice(0, 10)
}

export function displayPhone(stored: string): string {
  return formatPhoneInput(stored)
}

/** Condiciones de pago (catálogo o snapshot OV). Solo informativo. */
export function displayCondicionesPago(
  condiciones: string | null | undefined,
  dias: number | null | undefined,
): string {
  const texto = (condiciones ?? '').trim()
  if (texto) {
    if (dias != null && dias > 0 && !/\d+\s*d[ií]as/i.test(texto)) {
      return `${texto} · ${dias} días`
    }
    return texto
  }
  if (dias === 0) return 'Contado'
  if (dias != null && dias > 0) return `Crédito ${dias} días`
  return 'Sin condición registrada'
}
