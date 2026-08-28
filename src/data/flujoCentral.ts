/**
 * Pasos puros del flujo central OV (venta → cobro → surtido → muelle → en ruta).
 * Usado por la prueba automatizada; refleja las reglas de DataStore.
 */
import { buildFacturaFromOrden } from './facturas'
import { formatoPagoOrden } from './ordenPago'
import {
  aplicarAsignacionViaje,
  autoAsignarTrasSurtido,
} from './asignarViaje'
import { liberarMuelleDeOrden } from './planCarga'
import { publicarPlanSurtido } from './publicarPlan'
import type {
  AppData,
  DetalleCarga,
  OrdenCarga,
  Rol,
  SolicitudCarga,
  TipoPrecioVenta,
} from './types'
import { precioPorTipo } from './precios'

function maxId(items: object[], field: string) {
  let max = 0
  for (const item of items) {
    const v = (item as Record<string, unknown>)[field]
    if (typeof v === 'number' && v > max) max = v
  }
  return max
}

function pushNotif(
  prev: AppData,
  input: {
    rol_destino: Rol
    id_usuario_destino?: number | null
    id_orden_carga?: number | null
    mensaje: string
  },
): AppData {
  return {
    ...prev,
    notificaciones: [
      ...prev.notificaciones,
      {
        id_notificacion: maxId(prev.notificaciones, 'id_notificacion') + 1,
        id_orden_carga: input.id_orden_carga ?? null,
        rol_destino: input.rol_destino,
        id_usuario_destino: input.id_usuario_destino ?? null,
        mensaje: input.mensaje,
        href: null,
        fecha_creacion: new Date().toISOString(),
        leida: false,
      },
    ],
  }
}

export type StepOk<T = void> = { ok: true; data: AppData; value: T }
export type StepErr = { ok: false; error: string; data: AppData }
export type StepResult<T = void> = StepOk<T> | StepErr

export function crearOrdenVenta(
  prev: AppData,
  input: {
    id_distribuidor: number
    id_usuario: number
    fecha: string
    productos: Array<{
      id_producto: number
      cantidad: number
      tipo_precio?: TipoPrecioVenta
      precio_aplicado?: number
    }>
    pago: { nombre: string; clabe: string; referencia: string }
    contacto?: { nombre: string; telefono: string } | null
    /** Pactadas por vendedora en esta OV */
    condiciones?: { texto: string; dias?: number | null } | null
    soporte?: { nombre: string; mime: string; data: string; notas?: string } | null
  },
): StepResult<OrdenCarga> {
  const pagoNombre = input.pago.nombre.trim()
  const pagoClabe = input.pago.clabe.replace(/\D/g, '').slice(0, 18)
  const pagoRef = input.pago.referencia.trim()
  if (!pagoNombre || pagoClabe.length !== 18 || !pagoRef) {
    return {
      ok: false,
      error: 'Completa datos de pago: nombre, CLABE (18 dígitos) y referencia',
      data: prev,
    }
  }
  const condicionesTexto = (input.condiciones?.texto ?? '').trim()
  if (!condicionesTexto) {
    return {
      ok: false,
      error: 'Indica las condiciones de pago pactadas con el cliente',
      data: prev,
    }
  }
  if (input.productos.length === 0) {
    return {
      ok: false,
      error: 'Agrega al menos un producto con cantidad',
      data: prev,
    }
  }

  const id_orden_carga = maxId(prev.ordenesCarga, 'id_orden_carga') + 1
  const tieneArchivo = Boolean(input.soporte?.data && input.soporte?.nombre)
  const distCatalogo = prev.distribuidores.find(
    (d) => d.id_distribuidor === input.id_distribuidor,
  )
  const dias_credito =
    input.condiciones?.dias == null
      ? null
      : Math.max(0, Number(input.condiciones.dias) || 0)
  const orden: OrdenCarga = {
    id_orden_carga,
    id_distribuidor: input.id_distribuidor,
    id_usuario: input.id_usuario,
    fecha: input.fecha,
    estado: 'Borrador',
    estado_pago: 'por_pagar',
    id_usuario_pago: null,
    fecha_pago: null,
    id_muelle: null,
    contacto_nombre:
      input.contacto?.nombre.trim() ||
      distCatalogo?.contacto_nombre.trim() ||
      '',
    contacto_telefono:
      (input.contacto?.telefono ?? '').replace(/\D/g, '') ||
      distCatalogo?.telefono.replace(/\D/g, '') ||
      '',
    condiciones_credito: condicionesTexto,
    dias_credito,
    soporte_nombre: tieneArchivo ? input.soporte!.nombre : null,
    soporte_mime: tieneArchivo ? input.soporte!.mime : null,
    soporte_data: tieneArchivo ? input.soporte!.data : null,
    soporte_notas: input.soporte?.notas?.trim() || null,
    pago_nombre: pagoNombre,
    pago_clabe: pagoClabe,
    pago_referencia: pagoRef,
    imprevisto_tipo: null,
    imprevisto_nota: null,
    imprevisto_fecha: null,
    imprevisto_id_usuario: null,
  }

  let solId = maxId(prev.solicitudesCarga, 'id_solicitud')
  const solicitudes: SolicitudCarga[] = input.productos.map((req) => {
    solId += 1
    const prod = prev.productos.find((p) => p.id_producto === req.id_producto)
    const tipo_precio = req.tipo_precio ?? 'menudeo'
    const precio_aplicado =
      req.precio_aplicado ??
      (prod ? precioPorTipo(prod, tipo_precio) : 0)
    return {
      id_solicitud: solId,
      id_orden_carga,
      id_producto: req.id_producto,
      cantidad: req.cantidad,
      tipo_precio,
      precio_aplicado,
    }
  })

  let next: AppData = {
    ...prev,
    ordenesCarga: [...prev.ordenesCarga, orden],
    solicitudesCarga: [...prev.solicitudesCarga, ...solicitudes],
  }
  const formato = formatoPagoOrden(next, id_orden_carga)
  next = pushNotif(next, {
    rol_destino: 'Administrador',
    id_orden_carga,
    mensaje: `COBRO OV-${id_orden_carga} · $${Math.round(formato.totalImporte)}. Autoriza en Ingresos · clientes (cobro o crédito).`,
  })
  return { ok: true, data: next, value: orden }
}

export function pagarOrden(
  prev: AppData,
  input: { id_orden_carga: number; id_usuario_pago: number },
): StepResult {
  const orden = prev.ordenesCarga.find(
    (o) => o.id_orden_carga === input.id_orden_carga,
  )
  if (!orden) return { ok: false, error: 'Orden no encontrada', data: prev }
  if (orden.estado_pago === 'pagada') {
    return { ok: false, error: 'La orden ya está pagada', data: prev }
  }

  // Cobro de cartera: ya autorizada a crédito (puede estar en surtido/ruta)
  if (orden.estado_pago === 'credito') {
    const fechaPago = new Date().toISOString().slice(0, 10)
    const next: AppData = {
      ...prev,
      ordenesCarga: prev.ordenesCarga.map((o) =>
        o.id_orden_carga === input.id_orden_carga
          ? {
              ...o,
              estado_pago: 'pagada' as const,
              id_usuario_pago: input.id_usuario_pago,
              fecha_pago: fechaPago,
            }
          : o,
      ),
    }
    return { ok: true, data: next, value: undefined }
  }

  if (orden.estado !== 'Borrador') {
    return {
      ok: false,
      error:
        'Solo se confirman cobros/autorizaciones en borrador (antes de surtido)',
      data: prev,
    }
  }
  const fechaPago = new Date().toISOString().slice(0, 10)
  let next: AppData = {
    ...prev,
    ordenesCarga: prev.ordenesCarga.map((o) =>
      o.id_orden_carga === input.id_orden_carga
        ? {
            ...o,
            estado_pago: 'pagada' as const,
            id_usuario_pago: input.id_usuario_pago,
            fecha_pago: fechaPago,
          }
        : o,
    ),
  }
  const autoPlan = publicarPlanSurtido(next, input.id_orden_carga, null, {
    silenciosoAlmacen: true,
  })
  if (autoPlan.ok) {
    next = autoPlan.data
    next = pushNotif(next, {
      rol_destino: 'Encargado de Almacén',
      id_orden_carga: input.id_orden_carga,
      mensaje: `OC-${input.id_orden_carga} cobrada · plan auto. Supervisa picker/MC.`,
    })
  } else {
    next = pushNotif(next, {
      rol_destino: 'Encargado de Almacén',
      id_orden_carga: input.id_orden_carga,
      mensaje: `OC-${input.id_orden_carga} pagada. Plan no auto: ${autoPlan.error}`,
    })
  }
  return { ok: true, data: next, value: undefined }
}

/** Autoriza despacho a crédito: libera plan; el dinero queda en cartera. */
export function autorizarCreditoOrden(
  prev: AppData,
  input: { id_orden_carga: number; id_usuario: number },
): StepResult {
  const orden = prev.ordenesCarga.find(
    (o) => o.id_orden_carga === input.id_orden_carga,
  )
  if (!orden) return { ok: false, error: 'Orden no encontrada', data: prev }
  if (orden.estado_pago !== 'por_pagar') {
    return {
      ok: false,
      error: 'Solo se autoriza crédito en órdenes por autorizar',
      data: prev,
    }
  }
  if (orden.estado !== 'Borrador') {
    return {
      ok: false,
      error: 'Solo se autoriza crédito en borrador (antes de surtido)',
      data: prev,
    }
  }
  if (!(orden.dias_credito != null && orden.dias_credito > 0)) {
    return {
      ok: false,
      error: 'La OV no tiene días de crédito; usa Confirmar cobro',
      data: prev,
    }
  }

  let next: AppData = {
    ...prev,
    ordenesCarga: prev.ordenesCarga.map((o) =>
      o.id_orden_carga === input.id_orden_carga
        ? {
            ...o,
            estado_pago: 'credito' as const,
            id_usuario_pago: input.id_usuario,
            fecha_pago: null,
          }
        : o,
    ),
  }
  const autoPlan = publicarPlanSurtido(next, input.id_orden_carga, null, {
    silenciosoAlmacen: true,
  })
  if (autoPlan.ok) {
    next = autoPlan.data
    next = pushNotif(next, {
      rol_destino: 'Encargado de Almacén',
      id_orden_carga: input.id_orden_carga,
      mensaje: `OC-${input.id_orden_carga} crédito autorizado · plan auto. Supervisa picker/MC.`,
    })
  } else {
    next = pushNotif(next, {
      rol_destino: 'Encargado de Almacén',
      id_orden_carga: input.id_orden_carga,
      mensaje: `OC-${input.id_orden_carga} crédito OK. Plan no auto: ${autoPlan.error}`,
    })
  }
  next = pushNotif(next, {
    rol_destino: 'Vendedor',
    id_orden_carga: input.id_orden_carga,
    mensaje: `OV-${input.id_orden_carga} autorizada a crédito (${orden.dias_credito} días). Despacho liberado; cobro pendiente.`,
  })
  return { ok: true, data: next, value: undefined }
}

export function enviarASurtido(
  prev: AppData,
  id_orden_carga: number,
  id_muelle?: number | null,
): StepResult {
  const published = publicarPlanSurtido(prev, id_orden_carga, id_muelle)
  if (!published.ok) {
    return { ok: false, error: published.error, data: prev }
  }
  return { ok: true, data: published.data, value: undefined }
}

/** Elige lote ubicado FEFO con stock suficiente (no caducado). */
export function loteFefoParaProducto(
  data: AppData,
  id_producto: number,
  cantidad: number,
) {
  const hoy = new Date().toISOString().slice(0, 10)
  return [...data.lotesProducto]
    .filter(
      (l) =>
        l.id_producto === id_producto &&
        l.estado_ubicacion === 'ubicado' &&
        l.fecha_caducidad != null &&
        l.fecha_caducidad >= hoy &&
        l.cantidad_disponible >= cantidad,
    )
    .sort((a, b) =>
      (a.fecha_caducidad ?? '').localeCompare(b.fecha_caducidad ?? ''),
    )[0]
}

export function surtirOrden(
  prev: AppData,
  input: {
    id_orden_carga: number
    id_usuario: number
    lineas: Array<{
      id_lote_producto: number | null
      id_lote_insumo: number | null
      cantidad: number
    }>
  },
): StepResult {
  const orden = prev.ordenesCarga.find(
    (o) => o.id_orden_carga === input.id_orden_carga,
  )
  if (!orden || orden.estado !== 'Pendiente de surtido') {
    return {
      ok: false,
      error: 'La orden debe estar en Pendiente de surtido',
      data: prev,
    }
  }

  const lotesProd = prev.lotesProducto.map((l) => ({ ...l }))
  for (const linea of input.lineas) {
    if (linea.cantidad <= 0) continue
    if (linea.id_lote_producto == null) {
      return {
        ok: false,
        error: 'Esta prueba solo surte lotes de producto (guiso)',
        data: prev,
      }
    }
    const lote = lotesProd.find(
      (l) => l.id_lote_producto === linea.id_lote_producto,
    )
    if (
      !lote ||
      lote.estado_ubicacion !== 'ubicado' ||
      lote.cantidad_disponible < linea.cantidad
    ) {
      return {
        ok: false,
        error: 'Stock insuficiente o lote no ubicado',
        data: prev,
      }
    }
    lote.cantidad_disponible -= linea.cantidad
  }

  let detalleId = maxId(prev.detallesCarga, 'id_detalle_carga')
  const nuevos: DetalleCarga[] = []
  for (const linea of input.lineas) {
    if (linea.cantidad <= 0) continue
    detalleId += 1
    nuevos.push({
      id_detalle_carga: detalleId,
      id_orden_carga: input.id_orden_carga,
      id_lote_producto: linea.id_lote_producto,
      id_lote_insumo: linea.id_lote_insumo,
      cantidad: linea.cantidad,
    })
  }

  let next: AppData = {
    ...prev,
    lotesProducto: lotesProd,
    detallesCarga: [...prev.detallesCarga, ...nuevos],
    ordenesCarga: prev.ordenesCarga.map((o) =>
      o.id_orden_carga === input.id_orden_carga
        ? { ...o, estado: 'En surtido' as const }
        : o,
    ),
  }
  const auto = autoAsignarTrasSurtido(next, input.id_orden_carga)
  if (auto.ok) next = auto.data
  return { ok: true, value: undefined, data: next }
}

export function asignarMontacargas(
  prev: AppData,
  input: {
    id_orden_carga: number
    id_montacargas: number
    id_usuario: number
  },
): StepResult {
  const applied = aplicarAsignacionViaje(prev, input)
  if (!applied.ok) {
    return { ok: false, error: applied.error, data: prev }
  }
  return { ok: true, data: applied.data, value: undefined }
}

export function completarViaje(
  prev: AppData,
  id_orden_carga: number,
): StepResult {
  const mov = [...prev.movimientosCarga]
    .reverse()
    .find((m) => m.id_orden_carga === id_orden_carga && !m.hora_fin)
  if (!mov) {
    return {
      ok: false,
      error: 'No hay viaje activo para la orden',
      data: prev,
    }
  }
  const ahora = '12:00'
  return {
    ok: true,
    value: undefined,
    data: {
      ...prev,
      movimientosCarga: prev.movimientosCarga.map((m) =>
        m.id_movimiento === mov.id_movimiento
          ? { ...m, hora_inicio: m.hora_inicio ?? ahora, hora_fin: ahora }
          : m,
      ),
      montacargas: prev.montacargas.map((m) =>
        m.id_montacargas === mov.id_montacargas
          ? { ...m, estado: 'disponible' as const }
          : m,
      ),
      ordenesCarga: prev.ordenesCarga.map((o) =>
        o.id_orden_carga === id_orden_carga
          ? { ...o, estado: 'Cargada' as const }
          : o,
      ),
    },
  }
}

export function finalizarEnRuta(
  prev: AppData,
  input: { id_orden_carga: number; rol_destino: Rol },
): StepResult {
  const orden = prev.ordenesCarga.find(
    (o) => o.id_orden_carga === input.id_orden_carga,
  )
  if (!orden || orden.estado !== 'Cargada') {
    return {
      ok: false,
      error: 'La orden debe estar Cargada (verificada en muelle)',
      data: prev,
    }
  }
  const yaFacturada = prev.facturas.some(
    (f) => f.id_orden_carga === input.id_orden_carga,
  )
  const factura = yaFacturada
    ? null
    : buildFacturaFromOrden(
        prev,
        input.id_orden_carga,
        maxId(prev.facturas, 'id_factura') + 1,
      )
  return {
    ok: true,
    value: undefined,
    data: {
      ...prev,
      muelles: liberarMuelleDeOrden(prev.muelles, input.id_orden_carga),
      ordenesCarga: prev.ordenesCarga.map((o) =>
        o.id_orden_carga === input.id_orden_carga
          ? { ...o, estado: 'En ruta' as const }
          : o,
      ),
      facturas: factura ? [...prev.facturas, factura] : prev.facturas,
      notificaciones: [
        ...prev.notificaciones,
        {
          id_notificacion: maxId(prev.notificaciones, 'id_notificacion') + 1,
          id_orden_carga: input.id_orden_carga,
          rol_destino: input.rol_destino,
          id_usuario_destino: null,
          mensaje: `Orden de carga OC-${input.id_orden_carga} finalizada. Revisar seguimiento.`,
          href: null,
          fecha_creacion: new Date().toISOString(),
          leida: false,
        },
      ],
    },
  }
}

export function assertOrden(
  data: AppData,
  id: number,
  expect: { estado?: string; estado_pago?: string },
) {
  const o = data.ordenesCarga.find((x) => x.id_orden_carga === id)
  if (!o) throw new Error(`Orden ${id} no existe`)
  if (expect.estado && o.estado !== expect.estado) {
    throw new Error(
      `OC-${id}: estado=${o.estado}, esperado=${expect.estado}`,
    )
  }
  if (expect.estado_pago && o.estado_pago !== expect.estado_pago) {
    throw new Error(
      `OC-${id}: pago=${o.estado_pago}, esperado=${expect.estado_pago}`,
    )
  }
  return o
}
