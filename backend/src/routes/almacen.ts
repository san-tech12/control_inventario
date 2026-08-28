import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { requireAuth, requireRoles } from '../auth.js'
import {
  listConteos,
  listMermas,
  registrarConteo,
  retirarLote,
} from '../services/almacen.js'

export async function almacenRoutes(app: FastifyInstance) {
  app.get('/api/conteos', { preHandler: requireAuth }, async () => ({
    conteos: await listConteos(),
  }))

  app.get('/api/mermas', { preHandler: requireAuth }, async () => ({
    mermas: await listMermas(),
  }))

  app.post(
    '/api/conteos',
    {
      preHandler: requireRoles('Encargado de Almacén', 'Administrador'),
    },
    async (request, reply) => {
      const body = z
        .object({
          id_tarima: z.number().int().positive(),
          cantidad_fisica: z.number(),
        })
        .safeParse(request.body)
      if (!body.success) {
        return reply.status(400).send({ error: 'Body inválido' })
      }
      const result = await registrarConteo({
        ...body.data,
        id_usuario: request.user!.sub,
      })
      if (!result.ok) {
        return reply.status(400).send({ error: result.error })
      }
      return reply.status(201).send({ conteo: result.conteo })
    },
  )

  app.post(
    '/api/retiros',
    {
      preHandler: requireRoles('Encargado de Almacén', 'Administrador'),
    },
    async (request, reply) => {
      const body = z
        .object({
          id_lote_producto: z.number().int().positive().nullable().optional(),
          id_lote_insumo: z.number().int().positive().nullable().optional(),
          cantidad: z.number().positive(),
          motivo: z.string().optional().default(''),
        })
        .safeParse(request.body)
      if (!body.success) {
        return reply.status(400).send({ error: 'Body inválido' })
      }
      const result = await retirarLote({
        id_usuario: request.user!.sub,
        id_lote_producto: body.data.id_lote_producto ?? null,
        id_lote_insumo: body.data.id_lote_insumo ?? null,
        cantidad: body.data.cantidad,
        motivo: body.data.motivo,
      })
      if (!result.ok) {
        return reply.status(400).send({ error: result.error })
      }
      return reply.status(201).send({
        merma: result.merma,
        id_merma: Number(result.merma.id_merma),
      })
    },
  )
}
