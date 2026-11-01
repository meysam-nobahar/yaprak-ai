import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { randomUUID } from 'node:crypto'
import { AppError, badRequest, conflict, notFound } from '../lib/errors'
import { maskMobile } from '../sms/mobile'
import { pushHistory } from './crm'
import { adminView, assertDeletable, changeStatus, convertToInvoice, createQuote, duplicateQuote, effectiveStatus, getSettings, markViewed, publicView, QuoteInputSchema, SettingsSchema, summaryView, updateQuote } from '../quotes/service'
import { formatJalali, jalaliOf } from '../quotes/jalali'
import { QUOTE_STATUSES } from '../quotes/types'
import { addManualPayment, assertPayable, paymentSummary, settle, voidPayment } from '../quotes/payments'
import { PayError } from '../payments/zarinpal'
import type { Ctx } from './context'

const CreateSchema = QuoteInputSchema.extend({ customerId: z.string().min(1) })

/** Team side of quotes. The permission table lets every team member write quotes; only admin/manager change the sheet settings. */
export function registerQuotesAdmin(admin: FastifyInstance, { db, config, sms, messaging, whatsapp }: Ctx) {
  const by = (req: { adminUser?: { id: string; name: string } }) => ({ id: req.adminUser?.id ?? 'unknown', name: req.adminUser?.name || 'تیم' })
  const find = (id: string) => {
    const q = db.quotes.get(id)
    if (!q) throw notFound('پیش‌فاکتور پیدا نشد.')
    return q
  }

  admin.get<{ Querystring: { customerId?: string; status?: string; query?: string } }>('/api/admin/quotes', async (req) => {
    const text = req.query.query?.trim().toLowerCase()
    const status = req.query.status
    // "archived" shows only the archive; "invoice" only invoices; every other view leaves archived ones out
    return db.quotes
      .filter((q) => !req.query.customerId || q.customerId === req.query.customerId)
      .filter((q) => (status === 'archived' ? Boolean(q.archived) : !q.archived || Boolean(req.query.customerId)))
      .filter((q) => !status || status === 'all' || status === 'archived' || (status === 'invoice' ? Boolean(q.invoice) : effectiveStatus(q) === status))
      .filter((q) => !text || [q.number, q.invoice?.number ?? '', q.customer.name, q.customer.phone].some((v) => v.toLowerCase().includes(text)))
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
    const { channel } = z.object({ channel: z.enum(['sms', 'bale', 'whatsapp', 'wa', 'rubika', 'link']) }).parse(req.body)
    let q = db.quotes.get(req.params.id)
    if (!q) throw notFound('پیش‌فاکتور پیدا نشد.')
    const status = effectiveStatus(q)
    if (status === 'expired') throw conflict('QUOTE_EXPIRED', 'اعتبار این پیش‌فاکتور تمام شده است؛ ابتدا آن را به پیش‌نویس برگردانید و تمدید کنید.')
    const base = (config.PUBLIC_BASE_URL ?? `${req.protocol}://${req.headers.host}`).replace(/\/+$/, '')
    const url = `${base}/q/${q.token}`
    const text = q.invoice
      ? `${q.customer.name} عزیز، فاکتور ${q.invoice.number} از یاپراک آماده است:\n${url}`
      : `${q.customer.name} عزیز، پیش‌فاکتور ${q.number} از یاپراک آماده است (اعتبار تا ${formatJalali(jalaliOf(q.validUntil))}):\n${url}`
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
    } else if (channel === 'wa') {
      // goes through the WhatsApp outbox; the gateway sends it a moment later
      whatsapp.enqueue({ customerId: q.customerId, kind: 'text', text, by: by(req), about: `${q.invoice ? 'فاکتور' : 'پیش‌فاکتور'} ${q.invoice?.number ?? q.number}` })
    } else if (channel === 'bale') {
      const r = await messaging.sendToCustomer(q.customerId, text, 'bale')
      if (r === 'not-linked') throw conflict('NOT_LINKED', 'این مشتری ربات بله را وصل نکرده است.')
      if (r === 'offline') throw new AppError(502, 'BALE_FAILED', 'ارسال با بله انجام نشد؛ ربات را در تنظیمات بررسی کنید.')
      delivered = true
    }

    const label = { sms: 'پیامک', bale: 'بله', whatsapp: 'واتس‌اپ', wa: 'واتس‌اپ (ارسال خودکار)', rubika: 'روبیکا', link: 'لینک' }[channel]
    if (channel !== 'link') pushHistory(db, q.customerId, { kind: 'quote', text: `پیش‌فاکتور ${q.number} با ${label} ${delivered ? 'ارسال شد' : 'آماده‌ی ارسال شد'}`, by: who })
    if (q.status === 'draft' && channel !== 'link') q = changeStatus(db, q, 'sent', who)
    return { url, text, delivered, quote: adminView(q) }
  })

  /** The team writes down money that arrived outside the site. */
  admin.post<{ Params: { id: string } }>('/api/admin/quotes/:id/payments', async (req, reply) => {
    const body = z
      .object({
        amount: z.number().int('مبلغ باید عدد صحیح باشد.').min(1000, 'مبلغ را وارد کنید.').max(10_000_000_000_000),
        method: z.enum(['cash', 'card', 'transfer', 'cheque']),
        ref: z.string().trim().max(60).optional(),
        note: z.string().trim().max(200).optional(),
      })
      .parse(req.body)
    return reply.code(201).send(adminView(addManualPayment(db, find(req.params.id), body, by(req).name)))
  })

  admin.delete<{ Params: { id: string; pid: string } }>('/api/admin/quotes/:id/payments/:pid', async (req) => {
    const { reason } = z.object({ reason: z.string().trim().min(3, 'علت باطل کردن را بنویسید.').max(200) }).parse(req.body)
    return adminView(voidPayment(db, find(req.params.id), req.params.pid, reason, by(req).name))
  })

  admin.delete<{ Params: { id: string } }>('/api/admin/quotes/:id', async (req, reply) => {
    const q = find(req.params.id)
    assertDeletable(q)
    db.quotes.remove(q.id)
    pushHistory(db, q.customerId, { kind: 'quote', text: `پیش‌فاکتور ${q.number} حذف شد`, by: by(req).name })
    return reply.code(204).send()
  })

  /** One button: the agreed quote becomes a numbered sales invoice and is locked. */
  admin.post<{ Params: { id: string } }>('/api/admin/quotes/:id/invoice', async (req) => adminView(convertToInvoice(db, find(req.params.id), by(req).name)))

  admin.post<{ Params: { id: string } }>('/api/admin/quotes/:id/archive', async (req) => {
    const { archived } = z.object({ archived: z.boolean() }).parse(req.body)
    const q = find(req.params.id)
    return adminView(db.quotes.upsert({ ...q, archived, updatedAt: new Date().toISOString() }))
  })
}

/** The page a customer opens from the link. The unguessable token is the only key; drafts are not visible. */
export function registerQuotesPublic(app: FastifyInstance, { db, config, settings }: Ctx) {
  app.get<{ Params: { token: string } }>('/api/public/quotes/:token', { config: { rateLimit: { max: 60, timeWindow: '1 minute' } } }, async (req) => {
    const found = db.quotes.find((x) => x.token === req.params.token)
    if (!found || found.status === 'draft') throw notFound('این پیش‌فاکتور پیدا نشد.')
    const q = markViewed(db, found)
    return { ...publicView(q, getSettings(db).template), payOnline: settings.paymentGateway() !== null }
  })

  const baseUrl = (req: { protocol: string; headers: { host?: string } }) => (config.PUBLIC_BASE_URL ?? `${req.protocol}://${req.headers.host}`).replace(/\/+$/, '')

  /** The customer pays online: the deposit or what remains. Returns the bank page to open. */
  app.post<{ Params: { token: string } }>('/api/public/quotes/:token/pay', { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }, async (req) => {
    const { kind } = z.object({ kind: z.enum(['deposit', 'rest']) }).parse(req.body)
    const q = db.quotes.find((x) => x.token === req.params.token)
    if (!q || q.status === 'draft') throw notFound('این پیش‌فاکتور پیدا نشد.')
    const gateway = settings.paymentGateway()
    if (!gateway) throw new AppError(503, 'PAY_OFF', 'پرداخت آنلاین هنوز فعال نشده است. با فروشگاه هماهنگ کنید.')
    assertPayable(q)
    const sum = paymentSummary(q)
    const amount = kind === 'deposit' ? sum.depositRemaining : sum.remaining
    if (amount <= 0) throw badRequest('NOTHING_DUE', kind === 'deposit' ? 'بیعانه‌ای باقی نمانده است.' : 'مبلغی باقی نمانده است.')
    const id = `pay-${randomUUID().slice(0, 8)}`
    try {
      const r = await gateway.request({ amount, description: `پیش‌فاکتور ${q.number}`, callbackUrl: `${baseUrl(req)}/api/public/quotes/pay/callback?p=${id}&t=${encodeURIComponent(q.token)}`, mobile: q.customer.phone })
      db.quotes.upsert({ ...q, payments: [...(q.payments ?? []), { id, amount, method: 'gateway', status: 'pending', at: new Date().toISOString(), by: 'درگاه', authority: r.authority }] })
      return { url: r.url }
    } catch (e) {
      if (e instanceof PayError) throw new AppError(502, 'PAY_FAILED', e.message)
      throw e
    }
  })

  /** The bank sends the customer back here. Nothing is trusted until the bank confirms the payment. */
  app.get<{ Querystring: { p?: string; t?: string; Authority?: string; Status?: string } }>('/api/public/quotes/pay/callback', { config: { rateLimit: { max: 30, timeWindow: '1 minute' } } }, async (req, reply) => {
    const back = (token: string, result: 'ok' | 'failed') => reply.redirect(`/q/${encodeURIComponent(token)}?pay=${result}`)
    const { p, t, Authority, Status } = req.query
    const q = t ? db.quotes.find((x) => x.token === t) : undefined
    const pay = q?.payments?.find((x) => x.id === p)
    if (!q || !pay || pay.method !== 'gateway' || !Authority || pay.authority !== Authority) return reply.code(400).send({ error: { code: 'BAD_CALLBACK', message: 'بازگشت از درگاه معتبر نیست.' } })
    if (pay.status === 'paid') return back(q.token, 'ok')
    if (pay.status !== 'pending') return back(q.token, 'failed')
    const fail = () => {
      db.quotes.upsert({ ...q, payments: (q.payments ?? []).map((x) => (x.id === pay.id ? { ...x, status: 'failed' as const } : x)) })
      return back(q.token, 'failed')
    }
    const gateway = settings.paymentGateway()
    if (Status !== 'OK' || !gateway) return fail()
    try {
      const v = await gateway.verify(pay.amount, Authority)
      settle(db, q, { ...pay, status: 'paid', at: new Date().toISOString(), ref: v.refId, ...(v.cardPan ? { cardPan: v.cardPan } : {}) }, 'درگاه')
      return back(q.token, 'ok')
    } catch (e) {
      if (e instanceof PayError) return fail()
      throw e
    }
  })
}
