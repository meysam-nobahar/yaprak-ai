import { describe, expect, it } from 'vitest'
import { availableSlots, instantOf } from '../src/bookings/slots'
import type { Booking } from '../src/bookings/types'
import { DEFAULT_ASSISTANT } from '../src/assistant/settings'
import { DEFAULT_OPS } from '../src/ops/settings'
import type { MockSms } from '../src/sms/mock'
import { ADMIN_EMAIL, ADMIN_PASSWORD, makeApp, signUp } from './helpers'

const hours = { ...DEFAULT_ASSISTANT, hoursFrom: '09:00', hoursTo: '12:00', hoursDays: [0, 1, 2, 3, 4] }
const ops = { ...DEFAULT_OPS, bookingSlotMinutes: 60, bookingDaysAhead: 7, bookingLeadHours: 2, bookingParallel: 1 }
// Wednesday 2026-10-14, 08:00 in Tehran
const now = instantOf('2026-10-14', '08:00')

const held = (date: string, time: string, status: Booking['status'] = 'requested'): Booking => ({ id: `b-${date}-${time}`, customerId: 'c', name: 'x', mobile: '09120000000', date, time, durationMin: 60, status, createdAt: '', updatedAt: '' })

describe('consultation times', () => {
  it('cuts the working hours into slots, skips closed days and the lead time, and hides taken slots', () => {
    const days = availableSlots([], ops, hours, now)
    // today: 09:00 is inside the 2 hour lead time, 10:00 is the first one
    expect(days[0]).toEqual({ date: '2026-10-14', times: ['10:00', '11:00'] })
    // Thursday and Friday are not working days
    expect(days.some((d) => d.date === '2026-10-15' || d.date === '2026-10-16')).toBe(false)
    expect(days[1]!.date).toBe('2026-10-17')
    expect(days[1]!.times).toEqual(['09:00', '10:00', '11:00'])

    const taken = availableSlots([held('2026-10-17', '10:00')], ops, hours, now)
    expect(taken[1]!.times).toEqual(['09:00', '11:00'])
    // a cancelled booking frees its slot; a bigger team can take two at once
    expect(availableSlots([held('2026-10-17', '10:00', 'cancelled')], ops, hours, now)[1]!.times).toContain('10:00')
    expect(availableSlots([held('2026-10-17', '10:00')], { ...ops, bookingParallel: 2 }, hours, now)[1]!.times).toContain('10:00')
    expect(availableSlots([], { ...ops, bookingEnabled: false }, hours, now)).toEqual([])
  })
})

describe('booking a consultation', () => {
  async function setup() {
    const ctx = await makeApp()
    const sms = ctx.sms as MockSms
    const { token } = await signUp(ctx.app, sms)
    const admin = (await ctx.app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD } })).json().token as string
    const as = (t: string) => ({ authorization: `Bearer ${t}` })
    const slots = async () => (await ctx.app.inject({ method: 'GET', url: '/api/bookings/slots' })).json() as { enabled: boolean; days: { date: string; times: string[] }[] }
    const book = (payload: object, t = token) => ctx.app.inject({ method: 'POST', url: '/api/bookings', headers: as(t), payload })
    const adminCall = (method: 'GET' | 'PATCH', url: string, payload?: object) => ctx.app.inject({ method, url, headers: as(admin), payload })
    return { ...ctx, sms, token, as, slots, book, adminCall }
  }

  it('needs a signed-in customer, takes a free slot once, and texts the customer', async () => {
    const { app, sms, slots, book } = await setup()
    const day = (await slots()).days[0]!
    const time = day.times[0]!
    expect((await app.inject({ method: 'POST', url: '/api/bookings', payload: { date: day.date, time } })).statusCode).toBe(401)

    const before = sms.outbox.length
    const ok = await book({ date: day.date, time, topic: 'انتخاب پارچه' })
    expect(ok.statusCode).toBe(201)
    expect(ok.json()).toMatchObject({ date: day.date, time, status: 'requested', topic: 'انتخاب پارچه' })
    expect(ok.json().adminNote).toBeUndefined()
    await new Promise((r) => setTimeout(r, 20))
    expect(sms.outbox.length).toBeGreaterThan(before)

    // the same time is gone for everyone now
    const again = await (async () => { const { token } = await signUp(app, sms, '09351112233', 'علی', 30); return book({ date: day.date, time }, token) })()
    expect(again.statusCode).toBe(409)
    expect((await slots()).days.find((d) => d.date === day.date)?.times ?? []).not.toContain(time)
    // a time that was never offered is refused
    expect((await book({ date: '2020-01-01', time: '10:00' })).statusCode).toBe(409)
  })

  it('limits active bookings per person and lets the customer cancel, which frees the slot', async () => {
    const { slots, book, app, as, token } = await setup()
    const all = (await slots()).days.flatMap((d) => d.times.map((t) => ({ date: d.date, time: t })))
    const a = await book(all[0]!)
    const b = await book(all[1]!)
    expect([a.statusCode, b.statusCode]).toEqual([201, 201])
    expect((await book(all[2]!)).statusCode).toBe(400)

    const mine = (await app.inject({ method: 'GET', url: '/api/bookings/mine', headers: as(token) })).json()
    expect(mine).toHaveLength(2)
    const cancel = await app.inject({ method: 'POST', url: `/api/bookings/${a.json().id}/cancel`, headers: as(token) })
    expect(cancel.json().status).toBe('cancelled')
    expect((await slots()).days.flatMap((d) => d.times.map((t) => `${d.date} ${t}`))).toContain(`${all[0]!.date} ${all[0]!.time}`)
    expect((await book(all[2]!)).statusCode).toBe(201)
  })

  it('lets the team confirm (customer is texted), move to a free time and see it in the inbox', async () => {
    const { sms, slots, book, adminCall } = await setup()
    const all = (await slots()).days.flatMap((d) => d.times.map((t) => ({ date: d.date, time: t })))
    const created = (await book(all[0]!)).json()

    const inbox = (await adminCall('GET', '/api/admin/ops/inbox')).json().items as { kind: string }[]
    expect(inbox.some((i) => i.kind === 'booking')).toBe(true)

    const before = sms.outbox.length
    const confirmed = await adminCall('PATCH', `/api/admin/bookings/${created.id}`, { status: 'confirmed', adminNote: 'نمونه پارچه را بیاورد' })
    expect(confirmed.statusCode).toBe(200)
    expect(confirmed.json()).toMatchObject({ status: 'confirmed', adminNote: 'نمونه پارچه را بیاورد' })
    await new Promise((r) => setTimeout(r, 20))
    expect(sms.outbox.length).toBeGreaterThan(before)

    const moved = await adminCall('PATCH', `/api/admin/bookings/${created.id}`, { date: all[3]!.date, time: all[3]!.time })
    expect(moved.json()).toMatchObject({ date: all[3]!.date, time: all[3]!.time })
    expect((await adminCall('PATCH', `/api/admin/bookings/${created.id}`, { date: '2020-01-01', time: '10:00' })).statusCode).toBe(409)
    const list = (await adminCall('GET', '/api/admin/bookings?status=confirmed')).json()
    expect(list).toHaveLength(1)
    // once confirmed it no longer waits in the inbox as a request
    expect(((await adminCall('GET', '/api/admin/ops/inbox')).json().items as { kind: string }[]).some((i) => i.kind === 'booking')).toBe(false)
  })

  it('removes a customer\'s bookings when they delete their account', async () => {
    const { app, db, slots, book, as, token } = await setup()
    const first = (await slots()).days[0]!
    await book({ date: first.date, time: first.times[0]! })
    expect(db.bookings.size).toBe(1)
    expect((await app.inject({ method: 'DELETE', url: '/api/customers/me', headers: as(token) })).statusCode).toBe(204)
    expect(db.bookings.size).toBe(0)
  })
})
