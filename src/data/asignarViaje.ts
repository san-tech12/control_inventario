import { instruccionesViaje } from './viajes'
import type { AppData, Rol } from './types'

function maxId(items: object[], field: string) {
  let max = 0
  for (const item of items) {
    const v = (item as Record<string, unknown>)[field]
    if (typeof v === 'number' && v > max) max = v
  }
  return max
}

/** Elige MC libre + operador (preferido del equipo o primer operador activo). */
export function elegirEquipoMontacargas(data: AppData):
  | {
      ok: true
      id_montacargas: number
      id_usuario: number
      codigo: string
      operadorNombre: string
    }
  | { ok: false; error: string } {
  const libres = data.montacargas.filter((m) => m.estado === 'disponible')
  if (libres.length === 0) {
    return { ok: false, error: 'No hay montacargas disponibles' }
  }

  const operadores = data.usuarios.filter(
    (u) => u.activo && u.rol === 'Operador de Montacargas',
  )
  if (operadores.length === 0) {
    return { ok: false, error: 'No hay operadores de montacargas activos' }
  }

  const conHabitual = libres.find(
    (m) =>
      m.id_usuario != null &&
      operadores.some((o) => o.id_usuario === m.id_usuario),
  )
  const mc = conHabitual ?? libres[0]
  const op =
    (mc.id_usuario != null
      ? operadores.find((o) => o.id_usuario === mc.id_usuario)
      : null) ?? operadores[0]

  return {
    ok: true,
    id_montacargas: mc.id_montacargas,
    id_usuario: op.id_usuario,
    codigo: mc.codigo,
    operadorNombre: op.nombre,
  }
}

/**
 * Crea el viaje y pasa la OV a En traslado.
 * Requiere orden en En surtido, muelle y sin viaje activo.
 */
export function aplicarAsignacionViaje(
  prev: AppData,
  input: {
    id_orden_carga: number
    id_montacargas: number
    id_usuario: number
  },
):
  | { ok: true; data: AppData; resumen: string; codigo: string; operador: string }
  | { ok: false; error: string; data: AppData } {
  const orden = prev.ordenesCarga.find(
    (o) => o.id_orden_carga === input.id_orden_carga,
  )
  if (!orden || orden.estado !== 'En surtido') {
    return {
      ok: false,
      error: 'La orden debe estar en surtido (con salida del picker)',
      data: prev,
    }
  }
  if (orden.id_muelle == null) {
    return {
      ok: false,
      error: 'La orden no tiene muelle en el plan de carga',
      data: prev,
    }
  }
  const mc = prev.montacargas.find(
    (m) => m.id_montacargas === input.id_montacargas,
  )
  if (!mc || mc.estado !== 'disponible') {
    return { ok: false, error: 'El montacargas no está disponible', data: prev }
  }
  const operador = prev.usuarios.find(
    (u) =>
      u.id_usuario === input.id_usuario &&
      u.rol === 'Operador de Montacargas' &&
      u.activo,
  )
  if (!operador) {
    return { ok: false, error: 'Operador de montacargas inválido', data: prev }
  }
  if (
    prev.movimientosCarga.some(
      (m) => m.id_orden_carga === input.id_orden_carga && !m.hora_fin,
    )
  ) {
    return {
      ok: false,
      error: 'Esta orden ya tiene un viaje de montacargas activo',
      data: prev,
    }
  }

  const inst = instruccionesViaje(prev, input.id_orden_carga)
  const resumen = inst?.resumen ?? `OC-${input.id_orden_carga}`

  let next: AppData = {
    ...prev,
    movimientosCarga: [
      ...prev.movimientosCarga,
      {
        id_movimiento: maxId(prev.movimientosCarga, 'id_movimiento') + 1,
        id_orden_carga: input.id_orden_carga,
        id_montacargas: input.id_montacargas,
        id_usuario: input.id_usuario,
        hora_inicio: null,
        hora_fin: null,
      },
    ],
    montacargas: prev.montacargas.map((m) =>
      m.id_montacargas === input.id_montacargas
        ? { ...m, estado: 'en_uso' as const }
        : m,
    ),
    ordenesCarga: prev.ordenesCarga.map((o) =>
      o.id_orden_carga === input.id_orden_carga
        ? { ...o, estado: 'En traslado' as const }
        : o,
    ),
  }

  const notifBase = {
    id_orden_carga: input.id_orden_carga as number | null,
    fecha_creacion: new Date().toISOString(),
    leida: false as const,
    href: '/montacargas' as string | null,
  }
  let nid = maxId(next.notificaciones, 'id_notificacion')
  next = {
    ...next,
    notificaciones: [
      ...next.notificaciones,
      {
        ...notifBase,
        id_notificacion: (nid += 1),
        rol_destino: 'Operador de Montacargas' as Rol,
        id_usuario_destino: input.id_usuario,
        mensaje: `${mc.codigo} → OC-${input.id_orden_carga}: ${resumen}. Abre Movimientos asignados.`,
      },
      {
        ...notifBase,
        id_notificacion: (nid += 1),
        rol_destino: 'Encargado de Almacén' as Rol,
        id_usuario_destino: null,
        href: `/almacen/ordenes/${input.id_orden_carga}`,
        mensaje: `Misión automática ${mc.codigo} (${operador.nombre}): ${resumen}. Solo supervisa el traslado.`,
      },
    ],
  }

  return {
    ok: true,
    data: next,
    resumen,
    codigo: mc.codigo,
    operador: operador.nombre,
  }
}

/** Tras surtido: intenta asignar viaje solo. */
export function autoAsignarTrasSurtido(
  prev: AppData,
  id_orden_carga: number,
):
  | { ok: true; data: AppData; codigo: string; operador: string; resumen: string }
  | { ok: false; error: string; data: AppData } {
  const equipo = elegirEquipoMontacargas(prev)
  if (!equipo.ok) {
    return { ok: false, error: equipo.error, data: prev }
  }
  return aplicarAsignacionViaje(prev, {
    id_orden_carga,
    id_montacargas: equipo.id_montacargas,
    id_usuario: equipo.id_usuario,
  })
}
