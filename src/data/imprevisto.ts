/** Tipos de imprevisto en carga / traslado (piso). */
export const TIPOS_IMPREVISTO = [
  'Accidente',
  'Demora',
  'Equipo detenido',
  'Mercancía dañada',
  'Otro',
] as const

export type TipoImprevisto = (typeof TIPOS_IMPREVISTO)[number]

export const ESTADOS_CON_IMPREVISTO = [
  'Pendiente de surtido',
  'En surtido',
  'En traslado',
  'Cargada',
] as const

export function puedeReportarImprevisto(estado: string): boolean {
  return (ESTADOS_CON_IMPREVISTO as readonly string[]).includes(estado)
}
