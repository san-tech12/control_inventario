import {
  buildPlanFefo,
  elegirMuelleParaOrden,
  labelMuelle,
  ocuparMuelle,
  resumenPlanCarga,
} from './planCarga'
import { pagoAutorizaDespacho } from './ordenPago'
import type { AppData, Rol } from './types'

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
    href?: string | null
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
        href: input.href ?? null,
        fecha_creacion: new Date().toISOString(),
        leida: false,
      },
    ],
  }
}

/**
 * Publica plan FEFO + ocupa muelle → Pendiente de surtido.
 * Usado al cobrar (auto) o desde almacén (manual / masivo).
 */
export function publicarPlanSurtido(
  prev: AppData,
  id_orden_carga: number,
  id_muelle?: number | null,
  opts?: { silenciosoAlmacen?: boolean },
):
  | { ok: true; data: AppData; resumen: string }
  | { ok: false; error: string; data: AppData } {
  const orden = prev.ordenesCarga.find((o) => o.id_orden_carga === id_orden_carga)
  if (!orden || orden.estado !== 'Borrador') {
    return {
      ok: false,
      error: 'Solo se pueden enviar a surtido las órdenes en borrador',
      data: prev,
    }
  }
  if (!pagoAutorizaDespacho(orden.estado_pago)) {
    return {
      ok: false,
      error:
        'La orden debe estar cobrada o autorizada a crédito por el administrador',
      data: prev,
    }
  }

  const planBuilt = buildPlanFefo(prev, id_orden_carga)
  if (!planBuilt.ok) {
    return { ok: false, error: planBuilt.error, data: prev }
  }

  const elegido = elegirMuelleParaOrden(prev, orden.id_distribuidor, id_muelle)
  if (!elegido.ok) {
    return { ok: false, error: elegido.error, data: prev }
  }

  let planId = maxId(prev.planCarga, 'id_plan_linea')
  const nuevasLineas = planBuilt.lineas.map((l) => {
    planId += 1
    return { ...l, id_plan_linea: planId }
  })

  const dist = prev.distribuidores.find(
    (d) => d.id_distribuidor === orden.id_distribuidor,
  )
  let next: AppData = {
    ...prev,
    muelles: ocuparMuelle(
      prev.muelles,
      elegido.muelle.id_muelle,
      id_orden_carga,
    ),
    planCarga: [
      ...prev.planCarga.filter((p) => p.id_orden_carga !== id_orden_carga),
      ...nuevasLineas,
    ],
    ordenesCarga: prev.ordenesCarga.map((o) =>
      o.id_orden_carga === id_orden_carga
        ? {
            ...o,
            estado: 'Pendiente de surtido' as const,
            id_muelle: elegido.muelle.id_muelle,
          }
        : o,
    ),
    distribuidores:
      dist && dist.id_muelle == null
        ? prev.distribuidores.map((d) =>
            d.id_distribuidor === dist.id_distribuidor
              ? {
                  ...d,
                  id_muelle: elegido.muelle.id_muelle,
                  muelle: labelMuelle(elegido.muelle),
                }
              : d,
          )
        : prev.distribuidores,
  }

  const draftResumen = resumenPlanCarga(next, id_orden_carga)
  const msgPlan = `OC-${id_orden_carga} · ${draftResumen.texto} (${dist?.nombre ?? 'ruta'})`

  next = pushNotif(next, {
    rol_destino: 'Picker',
    id_orden_carga,
    mensaje: `Plan listo: acomoda ${msgPlan}. Confirma surtido FEFO.`,
    href: `/picker/ordenes/${id_orden_carga}`,
  })
  if (!opts?.silenciosoAlmacen) {
    next = pushNotif(next, {
      rol_destino: 'Encargado de Almacén',
      id_orden_carga,
      mensaje: `Plan publicado: ${msgPlan}. Esperando picker (MC se asigna solo).`,
      href: `/almacen/ordenes/${id_orden_carga}`,
    })
  }

  return { ok: true, data: next, resumen: msgPlan }
}

/** Publica todas las OV pagadas en borrador que se puedan. */
export function publicarPlanesPendientes(prev: AppData): {
  data: AppData
  ok: number
  fallidas: Array<{ id: number; error: string }>
} {
  const pendientes = prev.ordenesCarga.filter(
    (o) => o.estado === 'Borrador' && pagoAutorizaDespacho(o.estado_pago),
  )
  let data = prev
  let ok = 0
  const fallidas: Array<{ id: number; error: string }> = []
  for (const o of pendientes) {
    const r = publicarPlanSurtido(data, o.id_orden_carga, null, {
      silenciosoAlmacen: true,
    })
    if (r.ok) {
      data = r.data
      ok += 1
    } else {
      fallidas.push({ id: o.id_orden_carga, error: r.error })
    }
  }
  if (ok > 0) {
    data = pushNotif(data, {
      rol_destino: 'Encargado de Almacén',
      mensaje: `${ok} plan(es) publicados automáticamente. Picker en curso.`,
      href: '/almacen',
    })
  }
  return { data, ok, fallidas }
}
