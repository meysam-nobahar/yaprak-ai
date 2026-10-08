import { randomUUID } from 'node:crypto'
import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { AppError, badRequest } from '../lib/errors'
import { maskMobile, normalizeMobile } from '../sms/mobile'
import { SmsError } from '../sms/types'
import type { SmsErrorCode } from '../sms/types'
import { pushHistory } from './crm'
import type { Ctx } from './context'

const MESSAGES: Record<SmsErrorCode, string> = {
  NOT_CONFIGURED: 'تنظیمات پیامک کامل نیست (کلید، خط یا قالب).',
  AUTH: 'کلید API پذیرفته نشد. آن را بررسی کنید.',
  CREDIT: 'اعتبار پنل پیامک کافی نیست.',
  INVALID_NUMBER: 'شماره‌ی موبایل نامعتبر است.',
  RATE_LIMIT: 'تعداد درخواست‌ها زیاد است؛ کمی بعد دوباره امتحان کنید.',
  TIMEOUT: 'سرویس پیامک پاسخ نداد.',
  UNAVAILABLE: 'سرویس پیامک در دسترس نیست.',
  UNKNOWN: 'ارسال انجام نشد.',
}

const explain = (e: unknown) => {
  if (e instanceof SmsError) return { code: e.code, message: MESSAGES[e.code], detail: e.message }
  return { code: 'UNKNOWN' as const, message: MESSAGES.UNKNOWN, detail: e instanceof Error ? e.message : '' }
}

const SendSchema = z.object({
  audience: z.enum(['numbers', 'customers']),
  mobiles: z.array(z.string()).max(500).optional(),
  text: z.string().trim().min(2, 'متن پیام را بنویسید.').max(600, 'متن پیام بیش از حد طولانی است.'),
  sendAt: z.string().datetime().optional(),
  /** Set when the message is sent from a customer's profile, so it appears in that customer's history. */
  customerId: z.string().max(40).optional(),
})

const CHUNK = 100

/** Admin-only SMS tools: connection test, single and bulk sends, history. */
export function registerSmsAdmin(admin: FastifyInstance, { db, sms }: Ctx) {
  const log = (entry: { kind: 'single' | 'bulk' | 'test'; to: string[]; text: string; ok: boolean; error?: string; cost?: number; customerId?: string }) =>
    db.smsLog.upsert({ id: `sms_${randomUUID().slice(0, 12)}`, at: new Date().toISOString(), provider: sms.name, ...entry })

  admin.post('/api/admin/sms/test', { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }, async (req) => {
    const body = z.object({ target: z.enum(['credit', 'otp']), mobile: z.string().optional() }).parse(req.body)
    if (sms.name === 'mock') return { ok: true, message: 'حالت آزمایشی فعال است؛ پیامکی ارسال نمی‌شود. برای ارسال واقعی، سرویس sms.ir را تنظیم کنید.' }
    try {
      if (body.target === 'credit') return { ok: true, message: `اتصال برقرار است. اعتبار پنل: ${await sms.credit()}` }
      const mobile = normalizeMobile(body.mobile ?? '')
      if (!mobile) throw badRequest('INVALID_MOBILE', 'شمارهٔ موبایل را درست وارد کنید.')
      await sms.sendOtp(mobile, '12345')
      log({ kind: 'test', to: [maskMobile(mobile)], text: 'کد آزمایشی', ok: true })
      return { ok: true, message: `کد آزمایشی به ${maskMobile(mobile)} ارسال شد.` }
    } catch (e) {
      if (e instanceof AppError) throw e
      const x = explain(e)
      return { ok: false, message: `${x.message} (${x.detail})` }
    }
  })

  admin.post('/api/admin/sms/send', { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }, async (req) => {
    const body = SendSchema.parse(req.body)
    const wanted = body.audience === 'customers' ? db.customers.filter((c) => Boolean(c.mobile) && !c.lead).map((c) => c.mobile) : body.mobiles ?? []
    const valid = new Set<string>()
    const invalid: string[] = []
    for (const raw of wanted) {
      const m = normalizeMobile(raw)
      if (m) valid.add(m)
      else invalid.push(raw)
    }
    if (valid.size === 0) throw badRequest('NO_RECIPIENTS', 'گیرندهٔ معتبری وجود ندارد.')
    const sendAt = body.sendAt ? Math.floor(Date.parse(body.sendAt) / 1000) : undefined
    if (sendAt !== undefined && sendAt * 1000 < Date.now() - 60_000) throw badRequest('PAST_TIME', 'زمان ارسال گذشته است.')

    const numbers = [...valid]
    let cost = 0
    try {
      for (let i = 0; i < numbers.length; i += CHUNK) {
        const r = await sms.sendBulk(numbers.slice(i, i + CHUNK), body.text, sendAt)
        cost += r.cost
      }
    } catch (e) {
      const x = explain(e)
      log({ kind: numbers.length === 1 ? 'single' : 'bulk', to: numbers.slice(0, 20).map(maskMobile), text: body.text, ok: false, error: `${x.code}: ${x.detail}`, customerId: body.customerId })
      throw new AppError(502, 'SMS_FAILED', x.message)
    }
    log({ kind: numbers.length === 1 ? 'single' : 'bulk', to: numbers.slice(0, 20).map(maskMobile), text: body.text, ok: true, cost, customerId: body.customerId })
    if (body.customerId && numbers.length === 1) pushHistory(db, body.customerId, { kind: 'sms', text: `پیامک ارسال شد: «${body.text.slice(0, 60)}${body.text.length > 60 ? '…' : ''}»`, by: 'تیم' })
    return { sent: numbers.length, invalid, cost, scheduled: Boolean(sendAt) }
  })

  admin.get<{ Querystring: { limit?: string } }>('/api/admin/sms/log', async (req) => {
    const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 50))
    return db.smsLog.list().sort((a, b) => b.at.localeCompare(a.at)).slice(0, limit)
  })
}
