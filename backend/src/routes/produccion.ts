import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { requireAuth, requireRoles } from '../auth.js'
import {
  addMerma,
  crearProduccion,
  definirCaducidad,
  liberarAAlmacen,
  listProduccionBundle,
  marcarEtiqueta,
  ubicarLote,
} from '../services/produccion.js'

function parseId(raw: string): number | null {
  const id = Number(raw)
  return Number.isFinite(id) ? id : null
}

export async function produccionRoutes(app: FastifyInstance) {
  app.get('/api/produccion', { preHandler: requireAuth }, async () =>
    listProduccionBundle(),
  )

  app.post(
    '/api/produccion',
    {
      preHandler: requireRoles(
        'Encargado de Producción',
        'Administrador',
      ),
    },
    async (request, reply) => {
      const body = z
        .object({
          id_producto: z.number().int().positive(),
          cantidad_producida: z.number().positive(),
        })
        .safeParse(request.body)
      if (!body.success) {
        return reply.status(400).send({ error: 'Body inválido' })
      }
      const result = await crearProduccion({
        ...body.data,
        id_usuario: request.user!.sub,
      })
      if (!result.ok) {
        return reply.status(400).send({ error: result.error })
      }
      return reply.status(201).send({
        produccion: result.produccion,
        id_lote_producto: result.id_lote_producto,
      })
    },
  )

  app.post(
    '/api/produccion/:id/merma',
    {
      preHandler: requireRoles(
        'Encargado de Producción',
        'Administrador',
      ),
    },
    async (request, reply) => {
      const id = parseId((request.params as { id: string }).id)
      if (id == null) return reply.status(400).send({ error: 'id inválido' })
      const body = z
        .object({
          cantidad: z.number().nonnegative(),
          motivo: z.string().optional().default(''),
        })
        .safeParse(request.body)
      if (!body.success) {
        return reply.status(400).send({ error: 'Body inválido' })
      }
      const result = await addMerma({
        id_produccion: id,
        cantidad: body.data.cantidad,
        motivo: body.data.motivo,
      })
      if (!result.ok) {
        return reply.status(400).send({ error: result.error })
      }
      return { lote: result.lote }
    },
  )

  app.post(
    '/api/lotes-producto/:id/caducidad',
    {
      preHandler: requireRoles(
        'Encargado de Producción',
        'Administrador',
      ),
    },
    async (request, reply) => {
      const id = parseId((request.params as { id: string }).id)
      if (id == null) return reply.status(400).send({ error: 'id inválido' })
      const body = z
        .object({ fecha_caducidad: z.string().min(1) })
        .safeParse(request.body)
      if (!body.success) {
        return reply.status(400).send({ error: 'Body inválido' })
      }
      const result = await definirCaducidad({
        id_lote_producto: id,
        fecha_caducidad: body.data.fecha_caducidad,
      })
      if (!result.ok) {
        return reply.status(400).send({ error: result.error })
      }
      return { lote: result.lote }
    },
  )

  app.post(
    '/api/lotes-producto/:id/etiqueta',
    {
      preHandler: requireRoles(
        'Encargado de Producción',
        'Administrador',
      ),
    },
    async (request, reply) => {
      const id = parseId((request.params as { id: string }).id)
      if (id == null) return reply.status(400).send({ error: 'id inválido' })
      const result = await marcarEtiqueta(id)
      if (!result.ok) {
        return reply.status(400).send({ error: result.error })
      }
      return { lote: result.lote }
    },
  )

  app.post(
    '/api/lotes-producto/:id/liberar',
    {
      preHandler: requireRoles(
        'Encargado de Producción',
        'Administrador',
      ),
    },
    async (request, reply) => {
      const id = parseId((request.params as { id: string }).id)
      if (id == null) return reply.status(400).send({ error: 'id inválido' })
      const result = await liberarAAlmacen(id)
      if (!result.ok) {
        return reply.status(400).send({ error: result.error })
      }
      return { lote: result.lote }
    },
  )

  app.post(
    '/api/lotes-producto/:id/ubicar',
    {
      preHandler: requireRoles('Encargado de Almacén', 'Administrador'),
    },
    async (request, reply) => {
      const id = parseId((request.params as { id: string }).id)
      if (id == null) return reply.status(400).send({ error: 'id inválido' })
      const body = z
        .object({ id_tarima: z.number().int().positive() })
        .safeParse(request.body)
      if (!body.success) {
        return reply.status(400).send({ error: 'Body inválido' })
      }
      const result = await ubicarLote({
        id_lote_producto: id,
        id_tarima: body.data.id_tarima,
        id_usuario: request.user!.sub,
      })
      if (!result.ok) {
        return reply.status(400).send({ error: result.error })
      }
      return { lote: result.lote }
    },
  )
}
