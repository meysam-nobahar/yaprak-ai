import { describe, expect, it } from 'vitest'
import { MockSms } from '../src/sms/mock'
import { runReminders } from '../src/quotes/schedule'
import { ADMIN_EMAIL, ADMIN_PASSWORD, makeApp } from './helpers'

/** The quote totals 100,000,000 rial. */
const lines = [{ name: 'مبل میلان', qty: 1, unitPrice: 100_000_000 }]
const hours = (h: number) => new Date(Date.now() + h * 3_600_000).toISOString()
const fakeSettings = (offsets: number[]) => ({ effective: () => ({ ops: { payReminderOffsets: offsets } }) }) as never

async function setup() {
  const sms = new MockSms()
  const ctx = await makeApp({ sms })
  const token = (await ctx.app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD } })).json().token as string
  const call = (method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', url: string, payload?: object) => ctx.app.inject({ method, url, headers: { authorization: `Bearer ${token}` }, payload })
  const customerId = (await call('POST', '/api/admin/crm/customers', { name: 'مشتری فروشگاه', phone: '09121112233' })).json().id as string
  const q = (await call('POST', '/api/admin/quotes', { customerId, lines })).json()
  await call('POST', `/api/admin/quotes/${q.id}/status`, { status: 'sent' })
  return { ...ctx, sms, call, quoteId: q.id as string }
}

describe('scheduled payments', () => {
  it('adds, edits and removes future payments within what is still owed', async () => {
    const { call, quoteId } = await setup()
    const a = await call('POST', `/api/admin/quotes/${quoteId}/schedule`, { amount: 40_000_000, dueAt: hours(240), note: 'قسط اول' })
    expect(a.statusCode).toBe(201)
    const id = a.json().schedule[0].id as string
    expect((await call('POST', `/api/admin/quotes/${quoteId}/schedule`, { amount: 70_000_000, dueAt: hours(480) })).statusCode).toBe(400)
    expect((await call('POST', `/api/admin/quotes/${quoteId}/schedule`, { amount: 60_000_000, dueAt: hours(480) })).statusCode).toBe(201)
    expect((await call('PATCH', `/api/admin/quotes/${quoteId}/schedule/${id}`, { amount: 50_000_000 })).statusCode).toBe(400)
    const moved = await call('PATCH', `/api/admin/quotes/${quoteId}/schedule/${id}`, { dueAt: hours(300) })
    expect(moved.json().schedule[0].notified).toEqual([])
    expect((await call('DELETE', `/api/admin/quotes/${quoteId}/schedule/${id}`)).json().schedule).toHaveLength(1)
  })

  it('records an instalment as a real payment when it is marked paid', async () => {
    const { call, quoteId } = await setup()
    const id = (await call('POST', `/api/admin/quotes/${quoteId}/schedule`, { amount: 40_000_000, dueAt: hours(48) })).json().schedule[0].id as string
    const paid = (await call('POST', `/api/admin/quotes/${quoteId}/schedule/${id}/paid`, { method: 'transfer', ref: '123' })).json()
    expect(paid.payment.paid).toBe(40_000_000)
    expect(paid.schedule[0].status).toBe('paid')
    expect((await call('POST', `/api/admin/quotes/${quoteId}/schedule/${id}/paid`, { method: 'cash' })).statusCode).toBe(409)
    expect((await call('GET', '/api/admin/reminders')).json().items).toHaveLength(0)
  })

  it('lists open instalments soonest first with their state', async () => {
    const { call, quoteId } = await setup()
    await call('POST', `/api/admin/quotes/${quoteId}/schedule`, { amount: 30_000_000, dueAt: hours(100) })
    await call('POST', `/api/admin/quotes/${quoteId}/schedule`, { amount: 30_000_000, dueAt: hours(5) })
    const r = (await call('GET', '/api/admin/reminders')).json()
    expect(r.items.map((x: { state: string }) => x.state)).toEqual(['today', 'later'])
    expect(r.settings.offsets).toEqual([1440, 120, 60])
  })

  it('sends an instalment to the customer by sms and builds a wa.me address', async () => {
    const { call, quoteId, sms } = await setup()
    const id = (await call('POST', `/api/admin/quotes/${quoteId}/schedule`, { amount: 40_000_000, dueAt: hours(48) })).json().schedule[0].id as string
    const s = await call('POST', `/api/admin/quotes/${quoteId}/schedule/${id}/send`, { channel: 'sms' })
    expect(s.statusCode).toBe(200)
    expect(sms.outbox.at(-1)).toMatchObject({ mobile: '09121112233' })
    const w = (await call('POST', `/api/admin/quotes/${quoteId}/schedule/${id}/send`, { channel: 'whatsapp' })).json()
    expect(w.waUrl).toMatch(/^https:\/\/wa\.me\/989121112233\?text=/)
    expect(w.webUrl).toContain('web.whatsapp.com')
    expect((await call('GET', '/api/admin/reminders')).json().items[0].sentAt).toBeTruthy()
  })

  it('texts the team once per offset, only to people who asked, and not in a burst after downtime', async () => {
    const { call, db, sms, quoteId } = await setup()
    const id = (await call('POST', `/api/admin/quotes/${quoteId}/schedule`, { amount: 40_000_000, dueAt: hours(1.5) })).json().schedule[0].id as string
    const deps = { db, sms, settings: fakeSettings([1440, 120, 60]) }
    // nobody asked yet: the offsets are marked, nothing is sent
    expect(await runReminders(deps)).toBe(0)
    const sent = (await call('PUT', '/api/admin/reminders/settings', { smsMe: true, mobile: '09125556677' }))
    expect(sent.json().smsMe).toBe(true)
    // 1 day and 2 hours were reached at once (the quote was written 1.5 h before it falls due): one text, not two
    await call('PATCH', `/api/admin/quotes/${quoteId}/schedule/${id}`, { dueAt: hours(1.5) })
    sms.outbox.length = 0
    expect(await runReminders(deps)).toBe(1)
    expect(sms.outbox).toHaveLength(1)
    expect(sms.outbox[0]!.mobile).toBe('09125556677')
    // nothing repeats within the same window
    expect(await runReminders(deps)).toBe(0)
    // the 1-hour offset arrives later
    expect(await runReminders(deps, new Date(Date.now() + 40 * 60_000))).toBe(1)
    // and the due time itself
    expect(await runReminders(deps, new Date(Date.now() + 100 * 60_000))).toBe(1)
    expect(sms.outbox.at(-1)!.text).toContain('سررسید')
  })

  it('refuses an sms number that is not a mobile, and offsets from a support member', async () => {
    const { call } = await setup()
    expect((await call('PUT', '/api/admin/reminders/settings', { smsMe: true, mobile: '123' })).statusCode).toBe(400)
    expect((await call('PUT', '/api/admin/reminders/settings', { offsets: [30, 1440] })).json().offsets).toEqual([1440, 30])
    expect((await call('PUT', '/api/admin/reminders/settings', { offsets: [1] })).statusCode).toBe(400)
  })
})
