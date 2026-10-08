import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import { z } from 'zod'
import { ChatError } from '../chat/types'
import type { ChatProvider } from '../chat/types'
import { MockChat } from '../chat/mock'
import { buildAssistantPrompt } from '../assistant/prompt'
import { adminSystemPrompt } from '../chat/prompt'
import { clientIdOf } from './context'
import type { Ctx } from './context'

const ChatBodySchema = z.object({
  messages: z
    .array(z.object({ role: z.enum(['user', 'assistant']), content: z.string().trim().min(1).max(1000) }))
    .min(1)
    .max(24),
  context: z.object({ productId: z.string().max(80).optional(), fabricId: z.string().max(80).optional(), versions: z.number().int().min(0).max(50).optional() }).optional(),
})

const FALLBACK_TEXT = 'الان اتصال دستیار برقرار نیست. چند لحظه‌ی دیگر دوباره امتحان کنید یا با دکمه‌ی «مشاوره با طراح» درخواست خود را ثبت کنید.'

/** Writes the answer as server-sent events: {"delta": "..."} chunks, then {"done": true}. */
async function pipe(allowedOrigins: string[], provider: ChatProvider, fallback: ChatProvider, system: string, messages: z.infer<typeof ChatBodySchema>['messages'], req: FastifyRequest, reply: FastifyReply) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 45_000)

  reply.hijack()
  const res = reply.raw
  // Abort upstream work only when the client really went away (not when the request body finished).
  res.on('close', () => { if (!res.writableFinished) controller.abort() })
  res.writeHead(200, {
    'content-type': 'text/event-stream; charset=utf-8',
    'cache-control': 'no-store',
    connection: 'keep-alive',
    'x-accel-buffering': 'no',
    ...(req.headers.origin && allowedOrigins.includes(req.headers.origin) ? { 'access-control-allow-origin': req.headers.origin, vary: 'origin' } : {}),
  })
  const send = (obj: unknown) => res.write(`data: ${JSON.stringify(obj)}\n\n`)

  let sent = false
  try {
    for await (const delta of provider.stream({ system, messages, signal: controller.signal })) {
      sent = true
      send({ delta })
    }
  } catch (e) {
    req.log.warn({ err: e instanceof ChatError ? { code: e.code, message: e.message } : String(e) }, 'chat provider failed')
    if (!sent && !controller.signal.aborted) {
      // Nothing was sent yet: answer from the offline rules instead of showing an error.
      try {
        for await (const delta of fallback.stream({ system, messages })) send({ delta })
        sent = true
      } catch {
        /* handled below */
      }
    }
    if (!sent) send({ delta: FALLBACK_TEXT })
  } finally {
    clearTimeout(timer)
    send({ done: true })
    res.end()
  }
}

export function registerChat(app: FastifyInstance, { config, db, chat, settings }: Ctx) {
  const origins = config.CORS_ORIGIN.split(',').map((s) => s.trim())
  const fallback = new MockChat()

  app.post('/api/chat', { config: { rateLimit: { max: 24, timeWindow: '1 minute' } } }, async (req, reply) => {
    clientIdOf(req)
    const body = ChatBodySchema.parse(req.body)
    return pipe(origins, chat, fallback, buildAssistantPrompt({ db, settings: settings.effective().assistant, ctx: body.context }), body.messages, req, reply)
  })

  app.register(async (admin) => {
    admin.addHook('onRequest', async (req) => {
      const { unauthorized } = await import('../lib/errors')
      try {
        const claims = await req.jwtVerify<{ role: string }>()
        if (claims.role === 'customer') throw unauthorized()
      } catch {
        throw unauthorized()
      }
    })
    admin.post('/api/admin/assistant', { config: { rateLimit: { max: 30, timeWindow: '1 minute' } } }, async (req, reply) => {
      const body = ChatBodySchema.parse(req.body)
      return pipe(origins, chat, fallback, adminSystemPrompt(db), body.messages, req, reply)
    })
  })
}
