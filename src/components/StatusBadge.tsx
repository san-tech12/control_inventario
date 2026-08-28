import type { EstadoOrdenCarga, EstadoMontacargas, EstadoTarima } from '../data/types'

const ORDEN_CLASS: Record<EstadoOrdenCarga, string> = {
  Borrador: 'neutral',
  'Pendiente de surtido': 'info',
  'En surtido': 'warning',
  'En traslado': 'purple',
  Cargada: 'success',
  'En ruta': 'info',
  Cerrada: 'neutral',
  Conciliada: 'success',
}

/** Colores alineados a badges de estado (para mapa / SVG). */
export const ORDEN_ESTADO_COLOR: Record<EstadoOrdenCarga, string> = {
  Borrador: '#757575',
  'Pendiente de surtido': '#1976d2',
  'En surtido': '#ff9800',
  'En traslado': '#7b1fa2',
  Cargada: '#4caf50',
  'En ruta': '#1976d2',
  Cerrada: '#757575',
  Conciliada: '#4caf50',
}

export function ordenEstadoColor(estado: EstadoOrdenCarga | undefined | null) {
  if (!estado) return '#64748b'
  return ORDEN_ESTADO_COLOR[estado] ?? '#64748b'
}

export function OrdenBadge({ estado }: { estado: EstadoOrdenCarga }) {
  return <span className={`badge ${ORDEN_CLASS[estado]}`}>{estado}</span>
}

export function TarimaBadge({ estado }: { estado: EstadoTarima }) {
  return (
    <span className={`badge ${estado === 'ocupada' ? 'warning' : 'success'}`}>
      {estado === 'ocupada' ? 'Ocupado' : 'Libre'}
    </span>
  )
}

export function MontacargasBadge({ estado }: { estado: EstadoMontacargas }) {
  const cls =
    estado === 'disponible'
      ? 'success'
      : estado === 'en_uso'
        ? 'warning'
        : 'danger'
  return <span className={`badge ${cls}`}>{estado.replace('_', ' ')}</span>
}
