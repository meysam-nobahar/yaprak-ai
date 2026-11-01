import type { FastifyInstance } from 'fastify'
import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { AppError, badRequest, conflict, forbidden, notFound } from '../lib/errors'
import { maskMobile, normalizeMobile } from '../sms/mobile'
import { adminView, effectiveStatus } from '../quotes/service'
import { addScheduled, customerText, listReminders, markScheduledSent, payScheduled, removeScheduled, ScheduleInputSchema, updateScheduled } from '../quotes/schedule'
import { pushHistory } from './crm'
import type { Ctx } from './context'

/** Future payments on a quote or invoice, the reminder list on the home page, and how the team is reminded. */
export function registerReminders(admin: FastifyInstance, { db, config, sms, whatsapp, settings }: Ctx) {
  const by = (req: { adminUser?: { id: string; name: string } }) => ({ id: req.adminUser?.id ?? 'unknown', name: req.adminUser?.name || 'تیم' })
  const find = (id: string) => {
    const q = db.quotes.get(id)
    if (!q) throw notFound('سند پیدا نشد.')
    return q
  }
  const base = (req: { protocol: string; headers: { host?: string } }) => (config.PUBLIC_BASE_URL ?? `${req.protocol}://${req.headers.host}`).replace(/\/+$/, '')

  admin.post<{ Params: { id: string } }>('/api/admin/quotes/:id/schedule', async (req, reply) => {
    const q = find(req.params.id)
    if (['rejected', 'expired'].includes(effectiveStatus(q))) throw conflict('QUOTE_STATE', 'برای این سند پرداخت آینده ثبت نمی‌شود.')
    return reply.code(201).send(adminView(addScheduled(db, q, ScheduleInputSchema.parse(req.body), by(req).name)))
  })

  admin.patch<{ Params: { id: string; sid: string } }>('/api/admin/quotes/:id/schedule/:sid', async (req) =>
    adminView(updateScheduled(db, find(req.params.id), req.params.sid, ScheduleInputSchema.partial().parse(req.body))),
  )

  admin.delete<{ Params: { id: string; sid: string } }>('/api/admin/quotes/:id/schedule/:sid', async (req) => adminView(removeScheduled(db, find(req.params.id), req.params.sid)))

  admin.post<{ Params: { id: string; sid: string } }>('/api/admin/quotes/:id/schedule/:sid/paid', async (req) => {
    const b = z.object({ method: z.enum(['cash', 'card', 'transfer', 'cheque']), ref: z.string().trim().max(60).optional() }).parse(req.body)
    return adminView(payScheduled(db, find(req.params.id), req.params.sid, b.method, by(req).name, b.ref))
  })

  /** Sends one instalment to the customer: sms and wa go out from here; whatsapp only returns the text and a wa.me address to open on the phone or in WhatsApp Web. */
  admin.post<{ Params: { id: string; sid: string } }>('/api/admin/quotes/:id/schedule/:sid/send', async (req) => {
    const { channel } = z.object({ channel: z.enum(['sms', 'wa', 'whatsapp']) }).parse(req.body)
    const q = find(req.params.id)
    const s = q.schedule?.find((x) => x.id === req.params.sid)
    if (!s) throw notFound('این پرداخت آینده پیدا نشد.')
    if (s.status !== 'pending') throw conflict('SCHEDULE_DONE', 'این پرداخت انجام شده است.')
    const text = customerText(q, s, `${base(req)}/q/${q.token}`)
    const label = { sms: 'پیامک', wa: 'واتس‌اپ (ارسال خودکار)', whatsapp: 'واتس‌اپ' }[channel]
    if (channel === 'sms') {
      let error: string | undefined
      try {
        await sms.sendBulk([q.customer.phone], text)
      } catch (e) {
        error = e instanceof Error ? e.message : 'خطا'
      }
      db.smsLog.upsert({ id: `sms_${randomUUID().slice(0, 12)}`, at: new Date().toISOString(), provider: sms.name, kind: 'single', to: [maskMobile(q.customer.phone)], text, ok: !error, ...(error ? { error } : {}), customerId: q.customerId })
      if (error) throw e502(e502Message(error))
    } else if (channel === 'wa') {
      whatsapp.enqueue({ customerId: q.customerId, kind: 'text', text, by: by(req), about: `پرداخت آینده ${q.invoice?.number ?? q.number}` })
    }
    // the team member opens WhatsApp themselves: counts as sent once they got the address
    pushHistory(db, q.customerId, { kind: 'quote', text: `یادآوری پرداخت آینده ${q.invoice?.number ?? q.number} با ${label} ${channel === 'whatsapp' ? 'آماده‌ی ارسال شد' : 'ارسال شد'}`, by: by(req).name })
    markScheduledSent(db, q, s.id)
    const phone = q.customer.phone.replace(/^0/, '98')
    return { text, waUrl: `https://wa.me/${phone}?text=${encodeURIComponent(text)}`, webUrl: `https://web.whatsapp.com/send?phone=${phone}&text=${encodeURIComponent(text)}` }
  })

  const e502Message = (e: string) => (/اعتبار|credit/i.test(e) ? 'اعتبار پیامک تمام شده است.' : 'ارسال پیامک انجام نشد؛ تنظیمات پیامک را بررسی کنید.')
  const e502 = (m: string) => new AppError(502, 'SMS_FAILED', m)

  /** The home-page list, plus how the person asking is reminded. */
  admin.get('/api/admin/reminders', async (req) => {
    const u = req.adminUser
    return {
      items: listReminders(db),
      settings: { offsets: settings.effective().ops.payReminderOffsets, smsMe: Boolean(u?.remindBySms), mobileHint: u?.mobile ? maskMobile(u.mobile) : null, canEditOffsets: u?.role === 'admin' || u?.role === 'manager' },
    }
  })

  admin.put('/api/admin/reminders/settings', async (req) => {
    const u = req.adminUser
    if (!u) throw forbidden()
    const b = z
      .object({
        offsets: z.array(z.number().int().min(5, 'کمترین فاصله ۵ دقیقه است.').max(43_200)).max(8, 'حداکثر هشت یادآور.').optional(),
        smsMe: z.boolean().optional(),
        mobile: z.string().trim().optional(),
      })
      .parse(req.body)
    if (b.offsets) {
      if (u.role !== 'admin' && u.role !== 'manager') throw forbidden()
      settings.update({ ops: { payReminderOffsets: [...new Set(b.offsets)].sort((a, c) => c - a) } }, u.name)
    }
    if (b.smsMe !== undefined || b.mobile) {
      let mobile = u.mobile
      if (b.mobile) {
        const m = normalizeMobile(b.mobile)
        if (!m) throw badRequest('INVALID_MOBILE', 'شمارهٔ موبایل را درست وارد کنید.')
        // the same number receives the sign-in code: changing it needs the verified flow in the team settings
        if (u.twoFactor && u.mobile && m !== u.mobile) throw badRequest('MOBILE_LOCKED', 'این شماره برای ورود دومرحله‌ای است و از اینجا تغییر نمی‌کند.')
        mobile = m
      }
      const on = b.smsMe ?? u.remindBySms ?? false
      if (on && !mobile) throw badRequest('MOBILE_REQUIRED', 'برای پیامک، شمارهٔ موبایل خودتان را وارد کنید.')
      db.users.upsert({ ...u, mobile, remindBySms: on })
    }
    const me = db.users.get(u.id)
    return { offsets: settings.effective().ops.payReminderOffsets, smsMe: Boolean(me?.remindBySms), mobileHint: me?.mobile ? maskMobile(me.mobile) : null }
  })
}
