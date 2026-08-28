import type { FastifyInstance } from 'fastify'
import bcrypt from 'bcryptjs'
import { z } from 'zod'
import { signToken } from '../auth.js'
import { query } from '../db.js'

const loginBody = z.object({
  username: z.string().min(1),
  password: z.string().min(1),
})

type UsuarioRow = {
  id_usuario: number
  nombre: string
  username: string
  password: string
  rol: string
  activo: boolean
  foto: string | null
  frase: string
}

export async function authRoutes(app: FastifyInstance) {
  app.post('/api/auth/login', async (request, reply) => {
    const parsed = loginBody.safeParse(request.body)
    if (!parsed.success) {
      return reply.status(400).send({ error: 'username y password requeridos' })
    }
    const { username, password } = parsed.data
    const { rows } = await query<UsuarioRow>(
      `SELECT id_usuario, nombre, username, password, rol, activo, foto, frase
       FROM Usuario WHERE username = $1 LIMIT 1`,
      [username.trim()],
    )
    const user = rows[0]
    if (!user || !user.activo) {
      return reply.status(401).send({ error: 'Credenciales inválidas' })
    }
    const ok = await bcrypt.compare(password, user.password)
    if (!ok) {
      return reply.status(401).send({ error: 'Credenciales inválidas' })
    }
    const token = signToken({
      sub: user.id_usuario,
      username: user.username,
      rol: user.rol,
      nombre: user.nombre,
    })
    return {
      token,
      usuario: {
        id_usuario: user.id_usuario,
        nombre: user.nombre,
        username: user.username,
        rol: user.rol,
        activo: user.activo,
        foto: user.foto,
        frase: user.frase,
      },
    }
  })
}
