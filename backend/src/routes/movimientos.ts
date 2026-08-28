import type { FastifyInstance } from 'fastify'
import { requireRoles } from '../auth.js'
import {
  finalizarViaje,
  iniciarViaje,
  listMovimientos,
} from '../services/viajes.js'

export async function movimientosRoutes(app: FastifyInstance) {
  app.get(
    '/api/movimientos',
    {
      preHandler: requireRoles(
        'Operador de Montacargas',
        'Encargado de Almacén',
        'Administrador',
      ),
    },
    async () => listMovimientos(),
  )

  app.post(
    '/api/movimientos/:id/iniciar',
    { preHandler: requireRoles('Operador de Montacargas', 'Administrador') },
    async (request, reply) => {
      const id = Number((request.params as { id: string }).id)
      if (!Number.isFinite(id)) {
        return reply.status(400).send({ error: 'id inválido' })
      }
      const result = await iniciarViaje(id)
      if (!result.ok) {
        return reply.status(400).send({ error: result.error })
      }
      return { movimiento: result.movimiento }
    },
  )

  app.post(
    '/api/movimientos/:id/finalizar',
    { preHandler: requireRoles('Operador de Montacargas', 'Administrador') },
    async (request, reply) => {
      const id = Number((request.params as { id: string }).id)
      if (!Number.isFinite(id)) {
        return reply.status(400).send({ error: 'id inválido' })
      }
      const result = await finalizarViaje(id)
      if (!result.ok) {
        return reply.status(400).send({ error: result.error })
      }
      return { movimiento: result.movimiento }
    },
  )
}
