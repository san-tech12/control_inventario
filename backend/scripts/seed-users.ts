/**
 * Inserta usuarios demo (misma lista que seed.ts del frontend).
 * Password: DEMO_PASSWORD (default demo), hasheado con bcrypt.
 *
 * Uso: npm run seed  (con Postgres arriba)
 */
import 'dotenv/config'
import bcrypt from 'bcryptjs'
import { pool } from '../src/db.js'
import { env } from '../src/config.js'
import { seedCatalog, seedCompraCatalog, seedEquipos } from './seed-catalog.js'
import { migrateAlmacenSchema } from './migrate-almacen.js'
import { migrateAlertasSchema } from './migrate-alertas.js'
import { migrateProduccionSchema } from './migrate-produccion.js'

const USERS: Array<{
  nombre: string
  username: string
  rol: string
  frase: string
}> = [
  {
    nombre: 'Ana Administradora',
    username: 'ana.admin',
    rol: 'Administrador',
    frase: 'Orden en cada canasta',
  },
  {
    nombre: 'Carlos Comprador',
    username: 'carlos.compra',
    rol: 'Comprador',
    frase: '',
  },
  {
    nombre: 'Patricia Producción',
    username: 'patricia.prod',
    rol: 'Encargado de Producción',
    frase: '',
  },
  {
    nombre: 'Luis Almacén',
    username: 'luis.almacen',
    rol: 'Encargado de Almacén',
    frase: '',
  },
  {
    nombre: 'Pedro Picker',
    username: 'pedro.picker',
    rol: 'Picker',
    frase: '',
  },
  {
    nombre: 'Miguel Montacargas',
    username: 'miguel.monta',
    rol: 'Operador de Montacargas',
    frase: '',
  },
  {
    nombre: 'Diana Vendedora',
    username: 'diana.vende',
    rol: 'Vendedor',
    frase: 'Del canasto al cliente',
  },
  {
    nombre: 'Rosa Montacargas',
    username: 'rosa.monta',
    rol: 'Operador de Montacargas',
    frase: '',
  },
]

async function main() {
  const hash = await bcrypt.hash(env.DEMO_PASSWORD, 10)
  for (const u of USERS) {
    await pool.query(
      `INSERT INTO Usuario (nombre, username, password, rol, activo, foto, frase)
       VALUES ($1, $2, $3, $4, TRUE, NULL, $5)
       ON CONFLICT (username) DO UPDATE SET
         nombre = EXCLUDED.nombre,
         password = EXCLUDED.password,
         rol = EXCLUDED.rol,
         activo = TRUE,
         frase = EXCLUDED.frase`,
      [u.nombre, u.username, hash, u.rol, u.frase],
    )
    console.log(`✓ ${u.username} (${u.rol})`)
  }

  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    await migrateProduccionSchema(client)
    await migrateAlertasSchema(client)
    await migrateAlmacenSchema(client)
    await seedCatalog(client)
    await seedEquipos(client)
    await seedCompraCatalog(client)
    await client.query('COMMIT')
  } catch (err) {
    await client.query('ROLLBACK')
    throw err
  } finally {
    client.release()
  }

  console.log(`\nPassword demo: ${env.DEMO_PASSWORD}`)
  await pool.end()
}

main().catch(async (err) => {
  console.error(err)
  await pool.end()
  process.exit(1)
})
