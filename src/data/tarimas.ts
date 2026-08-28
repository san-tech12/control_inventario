import type { Bodega, Tarima } from './types'

/** Etiqueta sistema = anaquel físico: código + nombre + pasillo (+ bodega). */
export function labelTarima(
  tarima: Pick<Tarima, 'codigo' | 'nombre' | 'pasillo'> | null | undefined,
  bodega?: Pick<Bodega, 'nombre'> | null,
  opts?: { short?: boolean },
): string {
  if (!tarima) return '—'
  const parts = [tarima.codigo]
  if (tarima.nombre?.trim()) parts.push(tarima.nombre.trim())
  if (!opts?.short && tarima.pasillo?.trim()) parts.push(tarima.pasillo.trim())
  if (!opts?.short && bodega?.nombre) parts.push(bodega.nombre)
  return parts.join(' · ')
}
