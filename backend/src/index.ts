import Fastify from 'fastify'
import cors from '@fastify/cors'
import { env } from './config.js'
import { pool } from './db.js'
import { alertasRoutes } from './routes/alertas.js'
import { almacenRoutes } from './routes/almacen.js'
import { authRoutes } from './routes/auth.js'
import { catalogosRoutes } from './routes/catalogos.js'
import { comprasRoutes } from './routes/compras.js'
import { healthRoutes } from './routes/health.js'
import { movimientosRoutes } from './routes/movimientos.js'
import { ordenesRoutes } from './routes/ordenes.js'
import { produccionRoutes } from './routes/produccion.js'

async function main() {
  const app = Fastify({ logger: true })

  await app.register(cors, {
    origin: env.CORS_ORIGIN.split(',').map((s) => s.trim()),
  })

  await app.register(healthRoutes)
  await app.register(authRoutes)
  await app.register(catalogosRoutes)
  await app.register(ordenesRoutes)
  await app.register(movimientosRoutes)
  await app.register(comprasRoutes)
  await app.register(produccionRoutes)
  await app.register(alertasRoutes)
  await app.register(almacenRoutes)

  try {
    await pool.query('SELECT 1')
  } catch (err) {
    app.log.error(err)
    app.log.error(
      'No hay conexión a Postgres. ¿Corriste `docker compose up -d` y `npm run seed`?',
    )
  }

  await app.listen({ port: env.PORT, host: env.HOST })
  app.log.info(`API en http://${env.HOST}:${env.PORT}`)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
