import { randomUUID } from 'node:crypto'
import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { availableSlots, instantOf, isFree } from '../bookings/slots'
import { HOLDS_SLOT } from '../bookings/types'
import type { Booking, BookingStatus } from '../bookings/types'
import { badRequest, conflict, notFound, unauthorized } from '../lib/errors'
import { pickOwner } from '../ops/assignment'
import { formatJalali, jalaliOf } from '../quotes/jalali'
import { maskMobile } from '../sms/mobile'
import { customerIdOf } from './customers'
import { pushHistory } from './crm'
import type { Ctx } from './context'

const DateField = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'تاریخ معتبر نیست.')
const TimeField = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'ساعت معتبر نیست.')
const MAX_ACTIVE = 2

const STATUSES: BookingStatus[] = ['requested', 'confirmed', 'done', 'cancelled', 'no_show']

/** "۱۴۰۵/۰۷/۲۸ ساعت ۱۴:۳۰" for the customer's text message. */
export const whenText = (date: string, time: string) => `${formatJalali(jalaliOf(instantOf(date, '12:00')))} ساعت ${time}`

/** The customer's own view: no internal note, no assignee. */
const mine = (b: Booking) => ({ id: b.id, date: b.date, time: b.time, durationMin: b.durationMin, topic: b.topic ?? null, status: b.status, createdAt: b.createdAt })

/** A text to the customer, written to the SMS log. A failed send never fails the booking itself. */
function bookingNotifier({ db, sms }: Ctx) {
  return async (b: Booking, text: string) => {
    let ok = true
    let error: string | undefined
    try {
      await sms.sendBulk([b.mobile], text)
    } catch (e) {
      ok = false
      error = e instanceof Error ? e.message.slice(0, 160) : 'ارسال نشد'
    }
    db.smsLog.upsert({ id: `sms_${randomUUID().slice(0, 12)}`, at: new Date().toISOString(), kind: 'single', to: [maskMobile(b.mobile)], text, ok, ...(error ? { error } : {}), provider: sms.name, customerId: b.customerId })
  }
}

export function registerBookingsPublic(app: FastifyInstance, ctx: Ctx) {
  const { db, settings } = ctx
  const notify = bookingNotifier(ctx)

  app.get('/api/bookings/slots', async () => {
    const e = settings.effective()
    return { enabled: e.ops.bookingEnabled, slotMinutes: e.ops.bookingSlotMinutes, days: availableSlots(db.bookings.list(), e.ops, e.assistant) }
  })

  app.get('/api/bookings/mine', async (req) => {
    const id = await customerIdOf(req)
    if (!id) throw unauthorized()
    return db.bookings.filter((b) => b.customerId === id).sort((a, b) => `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`)).map(mine)
  })

  app.post('/api/bookings', { config: { rateLimit: { max: 6, timeWindow: '1 minute' } } }, async (req, reply) => {
    const customerId = await customerIdOf(req)
    const customer = customerId ? db.customers.get(customerId) : undefined
    if (!customer) throw unauthorized('برای رزرو مشاوره ابتدا وارد شوید.')
    const body = z.object({ date: DateField, time: TimeField, topic: z.string().trim().max(120).optional(), note: z.string().trim().max(400).optional() }).parse(req.body)
    const e = settings.effective()
    if (!e.ops.bookingEnabled) throw badRequest('BOOKING_OFF', 'رزرو مشاوره فعلاً فعال نیست.')
    const active = db.bookings.filter((b) => b.customerId === customer.id && HOLDS_SLOT.includes(b.status) && instantOf(b.date, b.time) > Date.now())
    if (active.length >= MAX_ACTIVE) throw badRequest('TOO_MANY', `شما همین حالا ${MAX_ACTIVE} رزرو فعال دارید. پس از برگزاری یا لغو یکی، می‌توانید دوباره رزرو کنید.`)
    if (!isFree(availableSlots(db.bookings.list(), e.ops, e.assistant), body.date, body.time)) throw conflict('SLOT_TAKEN', 'این زمان دیگر خالی نیست. زمان دیگری انتخاب کنید.')

    const now = new Date().toISOString()
    const owner = (customer.ownerId ? db.users.get(customer.ownerId) : undefined) ?? pickOwner(db)
    const booking = db.bookings.upsert({
      id: `bk-${randomUUID().slice(0, 8)}`,
      customerId: customer.id,
      name: customer.name,
      mobile: customer.mobile,
      date: body.date,
      time: body.time,
      durationMin: e.ops.bookingSlotMinutes,
      ...(body.topic ? { topic: body.topic } : {}),
      ...(body.note ? { note: body.note } : {}),
      status: 'requested',
      ...(owner ? { assigneeId: owner.id } : {}),
      createdAt: now,
      updatedAt: now,
    })
    pushHistory(db, customer.id, { kind: 'booking', text: `درخواست مشاوره برای ${whenText(booking.date, booking.time)}`, by: customer.name })
    void notify(booking, `یاپراک: درخواست مشاوره شما برای ${whenText(booking.date, booking.time)} ثبت شد. پس از تأیید کارشناس، پیامک تأیید می‌گیرید.`)
    return reply.code(201).send(mine(booking))
  })

  app.post<{ Params: { id: string } }>('/api/bookings/:id/cancel', { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }, async (req) => {
    const customerId = await customerIdOf(req)
    if (!customerId) throw unauthorized()
    const b = db.bookings.get(req.params.id)
    if (!b || b.customerId !== customerId) throw notFound('رزرو پیدا نشد.')
    if (!HOLDS_SLOT.includes(b.status)) throw badRequest('NOT_ACTIVE', 'این رزرو دیگر فعال نیست.')
    const next = db.bookings.upsert({ ...b, status: 'cancelled', cancelledBy: 'customer', updatedAt: new Date().toISOString() })
    pushHistory(db, customerId, { kind: 'booking', text: `رزرو ${whenText(b.date, b.time)} را لغو کرد`, by: b.name })
    return mine(next)
  })
}

export function registerBookingsAdmin(admin: FastifyInstance, ctx: Ctx) {
  const { db, settings } = ctx
  const notify = bookingNotifier(ctx)

  const view = (b: Booking) => ({ ...b, assigneeName: b.assigneeId ? db.users.get(b.assigneeId)?.name ?? null : null, startsAt: new Date(instantOf(b.date, b.time)).toISOString() })

  admin.get<{ Querystring: { status?: string; from?: string; to?: string } }>('/api/admin/bookings', async (req) => {
    const { status, from, to } = req.query
    return db.bookings
      .filter((b) => (!status || b.status === status) && (!from || b.date >= from) && (!to || b.date <= to))
      .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`))
      .map(view)
  })

  admin.patch<{ Params: { id: string } }>('/api/admin/bookings/:id', async (req) => {
    const b = db.bookings.get(req.params.id)
    if (!b) throw notFound('رزرو پیدا نشد.')
    const body = z
      .object({
        status: z.enum(STATUSES as [BookingStatus, ...BookingStatus[]]).optional(),
        assigneeId: z.string().nullable().optional(),
        adminNote: z.string().trim().max(600).optional(),
        date: DateField.optional(),
        time: TimeField.optional(),
      })
      .parse(req.body)
    if (body.assigneeId && !db.users.get(body.assigneeId)) throw badRequest('USER_NOT_FOUND', 'عضو انتخاب‌شده پیدا نشد.')

    let next: Booking = { ...b, updatedAt: new Date().toISOString() }
    const moved = (body.date && body.date !== b.date) || (body.time && body.time !== b.time)
    if (moved) {
      const e = settings.effective()
      const date = body.date ?? b.date
      const time = body.time ?? b.time
      if (!isFree(availableSlots(db.bookings.list(), e.ops, e.assistant, Date.now(), b.id), date, time)) throw conflict('SLOT_TAKEN', 'این زمان خالی نیست.')
      next = { ...next, date, time }
    }
    if (body.assigneeId !== undefined) next = { ...next, assigneeId: body.assigneeId ?? undefined }
    if (body.adminNote !== undefined) next = { ...next, adminNote: body.adminNote || undefined }
    if (body.status && body.status !== b.status) next = { ...next, status: body.status, ...(body.status === 'cancelled' ? { cancelledBy: 'team' as const } : {}) }
    const saved = db.bookings.upsert(next)

    const by = req.adminUser?.name ?? 'تیم'
    if (saved.status !== b.status || moved) {
      const label = { requested: 'در انتظار تأیید', confirmed: 'تأیید شد', done: 'برگزار شد', cancelled: 'لغو شد', no_show: 'حضور نیافت' }[saved.status]
      pushHistory(db, saved.customerId, { kind: 'booking', text: moved ? `زمان مشاوره به ${whenText(saved.date, saved.time)} تغییر کرد` : `مشاوره ${whenText(saved.date, saved.time)}: ${label}`, by })
      if (saved.status === 'confirmed' && (b.status !== 'confirmed' || moved)) void notify(saved, `یاپراک: مشاوره شما ${moved ? 'به ' : 'برای '}${whenText(saved.date, saved.time)} ${moved ? 'منتقل و ' : ''}تأیید شد. منتظر دیدار شما هستیم.`)
      if (saved.status === 'cancelled') void notify(saved, `یاپراک: متأسفانه مشاوره ${whenText(saved.date, saved.time)} لغو شد. برای زمان دیگر دوباره رزرو کنید.`)
    }
    return view(saved)
  })
}
