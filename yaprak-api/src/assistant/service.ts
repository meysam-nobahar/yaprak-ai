import { randomUUID } from 'node:crypto'
import { MockChat } from '../chat/mock'
import type { ChatProvider, ChatTurn } from '../chat/types'
import type { AssistantMemory, ChatMessageRecord, ChatSender, Conversation, ConversationStatus, Customer, HandoffReason } from '../contracts'
import type { Db } from '../db/store'
import { AppError, notFound } from '../lib/errors'
import type { SettingsService } from '../settings'
import { pickOwner } from '../ops/assignment'
import { MarkerFilter, matchHandoffKeyword, withinHours } from './handoff'
import { updateMemory } from './memory'
import { buildAssistantPrompt } from './prompt'
import type { ChatContext } from './prompt'
import type { AssistantSettings } from './settings'

const FALLBACK_TEXT = 'الان اتصال دستیار برقرار نیست. چند لحظه‌ی دیگر دوباره امتحان کنید یا با دکمه‌ی «گفتگو با کارشناس» درخواست خود را ثبت کنید.'
const iso = () => new Date().toISOString()

export interface AdminRef {
  id: string
  name: string
}

/** What a customer may see of a message. */
export const publicMessage = (m: ChatMessageRecord) => ({ id: m.id, seq: m.seq, sender: m.sender, text: m.text, at: m.at, ...(m.adminName ? { adminName: m.adminName } : {}) })
export type PublicMessage = ReturnType<typeof publicMessage>

export type ChatEvent =
  | { type: 'conversation'; conversation: ReturnType<ConversationService['publicConversation']> }
  /** A stored message other than the streamed answer: the customer's own message, or a notice from the system. */
  | { type: 'message'; message: PublicMessage }
  | { type: 'delta'; text: string }
  /** The assistant's finished answer as it was stored. */
  | { type: 'ai'; message: PublicMessage }

export class ConversationService {
  private readonly fallback = new MockChat()
  private readonly tasks = new Set<Promise<void>>()
  private readonly summarising = new Set<string>()

  constructor(
    private readonly db: Db,
    private readonly settings: SettingsService,
    private readonly chat: ChatProvider
  ) {}

  private s(): AssistantSettings {
    return this.settings.effective().assistant
  }

  /* ---------- lookup ---------- */

  get(id: string): Conversation {
    const c = this.db.conversations.get(id)
    if (!c) throw notFound('گفتگو پیدا نشد.')
    return c
  }

  /** The conversation that belongs to this visitor: their account's, or the one this browser started. */
  findFor(clientId: string, customerId?: string): Conversation | undefined {
    return this.db.conversations
      .filter((c) => (customerId ? c.customerId === customerId || (!c.customerId && c.clientId === clientId) : c.clientId === clientId && !c.customerId))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0]
  }

  /** Throws unless the conversation belongs to the caller. */
  owned(id: string, clientId: string, customerId?: string): Conversation {
    const c = this.get(id)
    const mine = customerId ? c.customerId === customerId || (!c.customerId && c.clientId === clientId) : c.clientId === clientId && !c.customerId
    if (!mine) throw notFound('گفتگو پیدا نشد.')
    return c
  }

  /** After sign-up: conversations started on this browser now belong to the account (and so does what was learned). */
  linkClient(clientId: string, customer: Customer): void {
    for (const c of this.db.conversations.filter((x) => x.clientId === clientId && !x.customerId)) {
      this.db.conversations.upsert({ ...c, customerId: customer.id })
      if (c.memory && !customer.memory) this.db.customers.upsert({ ...(this.db.customers.get(customer.id) ?? customer), memory: c.memory })
    }
  }

  create(clientId: string, customerId: string | undefined, context?: Conversation['context']): Conversation {
    const ticketNo = this.db.conversations.list().reduce((n, c) => Math.max(n, c.ticketNo), 1000) + 1
    const now = iso()
    return this.db.conversations.upsert({
      id: `cv_${randomUUID().replace(/-/g, '').slice(0, 16)}`,
      ticketNo, clientId, customerId, status: 'ai', unreadAdmin: 0, unreadCustomer: 0,
      lastMessageAt: now, lastMessagePreview: '', lastSender: 'customer', messageCount: 0,
      createdAt: now, updatedAt: now, internalNotes: [], context,
    })
  }

  /** Messages in order; with `afterSeq`, only the ones newer than that number. */
  messages(id: string, afterSeq = 0): ChatMessageRecord[] {
    return this.db.messages.filter((m) => m.conversationId === id && m.seq > afterSeq).sort((a, b) => a.seq - b.seq)
  }

  publicConversation(c: Conversation) {
    const admin = c.assignedAdminId ? this.db.users.get(c.assignedAdminId) : undefined
    return { id: c.id, ticketNo: c.ticketNo, status: c.status, unreadCustomer: c.unreadCustomer, assignedName: admin?.name.split(' ')[0] }
  }

  /* ---------- writing ---------- */

  private patch(id: string, change: Partial<Conversation>): Conversation {
    return this.db.conversations.upsert({ ...this.get(id), ...change, updatedAt: iso() })
  }

  private add(id: string, sender: ChatSender, text: string, adminName?: string): ChatMessageRecord {
    const at = iso()
    const c = this.get(id)
    const m = this.db.messages.upsert({ id: `ms_${randomUUID().replace(/-/g, '').slice(0, 14)}`, conversationId: id, seq: c.messageCount + 1, sender, text, at, ...(adminName ? { adminName } : {}) })
    this.db.conversations.upsert({
      ...c,
      lastMessageAt: at,
      lastMessagePreview: text.replace(/\s+/g, ' ').slice(0, 90),
      lastSender: sender,
      messageCount: c.messageCount + 1,
      unreadAdmin: c.unreadAdmin + (sender === 'customer' ? 1 : 0),
      unreadCustomer: c.unreadCustomer + (sender === 'admin' ? 1 : 0),
      updatedAt: at,
    })
    return m
  }

  private handoff(id: string, reason: HandoffReason): ChatMessageRecord {
    const s = this.s()
    this.patch(id, { status: 'waiting_human', handoffReason: reason, handoffAt: iso() })
    this.ensureOwner(id)
    return this.add(id, 'system', withinHours(s) ? s.handoffMessage : s.handoffOffHoursMessage)
  }

  /** The customer pressed "talk to a person". */
  requestHuman(id: string): ChatMessageRecord | null {
    const c = this.get(id)
    if (c.status === 'waiting_human' || c.status === 'human') return null
    return this.handoff(id, 'customer')
  }

  private history(id: string, window: number): ChatTurn[] {
    const turns = this.messages(id)
      .filter((m) => m.sender !== 'system')
      .slice(-window)
      .map((m) => ({ role: m.sender === 'customer' ? ('user' as const) : ('assistant' as const), content: m.text }))
    while (turns.length > 1 && turns[0].role === 'assistant') turns.shift()
    return turns
  }

  private memoryOf(c: Conversation): AssistantMemory | undefined {
    return (c.customerId ? this.db.customers.get(c.customerId)?.memory : undefined) ?? c.memory
  }

  /** One customer message in, a stream of events out. Everything is stored as it happens. */
  async *customerMessage(id: string, text: string, signal?: AbortSignal): AsyncGenerator<ChatEvent> {
    const s = this.s()
    let conv = this.get(id)
    if (conv.status === 'resolved') conv = this.patch(id, { status: 'ai', resolvedAt: undefined, assignedAdminId: undefined, handoffReason: undefined, handoffAt: undefined })
    const mine = this.add(id, 'customer', text)
    yield { type: 'message', message: publicMessage(mine) }

    const notify = (): ChatEvent => ({ type: 'conversation', conversation: this.publicConversation(this.get(id)) })
    conv = this.get(id)

    // a person is on it: the assistant stays quiet
    if ((conv.status === 'waiting_human' || conv.status === 'human') && s.handoffPauseAi) return void (yield notify())

    // everything goes to the team when the assistant is switched off
    if (!s.enabled) {
      const m = this.handoff(id, 'assistant')
      yield { type: 'message', message: publicMessage(m) }
      return void (yield notify())
    }

    if (conv.status === 'ai' && matchHandoffKeyword(text, s.handoffKeywords)) {
      const m = this.handoff(id, 'keyword')
      yield { type: 'message', message: publicMessage(m) }
      return void (yield notify())
    }

    const customer = conv.customerId ? this.db.customers.get(conv.customerId) : undefined
    const system = buildAssistantPrompt({ db: this.db, settings: s, ctx: conv.context as ChatContext | undefined, customer, memory: this.memoryOf(conv) })
    const turns = this.history(id, s.memoryWindow)
    const guard = signal ? AbortSignal.any([signal, AbortSignal.timeout(45_000)]) : AbortSignal.timeout(45_000)

    const filter = new MarkerFilter()
    let answer = ''
    let sent = false
    const out = (piece: string): ChatEvent | null => {
      const clean = filter.push(piece)
      if (!clean) return null
      answer += clean
      return { type: 'delta', text: clean }
    }
    try {
      for await (const piece of this.chat.stream({ system, messages: turns, signal: guard })) {
        sent = true
        const ev = out(piece)
        if (ev) yield ev
      }
    } catch {
      if (!sent && !guard.aborted) {
        try {
          for await (const piece of this.fallback.stream({ system, messages: turns })) {
            sent = true
            const ev = out(piece)
            if (ev) yield ev
          }
        } catch {
          /* handled below */
        }
      }
      if (!sent) {
        answer = FALLBACK_TEXT
        yield { type: 'delta', text: FALLBACK_TEXT }
      }
    }
    const { rest, found } = filter.end()
    if (rest) {
      answer += rest
      yield { type: 'delta', text: rest }
    }

    const final = answer.trim()
    if (final) yield { type: 'ai', message: publicMessage(this.add(id, 'ai', final)) }
    if (found) {
      const m = this.handoff(id, 'assistant')
      yield { type: 'message', message: publicMessage(m) }
    }
    yield notify()
    this.scheduleMemory(id)
  }

  /* ---------- memory ---------- */

  private scheduleMemory(id: string): void {
    const s = this.s()
    if (!s.memoryEnabled || !s.memoryAutoSummarize || this.summarising.has(id)) return
    const asked = this.db.messages.filter((m) => m.conversationId === id && m.sender === 'customer').length
    if (asked < (this.get(id).memoryAt ?? 0) + 4) return
    this.summarising.add(id)
    const task = this.refreshMemory(id, asked).finally(() => {
      this.summarising.delete(id)
      this.tasks.delete(task)
    })
    this.tasks.add(task)
  }

  private async refreshMemory(id: string, asked: number): Promise<void> {
    try {
      const s = this.s()
      const conv = this.get(id)
      const memory = await updateMemory({ provider: this.chat, settings: s, existing: this.memoryOf(conv), transcript: this.history(id, 24) })
      if (!memory) return
      const customer = conv.customerId ? this.db.customers.get(conv.customerId) : undefined
      if (customer) this.db.customers.upsert({ ...customer, memory })
      else this.patch(id, { memory })
      this.patch(id, { memoryAt: asked })
    } catch {
      /* the memory is a convenience; a failed update must never disturb a conversation */
    }
  }

  setMemory(id: string, memory: { summary: string; facts: string[] }): AssistantMemory {
    const conv = this.get(id)
    const value: AssistantMemory = { summary: memory.summary, facts: memory.facts, updatedAt: iso() }
    const customer = conv.customerId ? this.db.customers.get(conv.customerId) : undefined
    if (customer) this.db.customers.upsert({ ...customer, memory: value })
    else this.patch(id, { memory: value })
    return value
  }

  memoryFor(id: string): AssistantMemory | undefined {
    return this.memoryOf(this.get(id))
  }

  /** Resolves when background work (memory updates) is finished: for tests and a clean shutdown. */
  async idle(): Promise<void> {
    while (this.tasks.size) await Promise.all([...this.tasks])
  }

  /* ---------- the team ---------- */

  adminReply(id: string, admin: AdminRef, text: string): ChatMessageRecord {
    const c = this.get(id)
    const m = this.add(id, 'admin', text, admin.name)
    this.patch(id, { status: 'human', assignedAdminId: c.assignedAdminId ?? admin.id, handoffReason: c.handoffReason ?? 'admin', unreadAdmin: 0 })
    return m
  }

  /**
   * The team writes first: opens a conversation with a customer who never wrote (or reopens the closed one) and, when
   * there is a text, sends it. The customer finds it in their chat the next time they open the site.
   */
  startWith(customerId: string, admin: AdminRef, text?: string): { conversation: Conversation; created: boolean } {
    if (!this.db.customers.get(customerId)) throw notFound('مشتری پیدا نشد.')
    const found = this.db.conversations.filter((c) => c.customerId === customerId).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0]
    let created = false
    let id = found?.id
    if (!found) {
      id = this.create(`staff-${customerId}`, customerId).id
      created = true
      this.patch(id, { status: 'human', assignedAdminId: admin.id, handoffReason: 'admin' })
      this.add(id, 'system', 'کارشناس یاپراک گفتگو را شروع کرد.')
    } else if (found.status === 'resolved' || found.status === 'ai') {
      this.setStatus(found.id, 'human', admin)
    }
    if (text?.trim()) this.adminReply(id!, admin, text.trim())
    return { conversation: this.get(id!), created }
  }

  setStatus(id: string, status: ConversationStatus, admin: AdminRef): void {
    const c = this.get(id)
    if (c.status === status) return
    if (status === 'ai') {
      this.patch(id, { status: 'ai', assignedAdminId: undefined, handoffReason: undefined, handoffAt: undefined })
      this.add(id, 'system', 'گفتگو دوباره با دستیار ادامه می‌یابد.')
    } else if (status === 'resolved') {
      this.patch(id, { status: 'resolved', resolvedAt: iso() })
      this.add(id, 'system', 'این گفتگو بسته شد. هر زمان خواستید می‌توانید دوباره پیام بدهید.')
    } else if (status === 'human') {
      this.patch(id, { status: 'human', assignedAdminId: admin.id, handoffReason: c.handoffReason ?? 'admin', unreadAdmin: 0 })
      this.add(id, 'system', 'یکی از کارشناسان یاپراک وارد گفتگو شد.')
    } else {
      this.patch(id, { status: 'waiting_human', handoffAt: c.handoffAt ?? iso() })
      this.ensureOwner(id)
    }
  }

  /** A customer waiting for a person never waits without an owner: the least-busy team member is picked (when the team turned that on). */
  private ensureOwner(id: string): void {
    if (!this.settings.effective().ops.autoAssignHandoffs) return
    if (this.get(id).assignedAdminId) return
    const owner = pickOwner(this.db)
    if (owner) this.patch(id, { assignedAdminId: owner.id })
  }

  assign(id: string, adminId: string | null): void {
    if (adminId && !this.db.users.get(adminId)) throw new AppError(400, 'OWNER_NOT_FOUND', 'مسئول انتخاب‌شده پیدا نشد.')
    this.patch(id, { assignedAdminId: adminId ?? undefined })
  }

  addNote(id: string, author: string, text: string): void {
    const c = this.get(id)
    this.patch(id, { internalNotes: [{ id: `n-${randomUUID().slice(0, 8)}`, author, text, at: iso() }, ...c.internalNotes].slice(0, 100) })
  }

  readByAdmin(id: string): void {
    if (this.get(id).unreadAdmin) this.patch(id, { unreadAdmin: 0 })
  }

  readByCustomer(id: string): void {
    if (this.get(id).unreadCustomer) this.patch(id, { unreadCustomer: 0 })
  }

  /** A reply the team member can edit and send, written in the assistant's own voice. */
  async suggestReply(id: string): Promise<string> {
    const s = this.s()
    const conv = this.get(id)
    const customer = conv.customerId ? this.db.customers.get(conv.customerId) : undefined
    const system = buildAssistantPrompt({ db: this.db, settings: s, ctx: conv.context as ChatContext | undefined, customer, memory: this.memoryOf(conv), mode: 'draft' })
    const turns = this.history(id, s.memoryWindow)
    if (turns.length === 0) throw new AppError(400, 'EMPTY_CONVERSATION', 'هنوز پیامی برای پاسخ‌دادن نیست.')
    const collect = async (p: ChatProvider) => {
      let text = ''
      for await (const piece of p.stream({ system, messages: turns, signal: AbortSignal.timeout(40_000) })) text += piece
      return text.trim()
    }
    try {
      const text = await collect(this.chat)
      if (text) return text
    } catch {
      /* try the offline rules below */
    }
    const text = await collect(this.fallback)
    if (!text) throw new AppError(502, 'AI_UNAVAILABLE', 'پیش‌نویس ساخته نشد؛ دوباره امتحان کنید.')
    return text
  }

  /** Runs the assistant on a made-up conversation with the given (maybe unsaved) settings, so the admin can try a persona. */
  async preview(settings: AssistantSettings, turns: ChatTurn[]): Promise<{ text: string; handoff: boolean; system: string }> {
    const system = buildAssistantPrompt({ db: this.db, settings })
    const filter = new MarkerFilter()
    let text = ''
    try {
      for await (const piece of this.chat.stream({ system, messages: turns, signal: AbortSignal.timeout(40_000) })) text += filter.push(piece)
    } catch {
      text = ''
      for await (const piece of this.fallback.stream({ system, messages: turns })) text += filter.push(piece)
    }
    const { rest, found } = filter.end()
    const asked = turns.at(-1)?.content ?? ''
    return { text: (text + rest).trim(), handoff: found || (settings.enabled && Boolean(matchHandoffKeyword(asked, settings.handoffKeywords))), system }
  }
}
