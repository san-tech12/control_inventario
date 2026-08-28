export type Rol =
  | 'Administrador'
  | 'Comprador'
  | 'Encargado de Producción'
  | 'Encargado de Almacén'
  | 'Picker'
  | 'Operador de Montacargas'
  | 'Vendedor'

export type EstadoOrdenCarga =
  | 'Borrador'
  | 'Pendiente de surtido'
  | 'En surtido'
  | 'En traslado'
  | 'Cargada'
  | 'En ruta'
  | 'Cerrada'
  | 'Conciliada'

export type EstadoTarima = 'disponible' | 'ocupada'
export type TipoBodega = 'frio' | 'normal'
export type EstadoMontacargas = 'disponible' | 'en_uso' | 'mantenimiento'
/** Recurso físico de despacho (rampa / puerta) */
export type EstadoMuelle = 'libre' | 'ocupado' | 'mantenimiento'
/** Clasifica el catálogo de insumos (misma tabla, campo nuevo) */
export type TipoInsumo = 'materia_prima' | 'empaque' | 'equipo'
/**
 * guiso → se produce con receta (LoteProducto)
 * accesorio → se vende tal cual desde stock de insumo (Canasta, Anafre)
 */
export type TipoProducto = 'guiso' | 'accesorio'
/** produccion = cocina; carga = daño en surtido/viaje; almacen = retiro en anaquel (caducidad/daño) */
export type OrigenMerma = 'produccion' | 'carga' | 'almacen'
export type TipoMovimientoInventario =
  | 'entrada_insumo'
  | 'salida_producto'
  | 'produccion'
  | 'merma'
  | 'ajuste'

export interface Usuario {
  id_usuario: number
  nombre: string
  username: string
  password: string
  rol: Rol
  activo: boolean
  /** Foto de perfil (data URL) */
  foto: string | null
  /** Frase con la que se identifica */
  frase: string
}

export interface Proveedor {
  id_proveedor: number
  nombre: string
  /** Persona de contacto */
  contacto_nombre: string
  telefono: string
  rfc: string
  razon_social: string
  regimen_fiscal: string
  correo_facturacion: string
  clabe: string
  banco: string
  direccion_fiscal: string
  notas: string
  id_usuario_registro?: number
}

export interface Ingrediente {
  id_ingrediente: number
  nombre: string
  unidad_medida: string
  /**
   * materia_prima → recetas de guisos
   * empaque → canastas, etc.
   * equipo → anafres, etc.
   */
  tipo: TipoInsumo
}

export type EstadoCompra = 'pedida' | 'en_transito' | 'recibida' | 'cancelada'
/** Pago separado del flujo logístico: el admin autoriza el desembolso */
export type EstadoPagoCompra = 'por_pagar' | 'pagada'
/**
 * OV: por_pagar = espera Admin; credito = despacho autorizado, dinero pendiente;
 * pagada = cobro registrado.
 */
export type EstadoPagoOrden = 'por_pagar' | 'credito' | 'pagada'

export interface Compra {
  id_compra: number
  id_proveedor: number
  id_usuario: number
  fecha: string
  estado: EstadoCompra
  /** Fecha estimada de llegada (confirma/ajusta el admin al pagar) */
  fecha_estimada_llegada: string | null
  estado_pago: EstadoPagoCompra
  id_usuario_pago: number | null
  fecha_pago: string | null
  /** Cotización / presupuesto del proveedor (adjunto) */
  presupuesto_nombre: string | null
  presupuesto_mime: string | null
  /** data URL (demo / local) */
  presupuesto_data: string | null
  presupuesto_notas: string | null
  /** Datos para transferir al proveedor */
  pago_nombre: string | null
  pago_clabe: string | null
  pago_referencia: string | null
}

export interface DetalleCompra {
  id_detalle_compra: number
  id_compra: number
  id_ingrediente: number
  cantidad: number
  costo_unitario: number
  /** Anaquel previsto (no es stock real hasta recibir) */
  id_tarima_sugerida: number | null
}

export interface Bodega {
  id_bodega: number
  nombre: string
  ubicacion: string
  tipo: TipoBodega
  /** Color de identificación en UI (#RRGGBB) */
  color: string
  /** Temperatura objetivo mínima °C (null si no aplica) */
  temp_min: number | null
  /** Temperatura objetivo máxima °C */
  temp_max: number | null
  /** Capacidad planificada de anaqueles (para % ocupación) */
  capacidad_tarimas: number
}

export interface Tarima {
  id_tarima: number
  id_bodega: number
  /** Código corto de anaquel (p. ej. F-001) */
  codigo: string
  /** Nombre legible en piso; misma leyenda que el anaquel físico */
  nombre: string
  /** Pasillo / zona dentro de la bodega */
  pasillo: string
  estado: EstadoTarima
}

export interface LoteInsumo {
  id_lote_insumo: number
  id_ingrediente: number
  id_tarima: number
  id_detalle_compra: number
  fecha_caducidad: string
  cantidad_disponible: number
  /** Encargado de almacén que recibió y ubicó el lote */
  id_usuario_recepcion: number | null
  fecha_recepcion: string | null
}

export type TipoPrecioVenta = 'mayoreo' | 'menudeo'

export interface Producto {
  id_producto: number
  nombre: string
  descripcion: string
  /** Precio por volumen */
  precio_mayoreo: number
  /** Precio al detalle / pieza */
  precio_menudeo: number
  activo: boolean
  tipo_producto: TipoProducto
  /**
   * Solo accesorio: insumo del que se descuenta stock al surtir.
   * Guisos: null (stock en LoteProducto).
   */
  id_ingrediente_origen: number | null
}

export interface Receta {
  id_receta: number
  id_producto: number
  id_ingrediente: number
  cantidad_requerida: number
}

export interface Produccion {
  id_produccion: number
  id_producto: number
  id_usuario: number
  fecha: string
  cantidad_producida: number
}

export interface ConsumoProduccion {
  id_consumo: number
  id_produccion: number
  id_lote_insumo: number
  cantidad_consumida: number
}

/**
 * en_cierre: producción registrada; Producción cierra (merma + etiqueta) antes de avisar Almacén
 * por_ubicar: liberado a Almacén, pendiente de anaquel (id_tarima null)
 * ubicado: almacén confirmó anaquel (stock vendible)
 */
export type EstadoUbicacionLote = 'en_cierre' | 'por_ubicar' | 'ubicado'

export interface LoteProducto {
  id_lote_producto: number
  id_producto: number
  id_produccion: number
  /** null mientras Almacén no ubique el lote */
  id_tarima: number | null
  /** null hasta el cierre del día (después de merma) */
  fecha_caducidad: string | null
  cantidad_disponible: number
  estado_ubicacion: EstadoUbicacionLote
  /** true cuando Producción confirmó merma (puede ser 0) en el cierre */
  merma_revisada: boolean
  /** true al generar/imprimir etiqueta en el cierre */
  etiqueta_generada: boolean
  /** Encargado de almacén que confirmó el anaquel (null si aún por ubicar) */
  id_usuario_ubicacion: number | null
  fecha_ubicacion: string | null
}

export interface Muelle {
  id_muelle: number
  codigo: string
  nombre: string
  /** Zona de despacho ligada a bodega (misma planta) */
  id_bodega: number | null
  estado: EstadoMuelle
  /** OV que ocupa el muelle ahora (null si libre) */
  id_orden_carga: number | null
}

export interface Distribuidor {
  id_distribuidor: number
  nombre: string
  /** Persona de contacto */
  contacto_nombre: string
  telefono: string
  rfc: string
  razon_social: string
  correo: string
  whatsapp: string
  direccion_entrega: string
  zona: string
  notas: string
  /**
   * Etiqueta legible del muelle preferido (sincronizada con id_muelle).
   * Vacío = pendiente de almacén.
   */
  muelle: string
  /** Muelle preferido / habitual del cliente-ruta */
  id_muelle: number | null
  /** Quién dio de alta (vendedora / admin); null en seed histórico */
  id_usuario_registro: number | null
}

export interface OrdenCarga {
  id_orden_carga: number
  id_distribuidor: number
  id_usuario: number
  fecha: string
  estado: EstadoOrdenCarga
  /** por_pagar hasta que admin autorice; entonces almacén puede operar */
  estado_pago: EstadoPagoOrden
  id_usuario_pago: number | null
  fecha_pago: string | null
  /** Muelle asignado al despachar (plan de carga) */
  id_muelle: number | null
  /**
   * Contacto de esta OV (puede diferir del catálogo del distribuidor).
   * Snapshot al enviar a cobro.
   */
  contacto_nombre: string
  contacto_telefono: string
  /**
   * Condiciones de pago pactadas por la vendedora en esta OV.
   * Informativo para Admin; no cambia el candado cobro → plan.
   */
  condiciones_credito: string
  dias_credito: number | null
  /** Pedido / soporte del cliente (adjunto), análogo al presupuesto de compra */
  soporte_nombre: string | null
  soporte_mime: string | null
  soporte_data: string | null
  soporte_notas: string | null
  /** Datos de la cuenta / referencia del cobro al cliente */
  pago_nombre: string | null
  pago_clabe: string | null
  pago_referencia: string | null
  /** Imprevisto en carga/traslado (accidente, demora, etc.) */
  imprevisto_tipo: string | null
  imprevisto_nota: string | null
  imprevisto_fecha: string | null
  imprevisto_id_usuario: number | null
}

/**
 * Plan de surtido/viaje: almacén (o el sistema) indica dónde está lo pedido
 * y a qué muelle va. Picker y montacargas siguen el mismo plan.
 */
export interface PlanLineaCarga {
  id_plan_linea: number
  id_orden_carga: number
  id_producto: number
  cantidad: number
  id_lote_producto: number | null
  id_lote_insumo: number | null
  id_tarima: number
}

/** Solicitud de producto (antes de asignar lote FEFO) */
export interface SolicitudCarga {
  id_solicitud: number
  id_orden_carga: number
  id_producto: number
  cantidad: number
  /** Lista de precios elegida al crear la OV */
  tipo_precio: TipoPrecioVenta
  /** Snapshot del precio al momento del pedido */
  precio_aplicado: number
}

export interface DetalleCarga {
  id_detalle_carga: number
  id_orden_carga: number
  /** Guiso surtido desde LoteProducto (null si es accesorio) */
  id_lote_producto: number | null
  /** Accesorio surtido desde LoteInsumo (null si es guiso) */
  id_lote_insumo: number | null
  cantidad: number
}

export interface Merma {
  id_merma: number
  id_produccion: number | null
  id_orden_carga: number | null
  origen: OrigenMerma
  cantidad: number
  motivo: string
}

export interface Montacargas {
  id_montacargas: number
  codigo: string
  estado: EstadoMontacargas
  /** Operador habitual de este equipo (null = cualquiera) */
  id_usuario: number | null
}

export interface MovimientoCarga {
  id_movimiento: number
  id_orden_carga: number
  id_montacargas: number
  id_usuario: number
  hora_inicio: string | null
  hora_fin: string | null
}

export interface ConteoInventario {
  id_conteo: number
  id_tarima: number
  id_usuario: number
  fecha: string
  cantidad_sistema: number
  cantidad_fisica: number
  diferencia: number
}

export interface MovimientoInventario {
  id_movimiento_inv: number
  tipo: TipoMovimientoInventario
  id_lote_insumo: number | null
  id_lote_producto: number | null
  cantidad: number
  id_orden_carga: number | null
  id_usuario: number
  fecha: string
  nota: string
}

export interface Notificacion {
  id_notificacion: number
  id_orden_carga: number | null
  rol_destino: Rol
  id_usuario_destino: number | null
  mensaje: string
  /** Ruta interna opcional (p. ej. compra prellenada) */
  href?: string | null
  fecha_creacion: string
  leida: boolean
}

export type EstadoFactura = 'pendiente' | 'registrada' | 'pagada'

/** Factura / registro sobresaliente por orden entregada a un distribuidor */
export interface FacturaDistribuidor {
  id_factura: number
  folio: string
  id_distribuidor: number
  id_orden_carga: number
  fecha: string
  total_unidades: number
  total_importe: number
  resumen: string
  estado: EstadoFactura
}

export interface AppData {
  usuarios: Usuario[]
  proveedores: Proveedor[]
  ingredientes: Ingrediente[]
  compras: Compra[]
  detallesCompra: DetalleCompra[]
  bodegas: Bodega[]
  tarimas: Tarima[]
  lotesInsumo: LoteInsumo[]
  productos: Producto[]
  recetas: Receta[]
  producciones: Produccion[]
  consumosProduccion: ConsumoProduccion[]
  lotesProducto: LoteProducto[]
  muelles: Muelle[]
  distribuidores: Distribuidor[]
  ordenesCarga: OrdenCarga[]
  solicitudesCarga: SolicitudCarga[]
  planCarga: PlanLineaCarga[]
  detallesCarga: DetalleCarga[]
  mermas: Merma[]
  montacargas: Montacargas[]
  movimientosCarga: MovimientoCarga[]
  conteosInventario: ConteoInventario[]
  movimientosInventario: MovimientoInventario[]
  notificaciones: Notificacion[]
  facturas: FacturaDistribuidor[]
}
