import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto'
import type { Db } from '../db/store'
import { badRequest, conflict, notFound } from '../lib/errors'
import { pushHistory } from '../routes/crm'

/**
 * WhatsApp sending through a separate gateway service (yaprak-wa, built on open-wa). The API never talks to WhatsApp:
 * a team member's click only writes a row to the outbox, and the gateway picks rows up one at a time. The server decides
 * how fast it may send (hourly cap, gap between messages) so a misconfigured gateway cannot spam anyone.
 */

export type WaKind = 'text' | 'image'
export type WaStatus = 'queued' | 'sending' | 'sent' | 'failed' | 'cancelled'

export interface WaMessage {
  id: string
  customerId: string
  /** 09xxxxxxxxx as stored on the customer. */
  mobile: string
  kind: WaKind
  text: string
  /** A picture: the file in our storage (/files/...) and the caption under it. */
  fileUrl?: string
  filename?: string
  status: WaStatus
  attempts: number
  by: { id: string; name: string }
  /** What it is about, for the history: a preview, a quote... */
  about?: string
  createdAt: string
  updatedAt: string
  /** Earliest time the gateway may take it (retry back-off). */
  notBefore?: string
  claimedAt?: string
  sentAt?: string
  error?: string
}

export interface WaConfig {
  id: 'main'
  enabled: boolean
  /** At most this many messages leave per hour. */
  hourlyLimit: number
  /** At least this many seconds between two messages. */
  minGapSeconds: number
  /** Only a hash of the gateway key is kept. */
  keyHash?: string
  keyHint?: string
  updatedAt: string
}

export type GatewayState = 'starting' | 'qr' | 'connected' | 'disconnected'

export interface GatewayStatus {
  state: GatewayState
  phone?: string
  qr?: string
  lastSeenAt?: number
}

export const MAX_ATTEMPTS = 3
const HOUR = 3_600_000
const LEASE_MS = 3 * 60_000
const DAILY_PER_PERSON = 20
const KEEP = 3000
const sha = (s: string) => createHash('sha256').update(s).digest('hex')

export const DEFAULT_WA_CONFIG = (): WaConfig => ({ id: 'main', enabled: false, hourlyLimit: 30, minGapSeconds: 10, updatedAt: new Date(0).toISOString() })

/** "09123456789" → "989123456789" (WhatsApp number format, without the + sign). */
export const toWaNumber = (mobile: string) => `98${mobile.replace(/^0/, '')}`

export class WhatsAppService {
  private gateway: GatewayStatus = { state: 'disconnected' }

  constructor(
    private readonly db: Db,
    private readonly now: () => number = Date.now
  ) {}

  config(): WaConfig {
    return { ...DEFAULT_WA_CONFIG(), ...(this.db.waConfig.get('main') ?? {}) }
  }

  saveConfig(patch: Partial<Pick<WaConfig, 'enabled' | 'hourlyLimit' | 'minGapSeconds'>>): WaConfig {
    const next = { ...this.config(), ...patch, updatedAt: new Date(this.now()).toISOString() }
    if (next.enabled && !next.keyHash) throw badRequest('KEY_REQUIRED', 'ابتدا کلید اتصال سرویس واتس‌اپ را بسازید.')
    return this.db.waConfig.upsert(next)
  }

  /** A new gateway key. It is shown once; the old one stops working at once. */
  rotateKey(): string {
    const key = `wa_${randomBytes(24).toString('base64url')}`
    this.db.waConfig.upsert({ ...this.config(), keyHash: sha(key), keyHint: key.slice(-4), updatedAt: new Date(this.now()).toISOString() })
    return key
  }

  verifyKey(key: string | undefined): boolean {
    const want = this.config().keyHash
    if (!want || !key) return false
    const a = Buffer.from(sha(key))
    const b = Buffer.from(want)
    return a.length === b.length && timingSafeEqual(a, b)
  }

  heartbeat(h: { state: GatewayState; phone?: string; qr?: string }) {
    this.gateway = { state: h.state, phone: h.phone, qr: h.state === 'qr' ? h.qr : undefined, lastSeenAt: this.now() }
  }

  /** A gateway that has not reported for a minute counts as off, whatever it said last. */
  gatewayStatus(): GatewayStatus {
    const g = this.gateway
    if (!g.lastSeenAt || this.now() - g.lastSeenAt > 60_000) return { state: 'disconnected', lastSeenAt: g.lastSeenAt }
    return g
  }

  private sentSince(ms: number) {
    const from = this.now() - ms
    return this.db.waOutbox.filter((m) => (m.status === 'sent' && Date.parse(m.sentAt ?? m.updatedAt) >= from) || (m.status === 'sending' && Date.parse(m.claimedAt ?? m.updatedAt) >= from))
  }

  stats() {
    const all = this.db.waOutbox.list()
    return { queued: all.filter((m) => m.status === 'queued' || m.status === 'sending').length, failed: all.filter((m) => m.status === 'failed' && this.now() - Date.parse(m.updatedAt) < 24 * HOUR).length, sentToday: this.sentSince(24 * HOUR).length, sentLastHour: this.sentSince(HOUR).length }
  }

  enqueue(input: { customerId: string; kind: WaKind; text?: string; fileUrl?: string; filename?: string; by: { id: string; name: string }; about?: string }): WaMessage {
    if (!this.config().enabled) throw conflict('WA_OFF', 'ارسال با واتس‌اپ فعال نیست. در تنظیمات، تب «واتس‌اپ» آن را روشن کنید.')
    const customer = this.db.customers.get(input.customerId)
    if (!customer?.mobile) throw notFound('مشتری یا شمارهٔ او پیدا نشد.')
    const text = (input.text ?? '').trim()
    if (input.kind === 'text' && text.length < 2) throw badRequest('TEXT_REQUIRED', 'متن پیام را بنویسید.')
    if (text.length > 1000) throw badRequest('TEXT_TOO_LONG', 'متن پیام بیش از ۱۰۰۰ نویسه است.')
    if (input.kind === 'image' && !(input.fileUrl?.startsWith('/files/') && !input.fileUrl.includes('..'))) throw badRequest('BAD_FILE', 'فایل تصویر معتبر نیست.')

    const live = this.db.waOutbox.filter((m) => m.mobile === customer.mobile && m.status !== 'cancelled' && m.status !== 'failed')
    const t = this.now()
    if (live.some((m) => m.kind === input.kind && m.text === text && m.fileUrl === input.fileUrl && t - Date.parse(m.createdAt) < 60_000)) throw conflict('DUPLICATE', 'همین پیام همین الان برای این مشتری در صف است.')
    if (live.filter((m) => t - Date.parse(m.createdAt) < 24 * HOUR).length >= DAILY_PER_PERSON) throw conflict('TOO_MANY', 'امروز برای این مشتری پیام‌های زیادی فرستاده شده است.')

    const now = new Date(t).toISOString()
    const msg = this.db.waOutbox.upsert({ id: `wa-${randomUUID().slice(0, 10)}`, customerId: customer.id, mobile: customer.mobile, kind: input.kind, text, ...(input.fileUrl ? { fileUrl: input.fileUrl, filename: input.filename ?? 'yaprak.jpg' } : {}), status: 'queued', attempts: 0, by: input.by, ...(input.about ? { about: input.about } : {}), createdAt: now, updatedAt: now })
    this.prune()
    return msg
  }

  /** The next message the gateway may send now, or why none (so it can sleep the right time). */
  claim(): { message: WaMessage | null; waitSeconds: number } {
    const c = this.config()
    const t = this.now()
    if (!c.enabled) return { message: null, waitSeconds: 30 }
    // a message the gateway took and never reported (crash, restart) goes back in line, up to three tries
    for (const m of this.db.waOutbox.filter((x) => x.status === 'sending' && t - Date.parse(x.claimedAt ?? x.updatedAt) > LEASE_MS)) {
      this.db.waOutbox.upsert(m.attempts >= MAX_ATTEMPTS ? { ...m, status: 'failed', error: 'پاسخی از سرویس واتس‌اپ نیامد.', updatedAt: new Date(t).toISOString() } : { ...m, status: 'queued', updatedAt: new Date(t).toISOString() })
    }
    const lastOut = Math.max(0, ...this.sentSince(HOUR).map((m) => Date.parse(m.claimedAt ?? m.sentAt ?? m.updatedAt)))
    const gapLeft = Math.ceil((lastOut + c.minGapSeconds * 1000 - t) / 1000)
    if (gapLeft > 0) return { message: null, waitSeconds: gapLeft }
    if (this.sentSince(HOUR).length >= c.hourlyLimit) return { message: null, waitSeconds: 120 }

    const next = this.db
      .waOutbox.filter((m) => m.status === 'queued' && (!m.notBefore || Date.parse(m.notBefore) <= t))
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))[0]
    if (!next) return { message: null, waitSeconds: 5 }
    const claimed = this.db.waOutbox.upsert({ ...next, status: 'sending', attempts: next.attempts + 1, claimedAt: new Date(t).toISOString(), updatedAt: new Date(t).toISOString() })
    return { message: claimed, waitSeconds: c.minGapSeconds }
  }

  report(id: string, result: { ok: boolean; error?: string; permanent?: boolean }): WaMessage {
    const m = this.db.waOutbox.get(id)
    if (!m) throw notFound('پیام پیدا نشد.')
    if (m.status !== 'sending') return m
    const now = new Date(this.now()).toISOString()
    if (result.ok) {
      const sent = this.db.waOutbox.upsert({ ...m, status: 'sent', sentAt: now, updatedAt: now, error: undefined })
      pushHistory(this.db, m.customerId, { kind: 'whatsapp', text: `${m.kind === 'image' ? 'تصویر' : 'پیام'} با واتس‌اپ ارسال شد${m.about ? ` (${m.about})` : ''}`, by: m.by.name })
      return sent
    }
    const error = (result.error ?? 'ارسال نشد.').slice(0, 200)
    if (result.permanent || m.attempts >= MAX_ATTEMPTS) return this.db.waOutbox.upsert({ ...m, status: 'failed', error, updatedAt: now })
    return this.db.waOutbox.upsert({ ...m, status: 'queued', error, notBefore: new Date(this.now() + 60_000 * m.attempts).toISOString(), updatedAt: now })
  }

  cancel(id: string): WaMessage {
    const m = this.db.waOutbox.get(id)
    if (!m) throw notFound('پیام پیدا نشد.')
    if (m.status !== 'queued') throw conflict('NOT_QUEUED', 'فقط پیامی که هنوز در صف است لغو می‌شود.')
    return this.db.waOutbox.upsert({ ...m, status: 'cancelled', updatedAt: new Date(this.now()).toISOString() })
  }

  retry(id: string): WaMessage {
    const m = this.db.waOutbox.get(id)
    if (!m) throw notFound('پیام پیدا نشد.')
    if (m.status !== 'failed') throw conflict('NOT_FAILED', 'فقط پیام ناموفق دوباره امتحان می‌شود.')
    return this.db.waOutbox.upsert({ ...m, status: 'queued', attempts: 0, error: undefined, notBefore: undefined, updatedAt: new Date(this.now()).toISOString() })
  }

  /** Old messages are dropped after 90 days and the table is kept to the newest few thousand. */
  private prune() {
    const old = this.now() - 90 * 24 * HOUR
    const all = this.db.waOutbox.list().sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    for (const m of all.filter((x, i) => i >= KEEP || (Date.parse(x.createdAt) < old && x.status !== 'queued' && x.status !== 'sending'))) this.db.waOutbox.remove(m.id)
  }
}
