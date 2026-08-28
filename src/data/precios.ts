import type { Producto, TipoPrecioVenta } from './types'

export const TIPO_PRECIO_LABEL: Record<TipoPrecioVenta, string> = {
  mayoreo: 'Mayoreo',
  menudeo: 'Menudeo',
}

export function precioPorTipo(
  producto: Pick<Producto, 'precio_mayoreo' | 'precio_menudeo'>,
  tipo: TipoPrecioVenta,
): number {
  if (tipo === 'mayoreo') return producto.precio_mayoreo
  return producto.precio_menudeo
}
