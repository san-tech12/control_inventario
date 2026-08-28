import type { FastifyInstance } from 'fastify'
import { requireAuth } from '../auth.js'
import { query } from '../db.js'

export async function catalogosRoutes(app: FastifyInstance) {
  app.get('/api/me', { preHandler: requireAuth }, async (request) => {
    return { usuario: request.user }
  })

  app.get('/api/productos', { preHandler: requireAuth }, async () => {
    const { rows } = await query(
      `SELECT id_producto, nombre, descripcion,
              precio_mayoreo, precio_menudeo, activo, tipo_producto,
              id_ingrediente_origen
       FROM Producto
       ORDER BY id_producto`,
    )
    return { productos: rows }
  })

  app.get('/api/distribuidores', { preHandler: requireAuth }, async () => {
    const { rows } = await query(
      `SELECT id_distribuidor, nombre, contacto_nombre, telefono, rfc,
              razon_social, correo, whatsapp, direccion_entrega, zona, notas,
              muelle, id_muelle, id_usuario_registro
       FROM Distribuidor
       ORDER BY id_distribuidor`,
    )
    return { distribuidores: rows }
  })

  app.get('/api/muelles', { preHandler: requireAuth }, async () => {
    const { rows } = await query(
      `SELECT id_muelle, codigo, nombre, id_bodega, estado, id_orden_carga
       FROM Muelle
       ORDER BY id_muelle`,
    )
    return { muelles: rows }
  })

  app.get('/api/montacargas', { preHandler: requireAuth }, async () => {
    const { rows } = await query(
      `SELECT id_montacargas, codigo, estado, id_usuario
       FROM Montacargas
       ORDER BY id_montacargas`,
    )
    return { montacargas: rows }
  })

  app.get('/api/lotes-producto', { preHandler: requireAuth }, async () => {
    const { rows } = await query(
      `SELECT id_lote_producto, id_producto, id_produccion, id_tarima,
              fecha_caducidad, cantidad_disponible, estado_ubicacion,
              id_usuario_ubicacion, fecha_ubicacion,
              merma_revisada, etiqueta_generada
       FROM LoteProducto
       ORDER BY id_lote_producto`,
    )
    return { lotes: rows }
  })

  app.get('/api/lotes-insumo', { preHandler: requireAuth }, async () => {
    const { rows } = await query(
      `SELECT id_lote_insumo, id_ingrediente, id_tarima, id_detalle_compra,
              fecha_caducidad, cantidad_disponible,
              id_usuario_recepcion, fecha_recepcion
       FROM LoteInsumo
       ORDER BY id_lote_insumo`,
    )
    return { lotes: rows }
  })

  app.get('/api/proveedores', { preHandler: requireAuth }, async () => {
    const { rows } = await query(
      `SELECT id_proveedor, nombre, contacto, id_usuario_registro
       FROM Proveedor
       ORDER BY id_proveedor`,
    )
    return { proveedores: rows }
  })

  app.get('/api/ingredientes', { preHandler: requireAuth }, async () => {
    const { rows } = await query(
      `SELECT id_ingrediente, nombre, unidad_medida, tipo
       FROM Ingrediente
       ORDER BY id_ingrediente`,
    )
    return { ingredientes: rows }
  })

  app.get('/api/tarimas', { preHandler: requireAuth }, async () => {
    const { rows } = await query(
      `SELECT id_tarima, id_bodega, codigo, nombre, pasillo, estado
       FROM Tarima
       ORDER BY id_tarima`,
    )
    return { tarimas: rows }
  })

  /** Lista liviana para “Notificar a…” (sin password). */
  app.get('/api/usuarios', { preHandler: requireAuth }, async () => {
    const { rows } = await query(
      `SELECT id_usuario, nombre, username, rol, activo, foto, frase
       FROM Usuario
       ORDER BY id_usuario`,
    )
    return { usuarios: rows }
  })
}
