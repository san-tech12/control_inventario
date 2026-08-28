/**
 * Prueba del flujo central (OV):
 * venta → cobro admin → surtido → montacargas → muelle → en ruta
 *
 * Uso: npm run test:flujo
 */
const mem = new Map<string, string>()
;(globalThis as unknown as { localStorage: Storage }).localStorage = {
  getItem: (k) => mem.get(k) ?? null,
  setItem: (k, v) => {
    mem.set(k, String(v))
  },
  removeItem: (k) => {
    mem.delete(k)
  },
  clear: () => mem.clear(),
  key: (i) => [...mem.keys()][i] ?? null,
  get length() {
    return mem.size
  },
}

const { createSeed } = await import('../src/data/seed')
const {
  assertOrden,
  autorizarCreditoOrden,
  completarViaje,
  crearOrdenVenta,
  enviarASurtido,
  finalizarEnRuta,
  loteFefoParaProducto,
  pagarOrden,
  surtirOrden,
} = await import('../src/data/flujoCentral')
const { instruccionesViaje } = await import('../src/data/viajes')

type Check = { name: string; ok: boolean; detail?: string }
const checks: Check[] = []

function step(name: string, fn: () => void) {
  try {
    fn()
    checks.push({ name, ok: true })
    console.log(`  ✓ ${name}`)
  } catch (e) {
    const detail = e instanceof Error ? e.message : String(e)
    checks.push({ name, ok: false, detail })
    console.error(`  ✗ ${name}: ${detail}`)
    throw e
  }
}

function mustOk<T>(
  r: { ok: true; data: T } | { ok: false; error: string },
  label: string,
): T {
  if (!r.ok) throw new Error(`${label}: ${r.error}`)
  return r.data
}

console.log('\n=== Prueba flujo central (Orden de venta / carga) ===\n')

let data = createSeed()
const diana = data.usuarios.find((u) => u.username === 'diana.vende')!
const ana = data.usuarios.find((u) => u.username === 'ana.admin')!
const pedro = data.usuarios.find((u) => u.username === 'pedro.picker')!
const dist = data.distribuidores.find((d) => d.id_muelle != null)!
const producto = data.productos.find((p) => p.tipo_producto === 'guiso')!
const cantidad = 10

let idOrden = 0
let stockAntes = 0

step('1. Vendedora crea OV (Borrador / por_pagar)', () => {
  const r = crearOrdenVenta(data, {
    id_distribuidor: dist.id_distribuidor,
    id_usuario: diana.id_usuario,
    fecha: new Date().toISOString().slice(0, 10),
    productos: [{ id_producto: producto.id_producto, cantidad }],
    pago: {
      nombre: 'Tacos de Canasta SA de CV',
      clabe: '014180009876543210',
      referencia: 'PRUEBA-FLUJO',
    },
    condiciones: {
      texto: 'Contado · transferencia',
      dias: 0,
    },
    soporte: {
      nombre: 'pedido-prueba.txt',
      mime: 'text/plain',
      data: 'data:text/plain,demo',
      notas: 'Prueba flujo central',
    },
  })
  data = mustOk(r, 'crear')
  if (!r.ok) return
  idOrden = r.value.id_orden_carga
  assertOrden(data, idOrden, { estado: 'Borrador', estado_pago: 'por_pagar' })
  const avisoAdmin = data.notificaciones.some(
    (n) =>
      n.id_orden_carga === idOrden &&
      n.rol_destino === 'Administrador' &&
      n.mensaje.includes('COBRO'),
  )
  if (!avisoAdmin) throw new Error('Falta notificación COBRO al admin')
})

step('1b. Bloqueo: no surtir sin pagar', () => {
  const r = enviarASurtido(data, idOrden)
  if (r.ok) throw new Error('Debió fallar sin pago')
  const err = r.error.toLowerCase()
  if (!err.includes('cobrada') && !err.includes('pagada') && !err.includes('crédito') && !err.includes('credito')) {
    throw new Error(`Mensaje inesperado: ${r.error}`)
  }
})

step('2. Admin cobra → plan auto + Pendiente de surtido', () => {
  const r = pagarOrden(data, {
    id_orden_carga: idOrden,
    id_usuario_pago: ana.id_usuario,
  })
  data = mustOk(r, 'pagar')
  assertOrden(data, idOrden, {
    estado: 'Pendiente de surtido',
    estado_pago: 'pagada',
  })
  const orden = data.ordenesCarga.find((o) => o.id_orden_carga === idOrden)!
  if (orden.id_muelle == null) throw new Error('Orden sin id_muelle')
  const muelle = data.muelles.find((m) => m.id_muelle === orden.id_muelle)!
  if (muelle.estado !== 'ocupado' || muelle.id_orden_carga !== idOrden) {
    throw new Error('Muelle no quedó ocupado por la OV')
  }
  const plan = data.planCarga.filter((p) => p.id_orden_carga === idOrden)
  if (plan.length === 0) throw new Error('Sin plan de carga auto')
  const avisoPicker = data.notificaciones.some(
    (n) => n.id_orden_carga === idOrden && n.rol_destino === 'Picker',
  )
  if (!avisoPicker) throw new Error('Falta aviso al picker')
})

step('3. Picker confirma → auto-misión MC + En traslado + baja stock', () => {
  const lote = loteFefoParaProducto(data, producto.id_producto, cantidad)
  if (!lote) throw new Error('Sin lote ubicado con stock')
  stockAntes = lote.cantidad_disponible
  const r = surtirOrden(data, {
    id_orden_carga: idOrden,
    id_usuario: pedro.id_usuario,
    lineas: [
      {
        id_lote_producto: lote.id_lote_producto,
        id_lote_insumo: null,
        cantidad,
      },
    ],
  })
  data = mustOk(r, 'surtir')
  assertOrden(data, idOrden, { estado: 'En traslado' })
  const loteDespues = data.lotesProducto.find(
    (l) => l.id_lote_producto === lote.id_lote_producto,
  )!
  if (loteDespues.cantidad_disponible !== stockAntes - cantidad) {
    throw new Error(
      `Stock ${loteDespues.cantidad_disponible} ≠ ${stockAntes - cantidad}`,
    )
  }
  const viaje = data.movimientosCarga.find(
    (m) => m.id_orden_carga === idOrden && !m.hora_fin,
  )
  if (!viaje) throw new Error('Sistema no auto-asignó viaje de montacargas')
  const mcUsado = data.montacargas.find(
    (m) => m.id_montacargas === viaje.id_montacargas,
  )!
  if (mcUsado.estado !== 'en_uso') throw new Error('MC no quedó en_uso')
  const inst = instruccionesViaje(data, idOrden)
  if (!inst?.muelle) throw new Error('Sin instrucciones de muelle')
  if (!inst.recogidas.length) throw new Error('Sin bahías de origen en viaje')
  if (!inst.resumen.includes('→')) {
    throw new Error(`Ruta incompleta: ${inst.resumen}`)
  }
  const avisoAlm = data.notificaciones.some(
    (n) =>
      n.id_orden_carga === idOrden &&
      n.rol_destino === 'Encargado de Almacén' &&
      n.mensaje.toLowerCase().includes('supervisa'),
  )
  if (!avisoAlm) throw new Error('Falta aviso de supervisión a almacén')
})

step('4. Operador cierra viaje → Cargada; MC libre', () => {
  const viaje = data.movimientosCarga.find(
    (m) => m.id_orden_carga === idOrden && !m.hora_fin,
  )!
  const idMc = viaje.id_montacargas
  const r = completarViaje(data, idOrden)
  data = mustOk(r, 'viaje')
  assertOrden(data, idOrden, { estado: 'Cargada' })
  const mcLibre = data.montacargas.find((m) => m.id_montacargas === idMc)!
  if (mcLibre.estado !== 'disponible') throw new Error('MC no liberado')
})

step('5. Almacén finaliza → En ruta + factura + libera muelle', () => {
  const orden = data.ordenesCarga.find((o) => o.id_orden_carga === idOrden)!
  const idM = orden.id_muelle!
  const r = finalizarEnRuta(data, {
    id_orden_carga: idOrden,
    rol_destino: 'Vendedor',
  })
  data = mustOk(r, 'finalizar')
  assertOrden(data, idOrden, { estado: 'En ruta', estado_pago: 'pagada' })
  const muelle = data.muelles.find((m) => m.id_muelle === idM)!
  if (muelle.estado !== 'libre' || muelle.id_orden_carga != null) {
    throw new Error('Muelle no se liberó al finalizar')
  }
  const fac = data.facturas.find((f) => f.id_orden_carga === idOrden)
  if (!fac) throw new Error('No se generó factura del distribuidor')
  const avisoVend = data.notificaciones.some(
    (n) =>
      n.id_orden_carga === idOrden &&
      n.rol_destino === 'Vendedor' &&
      n.mensaje.includes('finalizada'),
  )
  if (!avisoVend) throw new Error('Falta aviso final a vendedora')
})

step('6. Crédito: autoriza despacho sin cobro; luego registra cobro', () => {
  const r0 = crearOrdenVenta(data, {
    id_distribuidor: dist.id_distribuidor,
    id_usuario: diana.id_usuario,
    fecha: new Date().toISOString().slice(0, 10),
    productos: [{ id_producto: producto.id_producto, cantidad: 5 }],
    pago: {
      nombre: 'Tacos de Canasta SA de CV',
      clabe: '014180009876543210',
      referencia: 'PRUEBA-CREDITO',
    },
    condiciones: { texto: 'Crédito 10 días', dias: 10 },
  })
  data = mustOk(r0, 'crear credito')
  if (!r0.ok) return
  const idCred = r0.value.id_orden_carga
  const rAuth = autorizarCreditoOrden(data, {
    id_orden_carga: idCred,
    id_usuario: ana.id_usuario,
  })
  data = mustOk(rAuth, 'autorizar credito')
  assertOrden(data, idCred, {
    estado: 'Pendiente de surtido',
    estado_pago: 'credito',
  })
  const rPay = pagarOrden(data, {
    id_orden_carga: idCred,
    id_usuario_pago: ana.id_usuario,
  })
  data = mustOk(rPay, 'cobrar credito')
  assertOrden(data, idCred, { estado_pago: 'pagada' })
  const o = data.ordenesCarga.find((x) => x.id_orden_carga === idCred)!
  if (o.estado !== 'Pendiente de surtido') {
    throw new Error('Registrar cobro no debe cambiar logística')
  }
})

const failed = checks.filter((c) => !c.ok)
console.log('\n--- Resumen ---')
console.log(`OV-${idOrden} · ${producto.nombre} × ${cantidad} · ${dist.nombre}`)
console.log(`Pasos: ${checks.length - failed.length}/${checks.length} OK`)
if (failed.length) {
  console.error('\nFALLÓ la prueba del flujo central.')
  process.exit(1)
}
console.log('\nFlujo central OK.\n')
process.exit(0)
