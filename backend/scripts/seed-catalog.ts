/**
 * Catálogo mínimo para probar crear OV + cobro + plan FEFO.
 * Idempotente: si ya hay productos, no duplica.
 */
import type pg from 'pg'

export async function seedCatalog(client: pg.PoolClient): Promise<void> {
  const { rows: existing } = await client.query(
    `SELECT COUNT(*)::int AS n FROM Producto`,
  )
  if (existing[0]?.n > 0) {
    console.log('✓ Catálogo ya existe (Productos > 0), skip seed catalog')
    return
  }

  const { rows: users } = await client.query<{ id_usuario: number }>(
    `SELECT id_usuario FROM Usuario WHERE username = 'patricia.prod' LIMIT 1`,
  )
  const idProdUser = users[0]?.id_usuario
  if (!idProdUser) {
    throw new Error('Falta usuario patricia.prod — corre seed de usuarios primero')
  }

  const { rows: adminRows } = await client.query<{ id_usuario: number }>(
    `SELECT id_usuario FROM Usuario WHERE username = 'ana.admin' LIMIT 1`,
  )
  const idAdmin = adminRows[0]?.id_usuario ?? idProdUser

  const { rows: bodegas } = await client.query<{ id_bodega: number }>(
    `INSERT INTO Bodega (nombre, tipo, color, capacidad_tarimas)
     VALUES ('Bodega frío demo', 'frio', '#3B82F6', 20)
     RETURNING id_bodega`,
  )
  const idBodega = bodegas[0].id_bodega

  const { rows: tarimas } = await client.query<{ id_tarima: number }>(
    `INSERT INTO Tarima (id_bodega, codigo, nombre, pasillo, estado)
     VALUES ($1, 'F-001', 'Bahía frío demo', 'A1', 'ocupada')
     RETURNING id_tarima`,
    [idBodega],
  )
  const idTarima = tarimas[0].id_tarima

  const { rows: productos } = await client.query<{ id_producto: number }>(
    `INSERT INTO Producto (
       nombre, descripcion, precio_unitario, precio_mayoreo, precio_menudeo,
       activo, tipo_producto
     ) VALUES (
       'Taco papa', 'Guiso demo', 12, 10, 12, TRUE, 'guiso'
     )
     RETURNING id_producto`,
  )
  const idProducto = productos[0].id_producto

  const { rows: prods } = await client.query<{ id_produccion: number }>(
    `INSERT INTO Produccion (id_producto, id_usuario, fecha, cantidad_producida)
     VALUES ($1, $2, CURRENT_DATE, 200)
     RETURNING id_produccion`,
    [idProducto, idProdUser],
  )
  const idProduccion = prods[0].id_produccion

  await client.query(
    `INSERT INTO LoteProducto (
       id_producto, id_produccion, id_tarima, fecha_caducidad,
       cantidad_disponible, estado_ubicacion, id_usuario_ubicacion, fecha_ubicacion
     ) VALUES (
       $1, $2, $3, CURRENT_DATE + INTERVAL '30 days',
       200, 'ubicado', $4, CURRENT_DATE
     )`,
    [idProducto, idProduccion, idTarima, idProdUser],
  )

  await client.query(
    `INSERT INTO Muelle (codigo, nombre, id_bodega, estado)
     VALUES
       ('MU-01', 'Muelle 1', $1, 'libre'),
       ('MU-02', 'Muelle 2', $1, 'libre')
     ON CONFLICT (codigo) DO NOTHING`,
    [idBodega],
  )

  await client.query(
    `INSERT INTO Distribuidor (
       nombre, contacto, contacto_nombre, telefono, muelle, id_usuario_registro
     ) VALUES (
       'Ruta Norte demo', 'Contacto demo', 'Contacto demo', '5512345678', '', $1
     )`,
    [idAdmin],
  )

  console.log(
    `✓ Catálogo demo: producto #${idProducto}, bodega #${idBodega}, stock 200 u.`,
  )
}

/** Montacargas + muelle extra (idempotente; corre aunque ya haya productos). */
export async function seedEquipos(client: pg.PoolClient): Promise<void> {
  const { rows: miguel } = await client.query<{ id_usuario: number }>(
    `SELECT id_usuario FROM Usuario WHERE username = 'miguel.monta' LIMIT 1`,
  )
  const idOp = miguel[0]?.id_usuario ?? null

  await client.query(
    `INSERT INTO Montacargas (codigo, estado, id_usuario)
     VALUES ('MC-01', 'disponible', $1)
     ON CONFLICT (codigo) DO UPDATE SET
       estado = CASE
         WHEN Montacargas.estado = 'en_uso' THEN Montacargas.estado
         ELSE 'disponible'
       END,
       id_usuario = COALESCE(EXCLUDED.id_usuario, Montacargas.id_usuario)`,
    [idOp],
  )

  const { rows: bodegas } = await client.query<{ id_bodega: number }>(
    `SELECT id_bodega FROM Bodega ORDER BY id_bodega LIMIT 1`,
  )
  if (bodegas[0]) {
    await client.query(
      `INSERT INTO Muelle (codigo, nombre, id_bodega, estado)
       VALUES ('MU-03', 'Muelle 3', $1, 'libre')
       ON CONFLICT (codigo) DO NOTHING`,
      [bodegas[0].id_bodega],
    )
  }

  console.log('✓ Equipos: montacargas MC-01 (+ MU-03 si aplica)')
}

/** Proveedor + ingrediente demo para flujo de compra (idempotente). */
export async function seedCompraCatalog(client: pg.PoolClient): Promise<void> {
  const { rows: adminRows } = await client.query<{ id_usuario: number }>(
    `SELECT id_usuario FROM Usuario WHERE username = 'ana.admin' LIMIT 1`,
  )
  const idAdmin = adminRows[0]?.id_usuario ?? null

  await client.query(
    `INSERT INTO Proveedor (nombre, contacto, id_usuario_registro)
     SELECT 'Abarrotes Centro demo', 'Contacto compras', $1
     WHERE NOT EXISTS (
       SELECT 1 FROM Proveedor WHERE nombre = 'Abarrotes Centro demo'
     )`,
    [idAdmin],
  )

  await client.query(
    `INSERT INTO Ingrediente (nombre, unidad_medida, tipo)
     SELECT 'Papa', 'kg', 'materia_prima'
     WHERE NOT EXISTS (
       SELECT 1 FROM Ingrediente WHERE nombre = 'Papa'
     )`,
  )

  await client.query(
    `INSERT INTO Receta (id_producto, id_ingrediente, cantidad_requerida)
     SELECT p.id_producto, i.id_ingrediente, 0.2
     FROM Producto p
     CROSS JOIN Ingrediente i
     WHERE p.nombre = 'Taco papa' AND i.nombre = 'Papa'
       AND NOT EXISTS (
         SELECT 1 FROM Receta r
         WHERE r.id_producto = p.id_producto AND r.id_ingrediente = i.id_ingrediente
       )`,
  )

  console.log('✓ Compra demo: proveedor + Papa + receta Taco papa')
}
