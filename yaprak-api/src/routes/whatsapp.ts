import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { badRequest, notFound, unauthorized } from '../lib/errors'
import { MAX_ATTEMPTS } from '../whatsapp/service'
import type { WaMessage } from '../whatsapp/service'
import type { Ctx } from './context'

const by = (req: { adminUser?: { id: string; name: string } }) => ({ id: req.adminUser?.id ?? 'unknown', name: req.adminUser?.name || 'تیم' })

const view = (m: WaMessage) => ({ id: m.id, customerId: m.customerId, kind: m.kind, text: m.text, hasFile: Boolean(m.fileUrl), status: m.status, attempts: m.attempts, error: m.error ?? null, by: m.by.name, about: m.about ?? null, createdAt: m.createdAt, sentAt: m.sentAt ?? null })

/** Team side: send, watch the queue, retry, and set the gateway up. */
export function registerWhatsAppAdmin(admin: FastifyInstance, { db, whatsapp, config }: Ctx) {
  admin.get('/api/admin/whatsapp/status', async (req) => {
    const c = whatsapp.config()
    const g = whatsapp.gatewayStatus()
    return {
      enabled: c.enabled,
      hourlyLimit: c.hourlyLimit,
      minGapSeconds: c.minGapSeconds,
      key: { configured: Boolean(c.keyHash), hint: c.keyHint ? `••••${c.keyHint}` : null },
      gateway: { state: g.state, phone: g.phone ?? null, lastSeenAt: g.lastSeenAt ? new Date(g.lastSeenAt).toISOString() : null },
      // the QR lets whoever scans it control the WhatsApp number, so only the owner sees it
      qr: req.adminUser?.role === 'admin' ? (g.qr ?? null) : null,
      stats: whatsapp.stats(),
      maxAttempts: MAX_ATTEMPTS,
    }
  })

  admin.put('/api/admin/whatsapp/settings', async (req) => {
    const body = z.object({ enabled: z.boolean().optional(), hourlyLimit: z.number().int().min(1).max(200).optional(), minGapSeconds: z.number().int().min(3).max(300).optional() }).parse(req.body)
    const c = whatsapp.saveConfig(body)
    return { enabled: c.enabled, hourlyLimit: c.hourlyLimit, minGapSeconds: c.minGapSeconds }
  })

  /** The key the gateway signs in with. Shown once. */
  admin.post('/api/admin/whatsapp/key', { config: { rateLimit: { max: 5, timeWindow: '1 minute' } } }, async () => ({ key: whatsapp.rotateKey() }))

  admin.get<{ Querystring: { customerId?: string; status?: string; limit?: string } }>('/api/admin/whatsapp/outbox', async (req) => {
    const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 50))
    return db.waOutbox
      .filter((m) => (!req.query.customerId || m.customerId === req.query.customerId) && (!req.query.status || m.status === req.query.status))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, limit)
      .map(view)
  })

  const send = { config: { rateLimit: { max: 30, timeWindow: '1 minute' } } }

  admin.post('/api/admin/whatsapp/send', send, async (req, reply) => {
    const body = z.object({ customerId: z.string().min(1), text: z.string().max(1000) }).parse(req.body)
    return reply.code(201).send(view(whatsapp.enqueue({ customerId: body.customerId, kind: 'text', text: body.text, by: by(req) })))
  })

  /** A finished preview, as a picture in the chat. */
  admin.post('/api/admin/whatsapp/send-preview', send, async (req, reply) => {
    const body = z.object({ jobId: z.string().min(1), customerId: z.string().optional(), caption: z.string().max(1000).optional() }).parse(req.body)
    const job = db.generations.get(body.jobId)
    if (!job || job.status !== 'succeeded' || !job.result) throw notFound('این پیش‌نمایش هنوز ساخته نشده است.')
    const customerId = job.customerId ?? body.customerId
    if (!customerId) throw badRequest('NO_CUSTOMER', 'این پیش‌نمایش به مشتری ثبت‌شده‌ای وصل نیست.')
    const caption = body.caption?.trim() || `پیش‌نمایش ${job.snapshot.product.name} با پارچهٔ ${job.snapshot.fabric.name} · یاپراک`
    const msg = whatsapp.enqueue({ customerId, kind: 'image', text: caption, fileUrl: job.result.imageUrl, filename: `yaprak-${job.id}.jpg`, by: by(req), about: `${job.snapshot.product.name}` })
    return reply.code(201).send(view(msg))
  })

  admin.post<{ Params: { id: string } }>('/api/admin/whatsapp/:id/cancel', async (req) => view(whatsapp.cancel(req.params.id)))
  admin.post<{ Params: { id: string } }>('/api/admin/whatsapp/:id/retry', async (req) => view(whatsapp.retry(req.params.id)))

  void config
}

/** The gateway side. Not a team login: one shared key in a header, compared in constant time. */
export function registerWhatsAppGateway(app: FastifyInstance, { whatsapp }: Ctx) {
  app.register(async (gw) => {
    gw.addHook('onRequest', async (req) => {
      const raw = req.headers['x-gateway-key']
      if (!whatsapp.verifyKey(Array.isArray(raw) ? raw[0] : raw)) throw unauthorized()
    })

    const limit = { config: { rateLimit: { max: 120, timeWindow: '1 minute' } } }

    gw.post('/api/wa-gateway/heartbeat', limit, async (req) => {
      const b = z.object({ state: z.enum(['starting', 'qr', 'connected', 'disconnected']), phone: z.string().max(30).optional(), qr: z.string().max(60_000).optional() }).parse(req.body)
      whatsapp.heartbeat(b)
      return { ok: true, enabled: whatsapp.config().enabled }
    })

    gw.post('/api/wa-gateway/claim', limit, async () => {
      const { message, waitSeconds } = whatsapp.claim()
      return {
        waitSeconds,
        message: message ? { id: message.id, to: `98${message.mobile.replace(/^0/, '')}`, kind: message.kind, text: message.text, fileUrl: message.fileUrl ?? null, filename: message.filename ?? null } : null,
      }
    })

    gw.post<{ Params: { id: string } }>('/api/wa-gateway/:id/result', limit, async (req) => {
      const b = z.object({ ok: z.boolean(), error: z.string().max(300).optional(), permanent: z.boolean().optional() }).parse(req.body)
      const m = whatsapp.report(req.params.id, b)
      return { status: m.status }
    })
  })
}
