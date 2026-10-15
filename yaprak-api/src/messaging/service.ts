import { createHash, randomBytes, randomUUID } from 'node:crypto'
import type { Config } from '../config'
import type { GenerationJob } from '../contracts'
import type { Db } from '../db/store'
import { badRequest } from '../lib/errors'
import { loadImageByUrl } from '../storage'
import type { Storage } from '../storage'
import { BaleAdapter } from './adapters/bale.adapter'
import { decryptSecret, encryptSecret } from './secret'
import { ChannelError } from './types'
import type { BotUpdate, ChannelAdapter, ChannelConfig, ChannelId, ChannelIdentity, InlineButton, LinkToken } from './types'

const LINK_TTL_MS = 15 * 60_000
/** A preview finished this recently is still sent when the customer links the bot a moment later. */
const RECENT_RESULT_MS = 60 * 60_000

export const DEFAULT_WELCOME = 'سلام {name}! به ربات یاپراک خوش آمدید. از این به بعد پیش‌نمایش‌های اتاق شما با بالاترین کیفیت همین‌جا برایتان فرستاده می‌شود.'
export const DEFAULT_CONSENT = 'با فعال بودن خبرنامه، اخبار و پیشنهادهای یاپراک را در همین ربات دریافت می‌کنید. هر زمان با فرمان /stop آن را قطع می‌کنید.'

const sha = (s: string) => createHash('sha256').update(s).digest('hex')
const iso = () => new Date().toISOString()

export type AdapterFactory = (token: string, dryRun: boolean) => ChannelAdapter

export interface ChannelPatch {
  enabled?: boolean
  token?: string
  welcomeText?: string
  consentText?: string
  newsletterDefault?: boolean
  autoSendResults?: boolean
  modules?: Partial<ChannelConfig['modules']>
}

export interface MessagingDeps {
  db: Db
  config: Config
  storage: Storage
  /** Test hook: replaces the real Bale client. */
  adapterFactory?: AdapterFactory
}

/** One bot per messenger: links customers to chats, answers their commands and sends them their results. */
export class MessagingService {
  private readonly adapters = new Map<string, ChannelAdapter>()

  constructor(private readonly deps: MessagingDeps) {}

  /* ---------- configuration (admin) ---------- */

  config(id: ChannelId = 'bale'): ChannelConfig {
    const found = this.deps.db.channels.get(id)
    if (found) return found
    return this.deps.db.channels.upsert({
      id,
      enabled: false,
      webhookSecret: randomBytes(18).toString('base64url'),
      welcomeText: DEFAULT_WELCOME,
      consentText: DEFAULT_CONSENT,
      newsletterDefault: false,
      autoSendResults: true,
      modules: { results: true, newsletter: true },
      updatedAt: iso(),
    })
  }

  private secretKey(): string {
    return this.deps.config.MESSAGING_SECRET_KEY ?? this.deps.config.JWT_SECRET
  }

  private token(c: ChannelConfig): string | undefined {
    return c.tokenEnc ? decryptSecret(c.tokenEnc, this.secretKey()) : undefined
  }

  /** The client for a channel, or null when no (readable) token is saved. One instance per token so a dry run keeps its outbox. */
  adapter(id: ChannelId = 'bale'): ChannelAdapter | null {
    const token = this.token(this.config(id))
    if (!token) return null
    const dry = this.deps.config.messagingDryRun
    const k = `${id}:${token}:${dry}`
    let a = this.adapters.get(k)
    if (!a) {
      a = this.deps.adapterFactory ? this.deps.adapterFactory(token, dry) : new BaleAdapter(token, dry)
      this.adapters.set(k, a)
    }
    return a
  }

  /** What the admin panel sees: never the token itself. */
  adminView(id: ChannelId = 'bale') {
    const c = this.config(id)
    const mine = this.deps.db.identities.filter((i) => i.channel === id)
    return {
      id,
      enabled: c.enabled,
      hasToken: Boolean(c.tokenEnc),
      tokenReadable: c.tokenEnc ? Boolean(this.token(c)) : true,
      tokenHint: c.tokenHint ?? null,
      botUsername: c.botUsername ?? null,
      webhookUrl: c.webhookUrl ?? null,
      welcomeText: c.welcomeText,
      consentText: c.consentText,
      newsletterDefault: c.newsletterDefault,
      autoSendResults: c.autoSendResults,
      modules: c.modules,
      lastError: c.lastError ?? null,
      dryRun: this.deps.config.messagingDryRun,
      stats: {
        linked: mine.filter((i) => i.status === 'active').length,
        newsletter: mine.filter((i) => i.status === 'active' && i.newsletter).length,
        stopped: mine.filter((i) => i.status === 'stopped').length,
        blocked: mine.filter((i) => i.status === 'blocked').length,
      },
    }
  }

  save(patch: ChannelPatch, id: ChannelId = 'bale') {
    const c = this.config(id)
    const next: ChannelConfig = { ...c, updatedAt: iso() }
    if (patch.token !== undefined) {
      const token = patch.token.trim()
      next.tokenEnc = encryptSecret(token, this.secretKey())
      next.tokenHint = token.slice(-4)
      // a different bot: what we learned about the old one no longer applies
      next.botUsername = undefined
      next.webhookUrl = undefined
      next.enabled = false
      next.lastError = undefined
    }
    if (patch.enabled !== undefined) next.enabled = patch.enabled && Boolean(next.tokenEnc) && Boolean(next.botUsername)
    if (patch.welcomeText !== undefined) next.welcomeText = patch.welcomeText
    if (patch.consentText !== undefined) next.consentText = patch.consentText
    if (patch.newsletterDefault !== undefined) next.newsletterDefault = patch.newsletterDefault
    if (patch.autoSendResults !== undefined) next.autoSendResults = patch.autoSendResults
    if (patch.modules) next.modules = { ...next.modules, ...patch.modules }
    this.deps.db.channels.upsert(next)
    return this.adminView(id)
  }

  /** Checks the token with the messenger, learns the bot's username and points the messenger's webhook at us. */
  async connect(publicBase: string, id: ChannelId = 'bale') {
    const c = this.config(id)
    const adapter = this.adapter(id)
    if (!adapter) throw badRequest('NO_TOKEN', 'ابتدا توکن ربات را ذخیره کنید.')
    const base = (this.deps.config.PUBLIC_BASE_URL ?? publicBase).replace(/\/+$/, '')
    if (!adapter.dryRun && !base.startsWith('https://')) throw badRequest('HTTPS_REQUIRED', 'بله فقط به نشانی HTTPS وب‌هوک می‌فرستد. سایت باید با https باز شود.')
    try {
      const me = await adapter.getMe()
      const url = `${base}/api/bot/${id}/${c.webhookSecret}`
      await adapter.setWebhook(url)
      this.deps.db.channels.upsert({ ...c, botUsername: me.username, webhookUrl: url, enabled: true, lastError: undefined, updatedAt: iso() })
    } catch (e) {
      const message = e instanceof ChannelError ? e.message : 'اتصال انجام نشد.'
      this.deps.db.channels.upsert({ ...c, lastError: message, updatedAt: iso() })
      throw badRequest('CHANNEL_ERROR', message)
    }
    return this.adminView(id)
  }

  async disconnect(id: ChannelId = 'bale') {
    const c = this.config(id)
    try {
      await this.adapter(id)?.deleteWebhook()
    } catch {
      /* the saved state is what matters; the messenger drops an unreachable webhook by itself */
    }
    this.deps.db.channels.upsert({ ...c, enabled: false, webhookUrl: undefined, updatedAt: iso() })
    return this.adminView(id)
  }

  /** A real message to a chat the admin names, to prove the whole path works. */
  async sendTest(chatId: string, id: ChannelId = 'bale') {
    const adapter = this.adapter(id)
    if (!adapter) throw badRequest('NO_TOKEN', 'ابتدا توکن ربات را ذخیره کنید.')
    try {
      await adapter.sendText(chatId, 'این یک پیام آزمایشی از پنل مدیریت یاپراک است.')
    } catch (e) {
      throw badRequest('CHANNEL_ERROR', e instanceof ChannelError ? e.message : 'ارسال انجام نشد.')
    }
  }

  isLive(id: ChannelId = 'bale'): boolean {
    const c = this.config(id)
    return c.enabled && Boolean(c.botUsername) && Boolean(this.token(c))
  }

  /* ---------- the customer side ---------- */

  private identitiesOf(clientId: string, customerId?: string): ChannelIdentity[] {
    return this.deps.db.identities.filter((i) => i.clientId === clientId || (customerId !== undefined && i.customerId === customerId))
  }

  /** Where the customer stands: is the bot available, and which messengers are already linked. */
  status(clientId: string, customerId?: string) {
    const c = this.config()
    return {
      channels: [{ id: 'bale' as const, name: 'بله', available: this.isLive(), botUsername: c.botUsername ?? null }],
      identities: this.identitiesOf(clientId, customerId).map((i) => ({ id: i.id, channel: i.channel, username: i.username ?? null, status: i.status, newsletter: i.newsletter, linkedAt: i.linkedAt })),
      consentText: c.consentText,
      newsletterAvailable: c.modules.newsletter,
    }
  }

  /** A one-time link that opens the bot and ties that chat to this browser (or signed-in customer). */
  createLink(clientId: string, customerId: string | undefined, id: ChannelId = 'bale') {
    const c = this.config(id)
    if (!this.isLive(id)) throw badRequest('CHANNEL_OFF', 'ربات هنوز راه‌اندازی نشده است.')
    const token = randomBytes(15).toString('base64url')
    const now = Date.now()
    this.deps.db.linkTokens.upsert({ id: sha(token), channel: id, clientId, customerId, createdAt: new Date(now).toISOString(), expiresAt: new Date(now + LINK_TTL_MS).toISOString() })
    // old, unused tokens do not pile up
    for (const t of this.deps.db.linkTokens.filter((t) => Date.parse(t.expiresAt) < now - LINK_TTL_MS)) this.deps.db.linkTokens.remove(t.id)
    return { url: `https://ble.ir/${c.botUsername}?start=${token}`, expiresAt: new Date(now + LINK_TTL_MS).toISOString(), botUsername: c.botUsername! }
  }

  unlink(identityId: string, clientId: string, customerId?: string): boolean {
    const mine = this.identitiesOf(clientId, customerId).find((i) => i.id === identityId)
    return mine ? this.deps.db.identities.remove(mine.id) : false
  }

  setNewsletter(identityId: string, clientId: string, customerId: string | undefined, enabled: boolean): ChannelIdentity | undefined {
    const mine = this.identitiesOf(clientId, customerId).find((i) => i.id === identityId)
    return mine ? this.applyNewsletter(mine, enabled, 'site') : undefined
  }

  /** Saves the choice with when, where and under which wording it was made (the proof of consent). */
  private applyNewsletter(identity: ChannelIdentity, enabled: boolean, source: 'site' | 'bot'): ChannelIdentity {
    const next: ChannelIdentity = enabled
      ? { ...identity, newsletter: true, consentAt: iso(), consentWording: this.config().consentText, consentSource: source, consentRevokedAt: undefined }
      : { ...identity, newsletter: false, ...(identity.newsletter ? { consentRevokedAt: iso() } : {}) }
    return this.deps.db.identities.upsert(next)
  }

  /* ---------- the bot ---------- */

  private menu(identity: ChannelIdentity): InlineButton[][] {
    const c = this.config()
    const rows: InlineButton[][] = []
    if (c.modules.results) rows.push([{ text: 'آخرین پیش‌نمایش من', callbackData: 'results' }])
    if (c.modules.newsletter) rows.push([{ text: identity.newsletter ? 'قطع خبرنامه' : 'عضویت در خبرنامه', callbackData: identity.newsletter ? 'news:off' : 'news:on' }])
    return rows
  }

  private async say(identity: ChannelIdentity, text: string, buttons?: InlineButton[][]) {
    const adapter = this.adapter()
    if (!adapter) return
    try {
      await adapter.sendText(identity.chatId, text, buttons ? { buttons } : undefined)
    } catch (e) {
      this.noteFailure(identity, e)
    }
  }

  private noteFailure(identity: ChannelIdentity, e: unknown) {
    if (e instanceof ChannelError && e.code === 'BLOCKED') this.deps.db.identities.upsert({ ...identity, status: 'blocked' })
  }

  /** Called by the webhook route with whatever the messenger posted. Never throws: the messenger must always get an answer. */
  async handleUpdate(update: BotUpdate, id: ChannelId = 'bale'): Promise<void> {
    try {
      if (!this.isLive(id)) return
      if (update.callback_query) return await this.handleCallback(update.callback_query)
      const m = update.message
      const chatId = m?.chat?.id !== undefined ? String(m.chat.id) : undefined
      if (!m || !chatId || m.chat?.type === 'channel' || m.chat?.type === 'group' || m.chat?.type === 'supergroup' || typeof m.text !== 'string') return
      const from = m.from ?? {}
      const displayName = [from.first_name, (from as { last_name?: string }).last_name].filter(Boolean).join(' ') || undefined
      let identity = this.deps.db.identities.find((i) => i.channel === id && i.chatId === chatId)
      if (identity) identity = this.deps.db.identities.upsert({ ...identity, username: from.username ?? identity.username, displayName: displayName ?? identity.displayName, lastSeenAt: iso() })

      const [commandRaw, ...rest] = m.text.trim().split(/\s+/)
      const command = commandRaw.toLowerCase().replace(/@\w+$/, '')
      const arg = rest[0]

      if (command === '/start') {
        const linked = arg ? await this.bind(arg, chatId, { username: from.username, displayName }, id) : undefined
        const who = linked ?? identity
        if (who) {
          await this.say(who, this.config(id).welcomeText.replace('{name}', who.displayName ?? 'دوست عزیز'), this.menu(who))
          if (linked) await this.sendLatestFor(linked)
        } else {
          await this.replyTo(chatId, 'سلام! برای اتصال این ربات به پروژهٔ خود، از سایت یاپراک روی دکمهٔ «دریافت در بله» بزنید.')
        }
        return
      }
      if (!identity) return void (await this.replyTo(chatId, 'برای استفاده از ربات، ابتدا از سایت یاپراک روی دکمهٔ «دریافت در بله» بزنید.'))

      if (command === '/stop') {
        const next = this.applyNewsletter(identity, false, 'bot')
        await this.say(next, 'خبرنامه قطع شد. پیش‌نمایش‌های شما همچنان فرستاده می‌شود؛ برای قطع کامل پیام‌ها /leave را بفرستید.', this.menu(next))
      } else if (command === '/leave') {
        const next = this.deps.db.identities.upsert({ ...this.applyNewsletter(identity, false, 'bot'), status: 'stopped' })
        await this.say(next, 'ارتباط قطع شد و دیگر پیامی برایتان نمی‌فرستیم. هر زمان خواستید از سایت دوباره وصل شوید.')
      } else if (command === '/results') {
        await this.sendLatestFor(identity, true)
      } else {
        await this.say(identity, 'از دکمه‌های زیر استفاده کنید.', this.menu(identity))
      }
    } catch {
      /* a bad update must not break the webhook */
    }
  }

  private async replyTo(chatId: string, text: string) {
    try {
      await this.adapter()?.sendText(chatId, text)
    } catch {
      /* nothing to record: this chat is not linked */
    }
  }

  private async handleCallback(cb: NonNullable<BotUpdate['callback_query']>) {
    const chatId = cb.message?.chat?.id !== undefined ? String(cb.message.chat.id) : cb.from?.id !== undefined ? String(cb.from.id) : undefined
    const identity = chatId ? this.deps.db.identities.find((i) => i.channel === 'bale' && i.chatId === chatId) : undefined
    const adapter = this.adapter()
    if (cb.id) await adapter?.answerCallback(cb.id).catch(() => undefined)
    if (!identity || identity.status === 'stopped') return
    if (cb.data === 'news:on' || cb.data === 'news:off') {
      const next = this.applyNewsletter(identity, cb.data === 'news:on', 'bot')
      await this.say(next, next.newsletter ? 'خبرنامه فعال شد.' : 'خبرنامه قطع شد.', this.menu(next))
    } else if (cb.data === 'results') {
      await this.sendLatestFor(identity, true)
    }
  }

  /** Consumes a link token and ties the chat to the browser/customer that created it. */
  private async bind(token: string, chatId: string, who: { username?: string; displayName?: string }, id: ChannelId): Promise<ChannelIdentity | undefined> {
    const row = this.deps.db.linkTokens.get(sha(token))
    if (!row || row.channel !== id || row.usedAt || Date.parse(row.expiresAt) < Date.now()) return undefined
    const existing = this.deps.db.identities.find((i) => i.channel === id && i.chatId === chatId)
    const now = iso()
    const identity: ChannelIdentity = this.deps.db.identities.upsert({
      id: existing?.id ?? `idn_${randomUUID().slice(0, 12)}`,
      channel: id,
      chatId,
      username: who.username ?? existing?.username,
      displayName: who.displayName ?? existing?.displayName,
      clientId: row.clientId,
      customerId: row.customerId ?? existing?.customerId,
      status: 'active',
      // marketing messages are opt-in only: linking the bot never subscribes anyone, whatever the old "on by default" setting says
      newsletter: existing?.newsletter ?? false,
      consentAt: existing?.consentAt,
      consentWording: existing?.consentWording,
      consentSource: existing?.consentSource,
      consentRevokedAt: existing?.consentRevokedAt,
      linkedAt: existing?.linkedAt ?? now,
      lastSeenAt: now,
      lastSentAt: existing?.lastSentAt,
    })
    this.deps.db.linkTokens.upsert({ ...row, usedAt: now, identityId: identity.id } satisfies LinkToken)
    return identity
  }

  /* ---------- results ---------- */

  private latestJob(identity: ChannelIdentity, onlyRecent: boolean): GenerationJob | undefined {
    const since = Date.now() - RECENT_RESULT_MS
    return this.deps.db.generations
      .filter((j) => j.status === 'succeeded' && Boolean(j.result) && (Boolean(identity.customerId && j.customerId === identity.customerId) || Boolean(identity.clientId && j.clientId === identity.clientId)))
      .filter((j) => !onlyRecent || Date.parse(j.finishedAt ?? j.createdAt) >= since)
      .sort((a, b) => (b.finishedAt ?? b.createdAt).localeCompare(a.finishedAt ?? a.createdAt))[0]
  }

  /** Sends the newest finished preview: as a photo to look at, and as the original file so nothing is compressed. */
  async sendLatestFor(identity: ChannelIdentity, ask = false): Promise<void> {
    if (!this.config().modules.results) return
    const job = this.latestJob(identity, !ask)
    if (!job) {
      if (ask) await this.say(identity, 'هنوز پیش‌نمایشی برای شما ساخته نشده است. از سایت یاپراک یکی بسازید.')
      return
    }
    await this.sendResult(identity, job)
  }

  async sendResult(identity: ChannelIdentity, job: GenerationJob): Promise<void> {
    const adapter = this.adapter()
    if (!adapter || identity.status !== 'active' || !job.result) return
    try {
      const data = await loadImageByUrl(job.result.imageUrl, { storage: this.deps.storage, assetsDir: this.deps.config.assetsDir })
      const caption = `پیش‌نمایش ${job.snapshot.product.name} با پارچهٔ ${job.snapshot.fabric.name}`
      await adapter.sendPhoto(identity.chatId, { data, filename: `yaprak-${job.id}.jpg`, mime: 'image/jpeg' }, caption)
      await adapter.sendDocument(identity.chatId, { data, filename: `yaprak-${job.id}-full-quality.jpg`, mime: 'image/jpeg' }, 'فایل اصلی با کیفیت کامل (بدون فشرده‌سازی پیام‌رسان)')
      this.deps.db.identities.upsert({ ...(this.deps.db.identities.get(identity.id) ?? identity), lastSentAt: iso() })
    } catch (e) {
      this.noteFailure(identity, e)
    }
  }

  /** A one-off message from the team to a customer who linked the bot. Tells the caller why nothing was sent instead of throwing. */
  async sendToCustomer(customerId: string, text: string, id: ChannelId = 'bale'): Promise<'sent' | 'not-linked' | 'offline'> {
    const identity = this.deps.db.identities.find((i) => i.channel === id && i.customerId === customerId && i.status === 'active')
    if (!identity) return 'not-linked'
    const adapter = this.adapter(id)
    if (!adapter) return 'offline'
    try {
      await adapter.sendText(identity.chatId, text)
      this.deps.db.identities.upsert({ ...identity, lastSentAt: new Date().toISOString() })
      return 'sent'
    } catch (e) {
      this.noteFailure(identity, e)
      return 'offline'
    }
  }

  /** Called when a preview finishes: whoever linked the bot from that browser or account receives it. Never throws. */
  async deliverResult(job: GenerationJob): Promise<void> {
    try {
      const c = this.config()
      if (!this.isLive() || !c.autoSendResults || !c.modules.results || !job.result) return
      for (const identity of this.identitiesOf(job.clientId, job.customerId)) {
        if (identity.status === 'active') await this.sendResult(identity, job)
      }
    } catch {
      /* delivery is a bonus; the preview itself is already saved */
    }
  }

  /** Whether the secret in a webhook address belongs to a channel (compared in constant time by the route). */
  webhookSecret(id: ChannelId = 'bale'): string {
    return this.config(id).webhookSecret
  }
}
