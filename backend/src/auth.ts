import type { FastifyReply, FastifyRequest } from 'fastify'
import jwt from 'jsonwebtoken'
import { env } from './config.js'

export type JwtPayload = {
  sub: number
  username: string
  rol: string
  nombre: string
}

export function signToken(payload: JwtPayload): string {
  return jwt.sign(payload, env.JWT_SECRET, {
    expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions['expiresIn'],
  })
}

export function verifyToken(token: string): JwtPayload {
  const decoded = jwt.verify(token, env.JWT_SECRET)
  if (typeof decoded === 'string' || decoded == null) {
    throw new Error('Token inválido')
  }
  const p = decoded as jwt.JwtPayload & Partial<JwtPayload>
  if (
    typeof p.sub !== 'number' &&
    typeof p.sub !== 'string'
  ) {
    throw new Error('Token sin subject')
  }
  return {
    sub: Number(p.sub),
    username: String(p.username ?? ''),
    rol: String(p.rol ?? ''),
    nombre: String(p.nombre ?? ''),
  }
}

declare module 'fastify' {
  interface FastifyRequest {
    user?: JwtPayload
  }
}

export async function requireAuth(
  request: FastifyRequest,
  reply: FastifyReply,
) {
  const header = request.headers.authorization
  if (!header?.startsWith('Bearer ')) {
    return reply.status(401).send({ error: 'Falta token Bearer' })
  }
  try {
    request.user = verifyToken(header.slice(7))
  } catch {
    return reply.status(401).send({ error: 'Token inválido o expirado' })
  }
}

export function requireRoles(...roles: string[]) {
  return async (request: FastifyRequest, reply: FastifyReply) => {
    await requireAuth(request, reply)
    if (reply.sent) return
    if (!request.user || !roles.includes(request.user.rol)) {
      return reply.status(403).send({ error: 'Sin permiso para este recurso' })
    }
  }
}
