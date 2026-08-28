import type {
  AppData,
  EstadoPagoOrden,
  OrdenCarga,
  Producto,
  TipoPrecioVenta,
} from './types'
import { precioPorTipo, TIPO_PRECIO_LABEL } from './precios'

export interface LineaFormatoPago {
  id_producto: number
  producto: string
  cantidad: number
  tipo_precio: TipoPrecioVenta
  precio_unitario: number
  importe: number
}

export interface FormatoPagoOrden {
  lineas: LineaFormatoPago[]
  totalUnidades: number
  totalImporte: number
  /** Texto corto para notificaciones */
  texto: string
}

function money(n: number) {
  return `$${Math.round(n).toLocaleString('es-MX')}`
}

export type LineaPedidoPrecio = {
  id_producto: number
  cantidad: number
  tipo_precio: TipoPrecioVenta
  /** Si viene, se respeta el snapshot (OV ya creada) */
  precio_aplicado?: number
}

/** Formato de pago desde líneas borrador (antes de crear OC). */
export function formatoPagoLineas(
  productos: Producto[],
  lineas: LineaPedidoPrecio[],
): FormatoPagoOrden {
  const mapped: LineaFormatoPago[] = []
  for (const l of lineas) {
    if (l.cantidad <= 0) continue
    const prod = productos.find((p) => p.id_producto === l.id_producto)
    if (!prod) continue
    const precio =
      l.precio_aplicado != null
        ? l.precio_aplicado
        : precioPorTipo(prod, l.tipo_precio)
    mapped.push({
      id_producto: l.id_producto,
      producto: prod.nombre,
      cantidad: l.cantidad,
      tipo_precio: l.tipo_precio,
      precio_unitario: precio,
      importe: l.cantidad * precio,
    })
  }
  const totalUnidades = mapped.reduce((s, l) => s + l.cantidad, 0)
  const totalImporte = mapped.reduce((s, l) => s + l.importe, 0)
  return {
    lineas: mapped,
    totalUnidades,
    totalImporte,
    texto:
      mapped.length === 0
        ? 'Sin líneas'
        : `${mapped
            .map(
              (l) =>
                `${l.cantidad} ${l.producto} (${TIPO_PRECIO_LABEL[l.tipo_precio]})`,
            )
            .join(' · ')} · Total ${money(totalImporte)}`,
  }
}

/** Formato de pago de una OC (usa solicitudes = lo pedido a pagar). */
export function formatoPagoOrden(
  data: AppData,
  id_orden_carga: number,
): FormatoPagoOrden {
  const solicitudes = data.solicitudesCarga.filter(
    (s) => s.id_orden_carga === id_orden_carga,
  )
  return formatoPagoLineas(
    data.productos,
    solicitudes.map((s) => ({
      id_producto: s.id_producto,
      cantidad: s.cantidad,
      tipo_precio: s.tipo_precio,
      precio_aplicado: s.precio_aplicado,
    })),
  )
}

export function formatMoneyMx(n: number) {
  return money(n)
}

/** Contado = 0 días o sin días; crédito = días > 0. */
export function esCreditoOv(
  o: Pick<OrdenCarga, 'dias_credito'>,
): boolean {
  return o.dias_credito != null && o.dias_credito > 0
}

/** Plan / surtido: cobro contado o crédito ya autorizado. */
export function pagoAutorizaDespacho(estado: EstadoPagoOrden): boolean {
  return estado === 'pagada' || estado === 'credito'
}

export function labelEstadoPagoOrden(estado: EstadoPagoOrden): string {
  if (estado === 'pagada') return 'Pagada'
  if (estado === 'credito') return 'Crédito · por cobrar'
  return 'Por autorizar'
}

/** Fecha de vencimiento del crédito (fecha OV + días). */
export function fechaVenceCredito(
  fechaOrden: string,
  dias: number | null | undefined,
): string | null {
  if (dias == null || dias <= 0 || !fechaOrden) return null
  const d = new Date(`${fechaOrden}T12:00:00`)
  if (Number.isNaN(d.getTime())) return null
  d.setDate(d.getDate() + dias)
  return d.toISOString().slice(0, 10)
}
