import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { requireAuth, requireRoles } from '../auth.js'
import {
  crearCompra,
  getCompraDetalle,
  listCompras,
  marcarCompraEnTransito,
  pagarCompra,
  recibirCompra,
} from '../services/compras.js'

const crearSchema = z.object({
  id_proveedor: z.number().int().positive(),
  fecha: z.string().optional(),
  fecha_estimada_llegada: z.string().nullable().optional(),
  presupuesto: z
    .object({
      nombre: z.string(),
      mime: z.string(),
      data: z.string(),
      notas: z.string().nullable().optional(),
    })
    .nullable()
    .optional(),
  pago: z
    .object({
      nombre: z.string(),
      clabe: z.string(),
      referencia: z.string(),
    })
    .nullable()
    .optional(),
  lineas: z
    .array(
      z.object({
        id_ingrediente: z.number().int().positive(),
        cantidad: z.number().positive(),
        costo_unitario: z.number().nonnegative(),
      }),
    )
    .min(1),
})

const pagarSchema = z
  .object({
    fecha_estimada_llegada: z.string().nullable().optional(),
    marcar_en_transito: z.boolean().optional(),
  })
  .optional()

const recibirSchema = z.object({
  lineas: z
    .array(
      z.object({
        id_detalle_compra: z.number().int().positive(),
        id_tarima: z.number().int().positive(),
        fecha_caducidad: z.string(),
        cantidad_recibida: z.number().positive().optional(),
      }),
    )
    .min(1),
})

function parseId(raw: string): number | null {
  const id = Number(raw)
  return Number.isFinite(id) ? id : null
}

export async function comprasRoutes(app: FastifyInstance) {
  app.get('/api/compras', { preHandler: requireAuth }, async () => listCompras())

  app.get(
    '/api/compras/:id',
    { preHandler: requireAuth },
    async (request, reply) => {
      const id = parseId((request.params as { id: string }).id)
      if (id == null) return reply.status(400).send({ error: 'id inválido' })
      const detalle = await getCompraDetalle(id)
      if (!detalle) {
        return reply.status(404).send({ error: 'Compra no encontrada' })
      }
      return detalle
    },
  )

  app.post(
    '/api/compras',
    { preHandler: requireRoles('Comprador', 'Administrador') },
    async (request, reply) => {
      const parsed = crearSchema.safeParse(request.body)
      if (!parsed.success) {
        return reply.status(400).send({
          error: 'Body inválido',
          details: parsed.error.flatten(),
        })
      }
      const result = await crearCompra({
        ...parsed.data,
        id_usuario: request.user!.sub,
      })
      if (!result.ok) {
        return reply.status(400).send({ error: result.error })
      }
      return reply.status(201).send({ compra: result.compra })
    },
  )

  app.post(
    '/api/compras/:id/cobro',
    { preHandler: requireRoles('Administrador') },
    async (request, reply) => {
      const id = parseId((request.params as { id: string }).id)
      if (id == null) return reply.status(400).send({ error: 'id inválido' })
      const body = pagarSchema.safeParse(request.body ?? {})
      if (!body.success) {
        return reply.status(400).send({ error: 'Body inválido' })
      }
      const result = await pagarCompra({
        id_compra: id,
        id_usuario_pago: request.user!.sub,
        fecha_estimada_llegada: body.data?.fecha_estimada_llegada,
        marcar_en_transito: body.data?.marcar_en_transito,
      })
      if (!result.ok) {
        return reply.status(400).send({ error: result.error })
      }
      return { compra: result.compra }
    },
  )

  app.post(
    '/api/compras/:id/transito',
    { preHandler: requireRoles('Comprador', 'Administrador') },
    async (request, reply) => {
      const id = parseId((request.params as { id: string }).id)
      if (id == null) return reply.status(400).send({ error: 'id inválido' })
      const result = await marcarCompraEnTransito(id)
      if (!result.ok) {
        return reply.status(400).send({ error: result.error })
      }
      return { compra: result.compra }
    },
  )

  app.post(
    '/api/compras/:id/recibir',
    {
      preHandler: requireRoles('Encargado de Almacén', 'Administrador'),
    },
    async (request, reply) => {
      const id = parseId((request.params as { id: string }).id)
      if (id == null) return reply.status(400).send({ error: 'id inválido' })
      const parsed = recibirSchema.safeParse(request.body)
      if (!parsed.success) {
        return reply.status(400).send({
          error: 'Body inválido',
          details: parsed.error.flatten(),
        })
      }
      const result = await recibirCompra({
        id_compra: id,
        id_usuario: request.user!.sub,
        lineas: parsed.data.lineas,
      })
      if (!result.ok) {
        return reply.status(400).send({ error: result.error })
      }
      return { compra: result.compra }
    },
  )
}
