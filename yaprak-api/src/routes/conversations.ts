import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { DEFAULT_ASSISTANT, AssistantPatchSchema } from '../assistant/settings'
import { buildAssistantPrompt } from '../assistant/prompt'
import { publicMessage } from '../assistant/service'
import type { ChatMessageRecord, Conversation, ConversationStatus } from '../contracts'
import { badRequest, notFound } from '../lib/errors'
import { openSse } from '../lib/sse'
import { slaOf } from '../ops/sla'
import { clientIdOf } from './context'
import type { Ctx } from './context'
import { customerIdOf } from './customers'

const SendSchema = z.object({
  text: z.string().trim().min(1, 'پیام را بنویسید.').max(1000, 'پیام بیش از حد طولانی است.'),
  context: z.object({ productId: z.string().max(80).optional(), fabricId: z.string().max(80).optional() }).optional(),
})

/** The customer's side of the chat: stored conversation, streamed answers, hand-off to a person. */
export function registerConversations(app: FastifyInstance, ctx: Ctx) {
  const { config, settings, conversations: svc } = ctx
  const origins = config.CORS_ORIGIN.split(',').map((s) => s.trim())

  const chatConfig = () => {
    const a = settings.effective().assistant
    return { assistantName: a.name, greeting: a.greeting, quickReplies: a.quickReplies, offerHuman: a.handoffOfferButton, enabled: a.enabled }
  }

  /** Finds the caller's conversation and, if they have signed in since it began, attaches it to their account. */
  const mine = async (req: Parameters<typeof clientIdOf>[0]) => {
    const clientId = clientIdOf(req)
    const customerId = await customerIdOf(req)
    let conv = svc.findFor(clientId, customerId)
    if (conv && customerId && !conv.customerId) {
      const customer = ctx.db.customers.get(customerId)
      if (customer) svc.linkClient(clientId, customer)
      conv = svc.get(conv.id)
    }
    return { clientId, customerId, conv }
  }

  app.get('/api/chat/conversation', async (req) => {
    const { conv } = await mine(req)
    return {
      conversation: conv ? svc.publicConversation(conv) : null,
      messages: conv ? svc.messages(conv.id).slice(-100).map(publicMessage) : [],
      config: chatConfig(),
    }
  })

  /** Cheap to poll: only what is newer than `after`. */
  app.get<{ Querystring: { after?: string } }>('/api/chat/conversation/messages', async (req) => {
    const { conv } = await mine(req)
    if (!conv) return { conversation: null, messages: [] }
    return { conversation: svc.publicConversation(conv), messages: svc.messages(conv.id, Number(req.query.after) || 0).map(publicMessage) }
  })

  app.post('/api/chat/send', { config: { rateLimit: { max: 24, timeWindow: '1 minute' } } }, async (req, reply) => {
    const body = SendSchema.parse(req.body)
    const { clientId, customerId, conv: existing } = await mine(req)
    const conv = existing ?? svc.create(clientId, customerId, body.context)
    if (body.context && (body.context.productId || body.context.fabricId)) ctx.db.conversations.upsert({ ...svc.get(conv.id), context: body.context })

    const sse = openSse(req, reply, origins)
    try {
      for await (const ev of svc.customerMessage(conv.id, body.text, sse.signal)) sse.send(ev)
    } catch (e) {
      req.log.warn({ err: String(e) }, 'conversation turn failed')
      sse.send({ type: 'delta', text: 'مشکلی پیش آمد. دوباره امتحان کنید.' })
    } finally {
      sse.end()
    }
  })

  /** "Talk to a person": works even before the first message. */
  app.post('/api/chat/human', { config: { rateLimit: { max: 6, timeWindow: '1 minute' } } }, async (req) => {
    const { clientId, customerId, conv: existing } = await mine(req)
    const conv = existing ?? svc.create(clientId, customerId)
    // the order details the customer filled in (elevator, budget, branch or delivery…) go to the team as a private note
    const { brief } = z.object({ brief: z.string().trim().max(800).optional() }).parse(req.body ?? {})
    if (brief) svc.addNote(conv.id, 'درخواست مشتری', brief)
    const notice = svc.requestHuman(conv.id)
    return { conversation: svc.publicConversation(svc.get(conv.id)), messages: notice ? [publicMessage(notice)] : [] }
  })

  app.post('/api/chat/read', async (req) => {
    const { conv } = await mine(req)
    if (conv) svc.readByCustomer(conv.id)
    return { ok: true }
  })
}

const NoteSchema = z.object({ text: z.string().trim().min(1, 'متن را بنویسید.').max(500) })
const MemorySchema = z.object({
  summary: z.string().trim().max(500),
  facts: z.array(z.string().trim().min(1).max(120)).max(30),
})

/** The team's side: inbox, thread, reply, status, notes, memory and the assistant test bench. */
export function registerConversationsAdmin(admin: FastifyInstance, ctx: Ctx) {
  const { db, settings, conversations: svc } = ctx
  const who = (req: { user?: unknown }) => {
    const sub = (req.user as { sub?: string } | undefined)?.sub ?? ''
    return { id: sub, name: db.users.get(sub)?.name ?? 'تیم' }
  }

  const view = (c: Conversation) => {
    const cu = c.customerId ? db.customers.get(c.customerId) : undefined
    const assigned = c.assignedAdminId ? db.users.get(c.assignedAdminId) : undefined
    return {
      id: c.id, ticketNo: c.ticketNo, status: c.status, unreadAdmin: c.unreadAdmin, unreadCustomer: c.unreadCustomer,
      lastMessageAt: c.lastMessageAt, lastMessagePreview: c.lastMessagePreview, lastSender: c.lastSender, messageCount: c.messageCount,
      createdAt: c.createdAt, handoffReason: c.handoffReason ?? null, handoffAt: c.handoffAt ?? null, resolvedAt: c.resolvedAt ?? null,
      assignedAdminId: c.assignedAdminId ?? null, assignedName: assigned?.name ?? null,
      sla: slaOf(c, settings.effective().ops, settings.effective().assistant),
      customer: cu ? { id: cu.id, name: cu.name, mobile: cu.mobile, age: cu.age ?? null } : null,
    }
  }

  const row = (m: ChatMessageRecord) => ({ id: m.id, seq: m.seq, sender: m.sender, text: m.text, at: m.at, adminName: m.adminName ?? null })

  admin.get<{ Querystring: { status?: string; assigned?: string; query?: string; risk?: string } }>('/api/admin/conversations', async (req) => {
    const me = who(req).id
    const q = req.query.query?.trim().toLowerCase()
    const all = db.conversations.list()
    const scoped = all.filter((c) => (req.query.assigned === 'me' ? c.assignedAdminId === me : req.query.assigned === 'none' ? !c.assignedAdminId : true))
    const matches = (c: Conversation) => {
      if (!q) return true
      const cu = c.customerId ? db.customers.get(c.customerId) : undefined
      return [String(c.ticketNo), cu?.name, cu?.mobile, c.lastMessagePreview, c.customerId ? '' : 'مهمان'].some((v) => v?.toLowerCase().includes(q))
    }
    const found = scoped.filter(matches)
    const { ops, assistant } = settings.effective()
    const counts = {
      all: found.length,
      waiting_human: found.filter((c) => c.status === 'waiting_human').length,
      human: found.filter((c) => c.status === 'human').length,
      ai: found.filter((c) => c.status === 'ai').length,
      resolved: found.filter((c) => c.status === 'resolved').length,
      atRisk: found.filter((c) => { const x = slaOf(c, ops, assistant); return x !== null && x.state !== 'ok' }).length,
      unassigned: found.filter((c) => c.status !== 'resolved' && !c.assignedAdminId).length,
    }
    const status = req.query.status
    const items = found
      .filter((c) => !status || status === 'all' || (status === 'open' ? c.status !== 'resolved' : c.status === status))
      .filter((c) => req.query.risk !== '1' || (slaOf(c, ops, assistant)?.state ?? 'ok') !== 'ok')
      // people waiting for a person come first, longest waiting at the top; the rest by latest activity
      .sort((a, b) => (a.status === 'waiting_human' ? 0 : 1) - (b.status === 'waiting_human' ? 0 : 1) || (a.status === 'waiting_human' && b.status === 'waiting_human' ? (a.handoffAt ?? '').localeCompare(b.handoffAt ?? '') : b.lastMessageAt.localeCompare(a.lastMessageAt)))
      .slice(0, 300)
      .map(view)
    return { items, counts }
  })

  const detail = (c: Conversation) => {
    const cu = c.customerId ? db.customers.get(c.customerId) : undefined
    return {
      conversation: view(c),
      messages: svc.messages(c.id).map(row),
      notes: c.internalNotes,
      memory: svc.memoryFor(c.id) ?? null,
      customer: cu
        ? { id: cu.id, name: cu.name, mobile: cu.mobile, age: cu.age ?? null, stage: cu.stage ?? 'new', tags: cu.tags ?? [], registered: !cu.lead, previews: db.generations.filter((j) => j.customerId === cu.id).length }
        : null,
    }
  }

  /** Starts (or reopens) a conversation with a customer who has not written yet. */
  admin.post('/api/admin/conversations', { config: { rateLimit: { max: 30, timeWindow: '1 minute' } } }, async (req, reply) => {
    const body = z.object({ customerId: z.string().min(1), text: z.string().trim().max(1000).optional() }).parse(req.body)
    const r = svc.startWith(body.customerId, who(req), body.text)
    return reply.code(r.created ? 201 : 200).send({ created: r.created, ...detail(r.conversation) })
  })

  admin.get<{ Params: { id: string } }>('/api/admin/conversations/:id', async (req) => detail(svc.get(req.params.id)))

  admin.get<{ Params: { id: string }; Querystring: { after?: string } }>('/api/admin/conversations/:id/messages', async (req) => {
    const c = svc.get(req.params.id)
    return { conversation: view(c), messages: svc.messages(c.id, Number(req.query.after) || 0).map(row) }
  })

  admin.post<{ Params: { id: string } }>('/api/admin/conversations/:id/messages', { config: { rateLimit: { max: 60, timeWindow: '1 minute' } } }, async (req) => {
    const { text } = z.object({ text: z.string().trim().min(1, 'پیام را بنویسید.').max(1000) }).parse(req.body)
    svc.get(req.params.id)
    const m = svc.adminReply(req.params.id, who(req), text)
    return { message: row(m), conversation: view(svc.get(req.params.id)) }
  })

  admin.patch<{ Params: { id: string } }>('/api/admin/conversations/:id', async (req) => {
    const body = z.object({ status: z.enum(['ai', 'waiting_human', 'human', 'resolved']).optional(), assignedAdminId: z.string().max(40).nullable().optional() }).parse(req.body)
    svc.get(req.params.id)
    if (body.assignedAdminId !== undefined) svc.assign(req.params.id, body.assignedAdminId)
    if (body.status) svc.setStatus(req.params.id, body.status as ConversationStatus, who(req))
    return detail(svc.get(req.params.id))
  })

  admin.post<{ Params: { id: string } }>('/api/admin/conversations/:id/notes', async (req) => {
    const { text } = NoteSchema.parse(req.body)
    svc.get(req.params.id)
    svc.addNote(req.params.id, who(req).name, text)
    return detail(svc.get(req.params.id))
  })

  admin.post<{ Params: { id: string } }>('/api/admin/conversations/:id/read', async (req) => {
    svc.get(req.params.id)
    svc.readByAdmin(req.params.id)
    return { ok: true }
  })

  admin.post<{ Params: { id: string } }>('/api/admin/conversations/:id/suggest', { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, async (req) => {
    svc.get(req.params.id)
    return { text: await svc.suggestReply(req.params.id) }
  })

  admin.put<{ Params: { id: string } }>('/api/admin/conversations/:id/memory', async (req) => {
    const body = MemorySchema.parse(req.body)
    svc.get(req.params.id)
    return { memory: svc.setMemory(req.params.id, body) }
  })

  /* the assistant test bench: try a persona before saving it */
  const merged = (patch: unknown) => ({ ...settings.effective().assistant, ...(patch ? AssistantPatchSchema.parse(patch) : {}) })

  admin.post('/api/admin/assistant/preview', { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, async (req) => {
    const body = z.object({
      messages: z.array(z.object({ role: z.enum(['user', 'assistant']), content: z.string().trim().min(1).max(1000) })).min(1).max(12),
      assistant: z.unknown().optional(),
    }).parse(req.body)
    const s = merged(body.assistant)
    if (s.preset === 'custom' && !s.customPersona.trim()) throw badRequest('PERSONA_REQUIRED', 'برای شخصیت سفارشی، متن شخصیت را بنویسید.')
    const { text, handoff } = await svc.preview(s, body.messages)
    return { text, handoff }
  })

  admin.post('/api/admin/assistant/prompt', async (req) => {
    const body = z.object({ assistant: z.unknown().optional() }).parse(req.body ?? {})
    const text = buildAssistantPrompt({ db, settings: merged(body.assistant) })
    return { text, characters: text.length, defaultsAvailable: Boolean(DEFAULT_ASSISTANT) }
  })

  admin.get<{ Params: { id: string } }>('/api/admin/crm/customers/:id/conversations', async (req) => {
    if (!db.customers.get(req.params.id)) throw notFound('مشتری پیدا نشد.')
    return db.conversations.filter((c) => c.customerId === req.params.id).sort((a, b) => b.lastMessageAt.localeCompare(a.lastMessageAt)).map(view)
  })

  admin.put<{ Params: { id: string } }>('/api/admin/crm/customers/:id/memory', async (req) => {
    const body = MemorySchema.parse(req.body)
    const c = db.customers.get(req.params.id)
    if (!c) throw notFound('مشتری پیدا نشد.')
    const memory = { summary: body.summary, facts: body.facts, updatedAt: new Date().toISOString() }
    db.customers.upsert({ ...c, memory })
    return { memory }
  })
}
