/** Normaliza texto para búsqueda (minúsculas, sin acentos). */
export function normalizeSearch(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .trim()
}

/** True si el query está vacío o aparece en alguno de los campos. */
export function matchesSearch(
  query: string,
  ...parts: Array<string | number | null | undefined>
): boolean {
  const q = normalizeSearch(query)
  if (!q) return true
  const haystack = normalizeSearch(
    parts
      .filter((p) => p != null && p !== '')
      .map(String)
      .join(' '),
  )
  return haystack.includes(q)
}
