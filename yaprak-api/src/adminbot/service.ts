import { createHash, randomBytes, randomUUID } from 'node:crypto'
import sharp from 'sharp'
import type { Config } from '../config'
import type { AdminUser, Upload } from '../contracts'
import type { Db } from '../db/store'
import type { JobService } from '../generation/service'
import { badRequest, notFound } from '../lib/errors'
import { normalizeUpload } from '../lib/image'
import { decryptSecret, encryptSecret } from '../messaging/secret'
import { botModel } from './models'
import { OpenRouterError } from '../openrouter/errors'
import type { SettingsService } from '../settings'
import { loadImageByUrl } from '../storage'
import type { Storage } from '../storage'
import { runAgent, systemPrompt } from './agent'
import type { AgentLlm } from './agent'
import { BotApi, BotApiError, DEFAULT_BASE } from './botapi'
import type { BotApiOptions, BotChannel, BotMessage, BotUpdate } from './botapi'
import { BOT_COMMANDS, MENU_ROWS, customerSearch, menuView, routeOfLabel } from './menu'
import type { MenuCtx, MenuView } from './menu'
import { TOOLS } from './tools'
import type { InternalApi, ToolHost } from './tools'
import type { AdminBotConfig, AdminBotLink, AdminBotPending, AdminBotReminder, AdminBotThread } from './types'
import { atTehran, faMoment, nextDue, tehran } from './time'
import type { BotLocal } from './tools'

export const DEFAULT_ADMIN_MODEL = 'anthropic/claude-sonnet-5.5'
export const ADMIN_BOT_CHANNELS: BotChannel[] = ['telegram', 'bale']

const CODE_TTL_MS = 15 * 60_000
const PENDING_TTL_MS = 30 * 60_000
const HISTORY_TURNS = 16
const JOB_WATCH_MS = 6 * 60_000
const sha = (s: string) => createHash('sha256').update(s).digest('hex')
const iso = () => new Date().toISOString()

const HELP = `من دستیار هوشمند یاپراک هستم. برای دیدن کارها، گزارش‌ها و فهرست‌ها از منوی پایین صفحه استفاده کنید؛ سریع است و اعتبار هوش مصنوعی مصرف نمی‌کند.

هر سؤال دیگری هم دارید بپرسید یا کاری بخواهید، مثلاً:
• «امروز چه کارهایی مونده؟»
• «امروز چند مشتری جدید داشتیم؟»
• «پروندهٔ خانم احمدی رو بیار»
• «پارچه‌های طوسی رو نشونم بده»
• عکس اتاق بفرستید و بنویسید: «مبل چیلان با پارچهٔ ۸۵۴۳ بساز»
• «یه کپشن اینستاگرام برای مبل لانا بنویس»
• «شنبه ساعت ۱۰ یادم بنداز به خانم احمدی زنگ بزنم»
• «یادت باشه تأمین‌کنندهٔ پارچه‌های مخمل آقای رضاییه»
• «هر روز ساعت ۹ گزارش صبح بفرست» · «رزرو و مشتری تازه رو خبرم کن»
• «به سارا تو واتس‌اپ بگو پیش‌فاکتورش آماده‌ست»

فرمان‌ها:
/menu منوی اصلی
/brief گزارش همین حالا
/reminders یادآوری‌ها
/memory چیزهایی که به خاطر سپرده‌ام
/new شروع گفتگوی تازه
/help همین راهنما`

const MENU_FAILED = 'الان نتوانستم این فهرست را بیاورم. چند لحظهٔ دیگر دوباره امتحان کنید.'

const REPEAT_FA: Record<string, string> = { daily: 'هر روز', weekly: 'هر هفته', monthly: 'هر ماه' }
const MAX_MEMORIES = 150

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
  private clock?: NodeJS.Timeout
  /** A slow route can make one pass of the clock outlast the next; a second pass would send the same things again. */
  private ticking = false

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
    // Telegram without its own relay uses the one set for OpenRouter (the same Worker forwards both)
    const shared = c.id === 'telegram' && !c.relayUrl ? this.deps.settings.effective().openrouter : undefined
    const opts: BotApiOptions = { token, baseUrl: c.relayUrl || shared?.relayUrl || DEFAULT_BASE[c.id], relayKey: this.secret(c.relayKeyEnc) ?? shared?.relayKey }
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
      if (patch.model && !botModel(patch.model)) throw badRequest('INVALID_MODEL', 'این مدل در فهرست نیست.')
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
    const db = this.deps.db
    const link = db.adminBotLinks.get(id)
    if (!link || !db.adminBotLinks.remove(id)) throw notFound('اتصال پیدا نشد.')
    // nothing goes to this chat any more: its reminders move to the manager's other chat, or end with the link
    const other = db.adminBotLinks.find((l) => l.adminId === link.adminId)
    for (const r of db.adminBotReminders.filter((x) => x.channel === link.channel && x.chatId === link.chatId)) {
      if (other) db.adminBotReminders.upsert({ ...r, channel: other.channel, chatId: other.chatId })
      else db.adminBotReminders.remove(r.id)
    }
    return { ok: true }
  }

  /* ---------- polling ---------- */

  start() {
    if (!this.deps.poll) return
    for (const id of ADMIN_BOT_CHANNELS) {
      const c = this.config(id)
      if (c.enabled) this.startLoop(c)
    }
    // reminders, the morning report and notices are checked twice a minute
    this.clock = setInterval(() => void this.tick().catch(() => undefined), 30_000)
    this.clock.unref?.()
  }

  stop() {
    if (this.clock) clearInterval(this.clock)
    for (const id of [...this.loops.keys()]) this.stopLoop(id)
    for (const t of this.watchers) clearTimeout(t)
    this.watchers.clear()
  }

  /** Waits, but wakes at once when the loop is stopped (a setting changed, the server shuts down). */
  private async sleep(state: { stop: boolean }, ms: number) {
    const until = Date.now() + ms
    while (!state.stop && Date.now() < until) await new Promise((r) => setTimeout(r, Math.min(1000, until - Date.now())))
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
    void api.setCommands(BOT_COMMANDS).catch(() => undefined)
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
          // a refused token is checked again every five minutes instead of stopping the bot until the server restarts
          // (a token fixed in BotFather, or a refusal that was really a route problem, then recovers by itself)
          const pause = e instanceof BotApiError && e.code === 'INVALID_TOKEN' ? 5 * 60_000 : e instanceof BotApiError && e.retryAfterSeconds ? e.retryAfterSeconds * 1000 : wait
          await this.sleep(state, pause)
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
    if (/^\/help\b/.test(text)) { await api.sendMenu(chatId, HELP, MENU_ROWS); return }
    if (/^\/menu\b/.test(text)) { await api.sendMenu(chatId, 'از منوی پایین صفحه انتخاب کنید.', MENU_ROWS); return }
    const route = routeOfLabel(text)
    if (route) { await this.openMenu(channel, api, chatId, user, route); return }
    if (/^\/brief\b/.test(text)) { await api.sendChatAction(chatId, 'typing'); await api.sendMessage(chatId, await this.brief(user)); return }
    if (/^\/reminders\b/.test(text)) {
      const list = this.local(user, channel, chatId).reminders()
      await api.sendMessage(chatId, list.length ? `یادآوری‌های پیش رو:\n${list.map((r) => `• ${r.when}: ${r.text}${r.repeat !== 'none' ? ` (${REPEAT_FA[r.repeat]})` : ''}`).join('\n')}` : 'یادآوری‌ای ندارید.')
      return
    }
    if (/^\/memory\b/.test(text)) {
      const list = this.memories(user.id)
      await api.sendMessage(chatId, list.length ? `چیزهایی که به خاطر سپرده‌ام:\n${list.map((m) => `• ${m.text}`).join('\n')}\n\nبرای پاک کردن، بگویید کدام را فراموش کنم.` : 'هنوز چیزی به خاطر نسپرده‌ام. هر وقت بگویید «یادت باشه…» نگهش می‌دارم.')
      return
    }
    if (m.voice) { await api.sendMessage(chatId, 'فعلاً پیام صوتی را نمی‌فهمم؛ لطفاً بنویسید.'); return }

    const thread = this.thread(channel, chatId)
    let imageDataUrl: string | undefined
    const fileId = m.photo?.length ? m.photo[m.photo.length - 1]!.file_id : m.document?.mime_type?.startsWith('image/') ? m.document.file_id : undefined
    if (thread.awaiting) {
      delete thread.awaiting
      this.deps.db.adminBotThreads.upsert({ ...thread, updatedAt: iso() })
      if (text && !fileId) {
        const view = await customerSearch(this.menuCtx(user, channel, chatId), text).catch(() => ({ text: MENU_FAILED }) as MenuView)
        await api.sendMessage(chatId, view.text, view.buttons)
        return
      }
    }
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
    const knownMemories = new Set(this.memories(user.id).map((x) => x.id))
    try {
      const turn = await runAgent({
        llm,
        system: systemPrompt({ managerName: user.name, memories: this.memories(user.id) }),
        history: thread.turns.slice(-HISTORY_TURNS),
        // a text-only model is told a photo arrived instead of being sent it
        user: { text: fileId ? `${userText}\n[The manager sent a photo; it is saved as the room photo for generate_preview.${botModel(model)?.vision === false ? ' You cannot see it with this model; ask what is in it if that matters.' : ''}]` : userText, imageDataUrl: botModel(model)?.vision === false ? undefined : imageDataUrl },
        host: this.host(channel, api, chatId, user, thread.photoId),
      })
      this.recordUsage(turn.costUsd, turn.unpriced)
      const answer = turn.text || (turn.proposals.length ? 'برای انجام، تأیید کنید:' : '…')
      for (const part of chunks(answer)) await api.sendMessage(chatId, part)
      for (const p of turn.proposals) {
        const pending: AdminBotPending = { id: randomBytes(6).toString('hex'), chatId, channel, adminId: user.id, tool: p.tool, args: p.args, summary: p.summary, photoId: thread.photoId, createdAt: iso(), expiresAt: new Date(Date.now() + PENDING_TTL_MS).toISOString() }
        this.deps.db.adminBotPending.upsert(pending)
        await api.sendMessage(chatId, p.summary, [[{ text: '✓ انجام بده', data: `ok:${pending.id}` }, { text: 'لغو', data: `no:${pending.id}` }]])
      }
      // the assistant saves memories without asking, so the manager sees each one and can take it back
      for (const saved of this.memories(user.id).filter((x) => !knownMemories.has(x.id))) await api.sendMessage(chatId, `🧠 به خاطر سپردم: ${saved.text}`, [[{ text: 'فراموش کن', data: `mf:${saved.id}` }]])
      thread.turns.push({ role: 'user', text: fileId ? `[عکس] ${userText}` : userText, at: iso() }, { role: 'assistant', text: answer, at: iso() })
    } catch (e) {
      await api.sendMessage(chatId, failureText(e))
    } finally {
      clearInterval(typing)
      thread.turns = thread.turns.slice(-HISTORY_TURNS * 2)
      thread.updatedAt = iso()
      this.deps.db.adminBotThreads.upsert(thread)
    }
  }

  private async onStart(channel: BotChannel, api: BotApi, m: BotMessage, code?: string) {
    const chatId = String(m.chat.id)
    if (this.owner(channel, chatId)) { await api.sendMenu(chatId, `خوش برگشتید!\n\n${HELP}`, MENU_ROWS); return }
    const found = code ? this.deps.db.adminBotCodes.find((c) => c.hash === sha(code) && !c.usedAt && Date.parse(c.expiresAt) > Date.now()) : undefined
    const user = found ? this.deps.db.users.get(found.adminId) : undefined
    if (!found || !user || user.active === false || user.role !== 'admin') {
      await api.sendMessage(chatId, 'کد اتصال معتبر نیست یا منقضی شده. از پنل یاپراک کد تازه بگیرید.')
      return
    }
    this.deps.db.adminBotCodes.upsert({ ...found, usedAt: iso() })
    const name = [m.from?.first_name, m.from?.last_name].filter(Boolean).join(' ') || undefined
    this.deps.db.adminBotLinks.upsert({ id: randomUUID(), channel, chatId, adminId: user.id, username: m.from?.username, displayName: name, linkedAt: iso(), lastSeenAt: iso() })
    await api.sendMenu(chatId, `سلام ${user.name}! حساب شما وصل شد.\n\n${HELP}`, MENU_ROWS)
  }

  private async onButton(channel: BotChannel, api: BotApi, q: NonNullable<BotUpdate['callback_query']>) {
    const chatId = String(q.message?.chat.id ?? q.from.id)
    const [verb, id] = (q.data ?? '').split(':')
    const user = this.owner(channel, chatId)
    if (user && verb === 'm') return this.onMenuButton(channel, api, q, chatId, user)
    if (user && verb === 'mf' && id) {
      const forgotten = this.local(user, channel, chatId).forget(id)
      await api.answerCallback(q.id, forgotten ? 'فراموش شد' : 'پیدا نشد')
      if (forgotten && q.message) await api.editMessageText(chatId, q.message.message_id, '🧠 فراموش شد.').catch(() => undefined)
      return
    }
    if (user && id && (verb === 'rd' || verb === 'rs' || verb === 'rt')) return this.onReminderButton(api, q, chatId, user, verb, id)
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
      const out = (await tool!.run(p.args, this.host(channel, api, chatId, user, p.photoId ?? thread.photoId))) as { error?: string; started?: boolean }
      if (out?.error) throw new Error(out.error)
      await edit(`${p.summary}\n\n✓ ${out?.started ? 'شروع شد؛ تصویر آماده که شد همین‌جا می‌فرستم.' : 'انجام شد'}`)
      thread.turns.push({ role: 'assistant', text: `(انجام شد: ${p.summary})`, at: iso() })
      this.deps.db.adminBotThreads.upsert(thread)
    } catch (e) {
      // it did not happen, so the same button can try again until the request expires
      this.deps.db.adminBotPending.upsert({ ...p, doneAt: undefined })
      const failed = `${p.summary}\n\n✕ انجام نشد: ${e instanceof Error ? e.message.slice(0, 200) : 'خطا'}`
      if (q.message) await api.editMessageText(chatId, q.message.message_id, failed, [[{ text: 'دوباره امتحان کن', data: `ok:${p.id}` }, { text: 'لغو', data: `no:${p.id}` }]]).catch(() => undefined)
    }
  }

  /* ---------- the menu (no AI involved) ---------- */

  private menuCtx(user: AdminUser, channel: BotChannel, chatId: string): MenuCtx {
    return {
      api: {
        get: async (path) => this.unwrap(await this.deps.callApi(user.id, 'GET', path)),
        send: async (method, path, body) => this.unwrap(await this.deps.callApi(user.id, method, path, body)),
      },
      bot: this.local(user, channel, chatId),
      brief: () => this.brief(user),
      usage: (days) => this.usage(days),
      userName: (id) => this.deps.db.users.get(id)?.name,
    }
  }

  /** Builds one screen of the menu, remembers whether it asked a question, and never throws. */
  private async menuScreen(channel: BotChannel, chatId: string, user: AdminUser, route: string): Promise<MenuView> {
    const view = await menuView(route, this.menuCtx(user, channel, chatId)).catch((): MenuView => ({ text: MENU_FAILED }))
    const thread = this.thread(channel, chatId)
    if (thread.awaiting !== view.awaiting) {
      const { awaiting: _old, ...rest } = thread
      this.deps.db.adminBotThreads.upsert({ ...rest, ...(view.awaiting ? { awaiting: view.awaiting } : {}), updatedAt: iso() })
    }
    return view
  }

  private async openMenu(channel: BotChannel, api: BotApi, chatId: string, user: AdminUser, route: string) {
    const view = await this.menuScreen(channel, chatId, user, route)
    await api.sendMessage(chatId, view.text, view.buttons)
  }

  /** A button inside a menu message replaces that message, so the chat does not fill up with old lists. */
  private async onMenuButton(channel: BotChannel, api: BotApi, q: NonNullable<BotUpdate['callback_query']>, chatId: string, user: AdminUser) {
    await api.answerCallback(q.id)
    const view = await this.menuScreen(channel, chatId, user, (q.data ?? '').slice(2))
    if (!q.message) { await api.sendMessage(chatId, view.text, view.buttons); return }
    await api.editMessageText(chatId, q.message.message_id, view.text, view.buttons).catch(async (e) => {
      // the same screen pressed again is not an error; anything else (a message too old to edit) comes as a new one
      if (!(e instanceof BotApiError && /not modified/i.test(e.message))) await api.sendMessage(chatId, view.text, view.buttons)
    })
  }

  /* ---------- what the AI costs ---------- */

  private recordUsage(costUsd: number, unpriced: boolean) {
    const id = tehran(new Date()).day
    const old = this.deps.db.adminBotUsage.get(id)
    this.deps.db.adminBotUsage.upsert({ id, costUsd: (old?.costUsd ?? 0) + costUsd, turns: (old?.turns ?? 0) + 1, unpriced: (old?.unpriced ?? 0) + (unpriced ? 1 : 0) })
  }

  /** The AI answers of the last `days` Tehran days, today included. */
  usage(days: number, now = new Date()) {
    const from = tehran(new Date(now.getTime() - (days - 1) * 86_400_000)).day
    const rows = this.deps.db.adminBotUsage.filter((u) => u.id >= from)
    return { costUsd: rows.reduce((a, u) => a + u.costUsd, 0), turns: rows.reduce((a, u) => a + u.turns, 0), unpriced: rows.reduce((a, u) => a + u.unpriced, 0) }
  }

  /* ---------- memory, reminders, report, notices ---------- */

  memories(adminId: string) {
    return this.deps.db.adminBotMemory.filter((m) => m.adminId === adminId).sort((a, b) => a.createdAt.localeCompare(b.createdAt)).map((m) => ({ id: m.id, text: m.text, createdAt: m.createdAt }))
  }

  /** The assistant's notebook for one manager in one chat. */
  private local(user: AdminUser, channel: BotChannel, chatId: string): BotLocal {
    const db = this.deps.db
    const linkOf = () => db.adminBotLinks.find((l) => l.channel === channel && l.chatId === chatId)
    return {
      remember: (text) => {
        const mine = this.memories(user.id)
        // the oldest fall off past the limit; the same sentence is not stored twice
        const same = mine.find((m) => m.text === text)
        if (same) return { id: same.id }
        for (const old of mine.slice(0, Math.max(0, mine.length - MAX_MEMORIES + 1))) db.adminBotMemory.remove(old.id)
        const id = `m${randomBytes(3).toString('hex')}`
        db.adminBotMemory.upsert({ id, adminId: user.id, text, createdAt: iso() })
        return { id }
      },
      forget: (id) => {
        const m = db.adminBotMemory.get(id)
        return Boolean(m && m.adminId === user.id && db.adminBotMemory.remove(id))
      },
      memories: () => this.memories(user.id),
      addReminder: ({ at, text, repeat, customerId }) => {
        const r: AdminBotReminder = { id: `r${randomBytes(3).toString('hex')}`, adminId: user.id, channel, chatId, text, dueAt: at.toISOString(), repeat, customerId, createdAt: iso() }
        db.adminBotReminders.upsert(r)
        return { id: r.id, when: faMoment(at) }
      },
      reminders: () => db.adminBotReminders.filter((r) => r.adminId === user.id && !r.done).sort((a, b) => a.dueAt.localeCompare(b.dueAt)).map((r) => ({ id: r.id, text: r.text, when: faMoment(new Date(r.dueAt)), repeat: r.repeat, customerId: r.customerId })),
      cancelReminder: (id) => {
        const r = db.adminBotReminders.get(id)
        return Boolean(r && r.adminId === user.id && db.adminBotReminders.remove(id))
      },
      setBrief: (time) => {
        const l = linkOf()
        if (l) db.adminBotLinks.upsert({ ...l, briefTime: time ?? undefined, lastBriefDay: time && time <= tehran(new Date()).hm ? tehran(new Date()).day : l.lastBriefDay })
      },
      setAlerts: (on) => {
        const l = linkOf()
        // customers already waiting are not news when the switch goes on
        if (l) db.adminBotLinks.upsert({ ...l, alerts: on, alertCursor: iso(), alertSeen: db.conversations.filter((c) => c.status === 'waiting_human').map((c) => c.id) })
      },
      schedule: () => {
        const l = linkOf()
        return { briefTime: l?.briefTime ?? null, alerts: Boolean(l?.alerts) }
      },
    }
  }

  private async onReminderButton(api: BotApi, q: NonNullable<BotUpdate['callback_query']>, chatId: string, user: AdminUser, verb: string, id: string) {
    const r = this.deps.db.adminBotReminders.get(id)
    if (!r || r.adminId !== user.id) { await api.answerCallback(q.id, 'این یادآوری پیدا نشد.'); return }
    const edit = (t: string) => (q.message ? api.editMessageText(chatId, q.message.message_id, t).catch(() => undefined) : Promise.resolve())
    if (verb === 'rd') {
      if (r.repeat === 'none') this.deps.db.adminBotReminders.upsert({ ...r, done: true })
      await api.answerCallback(q.id, 'عالی!')
      await edit(`⏰ ${r.text}\n\n✓ انجام شد`)
      return
    }
    // snoozing makes a one-off copy (a repeating reminder keeps its own rhythm)
    const due = verb === 'rs' ? new Date(Date.now() + 60 * 60_000) : atTehran(tehran(new Date(Date.now() + 24 * 3600_000)).day, '09:00')
    const copy: AdminBotReminder = { ...r, id: r.repeat === 'none' ? r.id : `r${randomBytes(3).toString('hex')}`, repeat: 'none', dueAt: due.toISOString(), done: false, sentAt: undefined, createdAt: r.repeat === 'none' ? r.createdAt : iso() }
    this.deps.db.adminBotReminders.upsert(copy)
    await api.answerCallback(q.id, 'باشه')
    await edit(`⏰ ${r.text}\n\n↻ دوباره ${faMoment(due)}`)
  }

  /** Sends what is due: reminders, the morning report, notices. Runs every 30 seconds; exposed for tests. */
  async tick(now = new Date()) {
    if (this.ticking) return
    this.ticking = true
    try {
      await this.sendDue(now)
    } finally {
      this.ticking = false
    }
  }

  private async sendDue(now: Date) {
    const db = this.deps.db
    const apis = new Map<BotChannel, BotApi | null>()
    const apiFor = (ch: BotChannel) => {
      if (!apis.has(ch)) { const c = this.config(ch); apis.set(ch, c.enabled ? this.api(c) : null) }
      return apis.get(ch) ?? null
    }

    for (const r of db.adminBotReminders.filter((x) => !x.done && Date.parse(x.dueAt) <= now.getTime())) {
      const api = apiFor(r.channel)
      const user = db.users.get(r.adminId)
      if (!api || !user || user.role !== 'admin' || user.active === false) continue
      // a chat that was unlinked gets nothing, least of all a customer's name and number
      if (!db.adminBotLinks.find((l) => l.channel === r.channel && l.chatId === r.chatId && l.adminId === r.adminId)) continue
      const who = r.customerId ? db.customers.get(r.customerId) : undefined
      const sent = await api.sendMessage(r.chatId, `⏰ یادآوری: ${r.text}${who ? `\n(${who.name}${who.mobile ? ` · ${who.mobile}` : ''})` : ''}`, [[{ text: '✓ انجام شد', data: `rd:${r.id}` }, { text: 'یک ساعت دیگر', data: `rs:${r.id}` }, { text: 'فردا', data: `rt:${r.id}` }]]).catch(() => null)
      if (!sent) continue
      if (r.repeat === 'none') db.adminBotReminders.upsert({ ...r, sentAt: now.toISOString(), done: true })
      else db.adminBotReminders.upsert({ ...r, sentAt: now.toISOString(), dueAt: nextDue(new Date(r.dueAt), r.repeat, now).toISOString() })
    }
    // finished one-off reminders are kept a month for the panel's list
    for (const r of db.adminBotReminders.filter((x) => Boolean(x.done) && Date.parse(x.sentAt ?? x.dueAt) < now.getTime() - 30 * 86_400_000)) db.adminBotReminders.remove(r.id)
    // proposals nobody answered are of no use a day after they expire
    for (const p of db.adminBotPending.filter((x) => Date.parse(x.expiresAt) < now.getTime() - 86_400_000)) db.adminBotPending.remove(p.id)

    const { day, hm } = tehran(now)
    for (const link of db.adminBotLinks.list()) {
      const api = apiFor(link.channel)
      const user = db.users.get(link.adminId)
      if (!api || !user || user.role !== 'admin' || user.active === false) continue
      if (link.briefTime && hm >= link.briefTime && link.lastBriefDay !== day) {
        // marked only once it has gone, so a dropped route means another try at the next check instead of no report
        const sent = await this.brief(user, now).then((text) => api.sendMessage(link.chatId, text)).catch(() => null)
        if (sent) db.adminBotLinks.upsert({ ...db.adminBotLinks.get(link.id)!, lastBriefDay: day })
      }
      if (link.alerts) await this.notices(api, db.adminBotLinks.get(link.id)!, now)
    }
  }

  /** The morning report: plain facts from the records, no AI involved (cheap and always the same shape). */
  async brief(user: AdminUser, now = new Date()): Promise<string> {
    const get = async <T>(path: string) => this.unwrap(await this.deps.callApi(user.id, 'GET', path)) as T
    const fa = (n: number) => new Intl.NumberFormat('fa-IR').format(n)
    const lines = [`☀️ گزارش ${new Intl.DateTimeFormat('fa-IR-u-ca-persian', { timeZone: 'Asia/Tehran', weekday: 'long', day: 'numeric', month: 'long' }).format(now)}`]
    try {
      const dash = await get<{ kpis?: { id: string; label: string; value: number; unit?: string }[] }>('/api/admin/dashboard?days=1')
      const k = (dash.kpis ?? []).filter((x) => ['new', 'done', 'booking', 'sales', 'hot'].includes(x.id))
      if (k.length) lines.push('', 'در ۲۴ ساعت گذشته:', ...k.map((x) => `• ${x.label}: ${fa(x.value)}${x.unit ? ` ${x.unit}` : ''}`))
    } catch { /* section skipped */ }
    const today = tehran(now).day
    const bookings = this.deps.db.bookings.filter((b) => b.date === today && (b.status === 'requested' || b.status === 'confirmed')).sort((a, b) => a.time.localeCompare(b.time))
    if (bookings.length) lines.push('', 'مشاوره‌های امروز:', ...bookings.map((b) => `• ${b.time.replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[+d]!)} ${b.name}${b.topic ? ` · ${b.topic}` : ''}${b.status === 'requested' ? ' (تأیید نشده)' : ''}`))
    try {
      const inbox = await get<{ items?: { severity: string; title: string; detail: string }[] } | { severity: string; title: string; detail: string }[]>('/api/admin/ops/inbox')
      const items = (Array.isArray(inbox) ? inbox : inbox.items ?? []).filter((i) => i.severity !== 'info').slice(0, 6)
      if (items.length) lines.push('', 'کارهایی که منتظر شماست:', ...items.map((i) => `• ${i.title}`))
    } catch { /* section skipped */ }
    const end = atTehran(today, '23:59').getTime()
    const rem = this.deps.db.adminBotReminders.filter((r) => r.adminId === user.id && !r.done && Date.parse(r.dueAt) <= end).sort((a, b) => a.dueAt.localeCompare(b.dueAt))
    if (rem.length) lines.push('', 'یادآوری‌های امروز:', ...rem.map((r) => `• ${faMoment(new Date(r.dueAt)).split('، ').pop()}: ${r.text}`))
    if (lines.length === 1) lines.push('', 'خبر تازه‌ای نیست؛ روز خوبی داشته باشید.')
    return lines.join('\n')
  }

  /** Instant notices since the last check: bookings, sign-ups, accepted quotes, customers waiting for a person. */
  private async notices(api: BotApi, link: AdminBotLink, now: Date) {
    const db = this.deps.db
    const since = link.alertCursor ?? now.toISOString()
    const after = (t?: string) => Boolean(t && t > since && t <= now.toISOString())
    const out: string[] = []
    for (const b of db.bookings.filter((x) => after(x.createdAt))) out.push(`📅 درخواست مشاورهٔ تازه: ${b.name} · ${faMoment(atTehran(b.date, b.time))}${b.topic ? ` · ${b.topic}` : ''}`)
    for (const c of db.customers.filter((x) => after(x.createdAt) && !x.lead)) out.push(`👤 مشتری تازه ثبت‌نام کرد: ${c.name || c.mobile}${c.city ? ` از ${c.city}` : ''}`)
    for (const q of db.quotes.filter((x) => x.status === 'accepted' && after(x.decidedAt))) out.push(`✅ پیش‌فاکتور پذیرفته شد: ${q.customer.name} · ${new Intl.NumberFormat('fa-IR').format(Math.round(q.totals.total / 10))} تومان`)
    const seen = new Set(link.alertSeen ?? [])
    const waiting = db.conversations.filter((c) => c.status === 'waiting_human')
    for (const c of waiting.filter((x) => !seen.has(x.id))) out.push(`💬 ${(c.customerId && db.customers.get(c.customerId)?.name) || 'یک مهمان'} در گفتگوی سایت منتظر پاسخ کارشناس است (تیکت ${c.ticketNo}).`)
    // several at once go together in as few messages as fit; the cursor moves only after they have gone, so a dropped
    // route delays the news instead of losing it
    try {
      for (const part of chunks(out.join('\n\n'))) await api.sendMessage(link.chatId, part)
    } catch {
      return
    }
    db.adminBotLinks.upsert({ ...link, alertCursor: now.toISOString(), alertSeen: waiting.map((c) => c.id).slice(-200) })
  }

  /** Addresses to measure from the panel's connection test (getMe of each configured bot, through its route). */
  probeTargets(): { id: string; label: string; url: string; headers?: Record<string, string> }[] {
    const out: { id: string; label: string; url: string; headers?: Record<string, string> }[] = []
    for (const id of ADMIN_BOT_CHANNELS) {
      const c = this.config(id)
      const token = this.secret(c.tokenEnc)
      if (!token) continue
      const shared = id === 'telegram' && !c.relayUrl ? this.deps.settings.effective().openrouter : undefined
      const base = c.relayUrl || shared?.relayUrl || DEFAULT_BASE[id]
      const key = this.secret(c.relayKeyEnc) ?? shared?.relayKey
      out.push({ id: `bot-${id}`, label: id === 'telegram' ? (base === DEFAULT_BASE.telegram ? 'ربات تلگرام (مستقیم)' : 'ربات تلگرام (از راه رله)') : 'ربات بله', url: `${base}/bot${token}/getMe`, headers: key ? { 'x-relay-key': key } : undefined })
    }
    return out
  }

  /** For the panel: what the assistant remembers and the reminders still to come. */
  notebook(adminId: string) {
    return {
      memories: this.memories(adminId),
      reminders: this.deps.db.adminBotReminders.filter((r) => r.adminId === adminId && !r.done).sort((a, b) => a.dueAt.localeCompare(b.dueAt)).map((r) => ({ id: r.id, text: r.text, dueAt: r.dueAt, repeat: r.repeat })),
      links: this.deps.db.adminBotLinks.filter((l) => l.adminId === adminId).map((l) => ({ id: l.id, channel: l.channel, briefTime: l.briefTime ?? null, alerts: Boolean(l.alerts) })),
    }
  }

  removeMemory(adminId: string, id: string) {
    const m = this.deps.db.adminBotMemory.get(id)
    if (!m || m.adminId !== adminId) throw notFound('پیدا نشد.')
    this.deps.db.adminBotMemory.remove(id)
    return { ok: true }
  }

  removeReminder(adminId: string, id: string) {
    const r = this.deps.db.adminBotReminders.get(id)
    if (!r || r.adminId !== adminId) throw notFound('پیدا نشد.')
    this.deps.db.adminBotReminders.remove(id)
    return { ok: true }
  }

  /** The morning report time and the notices, from the panel (applies to every chat of this manager). */
  setSchedule(adminId: string, patch: { briefTime?: string | null; alerts?: boolean }) {
    for (const l of this.deps.db.adminBotLinks.filter((x) => x.adminId === adminId)) {
      const next = { ...l }
      if (patch.briefTime !== undefined) {
        next.briefTime = patch.briefTime ?? undefined
        const t = tehran(new Date())
        if (patch.briefTime && patch.briefTime <= t.hm) next.lastBriefDay = t.day
      }
      if (patch.alerts !== undefined) { next.alerts = patch.alerts; next.alertCursor = iso(); next.alertSeen = this.deps.db.conversations.filter((c) => c.status === 'waiting_human').map((c) => c.id) }
      this.deps.db.adminBotLinks.upsert(next)
    }
    return this.notebook(adminId)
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
    const models = fallback && fallback !== model ? [model, fallback] : [model]
    return { chat: ({ messages, tools }) => withRetry(() => client.chatWithTools({ models, messages, tools })) }
  }

  private host(channel: BotChannel, api: BotApi, chatId: string, user: AdminUser, photoId?: string): ToolHost {
    const call: InternalApi = {
      get: async (path) => this.unwrap(await this.deps.callApi(user.id, 'GET', path)),
      send: async (method, path, body) => this.unwrap(await this.deps.callApi(user.id, method, path, body)),
    }
    const assets = { storage: this.deps.storage, assetsDir: this.deps.config.assetsDir }
    return {
      api: call,
      bot: this.local(user, channel, chatId),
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
        const job = this.deps.jobs.create(clientId, { action: 'place', roomPhotoId: roomId, productId, fabricId, notes }, undefined, customerId, { staff: true })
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
        const caption = `${job.snapshot.product.name} · ${job.snapshot.fabric.name}`
        try {
          const full = await loadImageByUrl(job.result.imageUrl, { storage: this.deps.storage, assetsDir: this.deps.config.assetsDir })
          // a lighter copy for the chat (the messenger compresses photos anyway): a quicker upload on a slow route
          const data = await sharp(full).resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 85 }).toBuffer().catch(() => full)
          await api.sendPhoto(chatId, data, caption)
        } catch {
          // the picture is made and saved; only sending it failed, so say where it is instead of staying silent
          await api.sendMessage(chatId, `تصویر «${caption}» ساخته شد، اما ارسالش در پیام‌رسان ناموفق بود. آن را در پنل (پروژه‌های طراحی) ببینید.`).catch(() => undefined)
        }
        return
      }
      if (job.status === 'failed') {
        // the manager also gets the technical reason (route, relay, credit...), which the customer never sees
        const why = job.error?.detail ? `\nجزئیات: ${job.error.detail.slice(0, 300)}` : ''
        await api.sendMessage(chatId, `ساخت تصویر ناموفق بود: ${job.error?.message ?? 'خطا'}${why}`).catch(() => undefined)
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

/** Three tries with a short wait for what a retry can fix (a dropped or filtered connection, a busy model). */
export async function withRetry<T>(fn: () => Promise<T>, waits = [1500, 4000]): Promise<T> {
  for (let i = 0; ; i++) {
    try {
      return await fn()
    } catch (e) {
      if (!(e instanceof OpenRouterError) || !e.retryable || i >= waits.length) throw e
      await new Promise((r) => setTimeout(r, e.retryAfterMs ?? waits[i]))
    }
  }
}

/** The manager reads what went wrong in words, not an HTTP code. */
export function failureText(e: unknown): string {
  if (e instanceof OpenRouterError) {
    if (e.kind === 'RELAY') return 'رله کلید را نپذیرفت؛ کلید رله در پنل با RELAY_KEY در کلادفلر یکی نیست.'
    if (e.kind === 'UNAVAILABLE' || e.kind === 'TIMEOUT' || e.kind === 'ROUTE') return 'ارتباط سرور با سرویس هوش مصنوعی برقرار نشد (سه بار امتحان کردم). اگر تکرار می‌شود، در پنل «تنظیمات › مدل‌ها و پرامپت» رلهٔ خارج از ایران را فعال کنید. پیامتان را دوباره بفرستید.'
    if (e.kind === 'RATE_LIMIT') return 'سرویس هوش مصنوعی الان شلوغ است؛ یک دقیقهٔ دیگر دوباره بفرستید.'
    if (e.kind === 'QUOTA') return 'اعتبار حساب OpenRouter تمام شده یا به سقف رسیده است.'
    if (e.kind === 'AUTH') return 'کلید OpenRouter پذیرفته نشد؛ آن را در تنظیمات پنل بررسی کنید.'
  }
  return `الان نتوانستم پاسخ بدهم (${e instanceof Error ? e.message.slice(0, 120) : 'خطا'}). چند لحظهٔ دیگر دوباره بپرسید.`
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
