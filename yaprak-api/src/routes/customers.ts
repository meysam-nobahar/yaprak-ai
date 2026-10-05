import { randomUUID } from 'node:crypto'
import type { FastifyInstance, FastifyRequest } from 'fastify'
import { z } from 'zod'
import { hashPassword, verifyPassword } from '../db/seed'
import { conflict, unauthorized } from '../lib/errors'
import type { Ctx } from './context'

const usernameRule = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9_.]{3,24}$/, 'نام کاربری ۳ تا ۲۴ نویسه و فقط شامل حرف انگلیسی، عدد، نقطه یا خط‌زیر باشد.')

export const RegisterSchema = z.object({
  username: usernameRule,
  password: z.string().min(6, 'رمز عبور دست‌کم ۶ نویسه باشد.').max(100),
  name: z.string().trim().min(2, 'نام را کامل بنویسید.').max(60).optional(),
})

export const CustomerLoginSchema = z.object({
  username: z.string().trim().toLowerCase().min(1, 'نام کاربری را وارد کنید.'),
  password: z.string().min(1, 'رمز عبور را وارد کنید.'),
})

export interface CustomerClaims {
  sub: string
  role: 'customer'
}

/** Returns the signed-in customer id, or undefined for anonymous visitors. Throws on a bad token. */
export async function customerIdOf(req: FastifyRequest): Promise<string | undefined> {
  if (!req.headers.authorization) return undefined
  try {
    const claims = await req.jwtVerify<{ sub: string; role: string }>()
    return claims.role === 'customer' ? claims.sub : undefined
  } catch {
    throw unauthorized('نشست شما منقضی شده است. دوباره وارد شوید.')
  }
}

export function registerCustomers(app: FastifyInstance, { db }: Ctx) {
  const view = (c: { id: string; username: string; name: string }) => ({ id: c.id, username: c.username, name: c.name })
  const sign = (id: string) => app.jwt.sign({ sub: id, role: 'customer' } satisfies CustomerClaims, { expiresIn: '30d' })

  app.post('/api/customers/register', { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }, async (req, reply) => {
    const input = RegisterSchema.parse(req.body)
    if (db.customers.find((c) => c.username === input.username)) throw conflict('USERNAME_TAKEN', 'این نام کاربری قبلاً گرفته شده است.')
    const customer = db.customers.upsert({
      id: `cus-${randomUUID().slice(0, 8)}`,
      username: input.username,
      name: input.name ?? input.username,
      passwordHash: hashPassword(input.password),
      createdAt: new Date().toISOString(),
    })
    return reply.code(201).send({ token: sign(customer.id), customer: view(customer) })
  })

  app.post('/api/customers/login', { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }, async (req) => {
    const input = CustomerLoginSchema.parse(req.body)
    const customer = db.customers.find((c) => c.username === input.username)
    // Same message for unknown user and wrong password.
    if (!customer || !verifyPassword(input.password, customer.passwordHash)) throw unauthorized('نام کاربری یا رمز عبور درست نیست.')
    return { token: sign(customer.id), customer: view(customer) }
  })

  app.get('/api/customers/me', async (req) => {
    const id = await customerIdOf(req)
    const customer = id ? db.customers.get(id) : undefined
    if (!customer) throw unauthorized()
    return { customer: view(customer) }
  })
}
