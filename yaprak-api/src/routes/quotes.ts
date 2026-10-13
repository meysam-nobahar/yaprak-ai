import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { randomUUID } from 'node:crypto'
import { AppError, badRequest, conflict, notFound } from '../lib/errors'
import { maskMobile } from '../sms/mobile'
import { pushHistory } from './crm'
import { adminView, changeStatus, createQuote, duplicateQuote, effectiveStatus, getSettings, markViewed, publicView, QuoteInputSchema, SettingsSchema, summaryView, updateQuote } from '../quotes/service'
import { formatJalali, jalaliOf } from '../quotes/jalali'
import { QUOTE_STATUSES } from '../quotes/types'
import type { Ctx } from './context'

const CreateSchema = QuoteInputSchema.extend({ customerId: z.string().min(1) })

/** Team side of quotes. The permission table lets every team member write quotes; only admin/manager change the sheet settings. */
export function registerQuotesAdmin(admin: FastifyInstance, { db, config, sms, messaging }: Ctx) {
  const by = (req: { adminUser?: { id: string; name: string } }) => ({ id: req.adminUser?.id ?? 'unknown', name: req.adminUser?.name || 'تیم' })
  const find = (id: string) => {
    const q = db.quotes.get(id)
    if (!q) throw notFound('پیش‌فاکتور پیدا نشد.')
    return q
  }

  admin.get<{ Querystring: { customerId?: string; status?: string; query?: string } }>('/api/admin/quotes', async (req) => {
    const text = req.query.query?.trim().toLowerCase()
    return db.quotes
      .filter((q) => !req.query.customerId || q.customerId === req.query.customerId)
      .filter((q) => !req.query.status || req.query.status === 'all' || effectiveStatus(q) === req.query.status)
      .filter((q) => !text || [q.number, q.customer.name, q.customer.phone].some((v) => v.toLowerCase().includes(text)))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map(summaryView)
  })

  admin.get('/api/admin/quotes/settings', async () => {
    const s = getSettings(db)
    return { template: s.template, defaults: s.defaults }
  })

  admin.put('/api/admin/quotes/settings', async (req) => {
    const body = SettingsSchema.parse(req.body)
    const saved = db.quoteSettings.upsert({ id: 'default', ...body, updatedAt: new Date().toISOString() })
    return { template: saved.template, defaults: saved.defaults }
  })

  admin.get<{ Params: { id: string } }>('/api/admin/quotes/:id', async (req) => adminView(find(req.params.id)))

  admin.post('/api/admin/quotes', async (req, reply) => {
    const { customerId, ...input } = CreateSchema.parse(req.body)
    const customer = db.customers.get(customerId)
    if (!customer) throw notFound('مشتری پیدا نشد.')
    return reply.code(201).send(adminView(createQuote(db, customer, by(req), input)))
  })

  admin.patch<{ Params: { id: string } }>('/api/admin/quotes/:id', async (req) => adminView(updateQuote(db, find(req.params.id), QuoteInputSchema.parse(req.body))))

  admin.post<{ Params: { id: string } }>('/api/admin/quotes/:id/status', async (req) => {
    const { status } = z.object({ status: z.enum(QUOTE_STATUSES) }).parse(req.body)
    if (status === 'expired' || status === 'viewed') throw badRequest('BAD_STATUS', 'این وضعیت دستی تعیین نمی‌شود.')
    return adminView(changeStatus(db, find(req.params.id), status, by(req).name))
  })

  admin.post<{ Params: { id: string } }>('/api/admin/quotes/:id/duplicate', async (req, reply) => reply.code(201).send(adminView(duplicateQuote(db, find(req.params.id), by(req)))))

  /**
   * Gets a quote to the customer. sms and bale are sent from here; whatsapp, rubika and link only return the address and
   * the text for the team member to send themselves. Sharing a draft marks it as sent.
   */
  admin.post<{ Params: { id: string } }>('/api/admin/quotes/:id/share', async (req) => {
    const { channel } = z.object({ channel: z.enum(['sms', 'bale', 'whatsapp', 'rubika', 'link']) }).parse(req.body)
    let q = db.quotes.get(req.params.id)
    if (!q) throw notFound('پیش‌فاکتور پیدا نشد.')
    const status = effectiveStatus(q)
    if (status === 'expired') throw conflict('QUOTE_EXPIRED', 'اعتبار این پیش‌فاکتور تمام شده است؛ ابتدا آن را به پیش‌نویس برگردانید و تمدید کنید.')
    const base = (config.PUBLIC_BASE_URL ?? `${req.protocol}://${req.headers.host}`).replace(/\/+$/, '')
    const url = `${base}/q/${q.token}`
    const text = `${q.customer.name} عزیز، پیش‌فاکتور ${q.number} از یاپراک آماده است (اعتبار تا ${formatJalali(jalaliOf(q.validUntil))}):\n${url}`
    const who = by(req).name
    let delivered = false

    if (channel === 'sms') {
      try {
        await sms.sendBulk([q.customer.phone], text)
        delivered = true
        db.smsLog.upsert({ id: `sms_${randomUUID().slice(0, 12)}`, at: new Date().toISOString(), provider: sms.name, kind: 'single', to: [maskMobile(q.customer.phone)], text, ok: true, customerId: q.customerId })
      } catch (e) {
        if (e instanceof AppError) throw e
        throw new AppError(502, 'SMS_FAILED', 'ارسال پیامک انجام نشد؛ تنظیمات پیامک را بررسی کنید.')
      }
    } else if (channel === 'bale') {
      const r = await messaging.sendToCustomer(q.customerId, text, 'bale')
      if (r === 'not-linked') throw conflict('NOT_LINKED', 'این مشتری ربات بله را وصل نکرده است.')
      if (r === 'offline') throw new AppError(502, 'BALE_FAILED', 'ارسال با بله انجام نشد؛ ربات را در تنظیمات بررسی کنید.')
      delivered = true
    }

    const label = { sms: 'پیامک', bale: 'بله', whatsapp: 'واتس‌اپ', rubika: 'روبیکا', link: 'لینک' }[channel]
    if (channel !== 'link') pushHistory(db, q.customerId, { kind: 'quote', text: `پیش‌فاکتور ${q.number} با ${label} ${delivered ? 'ارسال شد' : 'آماده‌ی ارسال شد'}`, by: who })
    if (q.status === 'draft' && channel !== 'link') q = changeStatus(db, q, 'sent', who)
    return { url, text, delivered, quote: adminView(q) }
  })

  admin.delete<{ Params: { id: string } }>('/api/admin/quotes/:id', async (req, reply) => {
    const q = find(req.params.id)
    if (q.status !== 'draft') throw badRequest('QUOTE_LOCKED', 'فقط پیش‌نویس حذف می‌شود.')
    db.quotes.remove(q.id)
    return reply.code(204).send()
  })
}

/** The page a customer opens from the link. The unguessable token is the only key; drafts are not visible. */
export function registerQuotesPublic(app: FastifyInstance, { db }: Ctx) {
  app.get<{ Params: { token: string } }>('/api/public/quotes/:token', { config: { rateLimit: { max: 60, timeWindow: '1 minute' } } }, async (req) => {
    const found = db.quotes.find((x) => x.token === req.params.token)
    if (!found || found.status === 'draft') throw notFound('این پیش‌فاکتور پیدا نشد.')
    const q = markViewed(db, found)
    return publicView(q, getSettings(db).template)
  })
}
