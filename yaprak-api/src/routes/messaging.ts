import { timingSafeEqual } from 'node:crypto'
import type { FastifyInstance, FastifyRequest } from 'fastify'
import { z } from 'zod'
import { notFound } from '../lib/errors'
import { clientIdOf } from './context'
import type { Ctx } from './context'
import { customerIdOf } from './customers'

const same = (a: string, b: string) => {
  const x = Buffer.from(a)
  const y = Buffer.from(b)
  return x.length === y.length && timingSafeEqual(x, y)
}

const text = (max: number) => z.string().trim().min(1).max(max)

const ChannelPatchSchema = z.object({
  enabled: z.boolean().optional(),
  token: z.string().trim().min(10, 'توکن ربات را کامل بنویسید.').max(200).optional(),
  welcomeText: text(500).optional(),
  consentText: text(500).optional(),
  newsletterDefault: z.boolean().optional(),
  autoSendResults: z.boolean().optional(),
  modules: z.object({ results: z.boolean().optional(), newsletter: z.boolean().optional() }).optional(),
})

/** The address this server is reached at, for the webhook, when PUBLIC_BASE_URL is not set. */
const originOf = (req: FastifyRequest) => `${req.protocol}://${req.hostname}`

/** Customer side: link a messenger to this browser or account. Plus the webhook the messenger posts to. */
export function registerMessaging(app: FastifyInstance, ctx: Ctx) {
  const { messaging: svc } = ctx

  // Bale sends no secret header, so the secret is part of the address. Unknown or wrong secret: the same 404 as anything else.
  app.post<{ Params: { channel: string; secret: string } }>('/api/bot/:channel/:secret', { config: { rateLimit: false } }, async (req, reply) => {
    if (req.params.channel !== 'bale' || !same(req.params.secret, svc.webhookSecret('bale'))) throw notFound()
    await svc.handleUpdate((req.body ?? {}) as Parameters<typeof svc.handleUpdate>[0], 'bale')
    return reply.send({ ok: true })
  })

  app.get('/api/messaging/status', async (req) => svc.status(clientIdOf(req), await customerIdOf(req)))

  app.post('/api/messaging/link', { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }, async (req) => svc.createLink(clientIdOf(req), await customerIdOf(req)))

  app.delete<{ Params: { id: string } }>('/api/messaging/identities/:id', async (req) => {
    if (!svc.unlink(req.params.id, clientIdOf(req), await customerIdOf(req))) throw notFound()
    return { ok: true }
  })

  app.patch<{ Params: { id: string } }>('/api/messaging/identities/:id', async (req) => {
    const { newsletter } = z.object({ newsletter: z.boolean() }).parse(req.body)
    const changed = svc.setNewsletter(req.params.id, clientIdOf(req), await customerIdOf(req), newsletter)
    if (!changed) throw notFound()
    return { id: changed.id, newsletter: changed.newsletter }
  })
}

/** The team's side: connect the bot, edit its texts and switches. */
export function registerMessagingAdmin(admin: FastifyInstance, ctx: Ctx) {
  const { messaging: svc } = ctx

  admin.get('/api/admin/messaging', async () => ({ channels: [svc.adminView('bale')] }))

  admin.put('/api/admin/messaging/bale', async (req) => svc.save(ChannelPatchSchema.parse(req.body)))

  admin.post('/api/admin/messaging/bale/connect', async (req) => svc.connect(originOf(req)))

  admin.post('/api/admin/messaging/bale/disconnect', async () => svc.disconnect())

  admin.post('/api/admin/messaging/bale/test', async (req) => {
    const { chatId } = z.object({ chatId: z.string().trim().regex(/^-?\d{3,20}$/, 'شناسهٔ گفتگو (عددی) را درست وارد کنید.') }).parse(req.body)
    await svc.sendTest(chatId)
    return { ok: true }
  })
}
