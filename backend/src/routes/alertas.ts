import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { requireAuth } from '../auth.js'
import {
  crearNotificacion,
  listMisNotificaciones,
  marcarNotificacionLeida,
} from '../services/alertas.js'

function parseId(raw: string): number | null {
  const id = Number(raw)
  return Number.isFinite(id) ? id : null
}

export async function alertasRoutes(app: FastifyInstance) {
  app.get('/api/notificaciones', { preHandler: requireAuth }, async (request) => {
    const user = request.user!
    const q = request.query as { leidas?: string }
    const notificaciones = await listMisNotificaciones({
      id_usuario: user.sub,
      rol: user.rol,
      incluirLeidas: q.leidas === '1' || q.leidas === 'true',
    })
    return { notificaciones }
  })

  app.post('/api/notificaciones', { preHandler: requireAuth }, async (request, reply) => {
    const body = z
      .object({
        rol_destino: z.string().min(1),
        id_usuario_destino: z.number().int().positive().nullable().optional(),
        id_orden_carga: z.number().int().positive().nullable().optional(),
        mensaje: z.string().min(1),
        href: z.string().nullable().optional(),
      })
      .safeParse(request.body)
    if (!body.success) {
      return reply.status(400).send({ error: 'Body inválido' })
    }
    const result = await crearNotificacion(body.data)
    if (!result.ok) {
      return reply.status(400).send({ error: result.error })
    }
    return reply.status(201).send({ notificacion: result.notificacion })
  })

  app.post(
    '/api/notificaciones/:id/leida',
    { preHandler: requireAuth },
    async (request, reply) => {
      const id = parseId((request.params as { id: string }).id)
      if (id == null) return reply.status(400).send({ error: 'id inválido' })
      const user = request.user!
      const result = await marcarNotificacionLeida({
        id_notificacion: id,
        id_usuario: user.sub,
        rol: user.rol,
      })
      if (!result.ok) {
        return reply.status(400).send({ error: result.error })
      }
      return { notificacion: result.notificacion }
    },
  )
}
