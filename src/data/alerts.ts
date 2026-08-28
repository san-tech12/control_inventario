import {
  CANTIDAD_COMPRA_ACCESORIO_SUGERIDA,
  hrefNuevaCompraInsumo,
} from './compraLinks'
import {
  buildCapacidadBodegas,
  loteProductoEnPiso,
  stockProductoDisponible,
} from './reposicion'
import { formatoPagoOrden, pagoAutorizaDespacho } from './ordenPago'
import { diffSurtidoOrden, textoDiffSurtido } from './surtido'
import type { AppData, Rol } from './types'

export type AlertLevel = 'danger' | 'warning' | 'info'

export interface AppAlert {
  id: string
  level: AlertLevel
  title: string
  detail: string
  href?: string
  /**
   * Roles que ven esta alerta.
   * Administrador siempre ve todas (no hace falta incluirlo).
   */
  roles: Rol[]
  /** Permite avisar a otro rol desde el panel */
  canNotify?: boolean
  notifyRoles?: Rol[]
  defaultNotifyRole?: Rol
}

/** Atajos de audiencia (sin Administrador: lo ve siempre). */
const R = {
  compra: ['Comprador', 'Encargado de Almacén'] as Rol[],
  compraPago: ['Comprador'] as Rol[],
  stockGuiso: [
    'Encargado de Producción',
    'Encargado de Almacén',
    'Vendedor',
  ] as Rol[],
  stockAcc: ['Comprador', 'Encargado de Almacén', 'Vendedor'] as Rol[],
  stockAccLow: ['Comprador', 'Vendedor'] as Rol[],
  stockGuisoLow: ['Encargado de Producción', 'Vendedor'] as Rol[],
  ubicar: ['Encargado de Almacén', 'Encargado de Producción'] as Rol[],
  insumos: [
    'Comprador',
    'Encargado de Almacén',
    'Encargado de Producción',
  ] as Rol[],
  bahia: ['Encargado de Almacén'] as Rol[],
  caducidad: ['Picker', 'Encargado de Almacén'] as Rol[],
  cobro: ['Vendedor'] as Rol[],
  muelle: ['Encargado de Almacén', 'Vendedor'] as Rol[],
  surtidoAlm: ['Encargado de Almacén'] as Rol[],
  surtir: ['Picker', 'Encargado de Almacén'] as Rol[],
  surtidoDiff: [
    'Encargado de Almacén',
    'Vendedor',
    'Picker',
  ] as Rol[],
  traslado: ['Operador de Montacargas', 'Encargado de Almacén'] as Rol[],
  monta: ['Operador de Montacargas'] as Rol[],
  merma: ['Encargado de Producción', 'Encargado de Almacén'] as Rol[],
  conteo: ['Encargado de Almacén'] as Rol[],
  mc: ['Operador de Montacargas', 'Encargado de Almacén'] as Rol[],
}

const STOCK_PRODUCTO_MIN = 100
const STOCK_INSUMO_MIN = 80
const DIAS_CADUCIDAD_ALERTA = 7
const VIAJE_DEMORA_MIN = 45
const VIAJE_DEMORA_CRITICA_MIN = 90

function daysUntil(dateStr: string, now = new Date()) {
  const target = new Date(`${dateStr}T00:00:00`)
  const today = new Date(now)
  today.setHours(0, 0, 0, 0)
  return Math.ceil((target.getTime() - today.getTime()) / 86400000)
}

function minutesSince(hora: string, now = new Date()): number | null {
  const [h, m] = hora.split(':').map(Number)
  if (!Number.isFinite(h) || !Number.isFinite(m)) return null
  const start = new Date(now)
  start.setHours(h, m, 0, 0)
  let diff = (now.getTime() - start.getTime()) / 60000
  if (diff < -12 * 60) diff += 24 * 60
  return Math.max(0, Math.round(diff))
}

export function formatDuracion(
  horaInicio: string | null,
  horaFin: string | null,
  now = new Date(),
) {
  if (!horaInicio) return '—'
  const [h1, m1] = horaInicio.split(':').map(Number)
  const start = new Date(now)
  start.setHours(h1, m1, 0, 0)
  let end = now
  if (horaFin) {
    const [h2, m2] = horaFin.split(':').map(Number)
    end = new Date(now)
    end.setHours(h2, m2, 0, 0)
  }
  let mins = Math.round((end.getTime() - start.getTime()) / 60000)
  if (mins < 0) mins += 24 * 60
  if (mins < 60) return `${mins} min`
  const h = Math.floor(mins / 60)
  const m = mins % 60
  return m === 0 ? `${h} h` : `${h} h ${m} min`
}

export function dismissedAlertsKey(userId: number) {
  return `ci_alerts_dismissed_${userId}`
}

export function loadDismissedAlerts(userId: number): Set<string> {
  try {
    const raw = localStorage.getItem(dismissedAlertsKey(userId))
    if (!raw) return new Set()
    const arr = JSON.parse(raw) as string[]
    return new Set(Array.isArray(arr) ? arr : [])
  } catch {
    return new Set()
  }
}

export function saveDismissedAlerts(userId: number, ids: Set<string>) {
  localStorage.setItem(dismissedAlertsKey(userId), JSON.stringify([...ids]))
}

/** Motor único de alertas / incidencias operativas. */
export function buildAlerts(
  data: AppData,
  rol: Rol,
  now = new Date(),
): AppAlert[] {
  const alerts: AppAlert[] = []

  for (const producto of data.productos) {
    if (!producto.activo) continue
    const stock = stockProductoDisponible(data, producto.id_producto)
    const esAcc = producto.tipo_producto === 'accesorio'
    const porUbicar = esAcc
      ? 0
      : data.lotesProducto
          .filter(
            (l) =>
              l.id_producto === producto.id_producto &&
              (l.estado_ubicacion === 'por_ubicar' ||
                l.estado_ubicacion === 'en_cierre'),
          )
          .reduce((s, l) => s + l.cantidad_disponible, 0)
    const minStock = esAcc ? 5 : STOCK_PRODUCTO_MIN

    const compraHrefAcc =
      esAcc && producto.id_ingrediente_origen != null
        ? hrefNuevaCompraInsumo(
            producto.id_ingrediente_origen,
            CANTIDAD_COMPRA_ACCESORIO_SUGERIDA,
          )
        : '/comprador/nueva'

    if (stock <= 0) {
      alerts.push({
        id: `prod-zero-${producto.id_producto}`,
        level: 'danger',
        title: esAcc
          ? `Sin stock / pendiente compra: ${producto.nombre}`
          : `Sin stock: ${producto.nombre}`,
        detail: esAcc
          ? `Accesorio en catálogo sin stock de insumo. Flujo: compra → pago admin → recepción almacén (${CANTIDAD_COMPRA_ACCESORIO_SUGERIDA} u. sugeridas).`
          : porUbicar > 0
            ? `Hay ${porUbicar} u. por ubicar en almacén (aún no vendibles).`
            : 'No hay unidades ubicadas en anaqueles.',
        href: esAcc
          ? rol === 'Comprador'
            ? compraHrefAcc
            : rol === 'Vendedor'
              ? '/vendedor/catalogo'
              : rol === 'Encargado de Almacén'
                ? '/almacen/entrada'
                : '/admin/productos'
          : rol === 'Encargado de Almacén' && porUbicar > 0
            ? '/almacen/ubicar'
            : rol === 'Encargado de Producción'
              ? '/produccion/nueva'
              : rol === 'Vendedor'
                ? '/vendedor/catalogo'
                : '/admin/productos',
        roles: esAcc ? R.stockAcc : R.stockGuiso,
        canNotify: true,
        notifyRoles: esAcc
          ? ['Comprador', 'Administrador', 'Vendedor', 'Encargado de Almacén']
          : [
              'Encargado de Producción',
              'Encargado de Almacén',
              'Administrador',
              'Vendedor',
            ],
        defaultNotifyRole: esAcc
          ? 'Comprador'
          : porUbicar > 0
            ? 'Encargado de Almacén'
            : 'Encargado de Producción',
      })
    } else if (stock < minStock) {
      alerts.push({
        id: `prod-low-${producto.id_producto}`,
        level: 'warning',
        title: `Stock bajo: ${producto.nombre}`,
        detail: esAcc
          ? `Quedan ${stock} u. de insumo (mín. sugerido ${minStock}). Reponer con compra.`
          : `Quedan ${stock} unidades ubicadas (mínimo sugerido ${minStock}).`,
        href: esAcc
          ? rol === 'Comprador'
            ? compraHrefAcc
            : rol === 'Vendedor'
              ? '/vendedor/catalogo'
              : '/admin/productos'
          : rol === 'Encargado de Producción'
            ? '/produccion/nueva'
            : rol === 'Vendedor'
              ? '/vendedor/catalogo'
              : '/admin/productos',
        roles: esAcc ? R.stockAccLow : R.stockGuisoLow,
        canNotify: true,
        notifyRoles: esAcc
          ? ['Comprador', 'Administrador']
          : ['Encargado de Producción', 'Administrador'],
        defaultNotifyRole: esAcc ? 'Comprador' : 'Encargado de Producción',
      })
    }
  }

  const lotesEnCierre = data.lotesProducto.filter(
    (l) => l.estado_ubicacion === 'en_cierre',
  )
  if (lotesEnCierre.length > 0) {
    const total = lotesEnCierre.reduce((s, l) => s + l.cantidad_disponible, 0)
    alerts.push({
      id: 'prod-en-cierre',
      level: 'warning',
      title: `${lotesEnCierre.length} lote(s) de producción en cierre`,
      detail: `${total} u. Pendiente merma, etiqueta y liberar a Almacén.`,
      href: '/produccion',
      roles: ['Encargado de Producción', 'Administrador'],
      canNotify: true,
      notifyRoles: ['Encargado de Producción', 'Administrador'],
      defaultNotifyRole: 'Encargado de Producción',
    })
  }

  const lotesPorUbicar = data.lotesProducto.filter(
    (l) => l.estado_ubicacion === 'por_ubicar',
  )
  if (lotesPorUbicar.length > 0) {
    const total = lotesPorUbicar.reduce((s, l) => s + l.cantidad_disponible, 0)
    alerts.push({
      id: 'prod-por-ubicar',
      level: 'warning',
      title: `${lotesPorUbicar.length} lote(s) de producción por recoger`,
      detail: `${total} u. listas. Almacén asigna anaquel en Por ubicar para liberar stock.`,
      href:
        rol === 'Encargado de Almacén'
          ? '/almacen/ubicar'
          : rol === 'Encargado de Producción'
            ? '/produccion'
            : '/admin/productos',
      roles: R.ubicar,
      canNotify: true,
      notifyRoles: ['Encargado de Almacén', 'Encargado de Producción', 'Administrador'],
      defaultNotifyRole: 'Encargado de Almacén',
    })
  }

  for (const ing of data.ingredientes) {
    const stock = data.lotesInsumo
      .filter((l) => l.id_ingrediente === ing.id_ingrediente)
      .reduce((s, l) => s + l.cantidad_disponible, 0)

    if (stock <= 0) {
      alerts.push({
        id: `ins-zero-${ing.id_ingrediente}`,
        level: 'danger',
        title: `Sin insumo: ${ing.nombre}`,
        detail: `No hay ${ing.unidad_medida} disponibles.`,
        href:
          rol === 'Comprador'
            ? `/comprador/insumos?insumo=${ing.id_ingrediente}`
            : rol === 'Encargado de Almacén'
              ? '/almacen/entrada'
              : rol === 'Encargado de Producción'
                ? '/produccion/nueva'
                : '/admin/ingredientes',
        roles: R.insumos,
        canNotify: true,
        notifyRoles: ['Comprador', 'Administrador', 'Encargado de Almacén'],
        defaultNotifyRole: 'Comprador',
      })
    } else if (stock < STOCK_INSUMO_MIN) {
      alerts.push({
        id: `ins-low-${ing.id_ingrediente}`,
        level: 'warning',
        title: `Insumo bajo: ${ing.nombre}`,
        detail: `Quedan ${stock.toFixed(1)} ${ing.unidad_medida}.`,
        href:
          rol === 'Comprador'
            ? `/comprador/insumos?insumo=${ing.id_ingrediente}`
            : rol === 'Encargado de Producción'
              ? '/produccion'
              : '/admin/ingredientes',
        roles: R.insumos,
        canNotify: true,
        notifyRoles: ['Comprador', 'Administrador', 'Encargado de Almacén'],
        defaultNotifyRole: 'Comprador',
      })
    }
  }

  for (const c of data.compras.filter((x) => x.estado_pago === 'por_pagar')) {
    const dets = data.detallesCompra.filter((d) => d.id_compra === c.id_compra)
    const total = dets.reduce((s, d) => s + d.cantidad * d.costo_unitario, 0)
    const nombres = dets
      .map(
        (d) =>
          data.ingredientes.find((i) => i.id_ingrediente === d.id_ingrediente)
            ?.nombre,
      )
      .filter(Boolean)
      .join(', ')
    alerts.push({
      id: `compra-pago-${c.id_compra}`,
      level: 'warning',
      title: `PAGO proveedor · C-${c.id_compra}`,
      detail: `Egreso · ${nombres || 'Insumos'} · $${Math.round(total).toLocaleString('es-MX')} · ETA ${c.fecha_estimada_llegada ?? c.fecha}.`,
      href:
        rol === 'Administrador'
          ? '/admin/compras'
          : `/comprador/compras/${c.id_compra}`,
      roles: R.compraPago,
      canNotify: true,
      notifyRoles: ['Administrador', 'Comprador'],
      defaultNotifyRole: 'Administrador',
    })
  }

  const comprasLogistica = data.compras.filter(
    (c) =>
      c.estado_pago === 'pagada' &&
      (c.estado === 'pedida' || c.estado === 'en_transito'),
  )
  for (const c of comprasLogistica) {
    const dets = data.detallesCompra.filter((d) => d.id_compra === c.id_compra)
    const nombres = dets
      .map(
        (d) =>
          data.ingredientes.find((i) => i.id_ingrediente === d.id_ingrediente)
            ?.nombre,
      )
      .filter(Boolean)
      .join(', ')
    const bahias = dets
      .map((d) => {
        const t = data.tarimas.find((x) => x.id_tarima === d.id_tarima_sugerida)
        return t?.codigo
      })
      .filter(Boolean)
      .join(', ')
    alerts.push({
      id: `compra-pend-${c.id_compra}`,
      level: c.estado === 'en_transito' ? 'warning' : 'info',
      title: `Compra C-${c.id_compra} ${c.estado === 'en_transito' ? 'en tránsito' : 'pagada'}`,
      detail: `${nombres || 'Insumos'} · ETA ${c.fecha_estimada_llegada ?? c.fecha}${
        bahias ? ` · anaquel previsto ${bahias}` : ''
      }. Sin stock hasta recepción.`,
      href:
        rol === 'Encargado de Almacén' || rol === 'Administrador'
          ? '/almacen/entrada'
          : `/comprador/compras/${c.id_compra}`,
      roles: R.compra,
      canNotify: true,
      notifyRoles: ['Encargado de Almacén', 'Comprador', 'Administrador'],
      defaultNotifyRole: 'Encargado de Almacén',
    })
  }

  for (const cap of buildCapacidadBodegas(data).filter((b) => b.saturada)) {
    alerts.push({
      id: `bahia-sat-${cap.id_bodega}`,
      level: 'warning',
      title: `Anaquel/bodega saturada: ${cap.nombre}`,
      detail: cap.detalle,
      href:
        rol === 'Encargado de Almacén' ? '/almacen' : '/admin/bodegas',
      roles: R.bahia,
      canNotify: true,
      notifyRoles: ['Encargado de Almacén', 'Administrador'],
      defaultNotifyRole: 'Encargado de Almacén',
    })
  }

  for (const lote of data.lotesProducto) {
    if (!loteProductoEnPiso(lote) || !lote.fecha_caducidad) continue
    const dias = daysUntil(lote.fecha_caducidad, now)
    const hrefRetiro = `/almacen/retiros?lp=${lote.id_lote_producto}`
    if (dias < 0) {
      const prod = data.productos.find((p) => p.id_producto === lote.id_producto)
      alerts.push({
        id: `cad-prod-${lote.id_lote_producto}`,
        level: 'danger',
        title: `Lote caducado: ${prod?.nombre ?? 'producto'}`,
        detail: `LP-${lote.id_lote_producto} venció el ${lote.fecha_caducidad} · ${lote.cantidad_disponible} u. Almacén debe retirarlo.`,
        href:
          rol === 'Encargado de Almacén'
            ? hrefRetiro
            : rol === 'Picker'
              ? '/picker'
              : '/admin/reportes',
        roles: R.caducidad,
        canNotify: true,
        notifyRoles: ['Encargado de Almacén', 'Administrador', 'Picker'],
        defaultNotifyRole: 'Encargado de Almacén',
      })
    } else if (dias <= DIAS_CADUCIDAD_ALERTA) {
      const prod = data.productos.find((p) => p.id_producto === lote.id_producto)
      alerts.push({
        id: `cad-soon-${lote.id_lote_producto}`,
        level: 'warning',
        title: `Caduca pronto: ${prod?.nombre ?? 'producto'}`,
        detail: `LP-${lote.id_lote_producto} caduca en ${dias} día(s) · ${lote.cantidad_disponible} u. Prioriza FEFO; Almacén puede retirar si no sale.`,
        href:
          rol === 'Picker'
            ? '/picker'
            : rol === 'Encargado de Almacén'
              ? hrefRetiro
              : '/admin/reportes',
        roles: R.caducidad,
        canNotify: true,
        notifyRoles: ['Picker', 'Encargado de Almacén', 'Administrador'],
        defaultNotifyRole: 'Picker',
      })
    }
  }

  const ordenesPorPagar = data.ordenesCarga.filter(
    (o) => o.estado_pago === 'por_pagar' && o.estado === 'Borrador',
  )
  if (ordenesPorPagar.length > 0) {
    const monto = ordenesPorPagar.reduce(
      (s, o) => s + formatoPagoOrden(data, o.id_orden_carga).totalImporte,
      0,
    )
    alerts.push({
      id: 'ordenes-pago',
      level: ordenesPorPagar.length >= 3 ? 'danger' : 'warning',
      title: `${ordenesPorPagar.length} venta(s) por autorizar`,
      detail: `Ingreso · ${ordenesPorPagar.map((o) => `OV-${o.id_orden_carga}`).join(', ')} · $${Math.round(monto).toLocaleString('es-MX')} · cobro o crédito`,
      href:
        rol === 'Administrador' ? '/admin/ordenes' : '/vendedor/historial',
      roles: R.cobro,
      canNotify: true,
      notifyRoles: ['Administrador', 'Vendedor'],
      defaultNotifyRole: 'Administrador',
    })
  }

  const carteraCredito = data.ordenesCarga.filter(
    (o) => o.estado_pago === 'credito',
  )
  if (carteraCredito.length > 0) {
    const monto = carteraCredito.reduce(
      (s, o) => s + formatoPagoOrden(data, o.id_orden_carga).totalImporte,
      0,
    )
    alerts.push({
      id: 'ordenes-cartera',
      level: 'warning',
      title: `${carteraCredito.length} OV en cartera (crédito)`,
      detail: `Despacho autorizado · cobro pendiente · $${Math.round(monto).toLocaleString('es-MX')} · Ingresos · Cartera`,
      href: '/admin/ordenes',
      roles: R.cobro,
      canNotify: true,
      notifyRoles: ['Administrador', 'Vendedor'],
      defaultNotifyRole: 'Administrador',
    })
  }

  const distSinMuelle = data.distribuidores.filter((d) => d.id_muelle == null)
  if (distSinMuelle.length > 0) {
    alerts.push({
      id: 'dist-sin-muelle',
      level: 'warning',
      title: `${distSinMuelle.length} distribuidor(es) sin muelle preferido`,
      detail: distSinMuelle.map((d) => d.nombre).join(', '),
      href:
        rol === 'Encargado de Almacén'
          ? '/almacen/distribuidores'
          : rol === 'Vendedor'
            ? '/vendedor/nueva-orden'
            : '/admin/distribuidores',
      roles: R.muelle,
      canNotify: true,
      notifyRoles: ['Encargado de Almacén', 'Administrador'],
      defaultNotifyRole: 'Encargado de Almacén',
    })
  }

  const muellesOcupados = data.muelles.filter((m) => m.estado === 'ocupado')
  const muellesLibresN = data.muelles.filter((m) => m.estado === 'libre').length
  if (muellesLibresN === 0 && data.muelles.some((m) => m.estado !== 'mantenimiento')) {
    alerts.push({
      id: 'muelles-llenos',
      level: 'danger',
      title: 'Muelle al despachars libres',
      detail: `${muellesOcupados.length} ocupado(s). Finaliza un despacho para liberar rampa.`,
      href: rol === 'Encargado de Almacén' ? '/almacen/distribuidores' : '/admin',
      roles: ['Encargado de Almacén'],
      canNotify: true,
      notifyRoles: ['Encargado de Almacén', 'Administrador'],
      defaultNotifyRole: 'Encargado de Almacén',
    })
  }

  const borradoresListos = data.ordenesCarga.filter(
    (o) => o.estado === 'Borrador' && pagoAutorizaDespacho(o.estado_pago),
  )
  if (borradoresListos.length > 0) {
    alerts.push({
      id: 'ordenes-borrador',
      level: 'info',
      title: `${borradoresListos.length} orden(es) autorizada(s) lista(s) para surtido`,
      detail: 'Almacén puede enviarlas a surtido con el botón correspondiente.',
      href: rol === 'Encargado de Almacén' ? '/almacen' : '/admin/ordenes',
      roles: R.surtidoAlm,
      canNotify: true,
      notifyRoles: ['Encargado de Almacén', 'Administrador'],
      defaultNotifyRole: 'Encargado de Almacén',
    })
  }

  const ordenesPendientes = data.ordenesCarga.filter(
    (o) => o.estado === 'Pendiente de surtido',
  )
  if (ordenesPendientes.length > 0) {
    alerts.push({
      id: 'ordenes-pendientes',
      level: ordenesPendientes.length >= 3 ? 'danger' : 'warning',
      title: `${ordenesPendientes.length} orden(es) por surtir`,
      detail: ordenesPendientes.map((o) => `OC-${o.id_orden_carga}`).join(', '),
      href:
        rol === 'Picker'
          ? '/picker'
          : rol === 'Encargado de Almacén'
            ? '/almacen'
            : '/admin',
      roles: R.surtir,
      canNotify: true,
      notifyRoles: ['Picker', 'Encargado de Almacén', 'Administrador'],
      defaultNotifyRole: 'Picker',
    })
  }

  const estadosPostSurtido = new Set([
    'En surtido',
    'En traslado',
    'Cargada',
    'En ruta',
  ])
  for (const o of data.ordenesCarga) {
    if (!estadosPostSurtido.has(o.estado)) continue
    if (
      !data.detallesCarga.some((d) => d.id_orden_carga === o.id_orden_carga)
    ) {
      continue
    }
    const diffs = diffSurtidoOrden(data, o.id_orden_carga)
    const texto = textoDiffSurtido(diffs)
    if (texto === 'Coincide con lo pedido') continue
    alerts.push({
      id: `ordenes-surtido-diff-${o.id_orden_carga}`,
      level: 'warning',
      title: `OC-${o.id_orden_carga}: surtido ≠ pedido`,
      detail: texto,
      href:
        rol === 'Encargado de Almacén'
          ? `/almacen/ordenes/${o.id_orden_carga}`
          : rol === 'Picker'
            ? '/picker'
            : rol === 'Vendedor'
              ? '/vendedor/historial'
              : '/admin/ordenes',
      roles: R.surtidoDiff,
      canNotify: true,
      notifyRoles: [
        'Encargado de Almacén',
        'Vendedor',
        'Administrador',
        'Picker',
      ],
      defaultNotifyRole: 'Encargado de Almacén',
    })
  }

  for (const o of data.ordenesCarga) {
    if (!o.imprevisto_tipo) continue
    if (
      !['Pendiente de surtido', 'En surtido', 'En traslado', 'Cargada'].includes(
        o.estado,
      )
    ) {
      continue
    }
    alerts.push({
      id: `imprevisto-${o.id_orden_carga}`,
      level: 'danger',
      title: `Imprevisto OV-${o.id_orden_carga}: ${o.imprevisto_tipo}`,
      detail: o.imprevisto_nota || 'Reportado desde Montacargas o Almacén.',
      href:
        rol === 'Encargado de Almacén'
          ? `/almacen/ordenes/${o.id_orden_carga}`
          : rol === 'Operador de Montacargas'
            ? '/montacargas'
            : '/admin#cargas-en-curso',
      roles: ['Encargado de Almacén', 'Operador de Montacargas', 'Administrador'],
      canNotify: true,
      notifyRoles: ['Encargado de Almacén', 'Operador de Montacargas'],
      defaultNotifyRole: 'Encargado de Almacén',
    })
  }

  const enTraslado = data.ordenesCarga.filter((o) => o.estado === 'En traslado')
  if (enTraslado.length > 0) {
    alerts.push({
      id: 'ordenes-traslado',
      level: 'info',
      title: `${enTraslado.length} orden(es) en traslado`,
      detail: 'Montacargas debe registrar o cerrar viajes pendientes.',
      href:
        rol === 'Operador de Montacargas'
          ? '/montacargas'
          : rol === 'Encargado de Almacén'
            ? '/almacen'
            : '/admin',
      roles: R.traslado,
      canNotify: true,
      notifyRoles: ['Operador de Montacargas', 'Encargado de Almacén'],
      defaultNotifyRole: 'Operador de Montacargas',
    })
  }

  for (const o of enTraslado) {
    const movs = data.movimientosCarga.filter(
      (m) => m.id_orden_carga === o.id_orden_carga,
    )
    if (movs.length === 0) {
      alerts.push({
        id: `traslado-sin-mov-${o.id_orden_carga}`,
        level: 'danger',
        title: `OC-${o.id_orden_carga} en traslado sin montacargas`,
        detail: 'Estado en traslado pero no hay movimiento registrado.',
        href: rol === 'Encargado de Almacén' ? '/almacen' : '/montacargas',
        roles: R.traslado,
        canNotify: true,
        notifyRoles: ['Encargado de Almacén', 'Operador de Montacargas'],
        defaultNotifyRole: 'Encargado de Almacén',
      })
    }
  }

  for (const mov of data.movimientosCarga) {
    if (!mov.hora_inicio && !mov.hora_fin) {
      alerts.push({
        id: `viaje-sin-inicio-${mov.id_movimiento}`,
        level: 'warning',
        title: `Viaje asignado sin iniciar OC-${mov.id_orden_carga}`,
        detail: 'Montacargas asignado pero aún no registra hora de inicio.',
        href: '/montacargas',
        roles: R.traslado,
        canNotify: true,
        notifyRoles: ['Operador de Montacargas', 'Encargado de Almacén'],
        defaultNotifyRole: 'Operador de Montacargas',
      })
    }
    if (mov.hora_inicio && !mov.hora_fin) {
      const mins = minutesSince(mov.hora_inicio, now) ?? 0
      const mc = data.montacargas.find(
        (m) => m.id_montacargas === mov.id_montacargas,
      )
      if (mins >= VIAJE_DEMORA_MIN) {
        alerts.push({
          id: `viaje-largo-${mov.id_movimiento}`,
          level: mins >= VIAJE_DEMORA_CRITICA_MIN ? 'danger' : 'warning',
          title: `Traslado demorado OC-${mov.id_orden_carga}`,
          detail: `Inicio ${mov.hora_inicio} · ${mins} min en curso · ${mc?.codigo ?? 'MC'}`,
          href: '/montacargas',
          roles: R.traslado,
          canNotify: true,
          notifyRoles: [
            'Operador de Montacargas',
            'Encargado de Almacén',
            'Administrador',
          ],
          defaultNotifyRole: 'Operador de Montacargas',
        })
      } else {
        alerts.push({
          id: `viaje-abierto-${mov.id_movimiento}`,
          level: 'info',
          title: `Viaje en curso OC-${mov.id_orden_carga}`,
          detail: 'Registra la hora de fin al completar el traslado al muelle.',
          href: '/montacargas',
          roles: R.monta,
        })
      }
    }
  }

  const porVerificar = data.ordenesCarga.filter((o) =>
    ['Cargada', 'En traslado'].includes(o.estado),
  )
  if (porVerificar.length > 0) {
    alerts.push({
      id: 'ordenes-verificar',
      level: 'warning',
      title: `${porVerificar.length} orden(es) por verificar en muelle`,
      detail: 'Confirma completitud antes de marcar en ruta.',
      href: rol === 'Encargado de Almacén' ? '/almacen' : '/admin',
      roles: R.surtidoAlm,
      canNotify: true,
      notifyRoles: ['Administrador', 'Encargado de Almacén'],
      defaultNotifyRole: 'Encargado de Almacén',
    })
  }

  const mermas = data.mermas.reduce((s, m) => s + m.cantidad, 0)
  if (mermas >= 5) {
    alerts.push({
      id: 'merma-alta',
      level: mermas >= 20 ? 'danger' : 'warning',
      title: 'Merma acumulada elevada',
      detail: `${mermas} unidades registradas. Revisar producción y carga.`,
      href:
        rol === 'Administrador'
          ? '/admin/reportes'
          : rol === 'Encargado de Almacén'
            ? '/almacen'
            : '/produccion',
      roles: R.merma,
      canNotify: true,
      notifyRoles: ['Encargado de Producción', 'Administrador'],
      defaultNotifyRole: 'Encargado de Producción',
    })
  }

  for (const c of data.conteosInventario) {
    if (Math.abs(c.diferencia) >= 2) {
      const tarima = data.tarimas.find((t) => t.id_tarima === c.id_tarima)
      alerts.push({
        id: `conteo-${c.id_conteo}`,
        level: Math.abs(c.diferencia) >= 5 ? 'danger' : 'warning',
        title: `Desviación en conteo ${tarima?.codigo ?? `T-${c.id_tarima}`}`,
        detail: `Sistema ${c.cantidad_sistema} vs físico ${c.cantidad_fisica} (diff ${c.diferencia}).`,
        href:
          rol === 'Encargado de Almacén'
            ? '/almacen/conteo'
            : '/admin/bodegas',
        roles: R.conteo,
        canNotify: true,
        notifyRoles: ['Encargado de Almacén', 'Administrador'],
        defaultNotifyRole: 'Encargado de Almacén',
      })
    }
  }

  const mcMant = data.montacargas.filter((m) => m.estado === 'mantenimiento')
  if (mcMant.length > 0) {
    alerts.push({
      id: 'mc-mantenimiento',
      level: 'info',
      title: `${mcMant.length} montacargas en mantenimiento`,
      detail: mcMant.map((m) => m.codigo).join(', '),
      href: '/montacargas',
      roles: R.mc,
      canNotify: true,
      notifyRoles: [
        'Operador de Montacargas',
        'Encargado de Almacén',
        'Administrador',
      ],
      defaultNotifyRole: 'Encargado de Almacén',
    })
  }

  const levelRank: Record<AlertLevel, number> = {
    danger: 0,
    warning: 1,
    info: 2,
  }

  return alerts.sort((a, b) => levelRank[a.level] - levelRank[b.level])
}

/** Admin ve todo; el resto solo alertas con su rol en `roles`. */
export function filterAlertsForRole(alerts: AppAlert[], rol: Rol): AppAlert[] {
  if (rol === 'Administrador') return alerts
  return alerts.filter((a) => a.roles.includes(rol))
}
