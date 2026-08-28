import { labelMuelle, resumenPlanCarga } from './planCarga'
import {
  labelEstadoPagoOrden,
  pagoAutorizaDespacho,
} from './ordenPago'
import type { AppData, OrdenCarga } from './types'

export interface FilaTorreAlmacen {
  orden: OrdenCarga
  rutaNombre: string
  pago: string
  picker: { label: string; level: 'ok' | 'wait' | 'warn' | 'off' }
  montacargas: { label: string; level: 'ok' | 'wait' | 'warn' | 'off' }
  rutaEnviada: { label: string; level: 'ok' | 'wait' | 'warn' | 'off' }
  muelle: string
  accion: string
}

export function filaTorreAlmacen(
  data: AppData,
  orden: OrdenCarga,
): FilaTorreAlmacen {
  const dist = data.distribuidores.find(
    (d) => d.id_distribuidor === orden.id_distribuidor,
  )
  const muelleEnt = orden.id_muelle
    ? data.muelles.find((m) => m.id_muelle === orden.id_muelle)
    : null
  const plan = resumenPlanCarga(data, orden.id_orden_carga)
  const viaje = [...data.movimientosCarga]
    .reverse()
    .find((m) => m.id_orden_carga === orden.id_orden_carga)
  const mc = viaje
    ? data.montacargas.find((m) => m.id_montacargas === viaje.id_montacargas)
    : null
  const op = viaje
    ? data.usuarios.find((u) => u.id_usuario === viaje.id_usuario)
    : null

  let picker: FilaTorreAlmacen['picker']
  if (orden.estado === 'Borrador') {
    picker = pagoAutorizaDespacho(orden.estado_pago)
      ? { label: 'Plan pendiente', level: 'warn' }
      : { label: '—', level: 'off' }
  } else if (orden.estado === 'Pendiente de surtido') {
    picker = { label: 'Por confirmar', level: 'wait' }
  } else {
    picker = { label: 'Confirmó', level: 'ok' }
  }

  let montacargas: FilaTorreAlmacen['montacargas']
  let rutaEnviada: FilaTorreAlmacen['rutaEnviada']

  if (viaje && !viaje.hora_fin) {
    montacargas = {
      label: `${mc?.codigo ?? 'MC'} · ${op?.nombre ?? 'op.'}${
        viaje.hora_inicio ? ` · ${viaje.hora_inicio}` : ' · sin iniciar'
      }`,
      level: viaje.hora_inicio ? 'ok' : 'wait',
    }
    rutaEnviada = {
      label: plan.texto || 'Ruta enviada',
      level: 'ok',
    }
  } else if (viaje && viaje.hora_fin) {
    montacargas = {
      label: `${mc?.codigo ?? 'MC'} · llegó ${viaje.hora_fin}`,
      level: 'ok',
    }
    rutaEnviada = { label: plan.texto || 'Entregado en muelle', level: 'ok' }
  } else if (orden.estado === 'En surtido') {
    montacargas = { label: 'Sin MC libre', level: 'warn' }
    rutaEnviada = { label: 'Pendiente equipo', level: 'warn' }
  } else if (orden.estado === 'Pendiente de surtido') {
    montacargas = { label: 'Espera picker', level: 'wait' }
    rutaEnviada = {
      label: plan.lineas.length ? `Plan: ${plan.destino}` : 'Plan publicado',
      level: 'wait',
    }
  } else if (orden.estado === 'En ruta' || orden.estado === 'Cerrada') {
    montacargas = { label: 'Cerrado', level: 'off' }
    rutaEnviada = { label: 'Despacho cerrado', level: 'ok' }
  } else {
    montacargas = { label: '—', level: 'off' }
    rutaEnviada = { label: '—', level: 'off' }
  }

  let accion = 'Ver'
  if (orden.estado === 'Borrador' && pagoAutorizaDespacho(orden.estado_pago)) {
    accion = 'Publicar plan'
  } else if (orden.estado === 'En traslado' || orden.estado === 'Cargada') {
    accion = 'Ver'
  } else if (orden.estado === 'En surtido') {
    accion = 'Asignar MC'
  } else if (orden.estado === 'Pendiente de surtido') {
    accion = 'Supervisar'
  }

  return {
    orden,
    rutaNombre: dist?.nombre ?? '—',
    pago: labelEstadoPagoOrden(orden.estado_pago),
    picker,
    montacargas,
    rutaEnviada,
    muelle: muelleEnt
      ? labelMuelle(muelleEnt)
      : dist?.muelle || '—',
    accion,
  }
}
