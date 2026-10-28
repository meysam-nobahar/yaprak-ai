import { createHash, randomBytes, randomUUID } from 'node:crypto'
import sharp from 'sharp'
import type { Config } from '../config'
import type { AdminUser, Upload } from '../contracts'
import type { Db } from '../db/store'
import type { JobService } from '../generation/service'
import { badRequest, notFound } from '../lib/errors'
import { normalizeUpload } from '../lib/image'
import { decryptSecret, encryptSecret } from '../messaging/secret'
import { isChatModel } from '../openrouter/catalog'
import type { SettingsService } from '../settings'
import { loadImageByUrl } from '../storage'
import type { Storage } from '../storage'
import { runAgent, systemPrompt } from './agent'
import type { AgentLlm } from './agent'
import { BotApi, BotApiError, DEFAULT_BASE } from './botapi'
import type { BotApiOptions, BotChannel, BotMessage, BotUpdate } from './botapi'
import { TOOLS } from './tools'
import type { InternalApi, ToolHost } from './tools'
import type { AdminBotConfig, AdminBotPending, AdminBotThread } from './types'

export const DEFAULT_ADMIN_MODEL = 'anthropic/claude-sonnet-5.5'
export const ADMIN_BOT_CHANNELS: BotChannel[] = ['telegram', 'bale']

const CODE_TTL_MS = 15 * 60_000
const PENDING_TTL_MS = 30 * 60_000
const HISTORY_TURNS = 16
const JOB_WATCH_MS = 6 * 60_000
const sha = (s: string) => createHash('sha256').update(s).digest('hex')
const iso = () => new Date().toISOString()

const HELP = `من دستیار هوشمند یاپراک هستم. هر سؤالی دارید بپرسید یا کاری بخواهید، مثلاً:
• «امروز چند مشتری جدید داشتیم؟»
• «پروندهٔ خانم احمدی رو بیار»
• «پارچه‌های طوسی رو نشونم بده»
• عکس اتاق بفرستید و بنویسید: «مبل چیلان با پارچهٔ ۸۵۴۳ بساز»
• «یه کپشن اینستاگرام برای مبل لانا بنویس»

فرمان‌ها:
/new شروع گفتگوی تازه
/help همین راهنما`

export interface AdminBotDeps {
  db: Db
  config: Pick<Config, 'JWT_SECRET' | 'assetsDir'>
  storage: Storage
  jobs: JobService
  settings: SettingsService
  /** Calls the panel's own API in-process, as a team member. */
  callApi: (adminId: string, method: 'GET' | 'POST' | 'PATCH', path: string, body?: unknown) => Promise<{ status: number; body: unknown }>
  /** Test hooks. */
  apiFactory?: (channel: BotChannel, opts: BotApiOptions) => BotApi
  llmFactory?: (model: string) => AgentLlm | null
  /** Poll the messengers in the background (off in tests). */
  poll?: boolean
}

export interface AdminBotPatch {
  enabled?: boolean
  token?: string
  relayUrl?: string
  relayKey?: string
  model?: string
}

/**
 * The manager's private assistant on Telegram and Bale: a chat with an AI that can read Yaprak's data through the
 * panel's API, build pictures and make small changes after a "do it" button. Only linked chats of the owner (مدیر کل)
 * are answered. Messages are fetched by long polling, so nothing has to reach this server from outside.
 */
export class AdminBotService {
  private readonly loops = new Map<BotChannel, { stop: boolean; api: BotApi }>()
  private readonly queues = new Map<string, Promise<void>>()
  private readonly watchers = new Set<NodeJS.Timeout>()

  constructor(private readonly deps: AdminBotDeps) {}

  /* ---------- configuration (panel) ---------- */

  config(id: BotChannel): AdminBotConfig {
    return this.deps.db.adminBots.get(id) ?? { id, enabled: false, offset: 0, updatedAt: iso() }
  }

  view(id: BotChannel) {
    const c = this.config(id)
    return {
      id, enabled: c.enabled, hasToken: Boolean(c.tokenEnc), tokenHint: c.tokenHint ?? null, botUsername: c.botUsername ?? null,
      relayUrl: c.relayUrl ?? '', hasRelayKey: Boolean(c.relayKeyEnc), model: c.model || DEFAULT_ADMIN_MODEL,
      running: this.loops.has(id), lastError: c.lastError ?? null, lastSeenAt: c.lastSeenAt ?? null,
      links: this.deps.db.adminBotLinks.filter((l) => l.channel === id).map((l) => ({ id: l.id, adminName: this.deps.db.users.get(l.adminId)?.name ?? '—', username: l.username ?? null, displayName: l.displayName ?? null, linkedAt: l.linkedAt, lastSeenAt: l.lastSeenAt })),
    }
  }

  private secret(enc?: string) {
    return enc ? decryptSecret(enc, this.deps.config.JWT_SECRET) : undefined
  }

  private api(c: AdminBotConfig): BotApi | null {
    const token = this.secret(c.tokenEnc)
    if (!token) return null
    const opts: BotApiOptions = { token, baseUrl: c.relayUrl || DEFAULT_BASE[c.id], relayKey: this.secret(c.relayKeyEnc) }
    return this.deps.apiFactory ? this.deps.apiFactory(c.id, opts) : new BotApi(opts)
  }

  async update(id: BotChannel, patch: AdminBotPatch) {
    const old = this.config(id)
    const next: AdminBotConfig = { ...old, updatedAt: iso() }
    if (patch.token !== undefined) {
      const t = patch.token.trim()
      if (t && !/^\d{5,15}:[\w-]{20,}$/.test(t)) throw badRequest('INVALID_TOKEN', 'توکن ربات درست نیست؛ آن را از BotFather کامل کپی کنید.')
      next.tokenEnc = t ? encryptSecret(t, this.deps.config.JWT_SECRET) : undefined
      next.tokenHint = t ? t.slice(-4) : undefined
      next.botUsername = undefined
      next.offset = 0
    }
    if (patch.relayUrl !== undefined) {
      const u = patch.relayUrl.trim().replace(/\/+$/, '')
      if (u && !/^https:\/\/[\w.-]+(\/[\w./-]*)?$/.test(u)) throw badRequest('INVALID_URL', 'نشانی رله باید با https:// شروع شود.')
      next.relayUrl = u || undefined
    }
    if (patch.relayKey !== undefined) next.relayKeyEnc = patch.relayKey.trim() ? encryptSecret(patch.relayKey.trim(), this.deps.config.JWT_SECRET) : undefined
    if (patch.model !== undefined) {
      if (patch.model && !isChatModel(patch.model)) throw badRequest('INVALID_MODEL', 'این مدل در فهرست نیست.')
      next.model = patch.model || undefined
    }
    if (patch.enabled !== undefined) next.enabled = patch.enabled

    // switching on proves the token and the route work, and takes the bot off any webhook (polling needs that)
    if (next.enabled) {
      const api = this.api(next)
      if (!api) throw badRequest('TOKEN_REQUIRED', 'اول توکن ربات را وارد کنید.')
      try {
        const me = await api.getMe()
        await api.deleteWebhook().catch(() => undefined)
        next.botUsername = me.username
        next.lastError = undefined
      } catch (e) {
        const msg = e instanceof BotApiError ? e.message : 'اتصال برقرار نشد.'
        throw badRequest('BOT_UNREACHABLE', id === 'telegram' && !next.relayUrl && e instanceof BotApiError && e.code === 'NETWORK' ? 'سرور به تلگرام دسترسی ندارد؛ نشانی رله را وارد کنید.' : msg)
      }
    }
    this.deps.db.adminBots.upsert(next)
    this.stopLoop(id)
    if (next.enabled && this.deps.poll) this.startLoop(next)
    return this.view(id)
  }

  /** A one-time code the owner sends to the bot as "/start CODE" to link this chat to their account. */
  createCode(admin: AdminUser) {
    if (admin.role !== 'admin') throw badRequest('OWNER_ONLY', 'فقط مدیر کل می‌تواند دستیار را به حساب خود وصل کند.')
    const code = randomBytes(6).toString('hex')
    const now = Date.now()
    for (const old of this.deps.db.adminBotCodes.filter((c) => c.adminId === admin.id || Date.parse(c.expiresAt) < now)) this.deps.db.adminBotCodes.remove(old.id)
    this.deps.db.adminBotCodes.upsert({ id: randomUUID(), adminId: admin.id, hash: sha(code), expiresAt: new Date(now + CODE_TTL_MS).toISOString() })
    const link = (id: BotChannel) => {
      const name = this.config(id).botUsername
      if (!name) return null
      return id === 'telegram' ? `https://t.me/${name}?start=${code}` : `https://ble.ir/${name}?start=${code}`
    }
    return { code, expiresAt: new Date(now + CODE_TTL_MS).toISOString(), telegram: link('telegram'), bale: link('bale') }
  }

  unlink(id: string) {
    if (!this.deps.db.adminBotLinks.remove(id)) throw notFound('اتصال پیدا نشد.')
    return { ok: true }
  }

  /* ---------- polling ---------- */

  start() {
    if (!this.deps.poll) return
    for (const id of ADMIN_BOT_CHANNELS) {
      const c = this.config(id)
      if (c.enabled) this.startLoop(c)
    }
  }

  stop() {
    for (const id of [...this.loops.keys()]) this.stopLoop(id)
    for (const t of this.watchers) clearTimeout(t)
    this.watchers.clear()
  }

  private stopLoop(id: BotChannel) {
    const l = this.loops.get(id)
    if (l) l.stop = true
    this.loops.delete(id)
  }

  private startLoop(c: AdminBotConfig) {
    const api = this.api(c)
    if (!api) return
    const state = { stop: false, api }
    this.loops.set(c.id, state)
    void (async () => {
      let wait = 1000
      while (!state.stop) {
        try {
          const updates = await api.getUpdates(this.config(c.id).offset)
          if (state.stop) break
          for (const u of updates) {
            this.deps.db.adminBots.upsert({ ...this.config(c.id), offset: u.update_id + 1, lastSeenAt: iso(), lastError: undefined })
            this.enqueue(c.id, api, u)
          }
          wait = 1000
        } catch (e) {
          const msg = e instanceof BotApiError ? e.message : 'خطای ناشناخته'
          this.deps.db.adminBots.upsert({ ...this.config(c.id), lastError: msg })
          if (e instanceof BotApiError && e.code === 'INVALID_TOKEN') break
          await new Promise((r) => setTimeout(r, e instanceof BotApiError && e.retryAfterSeconds ? e.retryAfterSeconds * 1000 : wait))
          wait = Math.min(60_000, wait * 2)
        }
      }
    })()
  }

  /** Updates of one chat are handled one after another, in order; different chats run side by side. */
  private enqueue(channel: BotChannel, api: BotApi, u: BotUpdate) {
    const chat = String(u.message?.chat.id ?? u.callback_query?.message?.chat.id ?? '')
    const key = `${channel}:${chat}`
    const prev = this.queues.get(key) ?? Promise.resolve()
    const next = prev.then(() => this.handle(channel, api, u)).catch(() => undefined)
    this.queues.set(key, next)
    void next.finally(() => { if (this.queues.get(key) === next) this.queues.delete(key) })
  }

  /** Resolves when every chat's queue is empty (tests). */
  async idle() {
    while (this.queues.size) await Promise.all([...this.queues.values()])
  }

  /* ---------- one update ---------- */

  /** Exposed for tests: handles one update as if it came from polling. */
  receive(channel: BotChannel, u: BotUpdate) {
    const api = this.api(this.config(channel))
    if (!api) throw new Error('no bot configured')
    this.enqueue(channel, api, u)
  }

  private owner(channel: BotChannel, chatId: string): AdminUser | null {
    const link = this.deps.db.adminBotLinks.find((l) => l.channel === channel && l.chatId === chatId)
    if (!link) return null
    const user = this.deps.db.users.get(link.adminId)
    if (!user || user.active === false || user.role !== 'admin') return null
    this.deps.db.adminBotLinks.upsert({ ...link, lastSeenAt: iso() })
    return user
  }

  private async handle(channel: BotChannel, api: BotApi, u: BotUpdate) {
    if (u.callback_query) return this.onButton(channel, api, u.callback_query)
    const m = u.message
    if (!m) return
    const chatId = String(m.chat.id)
    if (m.chat.type && m.chat.type !== 'private') return // never in groups
    const text = (m.text ?? m.caption ?? '').trim()

    if (/^\/start\b/.test(text)) return this.onStart(channel, api, m, text.split(/\s+/)[1])
    const user = this.owner(channel, chatId)
    if (!user) {
      await api.sendMessage(chatId, 'این ربات خصوصی است. برای اتصال، از پنل یاپراک (تنظیمات › دستیار مدیر) کد اتصال بگیرید.').catch(() => undefined)
      return
    }
    if (/^\/(new|reset)\b/.test(text)) {
      this.deps.db.adminBotThreads.remove(this.threadId(channel, chatId))
      await api.sendMessage(chatId, 'گفتگوی تازه شروع شد.')
      return
    }
    if (/^\/help\b/.test(text)) { await api.sendMessage(chatId, HELP); return }
    if (m.voice) { await api.sendMessage(chatId, 'فعلاً پیام صوتی را نمی‌فهمم؛ لطفاً بنویسید.'); return }

    const thread = this.thread(channel, chatId)
    let imageDataUrl: string | undefined
    const fileId = m.photo?.length ? m.photo[m.photo.length - 1]!.file_id : m.document?.mime_type?.startsWith('image/') ? m.document.file_id : undefined
    if (fileId) {
      try {
        await api.sendChatAction(chatId, 'typing')
        const raw = await api.download(fileId)
        const img = await normalizeUpload(raw)
        const id = `up_${randomUUID().replace(/-/g, '').slice(0, 20)}`
        const saved = await this.deps.storage.put(`rooms/${id}.jpg`, img.data)
        const upload: Upload = { id, url: saved.url, width: img.width, height: img.height, mime: img.mime, size: img.data.length, scope: 'room', clientId: 'staff-bot', createdAt: iso() }
        this.deps.db.uploads.upsert(upload)
        thread.photoId = id
        const small = await sharp(img.data).resize({ width: 1024, height: 1024, fit: 'inside' }).jpeg({ quality: 80 }).toBuffer()
        imageDataUrl = `data:image/jpeg;base64,${small.toString('base64')}`
      } catch (e) {
        await api.sendMessage(chatId, `عکس دریافت نشد: ${e instanceof Error ? e.message : 'خطا'}`)
        return
      }
    }
    if (!text && !fileId) return

    const model = this.config(channel).model || DEFAULT_ADMIN_MODEL
    const llm = this.deps.llmFactory ? this.deps.llmFactory(model) : this.openRouterLlm(model)
    if (!llm) { await api.sendMessage(chatId, 'کلید OpenRouter در تنظیمات پنل ثبت نشده است؛ بدون آن دستیار نمی‌تواند فکر کند.'); return }

    await api.sendChatAction(chatId, 'typing')
    const typing = setInterval(() => void api.sendChatAction(chatId, 'typing'), 5000)
    const userText = text || 'یک عکس فرستادم.'
    try {
      const turn = await runAgent({
        llm,
        system: systemPrompt({ managerName: user.name }),
        history: thread.turns.slice(-HISTORY_TURNS),
        user: { text: fileId ? `${userText}\n[The manager sent a photo; it is saved as the room photo for generate_preview.]` : userText, imageDataUrl },
        host: this.host(api, chatId, user, thread.photoId),
      })
      const answer = turn.text || (turn.proposals.length ? 'برای انجام، تأیید کنید:' : '…')
      for (const part of chunks(answer)) await api.sendMessage(chatId, part)
      for (const p of turn.proposals) {
        const pending: AdminBotPending = { id: randomBytes(6).toString('hex'), chatId, channel, adminId: user.id, tool: p.tool, args: p.args, summary: p.summary, createdAt: iso(), expiresAt: new Date(Date.now() + PENDING_TTL_MS).toISOString() }
        this.deps.db.adminBotPending.upsert(pending)
        await api.sendMessage(chatId, p.summary, [[{ text: '✓ انجام بده', data: `ok:${pending.id}` }, { text: 'لغو', data: `no:${pending.id}` }]])
      }
      thread.turns.push({ role: 'user', text: fileId ? `[عکس] ${userText}` : userText, at: iso() }, { role: 'assistant', text: answer, at: iso() })
    } catch (e) {
      await api.sendMessage(chatId, `الان نتوانستم پاسخ بدهم (${e instanceof Error ? e.message.slice(0, 120) : 'خطا'}). چند لحظهٔ دیگر دوباره بپرسید.`)
    } finally {
      clearInterval(typing)
      thread.turns = thread.turns.slice(-HISTORY_TURNS * 2)
      thread.updatedAt = iso()
      this.deps.db.adminBotThreads.upsert(thread)
    }
  }

  private async onStart(channel: BotChannel, api: BotApi, m: BotMessage, code?: string) {
    const chatId = String(m.chat.id)
    if (this.owner(channel, chatId)) { await api.sendMessage(chatId, `خوش برگشتید!\n\n${HELP}`); return }
    const found = code ? this.deps.db.adminBotCodes.find((c) => c.hash === sha(code) && !c.usedAt && Date.parse(c.expiresAt) > Date.now()) : undefined
    const user = found ? this.deps.db.users.get(found.adminId) : undefined
    if (!found || !user || user.active === false || user.role !== 'admin') {
      await api.sendMessage(chatId, 'کد اتصال معتبر نیست یا منقضی شده. از پنل یاپراک کد تازه بگیرید.')
      return
    }
    this.deps.db.adminBotCodes.upsert({ ...found, usedAt: iso() })
    const name = [m.from?.first_name, m.from?.last_name].filter(Boolean).join(' ') || undefined
    this.deps.db.adminBotLinks.upsert({ id: randomUUID(), channel, chatId, adminId: user.id, username: m.from?.username, displayName: name, linkedAt: iso(), lastSeenAt: iso() })
    await api.sendMessage(chatId, `سلام ${user.name}! حساب شما وصل شد.\n\n${HELP}`)
  }

  private async onButton(channel: BotChannel, api: BotApi, q: NonNullable<BotUpdate['callback_query']>) {
    const chatId = String(q.message?.chat.id ?? q.from.id)
    const [verb, id] = (q.data ?? '').split(':')
    const user = this.owner(channel, chatId)
    const p = id ? this.deps.db.adminBotPending.get(id) : undefined
    if (!user || !p || p.chatId !== chatId || p.channel !== channel || p.adminId !== user.id) { await api.answerCallback(q.id, 'این درخواست پیدا نشد.'); return }
    if (p.doneAt) { await api.answerCallback(q.id, 'قبلاً انجام شده است.'); return }
    if (Date.parse(p.expiresAt) < Date.now()) { await api.answerCallback(q.id, 'منقضی شده؛ دوباره بخواهید.'); return }
    this.deps.db.adminBotPending.upsert({ ...p, doneAt: iso() })
    const edit = (t: string) => (q.message ? api.editMessageText(chatId, q.message.message_id, t).catch(() => undefined) : Promise.resolve())
    if (verb !== 'ok') { await api.answerCallback(q.id, 'لغو شد'); await edit(`${p.summary}\n\n✕ لغو شد`); return }
    await api.answerCallback(q.id, 'در حال انجام…')
    const tool = TOOLS[p.tool]
    const thread = this.thread(channel, chatId)
    try {
      const out = (await tool!.run(p.args, this.host(api, chatId, user, thread.photoId))) as { error?: string; started?: boolean }
      if (out?.error) throw new Error(out.error)
      await edit(`${p.summary}\n\n✓ ${out?.started ? 'شروع شد؛ تصویر آماده که شد همین‌جا می‌فرستم.' : 'انجام شد'}`)
      thread.turns.push({ role: 'assistant', text: `(انجام شد: ${p.summary})`, at: iso() })
      this.deps.db.adminBotThreads.upsert(thread)
    } catch (e) {
      await edit(`${p.summary}\n\n✕ انجام نشد: ${e instanceof Error ? e.message.slice(0, 200) : 'خطا'}`)
    }
  }

  /* ---------- helpers ---------- */

  private threadId(channel: BotChannel, chatId: string) {
    return `${channel}:${chatId}`
  }

  private thread(channel: BotChannel, chatId: string): AdminBotThread {
    return this.deps.db.adminBotThreads.get(this.threadId(channel, chatId)) ?? { id: this.threadId(channel, chatId), turns: [], updatedAt: iso() }
  }

  private openRouterLlm(model: string): AgentLlm | null {
    const client = this.deps.settings.openrouter()
    if (!client) return null
    const fallback = this.deps.settings.effective().openrouter.chatModel
    return { chat: ({ messages, tools }) => client.chatWithTools({ models: fallback && fallback !== model ? [model, fallback] : [model], messages, tools }) }
  }

  private host(api: BotApi, chatId: string, user: AdminUser, photoId?: string): ToolHost {
    const call: InternalApi = {
      get: async (path) => this.unwrap(await this.deps.callApi(user.id, 'GET', path)),
      send: async (method, path, body) => this.unwrap(await this.deps.callApi(user.id, method, path, body)),
    }
    const assets = { storage: this.deps.storage, assetsDir: this.deps.config.assetsDir }
    return {
      api: call,
      photoId,
      sendImage: async (url, caption) => {
        const data = await loadImageByUrl(url.replace(/^https?:\/\/[^/]+/, ''), assets)
        await api.sendPhoto(chatId, await sharp(data).rotate().resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 85 }).toBuffer(), caption)
      },
      generate: async ({ photoId: pid, productId, fabricId, customerId, notes }) => {
        let roomId = pid
        let clientId = 'staff-bot'
        if (customerId) {
          if (!this.deps.db.customers.get(customerId)) throw new Error('مشتری پیدا نشد.')
          // filed with the customer: the photo is copied into their space, as the panel's previews are
          const up = this.deps.db.uploads.get(pid)
          if (!up) throw new Error('عکس اتاق پیدا نشد.')
          clientId = `staff-${customerId}`
          roomId = `up_${randomUUID().replace(/-/g, '').slice(0, 20)}`
          this.deps.db.uploads.upsert({ ...up, id: roomId, clientId, createdAt: iso() })
        }
        const job = this.deps.jobs.create(clientId, { roomPhotoId: roomId, productId, fabricId, notes }, undefined, customerId, { staff: true })
        this.watch(api, chatId, job.id)
        return job.id
      },
    }
  }

  /** Sends the picture to the chat when the job ends (or says why it failed). */
  private watch(api: BotApi, chatId: string, jobId: string) {
    const started = Date.now()
    const tick = async () => {
      const job = this.deps.db.generations.get(jobId)
      if (!job) return
      if (job.status === 'succeeded' && job.result) {
        const data = await loadImageByUrl(job.result.imageUrl, { storage: this.deps.storage, assetsDir: this.deps.config.assetsDir })
        await api.sendPhoto(chatId, data, `${job.snapshot.product.name} · ${job.snapshot.fabric.name}`).catch(() => undefined)
        return
      }
      if (job.status === 'failed') {
        await api.sendMessage(chatId, `ساخت تصویر ناموفق بود: ${job.error?.message ?? 'خطا'}`).catch(() => undefined)
        return
      }
      if (Date.now() - started > JOB_WATCH_MS) {
        await api.sendMessage(chatId, 'ساخت تصویر بیش از حد طول کشید؛ نتیجه را در پنل (پروژه‌های طراحی) ببینید.').catch(() => undefined)
        return
      }
      const t = setTimeout(() => { this.watchers.delete(t); void tick() }, 2000)
      t.unref?.()
      this.watchers.add(t)
    }
    void tick()
  }

  private unwrap(r: { status: number; body: unknown }) {
    if (r.status >= 400) {
      const msg = (r.body as { error?: { message?: string } })?.error?.message
      throw new Error(msg ?? `خطای ${r.status}`)
    }
    return r.body
  }
}

/** Telegram's limit is 4096 characters per message; long answers go in parts, cut at line breaks. */
export function chunks(text: string, max = 3800): string[] {
  const out: string[] = []
  let rest = text
  while (rest.length > max) {
    const cut = rest.lastIndexOf('\n', max) > max * 0.5 ? rest.lastIndexOf('\n', max) : max
    out.push(rest.slice(0, cut))
    rest = rest.slice(cut).replace(/^\n/, '')
  }
  if (rest) out.push(rest)
  return out
}
