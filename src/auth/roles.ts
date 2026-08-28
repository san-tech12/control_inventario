import type { Rol } from '../data/types'

export const ROLE_HOME: Record<Rol, string> = {
  Administrador: '/admin',
  Comprador: '/comprador',
  'Encargado de Producción': '/produccion',
  'Encargado de Almacén': '/almacen',
  Picker: '/picker',
  'Operador de Montacargas': '/montacargas',
  Vendedor: '/vendedor',
}

export interface NavItem {
  to: string
  label: string
}

export const ROLE_NAV: Record<Rol, NavItem[]> = {
  Administrador: [
    { to: '/admin', label: 'Dashboard' },
    { to: '/admin/ordenes', label: 'Ingresos · clientes' },
    { to: '/admin/compras', label: 'Egresos · proveedores' },
    { to: '/admin/productos', label: 'Catálogo productos' },
    { to: '/admin/ingredientes', label: 'Insumos' },
    { to: '/admin/proveedores', label: 'Catálogo de proveedores' },
    { to: '/admin/distribuidores', label: 'Catálogo de distribuidores' },
    { to: '/admin/usuarios', label: 'Usuarios' },
    { to: '/admin/bodegas', label: 'Bodegas' },
    { to: '/admin/mapa', label: 'Mapa en planta' },
    { to: '/admin/reportes', label: 'Reportes' },
  ],
  Comprador: [
    { to: '/comprador', label: 'Hay que comprar' },
    { to: '/comprador/insumos', label: 'Insumos / stock' },
    { to: '/comprador/nueva', label: 'Nueva compra' },
    { to: '/comprador/proveedores', label: 'Proveedores' },
  ],
  'Encargado de Producción': [
    { to: '/produccion/nueva', label: 'Nueva producción' },
    { to: '/produccion', label: 'Producciones del día' },
    { to: '/produccion/productos', label: 'Guisos / recetas' },
  ],
  'Encargado de Almacén': [
    { to: '/almacen', label: 'Torre de almacén' },
    { to: '/almacen/mapa', label: 'Mapa en planta' },
    { to: '/almacen/entrada', label: 'Por recibir (compras)' },
    { to: '/almacen/ubicar', label: 'Por ubicar (producción)' },
    { to: '/almacen/distribuidores', label: 'Muelles / rutas' },
    { to: '/almacen/conteo', label: 'Conteo de inventario' },
    { to: '/almacen/retiros', label: 'Retiros / caducidad' },
  ],
  Picker: [{ to: '/picker', label: 'Órdenes por surtir' }],
  'Operador de Montacargas': [
    { to: '/montacargas', label: 'Movimientos asignados' },
  ],
  Vendedor: [
    { to: '/vendedor', label: 'Catálogo' },
    { to: '/vendedor/nueva-orden', label: 'Generar orden de venta' },
    { to: '/vendedor/historial', label: 'Historial' },
  ],
}

/** Atajos de login para narrar el flujo central OV (venta → ruta). */
export const DEMO_FLOW_USERS: Array<{
  username: string
  short: string
  paso: string
}> = [
  { username: 'diana.vende', short: '1 · Venta', paso: 'Crea OV' },
  { username: 'ana.admin', short: '2 · Cobro', paso: 'Confirma cobro' },
  { username: 'pedro.picker', short: '3 · Picker', paso: 'Surtir FEFO' },
  { username: 'miguel.monta', short: '4 · Monta', paso: 'Anaquel → muelle' },
  { username: 'luis.almacen', short: '5 · Almacén', paso: 'Cerrar despacho' },
]

/** Chips decorativos (roles extra fuera del flujo central). */
export const ROLE_CHIPS: Array<{ rol: string; short: string }> = [
  { rol: 'Administrador', short: 'Admin' },
  { rol: 'Comprador', short: 'Compra' },
  { rol: 'Producción', short: 'Prod' },
  { rol: 'Almacén', short: 'Almacén' },
  { rol: 'Picker', short: 'Picker' },
  { rol: 'Montacargas', short: 'Monta' },
  { rol: 'Vendedor', short: 'Venta' },
]
