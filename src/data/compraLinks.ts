/** Cantidad sugerida al avisar compra de accesorio sin stock. */
export const CANTIDAD_COMPRA_ACCESORIO_SUGERIDA = 20

/** Deep link a Nueva compra con insumo y cantidad prellenados. */
export function hrefNuevaCompraInsumo(
  id_ingrediente: number,
  cantidad = CANTIDAD_COMPRA_ACCESORIO_SUGERIDA,
) {
  return `/comprador/nueva?insumo=${id_ingrediente}&cantidad=${cantidad}`
}
