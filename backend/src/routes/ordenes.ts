import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { requireAuth, requireRoles } from '../auth.js'
import { query } from '../db.js'
import {
  cerrarDespacho,
  publicarPlanOrden,
  reportarImprevisto,
  surtirOrden,
} from '../services/despacho.js'
import {
  autorizarCreditoOrden,
  crearOrdenVenta,
  getOrdenDetalle,
  pagarOrden,
} from '../services/ordenes.js'

const productoSchema = z.object({
  id_producto: z.number().int().positive(),
  cantidad: z.number().positive(),
  tipo_precio: z.enum(['mayoreo', 'menudeo']).optional(),
  precio_aplicado: z.number().nonnegative().optional(),
})

const crearSchema = z.object({
  id_distribuidor: z.number().int().positive(),
  fecha: z.string().optional(),
  productos: z.array(productoSchema).min(1),
  pago: z.object({
    nombre: z.string(),
    clabe: z.string(),
    referencia: z.string(),
  }),
  contacto: z
    .object({
      nombre: z.string(),
      telefono: z.string(),
    })
    .nullable()
    .optional(),
  condiciones: z.object({
    texto: z.string(),
    dias: z.number().int().nullable().optional(),
  }),
  soporte: z
    .object({
      nombre: z.string(),
      mime: z.string(),
      data: z.string(),
      notas: z.string().optional(),
    })
    .nullable()
    .optional(),
})

const surtirSchema = z
  .object({
    lineas: z
      .array(
        z.object({
          id_lote_producto: z.number().int().positive().nullable(),
          id_lote_insumo: z.number().int().positive().nullable(),
          cantidad: z.number().positive(),
        }),
      )
      .optional(),
  })
  .optional()

const imprevistoSchema = z.object({
  tipo: z.string().min(1),
  nota: z.string().optional().default(''),
})

const planBodySchema = z
  .object({
    id_muelle: z.number().int().positive().nullable().optional(),
  })
  .optional()

function parseId(raw: string): number | null {
  const id = Number(raw)
  return Number.isFinite(id) ? id : null
}

export async function ordenesRoutes(app: FastifyInstance) {
  app.post(
    '/api/ordenes',
    { preHandler: requireRoles('Vendedor', 'Administrador') },
    async (request, reply) => {
      const parsed = crearSchema.safeParse(request.body)
      if (!parsed.success) {
        return reply.status(400).send({
          error: 'Body inválido',
          details: parsed.error.flatten(),
        })
      }
      const result = await crearOrdenVenta({
        ...parsed.data,
        id_usuario: request.user!.sub,
      })
      if (!result.ok) {
        return reply.status(400).send({ error: result.error })
      }
      return reply.status(201).send({ orden: result.orden })
    },
  )

  app.get('/api/ordenes', { preHandler: requireAuth }, async () => {
    const { rows: ordenes } = await query(
      `SELECT * FROM OrdenCarga ORDER BY id_orden_carga DESC`,
    )
    const { rows: solicitudes } = await query(
      `SELECT * FROM SolicitudCarga ORDER BY id_solicitud`,
    )
    const { rows: plan } = await query(
      `SELECT * FROM PlanLineaCarga ORDER BY id_plan_linea`,
    )
    const { rows: detalles } = await query(
      `SELECT * FROM DetalleCarga ORDER BY id_detalle_carga`,
    )
    const { rows: movimientos } = await query(
      `SELECT * FROM MovimientoCarga ORDER BY id_movimiento`,
    )
    return { ordenes, solicitudes, plan, detalles, movimientos }
  })

  app.get(
    '/api/ordenes/:id',
    { preHandler: requireAuth },
    async (request, reply) => {
      const id = parseId((request.params as { id: string }).id)
      if (id == null) {
        return reply.status(400).send({ error: 'id inválido' })
      }
      const detalle = await getOrdenDetalle(id)
      if (!detalle) {
        return reply.status(404).send({ error: 'Orden no encontrada' })
      }
      return detalle
    },
  )

  app.post(
    '/api/ordenes/:id/cobro',
    { preHandler: requireRoles('Administrador') },
    async (request, reply) => {
      const id = parseId((request.params as { id: string }).id)
      if (id == null) {
        return reply.status(400).send({ error: 'id inválido' })
      }
      const result = await pagarOrden({
        id_orden_carga: id,
        id_usuario_pago: request.user!.sub,
      })
      if (!result.ok) {
        return reply.status(400).send({ error: result.error })
      }
      return { orden: result.orden, plan: result.plan }
    },
  )

  app.post(
    '/api/ordenes/:id/autorizar-credito',
    { preHandler: requireRoles('Administrador') },
    async (request, reply) => {
      const id = parseId((request.params as { id: string }).id)
      if (id == null) {
        return reply.status(400).send({ error: 'id inválido' })
      }
      const result = await autorizarCreditoOrden({
        id_orden_carga: id,
        id_usuario: request.user!.sub,
      })
      if (!result.ok) {
        return reply.status(400).send({ error: result.error })
      }
      return { orden: result.orden, plan: result.plan }
    },
  )

  app.post(
    '/api/ordenes/:id/plan',
    {
      preHandler: requireRoles('Administrador', 'Encargado de Almacén'),
    },
    async (request, reply) => {
      const id = parseId((request.params as { id: string }).id)
      if (id == null) {
        return reply.status(400).send({ error: 'id inválido' })
      }
      const body = planBodySchema.safeParse(request.body ?? {})
      if (!body.success) {
        return reply.status(400).send({ error: 'Body inválido' })
      }
      const result = await publicarPlanOrden(id, body.data?.id_muelle)
      if (!result.ok) {
        return reply.status(400).send({ error: result.error })
      }
      return { orden: result.orden, plan: { publicado: true, resumen: result.resumen } }
    },
  )

  app.post(
    '/api/ordenes/:id/surtir',
    { preHandler: requireRoles('Picker', 'Encargado de Almacén', 'Administrador') },
    async (request, reply) => {
      const id = parseId((request.params as { id: string }).id)
      if (id == null) {
        return reply.status(400).send({ error: 'id inválido' })
      }
      const parsed = surtirSchema.safeParse(request.body ?? {})
      if (!parsed.success) {
        return reply.status(400).send({ error: 'Body inválido' })
      }
      const result = await surtirOrden({
        id_orden_carga: id,
        id_usuario: request.user!.sub,
        lineas: parsed.data?.lineas,
      })
      if (!result.ok) {
        return reply.status(400).send({ error: result.error })
      }
      return { orden: result.orden, viaje: result.viaje }
    },
  )

  app.post(
    '/api/ordenes/:id/cerrar-despacho',
    {
      preHandler: requireRoles(
        'Encargado de Almacén',
        'Administrador',
      ),
    },
    async (request, reply) => {
      const id = parseId((request.params as { id: string }).id)
      if (id == null) {
        return reply.status(400).send({ error: 'id inválido' })
      }
      const result = await cerrarDespacho(id)
      if (!result.ok) {
        return reply.status(400).send({ error: result.error })
      }
      return { orden: result.orden }
    },
  )

  app.post(
    '/api/ordenes/:id/imprevisto',
    {
      preHandler: requireRoles(
        'Operador de Montacargas',
        'Encargado de Almacén',
        'Administrador',
      ),
    },
    async (request, reply) => {
      const id = parseId((request.params as { id: string }).id)
      if (id == null) {
        return reply.status(400).send({ error: 'id inválido' })
      }
      const parsed = imprevistoSchema.safeParse(request.body)
      if (!parsed.success) {
        return reply.status(400).send({ error: 'Body inválido' })
      }
      const result = await reportarImprevisto({
        id_orden_carga: id,
        id_usuario: request.user!.sub,
        tipo: parsed.data.tipo,
        nota: parsed.data.nota,
      })
      if (!result.ok) {
        return reply.status(400).send({ error: result.error })
      }
      return { orden: result.orden }
    },
  )
}
