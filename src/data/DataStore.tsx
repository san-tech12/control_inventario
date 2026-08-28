import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import {
  apiGetConteos,
  apiGetMermas,
  apiRegistrarConteo,
  apiRetirarLote,
  mapConteo,
} from '../api/almacen'
import {
  apiCrearNotificacion,
  apiGetNotificaciones,
  apiGetUsuarios,
  apiMarcarNotificacionLeida,
  mapNotificacion,
} from '../api/alertas'
import { ApiError, getApiToken } from '../api/client'
import { isApiMode } from '../api/env'
import {
  apiAutorizarCredito,
  apiCerrarDespacho,
  apiCobro,
  apiCrearOrden,
  apiFinalizarViaje,
  apiGetDistribuidores,
  apiGetLotesProducto,
  apiGetMontacargas,
  apiGetMuelles,
  apiGetOrdenesBundle,
  apiGetProductos,
  apiImprevisto,
  apiIniciarViaje,
  apiPublicarPlan,
  apiSurtir,
  mapOrden,
} from '../api/ordenes'
import {
  apiCobrarCompra,
  apiCrearCompra,
  apiGetComprasBundle,
  apiGetIngredientes,
  apiGetLotesInsumo,
  apiGetProveedores,
  apiGetTarimas,
  apiRecibirCompra,
  apiTransitoCompra,
  mapCompra,
} from '../api/compras'
import {
  apiCaducidadLote,
  apiCrearProduccion,
  apiEtiquetaLote,
  apiGetProduccionBundle,
  apiLiberarLote,
  apiMermaProduccion,
  apiUbicarLote,
  mapProduccion,
} from '../api/produccion'
import {
  buildFacturaFromOrden,
  persistFacturas,
} from './facturas'
import { saveProfileExtras } from './profileStorage'
import { loteNoCaducado, sugerirTarimaDestino } from './reposicion'
import { createSeed } from './seed'
import { diffSurtidoOrden, textoDiffSurtido } from './surtido'
import {
  CANTIDAD_COMPRA_ACCESORIO_SUGERIDA,
  hrefNuevaCompraInsumo,
} from './compraLinks'
import { formatoPagoOrden } from './ordenPago'
import {
  aplicarAsignacionViaje,
  autoAsignarTrasSurtido,
} from './asignarViaje'
import {
  labelMuelle,
  liberarMuelleDeOrden,
  resumenPlanCarga,
} from './planCarga'
import {
  publicarPlanesPendientes,
  publicarPlanSurtido,
} from './publicarPlan'
import type {
  AppData,
  Compra,
  ConteoInventario,
  DetalleCarga,
  DetalleCompra,
  EstadoOrdenCarga,
  FacturaDistribuidor,
  Ingrediente,
  Merma,
  OrdenCarga,
  Distribuidor,
  Producto,
  Produccion,
  Proveedor,
  Rol,
  Tarima,
  TipoPrecioVenta,
  Usuario,
} from './types'

interface DataStoreValue {
  data: AppData
  nextId: (key: keyof AppData) => number
  addUsuario: (usuario: Omit<Usuario, 'id_usuario'>) => void
  updateUsuario: (id: number, patch: Partial<Usuario>) => void
  addProveedor: (proveedor: Omit<Proveedor, 'id_proveedor'>) => Proveedor
  updateProveedor: (
    id_proveedor: number,
    patch: Partial<Omit<Proveedor, 'id_proveedor'>>,
  ) => { ok: true } | { ok: false; error: string }
  addDistribuidor: (
    distribuidor: Omit<Distribuidor, 'id_distribuidor'>,
  ) => Distribuidor
  updateDistribuidor: (
    id_distribuidor: number,
    patch: Partial<Omit<Distribuidor, 'id_distribuidor'>>,
  ) => { ok: true } | { ok: false; error: string }
  addIngrediente: (ingrediente: Omit<Ingrediente, 'id_ingrediente'>) => Ingrediente
  addTarima: (tarima: Omit<Tarima, 'id_tarima'>) => void
  addProductoConReceta: (input: {
    producto: Omit<
      Producto,
      'id_producto' | 'tipo_producto' | 'id_ingrediente_origen'
    >
    receta: Array<{ id_ingrediente: number; cantidad_requerida: number }>
  }) => Producto
  addProductoAccesorio: (input: {
    nombre: string
    descripcion?: string
    precio_mayoreo: number
    precio_menudeo: number
    id_ingrediente_origen?: number
    /** Si no hay id_ingrediente_origen, crea el insumo en la misma operación */
    nuevo_insumo?: {
      nombre: string
      unidad_medida: string
      tipo: 'empaque' | 'equipo'
    }
  }) => { ok: true; producto: Producto } | { ok: false; error: string }
  actualizarProducto: (
    id_producto: number,
    patch: Partial<
      Pick<
        Producto,
        | 'precio_mayoreo'
        | 'precio_menudeo'
        | 'activo'
        | 'descripcion'
      >
    >,
  ) => void
  createCompra: (input: {
    id_proveedor: number
    id_usuario: number
    fecha: string
    fecha_estimada_llegada?: string | null
    presupuesto?: {
      nombre: string
      mime: string
      data: string
      notas?: string | null
    } | null
    pago?: {
      nombre: string
      clabe: string
      referencia: string
    } | null
    lineas: Array<{
      id_ingrediente: number
      cantidad: number
      costo_unitario: number
    }>
  }) => Promise<Compra>
  pagarCompra: (input: {
    id_compra: number
    id_usuario_pago: number
    fecha_estimada_llegada?: string | null
    marcar_en_transito?: boolean
  }) => Promise<{ ok: true } | { ok: false; error: string }>
  marcarCompraEnTransito: (id_compra: number) => Promise<{
    ok: true
  } | { ok: false; error: string }>
  recibirCompra: (input: {
    id_compra: number
    id_usuario: number
    lineas: Array<{
      id_detalle_compra: number
      id_tarima: number
      fecha_caducidad: string
      cantidad_recibida?: number
    }>
  }) => Promise<{ ok: true } | { ok: false; error: string }>
  createProduccion: (input: {
    id_producto: number
    id_usuario: number
    cantidad_producida: number
  }) => Promise<
    | { ok: true; produccion: Produccion; id_lote_producto: number }
    | { ok: false; error: string }
  >
  confirmarUbicacionProduccion: (input: {
    id_lote_producto: number
    id_tarima: number
    id_usuario: number
  }) => Promise<{ ok: true } | { ok: false; error: string }>
  /** Cierre: define caducidad del lote (después de merma). */
  definirCaducidadLote: (input: {
    id_lote_producto: number
    fecha_caducidad: string
  }) => Promise<{ ok: true } | { ok: false; error: string }>
  /** Cierre: marca etiqueta generada (prioriza pendientes en del día). */
  marcarEtiquetaGenerada: (input: {
    id_lote_producto: number
  }) => Promise<{ ok: true } | { ok: false; error: string }>
  /** Cierre del día: libera lote a Almacén (en_cierre → por_ubicar + aviso). */
  liberarProduccionAAlmacen: (input: {
    id_lote_producto: number
  }) => Promise<{ ok: true } | { ok: false; error: string }>
  addMermaProduccion: (input: {
    id_produccion: number
    cantidad: number
    motivo: string
  }) => Promise<{ ok: true } | { ok: false; error: string }>
  /** Almacén retira lote caducado / dañado (baja stock + merma + movimiento). */
  retirarLoteAlmacen: (input: {
    id_usuario: number
    id_lote_producto?: number | null
    id_lote_insumo?: number | null
    cantidad: number
    motivo: string
  }) => Promise<
    { ok: true; id_merma: number } | { ok: false; error: string }
  >
  createOrdenCarga: (input: {
    id_distribuidor: number
    id_usuario: number
    fecha: string
    productos: Array<{
      id_producto: number
      cantidad: number
      tipo_precio: TipoPrecioVenta
      precio_aplicado: number
    }>
    contacto?: {
      nombre: string
      telefono: string
    } | null
    condiciones?: {
      texto: string
      dias?: number | null
    } | null
    soporte?: {
      nombre: string
      mime: string
      data: string
      notas?: string | null
    } | null
    pago?: {
      nombre: string
      clabe: string
      referencia: string
    } | null
  }) => Promise<
    { ok: true; orden: OrdenCarga } | { ok: false; error: string }
  >
  pagarOrdenCarga: (input: {
    id_orden_carga: number
    id_usuario_pago: number
  }) => Promise<{ ok: true } | { ok: false; error: string }>
  autorizarCreditoOrdenCarga: (input: {
    id_orden_carga: number
    id_usuario: number
  }) => Promise<{ ok: true } | { ok: false; error: string }>
  enviarASurtido: (
    id_orden_carga: number,
    id_muelle?: number | null,
  ) => Promise<{ ok: true } | { ok: false; error: string }>
  publicarPlanesPendientes: () => {
    ok: number
    fallidas: Array<{ id: number; error: string }>
  }
  cerrarDespacho: (
    id_orden_carga: number,
  ) => Promise<{ ok: true } | { ok: false; error: string }>
  surtirOrden: (input: {
    id_orden_carga: number
    id_usuario: number
    lineas: Array<{
      id_lote_producto: number | null
      id_lote_insumo: number | null
      cantidad: number
    }>
  }) => Promise<{ ok: true } | { ok: false; error: string }>
  asignarMovimiento: (input: {
    id_orden_carga: number
    id_montacargas: number
    id_usuario: number
  }) => { ok: true } | { ok: false; error: string }
  iniciarViaje: (id_movimiento: number) => Promise<void>
  finalizarViaje: (id_movimiento: number) => Promise<void>
  verificarOrden: (id_orden_carga: number) => void
  finalizarOrdenConAviso: (input: {
    id_orden_carga: number
    rol_destino: Rol
    id_usuario_destino: number | null
    mensaje?: string
  }) => void
  enviarNotificacion: (input: {
    rol_destino: Rol
    id_usuario_destino?: number | null
    id_orden_carga?: number | null
    mensaje: string
    href?: string | null
  }) => Promise<void>
  marcarNotificacionLeida: (id_notificacion: number) => Promise<void>
  actualizarFactura: (
    id_factura: number,
    patch: Partial<Pick<FacturaDistribuidor, 'estado'>>,
  ) => void
  registrarConteo: (input: {
    id_tarima: number
    id_usuario: number
    cantidad_fisica: number
  }) => Promise<
    | { ok: true; conteo: ConteoInventario }
    | { ok: false; error: string }
  >
  reportarImprevistoCarga: (input: {
    id_orden_carga: number
    id_usuario: number
    tipo: string
    nota: string
  }) => Promise<{ ok: true } | { ok: false; error: string }>
  setEstadoOrden: (id_orden_carga: number, estado: EstadoOrdenCarga) => void
  reset: () => void
  /** Recarga OV/catálogos desde API (no-op sin VITE_USE_API). */
  refreshFromApi: () => Promise<void>
}

const DataStoreContext = createContext<DataStoreValue | null>(null)

function maxId(items: object[], field: string) {
  return items.reduce((max, item) => {
    const value = (item as Record<string, unknown>)[field]
    return typeof value === 'number' && value > max ? value : max
  }, 0)
}

function apiErr(e: unknown): string {
  if (e instanceof ApiError) return e.message
  if (e instanceof Error) return e.message
  return 'Error de red / API'
}

export function DataStoreProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<AppData>(() => {
    const seed = createSeed()
    if (!isApiMode()) return seed
    return {
      ...seed,
      ordenesCarga: [],
      solicitudesCarga: [],
      planCarga: [],
      detallesCarga: [],
      movimientosCarga: [],
      notificaciones: [],
      compras: [],
      detallesCompra: [],
      producciones: [],
      consumosProduccion: [],
      mermas: [],
    }
  })

  const refreshFromApi = useCallback(async () => {
    if (!isApiMode() || !getApiToken()) return
    const [
      productos,
      distribuidores,
      muelles,
      montacargas,
      lotes,
      bundle,
      proveedores,
      ingredientes,
      tarimas,
      comprasBundle,
      lotesInsumo,
      prodBundle,
      notificaciones,
      usuarios,
      mermasAll,
      conteos,
    ] = await Promise.all([
      apiGetProductos(),
      apiGetDistribuidores(),
      apiGetMuelles(),
      apiGetMontacargas(),
      apiGetLotesProducto(),
      apiGetOrdenesBundle(),
      apiGetProveedores(),
      apiGetIngredientes(),
      apiGetTarimas(),
      apiGetComprasBundle(),
      apiGetLotesInsumo(),
      apiGetProduccionBundle(),
      apiGetNotificaciones(false),
      apiGetUsuarios(),
      apiGetMermas(),
      apiGetConteos(),
    ])
    setData((prev) => ({
      ...prev,
      productos: productos.length ? productos : prev.productos,
      distribuidores: distribuidores.length
        ? distribuidores
        : prev.distribuidores,
      muelles: muelles.length ? muelles : prev.muelles,
      montacargas: montacargas.length ? montacargas : prev.montacargas,
      lotesProducto: lotes.length
        ? lotes.map((l) => ({
            ...l,
            id_tarima: l.id_tarima,
            fecha_caducidad: l.fecha_caducidad,
          }))
        : prev.lotesProducto,
      ordenesCarga: bundle.ordenes,
      solicitudesCarga: bundle.solicitudes,
      planCarga: bundle.plan,
      detallesCarga: bundle.detalles,
      movimientosCarga: bundle.movimientos,
      proveedores: proveedores.length ? proveedores : prev.proveedores,
      ingredientes: ingredientes.length ? ingredientes : prev.ingredientes,
      tarimas: tarimas.length ? tarimas : prev.tarimas,
      compras: comprasBundle.compras,
      detallesCompra: comprasBundle.detalles,
      lotesInsumo: lotesInsumo.length ? lotesInsumo : prev.lotesInsumo,
      producciones: prodBundle.producciones,
      consumosProduccion: prodBundle.consumos,
      recetas: prodBundle.recetas.length ? prodBundle.recetas : prev.recetas,
      mermas: mermasAll,
      conteosInventario: conteos,
      notificaciones,
      usuarios: usuarios.length
        ? usuarios.map((u) => {
            const prevU = prev.usuarios.find((x) => x.id_usuario === u.id_usuario)
            return {
              ...u,
              password: prevU?.password ?? '',
              foto: prevU?.foto ?? u.foto,
              frase: u.frase || prevU?.frase || '',
            }
          })
        : prev.usuarios,
    }))
  }, [])

  useEffect(() => {
    if (!isApiMode()) return
    if (!getApiToken()) return
    void refreshFromApi().catch(() => {
      /* token inválido o API caída: el usuario puede re-loguear */
    })
  }, [refreshFromApi])

  const nextId = useCallback(
    (key: keyof AppData) => {
      const items = data[key] as object[]
      const fieldMap: Record<keyof AppData, string> = {
        usuarios: 'id_usuario',
        proveedores: 'id_proveedor',
        ingredientes: 'id_ingrediente',
        compras: 'id_compra',
        detallesCompra: 'id_detalle_compra',
        bodegas: 'id_bodega',
        tarimas: 'id_tarima',
        lotesInsumo: 'id_lote_insumo',
        productos: 'id_producto',
        recetas: 'id_receta',
        producciones: 'id_produccion',
        consumosProduccion: 'id_consumo',
        lotesProducto: 'id_lote_producto',
        muelles: 'id_muelle',
        distribuidores: 'id_distribuidor',
        ordenesCarga: 'id_orden_carga',
        solicitudesCarga: 'id_solicitud',
        planCarga: 'id_plan_linea',
        detallesCarga: 'id_detalle_carga',
        mermas: 'id_merma',
        montacargas: 'id_montacargas',
        movimientosCarga: 'id_movimiento',
        conteosInventario: 'id_conteo',
        movimientosInventario: 'id_movimiento_inv',
        notificaciones: 'id_notificacion',
        facturas: 'id_factura',
      }
      return maxId(items, fieldMap[key]) + 1
    },
    [data],
  )

  const addUsuario = useCallback((usuario: Omit<Usuario, 'id_usuario'>) => {
    setData((prev) => ({
      ...prev,
      usuarios: [
        ...prev.usuarios,
        { ...usuario, id_usuario: maxId(prev.usuarios, 'id_usuario') + 1 },
      ],
    }))
  }, [])

  const updateUsuario = useCallback((id: number, patch: Partial<Usuario>) => {
    setData((prev) => {
      const usuarios = prev.usuarios.map((u) => {
        if (u.id_usuario !== id) return u
        const next = { ...u, ...patch }
        if (patch.foto !== undefined || patch.frase !== undefined) {
          saveProfileExtras(id, { foto: next.foto, frase: next.frase })
        }
        return next
      })
      return { ...prev, usuarios }
    })
  }, [])

  const pushNotif = (
    prev: AppData,
    input: {
      rol_destino: Rol
      id_usuario_destino?: number | null
      id_orden_carga?: number | null
      mensaje: string
      href?: string | null
    },
  ): AppData => ({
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
  })

  const addProveedor = useCallback(
    (proveedor: Omit<Proveedor, 'id_proveedor'>) => {
      let created!: Proveedor
      setData((prev) => {
        created = {
          ...proveedor,
          id_proveedor: maxId(prev.proveedores, 'id_proveedor') + 1,
        }
        const next = {
          ...prev,
          proveedores: [...prev.proveedores, created],
        }
        return pushNotif(next, {
          rol_destino: 'Administrador',
          mensaje: `Nuevo proveedor registrado: ${proveedor.nombre}`,
        })
      })
      return created
    },
    [],
  )

  const updateProveedor = useCallback(
    (
      id_proveedor: number,
      patch: Partial<Omit<Proveedor, 'id_proveedor'>>,
    ) => {
      let result: { ok: true } | { ok: false; error: string } = { ok: true }
      setData((prev) => {
        const idx = prev.proveedores.findIndex(
          (p) => p.id_proveedor === id_proveedor,
        )
        if (idx < 0) {
          result = { ok: false, error: 'Proveedor no encontrado' }
          return prev
        }
        const nextList = [...prev.proveedores]
        nextList[idx] = { ...nextList[idx], ...patch }
        return { ...prev, proveedores: nextList }
      })
      return result
    },
    [],
  )

  const addDistribuidor = useCallback(
    (distribuidor: Omit<Distribuidor, 'id_distribuidor'>) => {
      let created!: Distribuidor
      setData((prev) => {
        created = {
          ...distribuidor,
          muelle: distribuidor.muelle?.trim() ?? '',
          id_muelle: distribuidor.id_muelle ?? null,
          id_distribuidor: maxId(prev.distribuidores, 'id_distribuidor') + 1,
        }
        let next: AppData = {
          ...prev,
          distribuidores: [...prev.distribuidores, created],
        }
        next = pushNotif(next, {
          rol_destino: 'Administrador',
          mensaje: `Nueva ruta / cliente: ${created.nombre}.`,
        })
        next = pushNotif(next, {
          rol_destino: 'Encargado de Almacén',
          mensaje: `Nueva ruta: ${created.nombre} (${created.telefono}). El muelle se asigna al despachar cada OV.`,
          href: '/almacen/distribuidores',
        })
        return next
      })
      return created
    },
    [],
  )

  const updateDistribuidor = useCallback(
    (
      id_distribuidor: number,
      patch: Partial<Omit<Distribuidor, 'id_distribuidor'>>,
    ) => {
      let result: { ok: true } | { ok: false; error: string } = { ok: true }
      setData((prev) => {
        const dist = prev.distribuidores.find(
          (d) => d.id_distribuidor === id_distribuidor,
        )
        if (!dist) {
          result = { ok: false, error: 'Distribuidor no encontrado' }
          return prev
        }
        const nextDist = { ...dist, ...patch }
        if (patch.id_muelle !== undefined) {
          if (patch.id_muelle == null) {
            nextDist.id_muelle = null
            nextDist.muelle = ''
          } else {
            const m = prev.muelles.find((x) => x.id_muelle === patch.id_muelle)
            if (!m) {
              result = { ok: false, error: 'Muelle no encontrado' }
              return prev
            }
            nextDist.id_muelle = m.id_muelle
            nextDist.muelle = labelMuelle(m)
          }
        } else if (patch.muelle != null) {
          nextDist.muelle = patch.muelle.trim()
        }
        let next: AppData = {
          ...prev,
          distribuidores: prev.distribuidores.map((d) =>
            d.id_distribuidor === id_distribuidor ? nextDist : d,
          ),
        }
        if (nextDist.id_muelle != null && nextDist.muelle) {
          next = pushNotif(next, {
            rol_destino: 'Vendedor',
            mensaje: `Ruta ${nextDist.nombre} actualizada.`,
          })
        }
        return next
      })
      return result
    },
    [],
  )

  const addIngrediente = useCallback(
    (ingrediente: Omit<Ingrediente, 'id_ingrediente'>) => {
      let created!: Ingrediente
      setData((prev) => {
        created = {
          ...ingrediente,
          id_ingrediente: maxId(prev.ingredientes, 'id_ingrediente') + 1,
        }
        let next: AppData = {
          ...prev,
          ingredientes: [...prev.ingredientes, created],
        }
        next = pushNotif(next, {
          rol_destino: 'Comprador',
          mensaje: `Nuevo insumo en catálogo: ${ingrediente.nombre}. Ya se puede comprar.`,
        })
        next = pushNotif(next, {
          rol_destino: 'Encargado de Producción',
          mensaje: `Nuevo insumo disponible para recetas: ${ingrediente.nombre}.`,
        })
        return next
      })
      return created
    },
    [],
  )

  const addTarima = useCallback((tarima: Omit<Tarima, 'id_tarima'>) => {
    setData((prev) => ({
      ...prev,
      tarimas: [
        ...prev.tarimas,
        { ...tarima, id_tarima: maxId(prev.tarimas, 'id_tarima') + 1 },
      ],
    }))
  }, [])

  const addProductoConReceta = useCallback(
    (input: {
      producto: Omit<
        Producto,
        'id_producto' | 'tipo_producto' | 'id_ingrediente_origen'
      >
      receta: Array<{ id_ingrediente: number; cantidad_requerida: number }>
    }) => {
      let created!: Producto
      setData((prev) => {
        const id_producto = maxId(prev.productos, 'id_producto') + 1
        created = {
          ...input.producto,
          id_producto,
          activo: true,
          tipo_producto: 'guiso',
          id_ingrediente_origen: null,
        }
        let recetaId = maxId(prev.recetas, 'id_receta')
        const nuevasRecetas = input.receta
          .filter((r) => r.cantidad_requerida > 0)
          .map((r) => {
            recetaId += 1
            return {
              id_receta: recetaId,
              id_producto,
              id_ingrediente: r.id_ingrediente,
              cantidad_requerida: r.cantidad_requerida,
            }
          })
        let next: AppData = {
          ...prev,
          productos: [...prev.productos, created],
          recetas: [...prev.recetas, ...nuevasRecetas],
        }
        next = pushNotif(next, {
          rol_destino: 'Administrador',
          mensaje: `Producción registró el guiso "${created.nombre}". Define el precio de venta en Catálogo.`,
          href: '/admin/productos',
        })
        next = pushNotif(next, {
          rol_destino: 'Vendedor',
          mensaje: `Nuevo guiso en catálogo: ${created.nombre}. Precio pendiente de Admin.`,
        })
        next = pushNotif(next, {
          rol_destino: 'Comprador',
          mensaje: `Nuevo guiso "${created.nombre}": revisa si hace falta comprar insumos de su receta.`,
        })
        return next
      })
      return created
    },
    [],
  )

  const addProductoAccesorio = useCallback(
    (input: {
      nombre: string
      descripcion?: string
      precio_mayoreo: number
      precio_menudeo: number
      id_ingrediente_origen?: number
      nuevo_insumo?: {
        nombre: string
        unidad_medida: string
        tipo: 'empaque' | 'equipo'
      }
    }) => {
      let result:
        | { ok: true; producto: Producto }
        | { ok: false; error: string } = {
        ok: false,
        error: 'No se pudo registrar el accesorio',
      }
      setData((prev) => {
        let ingredientes = prev.ingredientes
        let idOrigen = input.id_ingrediente_origen ?? null

        if (idOrigen == null && input.nuevo_insumo) {
          const nuevo: Ingrediente = {
            id_ingrediente: maxId(ingredientes, 'id_ingrediente') + 1,
            nombre: input.nuevo_insumo.nombre.trim(),
            unidad_medida: input.nuevo_insumo.unidad_medida,
            tipo: input.nuevo_insumo.tipo,
          }
          if (!nuevo.nombre) {
            result = { ok: false, error: 'Indica el nombre del insumo' }
            return prev
          }
          ingredientes = [...ingredientes, nuevo]
          idOrigen = nuevo.id_ingrediente
        }

        if (idOrigen == null) {
          result = {
            ok: false,
            error: 'Indica el insumo origen o crea uno nuevo',
          }
          return prev
        }

        const ing = ingredientes.find((i) => i.id_ingrediente === idOrigen)
        if (!ing) {
          result = { ok: false, error: 'Insumo origen no encontrado' }
          return prev
        }
        if (ing.tipo === 'materia_prima') {
          result = {
            ok: false,
            error:
              'El accesorio debe vincularse a empaque o equipo, no a materia prima',
          }
          return prev
        }
        if (!input.nombre.trim()) {
          result = { ok: false, error: 'Indica el nombre del producto' }
          return prev
        }
        if (input.precio_mayoreo < 0 || input.precio_menudeo < 0) {
          result = { ok: false, error: 'Precio inválido' }
          return prev
        }
        const ya = prev.productos.find(
          (p) =>
            p.tipo_producto === 'accesorio' &&
            p.id_ingrediente_origen === idOrigen,
        )
        if (ya) {
          result = {
            ok: false,
            error: `Ya existe producto de venta para ${ing.nombre}: ${ya.nombre}`,
          }
          return prev
        }
        const created: Producto = {
          id_producto: maxId(prev.productos, 'id_producto') + 1,
          nombre: input.nombre.trim(),
          descripcion:
            input.descripcion?.trim() ||
            `${ing.nombre} (venta). Stock desde insumo ${ing.tipo}.`,
          precio_mayoreo: input.precio_mayoreo,
          precio_menudeo: input.precio_menudeo,
          activo: true,
          tipo_producto: 'accesorio',
          id_ingrediente_origen: idOrigen,
        }
        let next: AppData = {
          ...prev,
          ingredientes,
          productos: [...prev.productos, created],
        }
        const compraHref = hrefNuevaCompraInsumo(
          ing.id_ingrediente,
          CANTIDAD_COMPRA_ACCESORIO_SUGERIDA,
        )
        if (input.nuevo_insumo) {
          next = pushNotif(next, {
            rol_destino: 'Comprador',
            mensaje: `Nuevo insumo en catálogo: ${ing.nombre}. Ya se puede comprar.`,
          })
          next = pushNotif(next, {
            rol_destino: 'Encargado de Producción',
            mensaje: `Nuevo insumo disponible para recetas: ${ing.nombre}.`,
          })
        }
        next = pushNotif(next, {
          rol_destino: 'Vendedor',
          mensaje: `Nuevo accesorio en catálogo: ${created.nombre} (menudeo $${created.precio_menudeo}). Aún sin stock — pendiente compra de ${ing.nombre}.`,
        })
        next = pushNotif(next, {
          rol_destino: 'Comprador',
          mensaje: `${created.nombre} ya está en venta pero sin stock. Genera compra de ${ing.nombre} (${CANTIDAD_COMPRA_ACCESORIO_SUGERIDA} u. sugeridas) → pago admin → recepción almacén.`,
          href: compraHref,
        })
        next = pushNotif(next, {
          rol_destino: 'Administrador',
          mensaje: `Accesorio ${created.nombre} en catálogo (sin stock). Comprador avisado para comprar ${ing.nombre}.`,
        })
        result = { ok: true, producto: created }
        return next
      })
      return result
    },
    [],
  )

  const actualizarProducto = useCallback(
    (
      id_producto: number,
      patch: Partial<
        Pick<
          Producto,
          | 'precio_mayoreo'
          | 'precio_menudeo'
          | 'activo'
          | 'descripcion'
        >
      >,
    ) => {
      setData((prev) => ({
        ...prev,
        productos: prev.productos.map((p) =>
          p.id_producto === id_producto ? { ...p, ...patch } : p,
        ),
      }))
    },
    [],
  )

  const createCompra = useCallback(
    async (input: {
      id_proveedor: number
      id_usuario: number
      fecha: string
      fecha_estimada_llegada?: string | null
      presupuesto?: {
        nombre: string
        mime: string
        data: string
        notas?: string | null
      } | null
      pago?: {
        nombre: string
        clabe: string
        referencia: string
      } | null
      lineas: Array<{
        id_ingrediente: number
        cantidad: number
        costo_unitario: number
      }>
    }) => {
      if (isApiMode()) {
        const res = await apiCrearCompra({
          id_proveedor: input.id_proveedor,
          fecha: input.fecha,
          fecha_estimada_llegada: input.fecha_estimada_llegada,
          presupuesto: input.presupuesto,
          pago: input.pago,
          lineas: input.lineas,
        })
        await refreshFromApi()
        return mapCompra(res.compra)
      }
      let created!: Compra
      setData((prev) => {
        const id_compra = maxId(prev.compras, 'id_compra') + 1
        const presup = input.presupuesto
        const pago = input.pago
        created = {
          id_compra,
          id_proveedor: input.id_proveedor,
          id_usuario: input.id_usuario,
          fecha: input.fecha,
          estado: 'pedida',
          fecha_estimada_llegada:
            input.fecha_estimada_llegada ?? input.fecha,
          estado_pago: 'por_pagar',
          id_usuario_pago: null,
          fecha_pago: null,
          presupuesto_nombre: presup?.nombre ?? null,
          presupuesto_mime: presup?.mime ?? null,
          presupuesto_data: presup?.data ?? null,
          presupuesto_notas: presup?.notas ?? null,
          pago_nombre: pago?.nombre.trim() || null,
          pago_clabe: pago?.clabe.replace(/\D/g, '').slice(0, 18) || null,
          pago_referencia: pago?.referencia.trim() || null,
        }
        let detalleId = maxId(prev.detallesCompra, 'id_detalle_compra')
        const detalles: DetalleCompra[] = []
        const bahias: string[] = []
        let total = 0

        for (const linea of input.lineas) {
          detalleId += 1
          total += linea.cantidad * linea.costo_unitario
          const sug = sugerirTarimaDestino(prev, linea.id_ingrediente)
          detalles.push({
            id_detalle_compra: detalleId,
            id_compra,
            id_ingrediente: linea.id_ingrediente,
            cantidad: linea.cantidad,
            costo_unitario: linea.costo_unitario,
            id_tarima_sugerida: sug?.id_tarima ?? null,
          })
          if (sug) {
            bahias.push(`${sug.codigo} (${sug.bodegaNombre})`)
          }
        }

        let next: AppData = {
          ...prev,
          compras: [...prev.compras, created],
          detallesCompra: [...prev.detallesCompra, ...detalles],
        }
        const nombres = input.lineas
          .map((l) => {
            const ing = prev.ingredientes.find(
              (i) => i.id_ingrediente === l.id_ingrediente,
            )
            return ing?.nombre
          })
          .filter(Boolean)
          .join(', ')
        const conPresup = presup ? ' · con presupuesto adjunto' : ''
        next = pushNotif(next, {
          rol_destino: 'Administrador',
          mensaje: `PAGO proveedor C-${id_compra} · $${Math.round(total).toLocaleString('es-MX')}: ${nombres}. ETA ${created.fecha_estimada_llegada}. Anaquel: ${bahias.join(', ') || 'por asignar'}.${conPresup} · Egresos · proveedores.`,
        })
        return next
      })
      return created
    },
    [refreshFromApi],
  )

  const pagarCompra = useCallback(
    async (input: {
      id_compra: number
      id_usuario_pago: number
      fecha_estimada_llegada?: string | null
      marcar_en_transito?: boolean
    }) => {
      if (isApiMode()) {
        try {
          await apiCobrarCompra(input.id_compra, {
            fecha_estimada_llegada: input.fecha_estimada_llegada,
            marcar_en_transito: input.marcar_en_transito,
          })
          await refreshFromApi()
          return { ok: true as const }
        } catch (e) {
          return { ok: false as const, error: apiErr(e) }
        }
      }
      let result: { ok: true } | { ok: false; error: string } = { ok: true }
      setData((prev) => {
        const compra = prev.compras.find((c) => c.id_compra === input.id_compra)
        if (!compra) {
          result = { ok: false, error: 'Compra no encontrada' }
          return prev
        }
        if (compra.estado_pago === 'pagada') {
          result = { ok: false, error: 'La compra ya está pagada' }
          return prev
        }
        if (compra.estado === 'cancelada') {
          result = { ok: false, error: 'La compra está cancelada' }
          return prev
        }
        const fechaPago = new Date().toISOString().slice(0, 10)
        const eta =
          input.fecha_estimada_llegada ??
          compra.fecha_estimada_llegada ??
          fechaPago
        const enTransito = Boolean(input.marcar_en_transito)
        const pagador = prev.usuarios.find(
          (u) => u.id_usuario === input.id_usuario_pago,
        )
        const dets = prev.detallesCompra.filter(
          (d) => d.id_compra === input.id_compra,
        )
        const total = dets.reduce(
          (s, d) => s + d.cantidad * d.costo_unitario,
          0,
        )
        const bahias = dets
          .map((d) => {
            const t = prev.tarimas.find((x) => x.id_tarima === d.id_tarima_sugerida)
            return t?.codigo
          })
          .filter(Boolean)
          .join(', ')

        let next: AppData = {
          ...prev,
          compras: prev.compras.map((c) =>
            c.id_compra === input.id_compra
              ? {
                  ...c,
                  estado_pago: 'pagada' as const,
                  id_usuario_pago: input.id_usuario_pago,
                  fecha_pago: fechaPago,
                  fecha_estimada_llegada: eta,
                  estado: enTransito
                    ? ('en_transito' as const)
                    : c.estado,
                }
              : c,
          ),
        }
        next = pushNotif(next, {
          rol_destino: 'Comprador',
          mensaje: `C-${input.id_compra} pagada por ${pagador?.nombre ?? 'admin'} · $${Math.round(total).toLocaleString('es-MX')} · ETA ${eta}${bahias ? ` · anaquel ${bahias}` : ''}.`,
        })
        const etaCercana =
          enTransito ||
          (() => {
            const hoy = new Date().toISOString().slice(0, 10)
            const a = new Date(`${hoy}T12:00:00`)
            const b = new Date(`${eta}T12:00:00`)
            const dias = Math.round((b.getTime() - a.getTime()) / 86400000)
            return dias <= 7
          })()
        next = pushNotif(next, {
          rol_destino: 'Encargado de Almacén',
          mensaje: etaCercana
            ? `C-${input.id_compra} pagada. ETA ${eta}. Anaquel previsto: ${bahias || 'por asignar'}.${enTransito ? ' En tránsito: preparar recepción.' : ''}`
            : `C-${input.id_compra} pagada. ETA ${eta} (lejana): el anaquel no se reserva aún; Almacén la confirma cerca de la llegada.`,
        })
        return next
      })
      return result
    },
    [refreshFromApi],
  )

  const marcarCompraEnTransito = useCallback(async (id_compra: number) => {
    if (isApiMode()) {
      try {
        await apiTransitoCompra(id_compra)
        await refreshFromApi()
        return { ok: true as const }
      } catch (e) {
        return { ok: false as const, error: apiErr(e) }
      }
    }
    let result: { ok: true } | { ok: false; error: string } = { ok: true }
    setData((prev) => {
      const compra = prev.compras.find((c) => c.id_compra === id_compra)
      if (!compra || compra.estado !== 'pedida') {
        result = { ok: false, error: 'Solo se pueden marcar pedidos en estado pedida' }
        return prev
      }
      if (compra.estado_pago !== 'pagada') {
        result = {
          ok: false,
          error: 'La compra debe estar pagada antes de marcarla en tránsito',
        }
        return prev
      }
      let next: AppData = {
        ...prev,
        compras: prev.compras.map((c) =>
          c.id_compra === id_compra
            ? { ...c, estado: 'en_transito' as const }
            : c,
        ),
      }
      next = pushNotif(next, {
        rol_destino: 'Encargado de Almacén',
        mensaje: `C-${id_compra} en tránsito. Preparar verificación en anaquel previsto (ETA ${compra.fecha_estimada_llegada ?? '—'}).`,
      })
      return next
    })
    return result
  }, [refreshFromApi])

  const recibirCompra = useCallback(
    async (input: {
      id_compra: number
      id_usuario: number
      lineas: Array<{
        id_detalle_compra: number
        id_tarima: number
        fecha_caducidad: string
        cantidad_recibida?: number
      }>
    }) => {
      if (isApiMode()) {
        try {
          await apiRecibirCompra(input.id_compra, input.lineas)
          await refreshFromApi()
          return { ok: true as const }
        } catch (e) {
          return { ok: false as const, error: apiErr(e) }
        }
      }
      let result: { ok: true } | { ok: false; error: string } = { ok: true }
      setData((prev) => {
        const compra = prev.compras.find((c) => c.id_compra === input.id_compra)
        if (!compra || !['pedida', 'en_transito'].includes(compra.estado)) {
          result = {
            ok: false,
            error: 'La compra debe estar pedida o en tránsito para recibirla',
          }
          return prev
        }
        if (compra.estado_pago !== 'pagada') {
          result = {
            ok: false,
            error: 'No se puede recibir una compra sin pago registrado',
          }
          return prev
        }
        const detalles = prev.detallesCompra.filter(
          (d) => d.id_compra === input.id_compra,
        )
        if (detalles.length === 0) {
          result = { ok: false, error: 'La compra no tiene líneas' }
          return prev
        }

        let loteId = maxId(prev.lotesInsumo, 'id_lote_insumo')
        let movId = maxId(prev.movimientosInventario, 'id_movimiento_inv')
        const lotes = [...prev.lotesInsumo]
        const movimientos = [...prev.movimientosInventario]
        const tarimas = prev.tarimas.map((t) => ({ ...t }))
        const fecha = new Date().toISOString().slice(0, 10)

        for (const det of detalles) {
          const recv = input.lineas.find(
            (l) => l.id_detalle_compra === det.id_detalle_compra,
          )
          if (!recv) {
            result = {
              ok: false,
              error: `Falta ubicar el detalle D-${det.id_detalle_compra}`,
            }
            return prev
          }
          const yaLote = prev.lotesInsumo.some(
            (l) => l.id_detalle_compra === det.id_detalle_compra,
          )
          if (yaLote) continue

          const cantidad = recv.cantidad_recibida ?? det.cantidad
          loteId += 1
          lotes.push({
            id_lote_insumo: loteId,
            id_ingrediente: det.id_ingrediente,
            id_tarima: recv.id_tarima,
            id_detalle_compra: det.id_detalle_compra,
            fecha_caducidad: recv.fecha_caducidad,
            cantidad_disponible: cantidad,
            id_usuario_recepcion: input.id_usuario,
            fecha_recepcion: fecha,
          })
          movId += 1
          const tarimaRecv = tarimas.find((t) => t.id_tarima === recv.id_tarima)
          movimientos.push({
            id_movimiento_inv: movId,
            tipo: 'entrada_insumo',
            id_lote_insumo: loteId,
            id_lote_producto: null,
            cantidad,
            id_orden_carga: null,
            id_usuario: input.id_usuario,
            fecha,
            nota: `Recepción compra C-${input.id_compra}${
              tarimaRecv
                ? ` · ${tarimaRecv.codigo} ${tarimaRecv.nombre}`
                : ''
            }`,
          })
          if (tarimaRecv) tarimaRecv.estado = 'ocupada'
        }

        if (!result.ok) return prev

        const detallesActualizados = prev.detallesCompra.map((d) => {
          if (d.id_compra !== input.id_compra) return d
          const recv = input.lineas.find(
            (l) => l.id_detalle_compra === d.id_detalle_compra,
          )
          if (!recv) return d
          return {
            ...d,
            id_tarima_sugerida: recv.id_tarima,
          }
        })

        let next: AppData = {
          ...prev,
          compras: prev.compras.map((c) =>
            c.id_compra === input.id_compra
              ? { ...c, estado: 'recibida' as const }
              : c,
          ),
          detallesCompra: detallesActualizados,
          lotesInsumo: lotes,
          tarimas,
          movimientosInventario: movimientos,
        }
        next = pushNotif(next, {
          rol_destino: 'Comprador',
          mensaje: `C-${input.id_compra} recibida y verificada en almacén. Stock actualizado.`,
        })
        next = pushNotif(next, {
          rol_destino: 'Encargado de Producción',
          mensaje: `Insumos de C-${input.id_compra} ya están en anaquel. Puedes producir.`,
        })
        return next
      })
      return result
    },
    [refreshFromApi],
  )

  const createProduccion = useCallback(
    async (input: {
      id_producto: number
      id_usuario: number
      cantidad_producida: number
    }) => {
      if (isApiMode()) {
        try {
          const res = await apiCrearProduccion({
            id_producto: input.id_producto,
            cantidad_producida: input.cantidad_producida,
          })
          await refreshFromApi()
          return {
            ok: true as const,
            produccion: mapProduccion(res.produccion),
            id_lote_producto: res.id_lote_producto,
          }
        } catch (e) {
          return { ok: false as const, error: apiErr(e) }
        }
      }
      let result:
        | { ok: true; produccion: Produccion; id_lote_producto: number }
        | { ok: false; error: string } = {
        ok: false,
        error: 'Error desconocido',
      }

      setData((prev) => {
        const producto = prev.productos.find(
          (p) => p.id_producto === input.id_producto,
        )
        if (!producto?.activo) {
          result = { ok: false, error: 'El producto no está activo' }
          return prev
        }
        if (producto.tipo_producto === 'accesorio') {
          result = {
            ok: false,
            error:
              'Los accesorios (canasta/anafre) no se producen: se venden desde stock de insumos',
          }
          return prev
        }
        const receta = prev.recetas.filter(
          (r) => r.id_producto === input.id_producto,
        )
        if (receta.length === 0) {
          result = { ok: false, error: 'El producto no tiene receta definida' }
          return prev
        }

        const lotes = prev.lotesInsumo.map((l) => ({ ...l }))
        const consumos: typeof prev.consumosProduccion = []
        let consumoId = maxId(prev.consumosProduccion, 'id_consumo')

        for (const item of receta) {
          let pendiente = item.cantidad_requerida * input.cantidad_producida
          const disponibles = lotes
            .filter(
              (l) =>
                l.id_ingrediente === item.id_ingrediente &&
                l.cantidad_disponible > 0,
            )
            .sort((a, b) => a.fecha_caducidad.localeCompare(b.fecha_caducidad))

          const totalDisp = disponibles.reduce(
            (sum, l) => sum + l.cantidad_disponible,
            0,
          )
          if (totalDisp < pendiente) {
            const ing = prev.ingredientes.find(
              (i) => i.id_ingrediente === item.id_ingrediente,
            )
            result = {
              ok: false,
              error: `Insumo insuficiente: ${ing?.nombre ?? 'desconocido'}`,
            }
            return prev
          }

          for (const lote of disponibles) {
            if (pendiente <= 0) break
            const usar = Math.min(lote.cantidad_disponible, pendiente)
            lote.cantidad_disponible -= usar
            pendiente -= usar
            consumoId += 1
            consumos.push({
              id_consumo: consumoId,
              id_produccion: 0,
              id_lote_insumo: lote.id_lote_insumo,
              cantidad_consumida: usar,
            })
          }
        }

        const id_produccion = maxId(prev.producciones, 'id_produccion') + 1
        const id_lote_producto =
          maxId(prev.lotesProducto, 'id_lote_producto') + 1
        const produccion: Produccion = {
          id_produccion,
          id_producto: input.id_producto,
          id_usuario: input.id_usuario,
          fecha: new Date().toISOString().slice(0, 10),
          cantidad_producida: input.cantidad_producida,
        }

        const fixedConsumos = consumos.map((c) => ({
          ...c,
          id_produccion,
        }))

        result = { ok: true, produccion, id_lote_producto }
        let next: AppData = {
          ...prev,
          lotesInsumo: lotes,
          producciones: [...prev.producciones, produccion],
          consumosProduccion: [...prev.consumosProduccion, ...fixedConsumos],
          lotesProducto: [
            ...prev.lotesProducto,
            {
              id_lote_producto,
              id_producto: input.id_producto,
              id_produccion,
              id_tarima: null,
              fecha_caducidad: null,
              cantidad_disponible: input.cantidad_producida,
              estado_ubicacion: 'en_cierre',
              merma_revisada: false,
              etiqueta_generada: false,
              id_usuario_ubicacion: null,
              fecha_ubicacion: null,
            },
          ],
        }
        return next
      })

      return result
    },
    [refreshFromApi],
  )

  const definirCaducidadLote = useCallback(
    async (input: { id_lote_producto: number; fecha_caducidad: string }) => {
      if (isApiMode()) {
        try {
          await apiCaducidadLote(input.id_lote_producto, input.fecha_caducidad)
          await refreshFromApi()
          return { ok: true as const }
        } catch (e) {
          return { ok: false as const, error: apiErr(e) }
        }
      }
      let result: { ok: true } | { ok: false; error: string } = { ok: true }
      setData((prev) => {
        const lote = prev.lotesProducto.find(
          (l) => l.id_lote_producto === input.id_lote_producto,
        )
        if (!lote || lote.estado_ubicacion !== 'en_cierre') {
          result = { ok: false, error: 'El lote no está en cierre' }
          return prev
        }
        if (!lote.merma_revisada) {
          result = {
            ok: false,
            error: 'Primero confirma la merma (puede ser 0)',
          }
          return prev
        }
        const fecha = input.fecha_caducidad.trim()
        if (!fecha) {
          result = { ok: false, error: 'Indica la fecha de caducidad' }
          return prev
        }
        return {
          ...prev,
          lotesProducto: prev.lotesProducto.map((l) =>
            l.id_lote_producto === input.id_lote_producto
              ? { ...l, fecha_caducidad: fecha }
              : l,
          ),
        }
      })
      return result
    },
    [refreshFromApi],
  )

  const marcarEtiquetaGenerada = useCallback(
    async (input: { id_lote_producto: number }) => {
      if (isApiMode()) {
        try {
          await apiEtiquetaLote(input.id_lote_producto)
          await refreshFromApi()
          return { ok: true as const }
        } catch (e) {
          return { ok: false as const, error: apiErr(e) }
        }
      }
      let result: { ok: true } | { ok: false; error: string } = { ok: true }
      setData((prev) => {
        const lote = prev.lotesProducto.find(
          (l) => l.id_lote_producto === input.id_lote_producto,
        )
        if (!lote) {
          result = { ok: false, error: 'Lote no encontrado' }
          return prev
        }
        if (!lote.fecha_caducidad) {
          result = {
            ok: false,
            error: 'Define la caducidad antes de generar la etiqueta',
          }
          return prev
        }
        if (lote.etiqueta_generada) return prev
        return {
          ...prev,
          lotesProducto: prev.lotesProducto.map((l) =>
            l.id_lote_producto === input.id_lote_producto
              ? { ...l, etiqueta_generada: true }
              : l,
          ),
        }
      })
      return result
    },
    [refreshFromApi],
  )

  const liberarProduccionAAlmacen = useCallback(
    async (input: { id_lote_producto: number }) => {
      if (isApiMode()) {
        try {
          await apiLiberarLote(input.id_lote_producto)
          await refreshFromApi()
          return { ok: true as const }
        } catch (e) {
          return { ok: false as const, error: apiErr(e) }
        }
      }
      let result: { ok: true } | { ok: false; error: string } = { ok: true }
      setData((prev) => {
        const lote = prev.lotesProducto.find(
          (l) => l.id_lote_producto === input.id_lote_producto,
        )
        if (!lote || lote.estado_ubicacion !== 'en_cierre') {
          result = {
            ok: false,
            error: 'El lote no está pendiente de cierre / liberación',
          }
          return prev
        }
        if (!lote.merma_revisada) {
          result = { ok: false, error: 'Confirma la merma antes de liberar' }
          return prev
        }
        if (!lote.fecha_caducidad) {
          result = {
            ok: false,
            error: 'Define la caducidad e imprime la etiqueta antes de liberar',
          }
          return prev
        }
        if (!lote.etiqueta_generada) {
          result = {
            ok: false,
            error: 'Genera la etiqueta antes de liberar a Almacén',
          }
          return prev
        }
        if (lote.cantidad_disponible <= 0) {
          result = {
            ok: false,
            error: 'Sin cantidad para liberar (revisa merma)',
          }
          return prev
        }
        const prod = prev.productos.find(
          (p) => p.id_producto === lote.id_producto,
        )
        let next: AppData = {
          ...prev,
          lotesProducto: prev.lotesProducto.map((l) =>
            l.id_lote_producto === input.id_lote_producto
              ? { ...l, estado_ubicacion: 'por_ubicar' as const }
              : l,
          ),
        }
        next = pushNotif(next, {
          rol_destino: 'Encargado de Almacén',
          mensaje: `Nueva producción para recoger: LP-${lote.id_lote_producto} · ${lote.cantidad_disponible} u. ${prod?.nombre ?? 'producto'}. Asigna anaquel en Por ubicar.`,
          href: '/almacen/ubicar',
        })
        return next
      })
      return result
    },
    [refreshFromApi],
  )

  const confirmarUbicacionProduccion = useCallback(
    async (input: {
      id_lote_producto: number
      id_tarima: number
      id_usuario: number
    }) => {
      if (isApiMode()) {
        try {
          await apiUbicarLote(input.id_lote_producto, input.id_tarima)
          await refreshFromApi()
          return { ok: true as const }
        } catch (e) {
          return { ok: false as const, error: apiErr(e) }
        }
      }
      let result: { ok: true } | { ok: false; error: string } = { ok: true }
      setData((prev) => {
        const lote = prev.lotesProducto.find(
          (l) => l.id_lote_producto === input.id_lote_producto,
        )
        if (!lote || lote.estado_ubicacion !== 'por_ubicar') {
          result = {
            ok: false,
            error: 'El lote no está pendiente de ubicación',
          }
          return prev
        }
        const tarima = prev.tarimas.find((t) => t.id_tarima === input.id_tarima)
        if (!tarima) {
          result = { ok: false, error: 'Anaquel no encontrado' }
          return prev
        }
        const prod = prev.productos.find(
          (p) => p.id_producto === lote.id_producto,
        )
        const usuario = prev.usuarios.find(
          (u) => u.id_usuario === input.id_usuario,
        )
        const bodega = prev.bodegas.find((b) => b.id_bodega === tarima.id_bodega)
        const etiqueta = `${tarima.codigo} · ${tarima.nombre}${
          tarima.pasillo ? ` · ${tarima.pasillo}` : ''
        }${bodega ? ` · ${bodega.nombre}` : ''}`
        const fecha = new Date().toISOString().slice(0, 10)
        let movId = maxId(prev.movimientosInventario, 'id_movimiento_inv')
        movId += 1

        let next: AppData = {
          ...prev,
          lotesProducto: prev.lotesProducto.map((l) =>
            l.id_lote_producto === input.id_lote_producto
              ? {
                  ...l,
                  id_tarima: input.id_tarima,
                  estado_ubicacion: 'ubicado' as const,
                  id_usuario_ubicacion: input.id_usuario,
                  fecha_ubicacion: fecha,
                }
              : l,
          ),
          tarimas: prev.tarimas.map((t) =>
            t.id_tarima === input.id_tarima
              ? { ...t, estado: 'ocupada' as const }
              : t,
          ),
          movimientosInventario: [
            ...prev.movimientosInventario,
            {
              id_movimiento_inv: movId,
              tipo: 'produccion',
              id_lote_insumo: null,
              id_lote_producto: input.id_lote_producto,
              cantidad: lote.cantidad_disponible,
              id_orden_carga: null,
              id_usuario: input.id_usuario,
              fecha,
              nota: `Ubicación LP-${input.id_lote_producto} en ${etiqueta} por ${usuario?.nombre ?? 'almacén'}`,
            },
          ],
        }
        next = pushNotif(next, {
          rol_destino: 'Encargado de Producción',
          mensaje: `LP-${input.id_lote_producto} (${prod?.nombre ?? 'producto'}) ubicado en ${etiqueta} por ${usuario?.nombre ?? 'almacén'}. Stock disponible.`,
        })
        next = pushNotif(next, {
          rol_destino: 'Vendedor',
          mensaje: `Stock listo: ${prod?.nombre ?? 'producto'} (+${lote.cantidad_disponible}). Ya se puede solicitar carga.`,
        })
        return next
      })
      return result
    },
    [refreshFromApi],
  )

  const addMermaProduccion = useCallback(
    async (input: {
      id_produccion: number
      cantidad: number
      motivo: string
    }) => {
      if (isApiMode()) {
        try {
          await apiMermaProduccion(input.id_produccion, {
            cantidad: input.cantidad,
            motivo: input.motivo,
          })
          await refreshFromApi()
          return { ok: true as const }
        } catch (e) {
          return { ok: false as const, error: apiErr(e) }
        }
      }
      let result: { ok: true } | { ok: false; error: string } = { ok: true }
      setData((prev) => {
        const lote = prev.lotesProducto.find(
          (l) =>
            l.id_produccion === input.id_produccion &&
            l.estado_ubicacion === 'en_cierre',
        )
        if (!lote) {
          result = {
            ok: false,
            error: 'Solo puedes registrar merma en producciones en cierre',
          }
          return prev
        }
        if (lote.merma_revisada) {
          result = {
            ok: false,
            error: 'La merma de este lote ya fue confirmada',
          }
          return prev
        }
        if (input.cantidad < 0) {
          result = { ok: false, error: 'Cantidad inválida' }
          return prev
        }
        if (input.cantidad > lote.cantidad_disponible) {
          result = {
            ok: false,
            error: `Máximo ${lote.cantidad_disponible} u. en el lote`,
          }
          return prev
        }
        const qty = input.cantidad
        const mermas =
          qty === 0
            ? prev.mermas
            : [
                ...prev.mermas,
                {
                  id_merma: maxId(prev.mermas, 'id_merma') + 1,
                  id_produccion: input.id_produccion,
                  id_orden_carga: null,
                  origen: 'produccion' as const,
                  cantidad: qty,
                  motivo: input.motivo.trim() || 'Merma de producción',
                },
              ]
        return {
          ...prev,
          mermas,
          lotesProducto: prev.lotesProducto.map((l) =>
            l.id_lote_producto === lote.id_lote_producto
              ? {
                  ...l,
                  cantidad_disponible: l.cantidad_disponible - qty,
                  merma_revisada: true,
                }
              : l,
          ),
        }
      })
      return result
    },
    [refreshFromApi],
  )

  const retirarLoteAlmacen = useCallback(
    async (input: {
      id_usuario: number
      id_lote_producto?: number | null
      id_lote_insumo?: number | null
      cantidad: number
      motivo: string
    }) => {
      if (isApiMode()) {
        try {
          const res = await apiRetirarLote({
            id_lote_producto: input.id_lote_producto,
            id_lote_insumo: input.id_lote_insumo,
            cantidad: input.cantidad,
            motivo: input.motivo,
          })
          await refreshFromApi()
          return { ok: true as const, id_merma: res.id_merma }
        } catch (e) {
          return { ok: false as const, error: apiErr(e) }
        }
      }
      let result:
        | { ok: true; id_merma: number }
        | { ok: false; error: string } = { ok: false, error: 'Sin cambios' }
      const hasProd = input.id_lote_producto != null
      const hasIns = input.id_lote_insumo != null
      if (hasProd === hasIns) {
        return {
          ok: false as const,
          error: 'Indica un lote de producto o de insumo',
        }
      }
      if (input.cantidad <= 0) {
        return { ok: false as const, error: 'Cantidad inválida' }
      }
      const motivo = input.motivo.trim() || 'Retiro de almacén'

      setData((prev) => {
        if (hasProd) {
          const lote = prev.lotesProducto.find(
            (l) => l.id_lote_producto === input.id_lote_producto,
          )
          if (!lote || lote.cantidad_disponible <= 0) {
            result = { ok: false, error: 'Lote de producto sin stock' }
            return prev
          }
          const qty = Math.min(input.cantidad, lote.cantidad_disponible)
          const id_merma = maxId(prev.mermas, 'id_merma') + 1
          const prod = prev.productos.find(
            (p) => p.id_producto === lote.id_producto,
          )
          const merma: Merma = {
            id_merma,
            id_produccion: null,
            id_orden_carga: null,
            origen: 'almacen',
            cantidad: qty,
            motivo: `${motivo} · LP-${lote.id_lote_producto}`,
          }
          result = { ok: true, id_merma }
          let next: AppData = {
            ...prev,
            lotesProducto: prev.lotesProducto.map((l) =>
              l.id_lote_producto === lote.id_lote_producto
                ? {
                    ...l,
                    cantidad_disponible: l.cantidad_disponible - qty,
                  }
                : l,
            ),
            mermas: [...prev.mermas, merma],
            movimientosInventario: [
              ...prev.movimientosInventario,
              {
                id_movimiento_inv:
                  maxId(prev.movimientosInventario, 'id_movimiento_inv') + 1,
                tipo: 'merma' as const,
                id_lote_insumo: null,
                id_lote_producto: lote.id_lote_producto,
                cantidad: qty,
                id_orden_carga: null,
                id_usuario: input.id_usuario,
                fecha: new Date().toISOString().slice(0, 10),
                nota: motivo,
              },
            ],
          }
          next = pushNotif(next, {
            rol_destino: 'Administrador',
            mensaje: `Retiro almacén: ${qty} u. ${prod?.nombre ?? 'producto'} (LP-${lote.id_lote_producto}). ${motivo}`,
            href: '/admin/reportes',
          })
          next = pushNotif(next, {
            rol_destino: 'Encargado de Producción',
            mensaje: `Baja por retiro: LP-${lote.id_lote_producto} · ${qty} u. ${motivo}`,
            href: '/produccion',
          })
          return next
        }

        const lote = prev.lotesInsumo.find(
          (l) => l.id_lote_insumo === input.id_lote_insumo,
        )
        if (!lote || lote.cantidad_disponible <= 0) {
          result = { ok: false, error: 'Lote de insumo sin stock' }
          return prev
        }
        const qty = Math.min(input.cantidad, lote.cantidad_disponible)
        const id_merma = maxId(prev.mermas, 'id_merma') + 1
        const ing = prev.ingredientes.find(
          (i) => i.id_ingrediente === lote.id_ingrediente,
        )
        const merma: Merma = {
          id_merma,
          id_produccion: null,
          id_orden_carga: null,
          origen: 'almacen',
          cantidad: qty,
          motivo: `${motivo} · LI-${lote.id_lote_insumo}`,
        }
        result = { ok: true, id_merma }
        let next: AppData = {
          ...prev,
          lotesInsumo: prev.lotesInsumo.map((l) =>
            l.id_lote_insumo === lote.id_lote_insumo
              ? { ...l, cantidad_disponible: l.cantidad_disponible - qty }
              : l,
          ),
          mermas: [...prev.mermas, merma],
          movimientosInventario: [
            ...prev.movimientosInventario,
            {
              id_movimiento_inv:
                maxId(prev.movimientosInventario, 'id_movimiento_inv') + 1,
              tipo: 'merma' as const,
              id_lote_insumo: lote.id_lote_insumo,
              id_lote_producto: null,
              cantidad: qty,
              id_orden_carga: null,
              id_usuario: input.id_usuario,
              fecha: new Date().toISOString().slice(0, 10),
              nota: motivo,
            },
          ],
        }
        next = pushNotif(next, {
          rol_destino: 'Administrador',
          mensaje: `Retiro almacén: ${qty} ${ing?.unidad_medida ?? 'u.'} ${ing?.nombre ?? 'insumo'} (LI-${lote.id_lote_insumo}). ${motivo}`,
          href: '/admin/reportes',
        })
        next = pushNotif(next, {
          rol_destino: 'Comprador',
          mensaje: `Baja por retiro de insumo LI-${lote.id_lote_insumo} · ${qty}. Revisar reposición.`,
          href: '/comprador',
        })
        return next
      })
      return result
    },
    [refreshFromApi],
  )

  const createOrdenCarga = useCallback(
    async (input: {
      id_distribuidor: number
      id_usuario: number
      fecha: string
      productos: Array<{
        id_producto: number
        cantidad: number
        tipo_precio: TipoPrecioVenta
        precio_aplicado: number
      }>
      contacto?: {
        nombre: string
        telefono: string
      } | null
      condiciones?: {
        texto: string
        dias?: number | null
      } | null
      soporte?: {
        nombre: string
        mime: string
        data: string
        notas?: string | null
      } | null
      pago?: {
        nombre: string
        clabe: string
        referencia: string
      } | null
    }) => {
      // Adjunto y notas son opcionales; datos de pago sí son obligatorios.
      const notas = input.soporte?.notas?.trim() || null
      const tieneArchivo = Boolean(input.soporte?.data && input.soporte?.nombre)
      const pagoNombre = input.pago?.nombre.trim() || ''
      const pagoClabe = (input.pago?.clabe ?? '').replace(/\D/g, '').slice(0, 18)
      const pagoRef = input.pago?.referencia.trim() || ''
      if (!pagoNombre || pagoClabe.length !== 18 || !pagoRef) {
        return {
          ok: false as const,
          error: 'Completa datos de pago: nombre, CLABE (18 dígitos) y referencia',
        }
      }
      const condicionesTexto = (input.condiciones?.texto ?? '').trim()
      if (!condicionesTexto) {
        return {
          ok: false as const,
          error: 'Indica las condiciones de pago pactadas con el cliente',
        }
      }
      if (input.productos.length === 0) {
        return {
          ok: false as const,
          error: 'Agrega al menos un producto con cantidad',
        }
      }

      if (isApiMode()) {
        try {
          const res = await apiCrearOrden({
            id_distribuidor: input.id_distribuidor,
            fecha: input.fecha,
            productos: input.productos.map((p) => ({
              id_producto: p.id_producto,
              cantidad: p.cantidad,
              tipo_precio: p.tipo_precio,
              precio_aplicado: p.precio_aplicado,
            })),
            pago: {
              nombre: pagoNombre,
              clabe: pagoClabe,
              referencia: pagoRef,
            },
            contacto: input.contacto ?? null,
            condiciones: {
              texto: condicionesTexto,
              dias: input.condiciones?.dias ?? null,
            },
            soporte: tieneArchivo
              ? {
                  nombre: input.soporte!.nombre,
                  mime: input.soporte!.mime,
                  data: input.soporte!.data,
                  notas: notas ?? undefined,
                }
              : null,
          })
          await refreshFromApi()
          return { ok: true as const, orden: mapOrden(res.orden) }
        } catch (e) {
          return { ok: false as const, error: apiErr(e) }
        }
      }

      let created!: OrdenCarga
      setData((prev) => {
        const id_orden_carga = maxId(prev.ordenesCarga, 'id_orden_carga') + 1
        const sop = input.soporte
        const distCatalogo = prev.distribuidores.find(
          (d) => d.id_distribuidor === input.id_distribuidor,
        )
        const contactoNombre =
          input.contacto?.nombre.trim() ||
          distCatalogo?.contacto_nombre.trim() ||
          ''
        const contactoTelefono =
          (input.contacto?.telefono ?? '').replace(/\D/g, '') ||
          distCatalogo?.telefono.replace(/\D/g, '') ||
          ''
        const dias_credito =
          input.condiciones?.dias == null
            ? null
            : Math.max(0, Number(input.condiciones.dias) || 0)
        created = {
          id_orden_carga,
          id_distribuidor: input.id_distribuidor,
          id_usuario: input.id_usuario,
          fecha: input.fecha,
          estado: 'Borrador',
          estado_pago: 'por_pagar',
          id_usuario_pago: null,
          fecha_pago: null,
          id_muelle: null,
          contacto_nombre: contactoNombre,
          contacto_telefono: contactoTelefono,
          condiciones_credito: condicionesTexto,
          dias_credito,
          soporte_nombre: tieneArchivo ? sop!.nombre : null,
          soporte_mime: tieneArchivo ? sop!.mime : null,
          soporte_data: tieneArchivo ? sop!.data : null,
          soporte_notas: notas,
          pago_nombre: pagoNombre,
          pago_clabe: pagoClabe,
          pago_referencia: pagoRef,
          imprevisto_tipo: null,
          imprevisto_nota: null,
          imprevisto_fecha: null,
          imprevisto_id_usuario: null,
        }
        let solId = maxId(prev.solicitudesCarga, 'id_solicitud')
        const solicitudes = input.productos.map((req) => {
          solId += 1
          return {
            id_solicitud: solId,
            id_orden_carga,
            id_producto: req.id_producto,
            cantidad: req.cantidad,
            tipo_precio: req.tipo_precio,
            precio_aplicado: req.precio_aplicado,
          }
        })

        const dist = prev.distribuidores.find(
          (d) => d.id_distribuidor === input.id_distribuidor,
        )
        const vendedora = prev.usuarios.find(
          (u) => u.id_usuario === input.id_usuario,
        )
        const conSoporte = tieneArchivo
          ? ' · con adjunto'
          : notas
            ? ' · con notas'
            : ''
        let next: AppData = {
          ...prev,
          ordenesCarga: [...prev.ordenesCarga, created],
          solicitudesCarga: [...prev.solicitudesCarga, ...solicitudes],
        }
        const formato = formatoPagoOrden(next, id_orden_carga)
        next = pushNotif(next, {
          rol_destino: 'Administrador',
          id_orden_carga,
          mensaje: `COBRO OV-${id_orden_carga} · $${Math.round(formato.totalImporte).toLocaleString('es-MX')} (${vendedora?.nombre ?? 'vendedora'} → ${dist?.nombre ?? 'ruta'})${conSoporte}. ${formato.texto}. Autoriza en Ingresos · clientes (cobro o crédito).`,
        })
        return next
      })
      return { ok: true as const, orden: created }
    },
    [refreshFromApi],
  )

  const pagarOrdenCarga = useCallback(
    async (input: { id_orden_carga: number; id_usuario_pago: number }) => {
      if (isApiMode()) {
        try {
          await apiCobro(input.id_orden_carga)
          await refreshFromApi()
          return { ok: true as const }
        } catch (e) {
          return { ok: false as const, error: apiErr(e) }
        }
      }
      let result: { ok: true } | { ok: false; error: string } = { ok: true }
      setData((prev) => {
        const orden = prev.ordenesCarga.find(
          (o) => o.id_orden_carga === input.id_orden_carga,
        )
        if (!orden) {
          result = { ok: false, error: 'Orden no encontrada' }
          return prev
        }
        if (orden.estado_pago === 'pagada') {
          result = { ok: false, error: 'La orden ya está pagada' }
          return prev
        }

        const pagador = prev.usuarios.find(
          (u) => u.id_usuario === input.id_usuario_pago,
        )
        const dist = prev.distribuidores.find(
          (d) => d.id_distribuidor === orden.id_distribuidor,
        )
        const formato = formatoPagoOrden(prev, input.id_orden_carga)
        const totalTxt = `$${Math.round(formato.totalImporte).toLocaleString('es-MX')}`
        const fechaPago = new Date().toISOString().slice(0, 10)

        // Cartera: ya en crédito → solo registra cobro (sin republicar plan)
        if (orden.estado_pago === 'credito') {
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
          next = pushNotif(next, {
            rol_destino: 'Vendedor',
            id_orden_carga: input.id_orden_carga,
            mensaje: `OV-${input.id_orden_carga} cobro de crédito registrado (${totalTxt}) por ${pagador?.nombre ?? 'admin'}.`,
          })
          return next
        }

        if (orden.estado !== 'Borrador') {
          result = {
            ok: false,
            error:
              'Solo se confirman cobros en borrador (antes de surtido), salvo cartera a crédito',
          }
          return prev
        }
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
        next = pushNotif(next, {
          rol_destino: 'Vendedor',
          id_orden_carga: input.id_orden_carga,
          mensaje: `OC-${input.id_orden_carga} pagada (${totalTxt}) por ${pagador?.nombre ?? 'admin'}.`,
        })

        const autoPlan = publicarPlanSurtido(next, input.id_orden_carga, null, {
          silenciosoAlmacen: true,
        })
        if (autoPlan.ok) {
          next = autoPlan.data
          next = pushNotif(next, {
            rol_destino: 'Encargado de Almacén',
            id_orden_carga: input.id_orden_carga,
            mensaje: `OC-${input.id_orden_carga} cobrada · plan auto: ${autoPlan.resumen}. Supervisa picker/MC.`,
            href: `/almacen/ordenes/${input.id_orden_carga}`,
          })
        } else {
          next = pushNotif(next, {
            rol_destino: 'Encargado de Almacén',
            id_orden_carga: input.id_orden_carga,
            mensaje: `OC-${input.id_orden_carga} pagada ${totalTxt} (${dist?.nombre ?? 'ruta'}). Plan no auto: ${autoPlan.error}`,
            href: `/almacen/ordenes/${input.id_orden_carga}`,
          })
        }
        return next
      })
      return result
    },
    [refreshFromApi],
  )

  const autorizarCreditoOrdenCarga = useCallback(
    async (input: { id_orden_carga: number; id_usuario: number }) => {
      if (isApiMode()) {
        try {
          await apiAutorizarCredito(input.id_orden_carga)
          await refreshFromApi()
          return { ok: true as const }
        } catch (e) {
          return { ok: false as const, error: apiErr(e) }
        }
      }
      let result: { ok: true } | { ok: false; error: string } = { ok: true }
      setData((prev) => {
        const orden = prev.ordenesCarga.find(
          (o) => o.id_orden_carga === input.id_orden_carga,
        )
        if (!orden) {
          result = { ok: false, error: 'Orden no encontrada' }
          return prev
        }
        if (orden.estado_pago !== 'por_pagar') {
          result = {
            ok: false,
            error: 'Solo se autoriza crédito en órdenes por autorizar',
          }
          return prev
        }
        if (orden.estado !== 'Borrador') {
          result = {
            ok: false,
            error: 'Solo se autoriza crédito en borrador (antes de surtido)',
          }
          return prev
        }
        if (!(orden.dias_credito != null && orden.dias_credito > 0)) {
          result = {
            ok: false,
            error: 'La OV no tiene días de crédito; usa Confirmar cobro',
          }
          return prev
        }
        const dist = prev.distribuidores.find(
          (d) => d.id_distribuidor === orden.id_distribuidor,
        )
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
            mensaje: `OC-${input.id_orden_carga} crédito autorizado · plan auto: ${autoPlan.resumen}. Supervisa picker/MC.`,
            href: `/almacen/ordenes/${input.id_orden_carga}`,
          })
        } else {
          next = pushNotif(next, {
            rol_destino: 'Encargado de Almacén',
            id_orden_carga: input.id_orden_carga,
            mensaje: `OC-${input.id_orden_carga} crédito (${dist?.nombre ?? 'ruta'}). Plan no auto: ${autoPlan.error}`,
            href: `/almacen/ordenes/${input.id_orden_carga}`,
          })
        }
        next = pushNotif(next, {
          rol_destino: 'Vendedor',
          id_orden_carga: input.id_orden_carga,
          mensaje: `OV-${input.id_orden_carga} autorizada a crédito (${orden.dias_credito} días). Despacho liberado; cobro pendiente en cartera.`,
        })
        return next
      })
      return result
    },
    [refreshFromApi],
  )

  const enviarASurtido = useCallback(
    async (id_orden_carga: number, id_muelle?: number | null) => {
      if (isApiMode()) {
        try {
          await apiPublicarPlan(id_orden_carga, id_muelle)
          await refreshFromApi()
          return { ok: true as const }
        } catch (e) {
          return { ok: false as const, error: apiErr(e) }
        }
      }
      let result: { ok: true } | { ok: false; error: string } = { ok: true }
      setData((prev) => {
        const published = publicarPlanSurtido(prev, id_orden_carga, id_muelle)
        if (!published.ok) {
          result = { ok: false, error: published.error }
          return prev
        }
        return published.data
      })
      return result
    },
    [refreshFromApi],
  )

  const publicarPlanesPendientesCb = useCallback(() => {
    let summary = { ok: 0, fallidas: [] as Array<{ id: number; error: string }> }
    setData((prev) => {
      const r = publicarPlanesPendientes(prev)
      summary = { ok: r.ok, fallidas: r.fallidas }
      return r.data
    })
    return summary
  }, [])

  const cerrarDespacho = useCallback(async (id_orden_carga: number) => {
    if (isApiMode()) {
      try {
        await apiCerrarDespacho(id_orden_carga)
        await refreshFromApi()
        return { ok: true as const }
      } catch (e) {
        return { ok: false as const, error: apiErr(e) }
      }
    }
    let result: { ok: true } | { ok: false; error: string } = { ok: true }
    setData((prev) => {
      const orden = prev.ordenesCarga.find(
        (o) => o.id_orden_carga === id_orden_carga,
      )
      if (
        !orden ||
        !['En traslado', 'Cargada'].includes(orden.estado)
      ) {
        result = {
          ok: false,
          error: 'Solo se cierra despacho en traslado o cargada (en muelle)',
        }
        return prev
      }
      const yaFacturada = prev.facturas.some(
        (f) => f.id_orden_carga === id_orden_carga,
      )
      const factura = yaFacturada
        ? null
        : buildFacturaFromOrden(
            prev,
            id_orden_carga,
            maxId(prev.facturas, 'id_factura') + 1,
          )
      const facturas = factura ? [...prev.facturas, factura] : prev.facturas
      if (factura) persistFacturas(facturas)

      const viaje = prev.movimientosCarga.find(
        (m) => m.id_orden_carga === id_orden_carga && !m.hora_fin,
      )
      const ahora = new Date().toTimeString().slice(0, 5)

      return {
        ...prev,
        muelles: liberarMuelleDeOrden(prev.muelles, id_orden_carga),
        movimientosCarga: viaje
          ? prev.movimientosCarga.map((m) =>
              m.id_movimiento === viaje.id_movimiento
                ? {
                    ...m,
                    hora_inicio: m.hora_inicio ?? ahora,
                    hora_fin: ahora,
                  }
                : m,
            )
          : prev.movimientosCarga,
        montacargas: viaje
          ? prev.montacargas.map((m) =>
              m.id_montacargas === viaje.id_montacargas
                ? { ...m, estado: 'disponible' as const }
                : m,
            )
          : prev.montacargas,
        ordenesCarga: prev.ordenesCarga.map((o) =>
          o.id_orden_carga === id_orden_carga
            ? { ...o, estado: 'En ruta' as const }
            : o,
        ),
        facturas,
        notificaciones: [
          ...prev.notificaciones,
          {
            id_notificacion: maxId(prev.notificaciones, 'id_notificacion') + 1,
            id_orden_carga,
            rol_destino: 'Vendedor' as Rol,
            id_usuario_destino: null,
            mensaje: `OC-${id_orden_carga} despacho cerrado en muelle. Pedido en ruta.`,
            href: '/vendedor/historial',
            fecha_creacion: new Date().toISOString(),
            leida: false,
          },
        ],
      }
    })
    return result
  }, [refreshFromApi])

  const surtirOrden = useCallback(
    async (input: {
      id_orden_carga: number
      id_usuario: number
      lineas: Array<{
        id_lote_producto: number | null
        id_lote_insumo: number | null
        cantidad: number
      }>
    }) => {
      if (isApiMode()) {
        try {
          await apiSurtir(input.id_orden_carga, input.lineas)
          await refreshFromApi()
          return { ok: true as const }
        } catch (e) {
          return { ok: false as const, error: apiErr(e) }
        }
      }
      let result: { ok: true } | { ok: false; error: string } = { ok: true }

      setData((prev) => {
        const orden = prev.ordenesCarga.find(
          (o) => o.id_orden_carga === input.id_orden_carga,
        )
        if (!orden || orden.estado !== 'Pendiente de surtido') {
          result = {
            ok: false,
            error: 'La orden debe estar en Pendiente de surtido',
          }
          return prev
        }

        const lotesProd = prev.lotesProducto.map((l) => ({ ...l }))
        const lotesIns = prev.lotesInsumo.map((l) => ({ ...l }))

        for (const linea of input.lineas) {
          if (linea.cantidad <= 0) continue
          const hasProd = linea.id_lote_producto != null
          const hasIns = linea.id_lote_insumo != null
          if (hasProd === hasIns) {
            result = {
              ok: false,
              error: 'Cada línea debe ser lote de producto o de insumo, no ambos',
            }
            return prev
          }
          if (hasProd) {
            const lote = lotesProd.find(
              (l) => l.id_lote_producto === linea.id_lote_producto,
            )
            if (
              !lote ||
              lote.estado_ubicacion !== 'ubicado' ||
              lote.cantidad_disponible < linea.cantidad
            ) {
              result = {
                ok: false,
                error:
                  !lote || lote.estado_ubicacion !== 'ubicado'
                    ? 'El lote aún no está ubicado por almacén'
                    : 'Stock insuficiente en lote de producto',
              }
              return prev
            }
            if (!loteNoCaducado(lote.fecha_caducidad)) {
              result = {
                ok: false,
                error: `LP-${lote.id_lote_producto} está caducado — Almacén debe retirarlo`,
              }
              return prev
            }
            lote.cantidad_disponible -= linea.cantidad
          } else {
            const lote = lotesIns.find(
              (l) => l.id_lote_insumo === linea.id_lote_insumo,
            )
            if (!lote || lote.cantidad_disponible < linea.cantidad) {
              result = {
                ok: false,
                error: 'Stock insuficiente en lote de insumo (accesorio)',
              }
              return prev
            }
            if (!loteNoCaducado(lote.fecha_caducidad)) {
              result = {
                ok: false,
                error: `LI-${lote.id_lote_insumo} está caducado — Almacén debe retirarlo`,
              }
              return prev
            }
            const prodAcc = prev.productos.find(
              (p) =>
                p.tipo_producto === 'accesorio' &&
                p.id_ingrediente_origen === lote.id_ingrediente,
            )
            if (!prodAcc) {
              result = {
                ok: false,
                error: 'Ese lote de insumo no está vinculado a un producto accesorio',
              }
              return prev
            }
            lote.cantidad_disponible -= linea.cantidad
          }
        }

        const detallesExistentes = prev.detallesCarga.filter(
          (d) => d.id_orden_carga !== input.id_orden_carga,
        )
        let detalleId = maxId(prev.detallesCarga, 'id_detalle_carga')
        let movId = maxId(prev.movimientosInventario, 'id_movimiento_inv')
        const fecha = new Date().toISOString().slice(0, 10)
        const nuevos: DetalleCarga[] = []
        const movimientos = [...prev.movimientosInventario]

        for (const linea of input.lineas) {
          if (linea.cantidad <= 0) continue
          detalleId += 1
          movId += 1
          nuevos.push({
            id_detalle_carga: detalleId,
            id_orden_carga: input.id_orden_carga,
            id_lote_producto: linea.id_lote_producto,
            id_lote_insumo: linea.id_lote_insumo,
            cantidad: linea.cantidad,
          })
          movimientos.push({
            id_movimiento_inv: movId,
            tipo: 'salida_producto',
            id_lote_insumo: linea.id_lote_insumo,
            id_lote_producto: linea.id_lote_producto,
            cantidad: linea.cantidad,
            id_orden_carga: input.id_orden_carga,
            id_usuario: input.id_usuario,
            fecha,
            nota:
              linea.id_lote_insumo != null
                ? `Salida accesorio (insumo) OC-${input.id_orden_carga}`
                : `Salida a distribuidor OC-${input.id_orden_carga}`,
          })
        }

        const picker = prev.usuarios.find(
          (u) => u.id_usuario === input.id_usuario,
        )
        const draftDiff = diffSurtidoOrden(
          prev,
          input.id_orden_carga,
          input.lineas,
        )
        const desajuste = textoDiffSurtido(draftDiff)
        const coincide = desajuste === 'Coincide con lo pedido'
        const planTxt = resumenPlanCarga(
          {
            ...prev,
            detallesCarga: [...detallesExistentes, ...nuevos],
          },
          input.id_orden_carga,
        )

        let next: AppData = {
          ...prev,
          lotesProducto: lotesProd,
          lotesInsumo: lotesIns,
          detallesCarga: [...detallesExistentes, ...nuevos],
          movimientosInventario: movimientos,
          ordenesCarga: prev.ordenesCarga.map((o) =>
            o.id_orden_carga === input.id_orden_carga
              ? { ...o, estado: 'En surtido' as const }
              : o,
          ),
        }

        const auto = autoAsignarTrasSurtido(next, input.id_orden_carga)
        if (auto.ok) {
          next = auto.data
          next = pushNotif(next, {
            rol_destino: 'Encargado de Almacén',
            id_orden_carga: input.id_orden_carga,
            mensaje: coincide
              ? `OC-${input.id_orden_carga} surtida (${picker?.nombre ?? 'picker'}). Misión ${auto.codigo} → ${auto.resumen}. Solo supervisa.`
              : `OC-${input.id_orden_carga} surtida con desajuste (${picker?.nombre ?? 'picker'}): ${desajuste}. Misión ${auto.codigo} ya en traslado — revisa.`,
            href: `/almacen/ordenes/${input.id_orden_carga}`,
          })
        } else {
          next = pushNotif(next, {
            rol_destino: 'Encargado de Almacén',
            id_orden_carga: input.id_orden_carga,
            mensaje: coincide
              ? `OC-${input.id_orden_carga} surtida (${picker?.nombre ?? 'picker'}). ${planTxt.texto}. Sin MC libre: asigna cuando haya equipo.`
              : `OC-${input.id_orden_carga} surtida con desajuste (${picker?.nombre ?? 'picker'}): ${desajuste}. Sin MC libre aún.`,
            href: `/almacen/ordenes/${input.id_orden_carga}`,
          })
          next = pushNotif(next, {
            rol_destino: 'Operador de Montacargas',
            id_orden_carga: input.id_orden_carga,
            mensaje: `OC-${input.id_orden_carga} surtida · ${planTxt.texto}. Pendiente de equipo libre.`,
            href: '/montacargas',
          })
        }

        if (!coincide) {
          next = pushNotif(next, {
            rol_destino: 'Vendedor',
            id_orden_carga: input.id_orden_carga,
            mensaje: `OC-${input.id_orden_carga}: surtido ≠ pedido. ${desajuste}`,
          })
          next = pushNotif(next, {
            rol_destino: 'Administrador',
            id_orden_carga: input.id_orden_carga,
            mensaje: `OC-${input.id_orden_carga}: surtido ≠ pedido. ${desajuste}`,
          })
        }

        return next
      })

      return result
    },
    [refreshFromApi],
  )

  const asignarMovimiento = useCallback(
    (input: {
      id_orden_carga: number
      id_montacargas: number
      id_usuario: number
    }) => {
      let result: { ok: true } | { ok: false; error: string } = { ok: true }
      setData((prev) => {
        const applied = aplicarAsignacionViaje(prev, input)
        if (!applied.ok) {
          result = { ok: false, error: applied.error }
          return prev
        }
        return applied.data
      })
      return result
    },
    [],
  )

  const iniciarViaje = useCallback(
    async (id_movimiento: number) => {
      if (isApiMode()) {
        await apiIniciarViaje(id_movimiento)
        await refreshFromApi()
        return
      }
      const ahora = new Date().toTimeString().slice(0, 5)
      setData((prev) => ({
        ...prev,
        movimientosCarga: prev.movimientosCarga.map((m) =>
          m.id_movimiento === id_movimiento
            ? { ...m, hora_inicio: ahora }
            : m,
        ),
      }))
    },
    [refreshFromApi],
  )

  const finalizarViaje = useCallback(
    async (id_movimiento: number) => {
      if (isApiMode()) {
        await apiFinalizarViaje(id_movimiento)
        await refreshFromApi()
        return
      }
      const ahora = new Date().toTimeString().slice(0, 5)
      setData((prev) => {
        const mov = prev.movimientosCarga.find(
          (m) => m.id_movimiento === id_movimiento,
        )
        return {
          ...prev,
          movimientosCarga: prev.movimientosCarga.map((m) =>
            m.id_movimiento === id_movimiento ? { ...m, hora_fin: ahora } : m,
          ),
          montacargas: prev.montacargas.map((m) =>
            mov && m.id_montacargas === mov.id_montacargas
              ? { ...m, estado: 'disponible' as const }
              : m,
          ),
          ordenesCarga: prev.ordenesCarga.map((o) =>
            mov && o.id_orden_carga === mov.id_orden_carga
              ? { ...o, estado: 'Cargada' as const }
              : o,
          ),
        }
      })
    },
    [refreshFromApi],
  )

  const verificarOrden = useCallback((id_orden_carga: number) => {
    setData((prev) => ({
      ...prev,
      ordenesCarga: prev.ordenesCarga.map((o) =>
        o.id_orden_carga === id_orden_carga
          ? { ...o, estado: 'Cargada' as const }
          : o,
      ),
    }))
  }, [])

  const finalizarOrdenConAviso = useCallback(
    (input: {
      id_orden_carga: number
      rol_destino: Rol
      id_usuario_destino: number | null
      mensaje?: string
    }) => {
      setData((prev) => {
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
        const facturas = factura
          ? [...prev.facturas, factura]
          : prev.facturas
        if (factura) persistFacturas(facturas)

        return {
          ...prev,
          muelles: liberarMuelleDeOrden(prev.muelles, input.id_orden_carga),
          ordenesCarga: prev.ordenesCarga.map((o) =>
            o.id_orden_carga === input.id_orden_carga
              ? { ...o, estado: 'En ruta' as const }
              : o,
          ),
          facturas,
          notificaciones: [
            ...prev.notificaciones,
            {
              id_notificacion: maxId(prev.notificaciones, 'id_notificacion') + 1,
              id_orden_carga: input.id_orden_carga,
              rol_destino: input.rol_destino,
              id_usuario_destino: input.id_usuario_destino,
              mensaje:
                input.mensaje ??
                `Orden de carga OC-${input.id_orden_carga} finalizada. Revisar seguimiento.`,
              fecha_creacion: new Date().toISOString(),
              leida: false,
            },
          ],
        }
      })
    },
    [],
  )

  const enviarNotificacion = useCallback(
    async (input: {
      rol_destino: Rol
      id_usuario_destino?: number | null
      id_orden_carga?: number | null
      mensaje: string
      href?: string | null
    }) => {
      if (isApiMode()) {
        const res = await apiCrearNotificacion(input)
        const mapped = mapNotificacion(res.notificacion)
        setData((prev) => {
          if (
            prev.notificaciones.some(
              (n) => n.id_notificacion === mapped.id_notificacion,
            )
          ) {
            return prev
          }
          return {
            ...prev,
            notificaciones: [mapped, ...prev.notificaciones],
          }
        })
        return
      }
      setData((prev) => pushNotif(prev, input))
    },
    [],
  )

  const marcarNotificacionLeida = useCallback(
    async (id_notificacion: number) => {
      if (isApiMode()) {
        try {
          await apiMarcarNotificacionLeida(id_notificacion)
        } catch {
          /* si ya estaba leída / no es mía, igual la ocultamos en UI */
        }
      }
      setData((prev) => ({
        ...prev,
        notificaciones: prev.notificaciones.map((n) =>
          n.id_notificacion === id_notificacion ? { ...n, leida: true } : n,
        ),
      }))
    },
    [],
  )

  const actualizarFactura = useCallback(
    (
      id_factura: number,
      patch: Partial<Pick<FacturaDistribuidor, 'estado'>>,
    ) => {
      setData((prev) => {
        const facturas = prev.facturas.map((f) =>
          f.id_factura === id_factura ? { ...f, ...patch } : f,
        )
        persistFacturas(facturas)
        return { ...prev, facturas }
      })
    },
    [],
  )

  const registrarConteo = useCallback(
    async (input: {
      id_tarima: number
      id_usuario: number
      cantidad_fisica: number
    }) => {
      if (isApiMode()) {
        try {
          const res = await apiRegistrarConteo({
            id_tarima: input.id_tarima,
            cantidad_fisica: input.cantidad_fisica,
          })
          await refreshFromApi()
          return { ok: true as const, conteo: mapConteo(res.conteo) }
        } catch (e) {
          return { ok: false as const, error: apiErr(e) }
        }
      }
      let created!: ConteoInventario
      setData((prev) => {
        const sistemaInsumo = prev.lotesInsumo
          .filter((l) => l.id_tarima === input.id_tarima)
          .reduce((s, l) => s + l.cantidad_disponible, 0)
        const sistemaProd = prev.lotesProducto
          .filter((l) => l.id_tarima === input.id_tarima)
          .reduce((s, l) => s + l.cantidad_disponible, 0)
        const cantidad_sistema = sistemaInsumo + sistemaProd
        created = {
          id_conteo: maxId(prev.conteosInventario, 'id_conteo') + 1,
          id_tarima: input.id_tarima,
          id_usuario: input.id_usuario,
          fecha: new Date().toISOString().slice(0, 10),
          cantidad_sistema,
          cantidad_fisica: input.cantidad_fisica,
          diferencia: input.cantidad_fisica - cantidad_sistema,
        }
        let next: AppData = {
          ...prev,
          conteosInventario: [...prev.conteosInventario, created],
        }
        if (Math.abs(created.diferencia) >= 2) {
          const tarima = prev.tarimas.find((t) => t.id_tarima === input.id_tarima)
          next = pushNotif(next, {
            rol_destino: 'Administrador',
            mensaje: `Desviación en conteo ${tarima?.codigo ?? `T-${input.id_tarima}`}: sistema ${cantidad_sistema} vs físico ${input.cantidad_fisica} (diff ${created.diferencia}).`,
            href: '/admin/bodegas',
          })
          next = pushNotif(next, {
            rol_destino: 'Encargado de Almacén',
            mensaje: `Conteo ${tarima?.codigo ?? `T-${input.id_tarima}`}: diferencia ${created.diferencia}. Revisar anaquel.`,
            href: '/almacen/conteo',
          })
        }
        return next
      })
      return { ok: true as const, conteo: created }
    },
    [refreshFromApi],
  )

  const reportarImprevistoCarga = useCallback(
    async (input: {
      id_orden_carga: number
      id_usuario: number
      tipo: string
      nota: string
    }) => {
      let result: { ok: true } | { ok: false; error: string } = { ok: true }
      const tipo = input.tipo.trim()
      const nota = input.nota.trim()
      if (!tipo) {
        return { ok: false as const, error: 'Indica el tipo de imprevisto' }
      }
      if (isApiMode()) {
        try {
          await apiImprevisto(input.id_orden_carga, { tipo, nota })
          await refreshFromApi()
          return { ok: true as const }
        } catch (e) {
          return { ok: false as const, error: apiErr(e) }
        }
      }
      setData((prev) => {
        const orden = prev.ordenesCarga.find(
          (o) => o.id_orden_carga === input.id_orden_carga,
        )
        if (!orden) {
          result = { ok: false, error: 'Orden no encontrada' }
          return prev
        }
        if (
          ![
            'Pendiente de surtido',
            'En surtido',
            'En traslado',
            'Cargada',
          ].includes(orden.estado)
        ) {
          result = {
            ok: false,
            error: 'Solo se reportan imprevistos en cargas activas',
          }
          return prev
        }
        const quien = prev.usuarios.find((u) => u.id_usuario === input.id_usuario)
        let next: AppData = {
          ...prev,
          ordenesCarga: prev.ordenesCarga.map((o) =>
            o.id_orden_carga === input.id_orden_carga
              ? {
                  ...o,
                  imprevisto_tipo: tipo,
                  imprevisto_nota: nota || tipo,
                  imprevisto_fecha: new Date().toISOString(),
                  imprevisto_id_usuario: input.id_usuario,
                }
              : o,
          ),
        }
        const quienNombre = quien?.nombre ?? 'operador'
        const quienRol = quien?.rol
        if (quienRol !== 'Encargado de Almacén') {
          next = pushNotif(next, {
            rol_destino: 'Encargado de Almacén',
            id_orden_carga: input.id_orden_carga,
            mensaje: `Imprevisto OV-${input.id_orden_carga}: ${tipo}${nota ? ` — ${nota}` : ''} (${quienNombre}). Revisar en Torre.`,
            href: `/almacen/ordenes/${input.id_orden_carga}`,
          })
        }
        if (quienRol !== 'Operador de Montacargas') {
          next = pushNotif(next, {
            rol_destino: 'Operador de Montacargas',
            id_orden_carga: input.id_orden_carga,
            mensaje: `Imprevisto OV-${input.id_orden_carga}: ${tipo}. Coordina con almacén.`,
            href: '/montacargas',
          })
        }
        next = pushNotif(next, {
          rol_destino: 'Administrador',
          id_orden_carga: input.id_orden_carga,
          mensaje: `Imprevisto OV-${input.id_orden_carga}: ${tipo} (${quienNombre}). Ver Cargas en curso.`,
          href: '/admin#cargas-en-curso',
        })
        return next
      })
      return result
    },
    [refreshFromApi],
  )

  const setEstadoOrden = useCallback(
    (id_orden_carga: number, estado: EstadoOrdenCarga) => {
      setData((prev) => ({
        ...prev,
        ordenesCarga: prev.ordenesCarga.map((o) =>
          o.id_orden_carga === id_orden_carga ? { ...o, estado } : o,
        ),
      }))
    },
    [],
  )

  const reset = useCallback(() => setData(createSeed()), [])

  const value = useMemo(
    () => ({
      data,
      nextId,
      addUsuario,
      updateUsuario,
      addProveedor,
      updateProveedor,
      addDistribuidor,
      updateDistribuidor,
      addIngrediente,
      addTarima,
      addProductoConReceta,
      addProductoAccesorio,
      actualizarProducto,
      createCompra,
      pagarCompra,
      marcarCompraEnTransito,
      recibirCompra,
      createProduccion,
      definirCaducidadLote,
      marcarEtiquetaGenerada,
      liberarProduccionAAlmacen,
      confirmarUbicacionProduccion,
      addMermaProduccion,
      retirarLoteAlmacen,
      createOrdenCarga,
      pagarOrdenCarga,
      autorizarCreditoOrdenCarga,
      enviarASurtido,
      publicarPlanesPendientes: publicarPlanesPendientesCb,
      cerrarDespacho,
      surtirOrden,
      asignarMovimiento,
      iniciarViaje,
      finalizarViaje,
      verificarOrden,
      finalizarOrdenConAviso,
      enviarNotificacion,
      marcarNotificacionLeida,
      actualizarFactura,
      registrarConteo,
      reportarImprevistoCarga,
      setEstadoOrden,
      reset,
      refreshFromApi,
    }),
    [
      data,
      nextId,
      addUsuario,
      updateUsuario,
      addProveedor,
      updateProveedor,
      addDistribuidor,
      updateDistribuidor,
      addIngrediente,
      addTarima,
      addProductoConReceta,
      addProductoAccesorio,
      actualizarProducto,
      createCompra,
      pagarCompra,
      marcarCompraEnTransito,
      recibirCompra,
      createProduccion,
      definirCaducidadLote,
      marcarEtiquetaGenerada,
      liberarProduccionAAlmacen,
      confirmarUbicacionProduccion,
      addMermaProduccion,
      retirarLoteAlmacen,
      createOrdenCarga,
      pagarOrdenCarga,
      autorizarCreditoOrdenCarga,
      enviarASurtido,
      publicarPlanesPendientesCb,
      cerrarDespacho,
      surtirOrden,
      asignarMovimiento,
      iniciarViaje,
      finalizarViaje,
      verificarOrden,
      finalizarOrdenConAviso,
      enviarNotificacion,
      marcarNotificacionLeida,
      actualizarFactura,
      registrarConteo,
      reportarImprevistoCarga,
      setEstadoOrden,
      reset,
      refreshFromApi,
    ],
  )

  return (
    <DataStoreContext.Provider value={value}>
      {children}
    </DataStoreContext.Provider>
  )
}

export function useDataStore() {
  const ctx = useContext(DataStoreContext)
  if (!ctx) throw new Error('useDataStore debe usarse dentro de DataStoreProvider')
  return ctx
}
