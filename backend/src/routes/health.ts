import type { FastifyInstance } from 'fastify'
import { pool } from '../db.js'

export async function healthRoutes(app: FastifyInstance) {
  app.get('/api/health', async () => {
    let db: 'ok' | 'error' = 'ok'
    try {
      await pool.query('SELECT 1')
    } catch {
      db = 'error'
    }
    return {
      ok: db === 'ok',
      service: 'control-inventario-api',
      db,
      ts: new Date().toISOString(),
    }
  })
}
