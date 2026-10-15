import { describe, expect, it } from 'vitest'
import { ZarinpalGateway } from '../src/payments/zarinpal'
import { ADMIN_EMAIL, ADMIN_PASSWORD, makeApp } from './helpers'

const MERCHANT = '12345678-1234-1234-1234-123456789012'

/** A stand-in for Zarinpal: records every call and answers like the documented API. */
function fakeZarinpal(opts: { requestCode?: number; verifyCode?: number } = {}) {
  const calls: { url: string; body: Record<string, unknown> }[] = []
  const doFetch = (async (url: string, init: { body: string }) => {
    const body = JSON.parse(init.body) as Record<string, unknown>
    calls.push({ url, body })
    const ok = (data: object) => new Response(JSON.stringify({ data, errors: [] }), { status: 200 })
    if (url.endsWith('/request.json')) {
      if (opts.requestCode && opts.requestCode !== 100) return new Response(JSON.stringify({ data: [], errors: { code: opts.requestCode, message: 'x' } }), { status: 200 })
      return ok({ code: 100, message: 'Success', authority: 'A00000000000000000000000000000012345', fee_type: 'Merchant', fee: 100 })
    }
    if (opts.verifyCode && opts.verifyCode !== 100 && opts.verifyCode !== 101) return new Response(JSON.stringify({ data: [], errors: { code: opts.verifyCode, message: 'x' } }), { status: 200 })
    return ok({ code: opts.verifyCode ?? 100, ref_id: 987654321, card_pan: '603799******1234' })
  }) as unknown as typeof fetch
  return { doFetch, calls }
}

describe('Zarinpal gateway', () => {
  it('talks to the sandbox or live host, in rial, and maps bank errors to Persian messages', async () => {
    const f = fakeZarinpal()
    const live = new ZarinpalGateway(MERCHANT, false, f.doFetch)
    const r = await live.request({ amount: 5_000_000, description: 'x', callbackUrl: 'https://s.ir/cb' })
    expect(r.url).toBe('https://payment.zarinpal.com/pg/StartPay/A00000000000000000000000000000012345')
    expect(f.calls[0]!.url).toBe('https://payment.zarinpal.com/pg/v4/payment/request.json')
    expect(f.calls[0]!.body).toMatchObject({ merchant_id: MERCHANT, amount: 5_000_000, currency: 'IRR', callback_url: 'https://s.ir/cb' })

    const sandbox = new ZarinpalGateway(MERCHANT, true, f.doFetch)
    await sandbox.request({ amount: 1000, description: 'x', callbackUrl: 'https://s.ir/cb' })
    expect(f.calls[1]!.url).toContain('sandbox.zarinpal.com')

    await expect(new ZarinpalGateway(MERCHANT, false, fakeZarinpal({ requestCode: -11 }).doFetch).request({ amount: 1000, description: 'x', callbackUrl: 'https://s.ir/cb' })).rejects.toThrow('مرچنت')
    expect((await live.verify(5_000_000, 'A1')).refId).toBe('987654321')
    expect((await new ZarinpalGateway(MERCHANT, false, fakeZarinpal({ verifyCode: 101 }).doFetch).verify(1, 'A1')).already).toBe(true)
    await expect(new ZarinpalGateway(MERCHANT, false, fakeZarinpal({ verifyCode: -50 }).doFetch).verify(1, 'A1')).rejects.toThrow('یکی نیست')
  })
})

describe('quote payments', () => {
  async function setup(zarinpal = fakeZarinpal()) {
    const ctx = await makeApp({ payFetch: zarinpal.doFetch })
    const admin = (await ctx.app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD } })).json().token as string
    const call = (method: 'GET' | 'POST' | 'PUT' | 'DELETE', url: string, payload?: object) => ctx.app.inject({ method, url, headers: { authorization: `Bearer ${admin}` }, payload })
    const customer = ctx.db.customers.upsert({ id: 'cus-1', mobile: '09121234567', name: 'سارا', createdAt: new Date().toISOString(), stage: 'consultation' })
    // 20 million toman (200,000,000 rial), asks for 30% up front
    const created = await call('POST', '/api/admin/quotes', { customerId: customer.id, lines: [{ name: 'مبل میلان', qty: 1, unitPrice: 200_000_000 }], depositPercent: 30 })
    expect(created.statusCode).toBe(201)
    const quote = created.json() as { id: string; token: string; totals: { total: number } }
    return { ...ctx, call, quote, zarinpal }
  }

  it('records money only on a sent quote, refuses overpaying, accepts the quote on the first payment and blocks reopening', async () => {
    const { call, quote } = await setup()
    expect(quote.totals.total).toBe(200_000_000)
    expect((await call('POST', `/api/admin/quotes/${quote.id}/payments`, { amount: 1_000_000, method: 'cash' })).statusCode).toBe(409)

    await call('POST', `/api/admin/quotes/${quote.id}/status`, { status: 'sent' })
    const first = await call('POST', `/api/admin/quotes/${quote.id}/payments`, { amount: 60_000_000, method: 'transfer', ref: 'TRK-1' })
    expect(first.statusCode).toBe(201)
    expect(first.json()).toMatchObject({ status: 'accepted', payment: { paid: 60_000_000, remaining: 140_000_000, deposit: 60_000_000, depositRemaining: 0, state: 'partial' } })

    expect((await call('POST', `/api/admin/quotes/${quote.id}/payments`, { amount: 150_000_000, method: 'cash' })).statusCode).toBe(400)
    expect((await call('POST', `/api/admin/quotes/${quote.id}/status`, { status: 'draft' })).statusCode).toBe(409)

    const rest = await call('POST', `/api/admin/quotes/${quote.id}/payments`, { amount: 140_000_000, method: 'cheque', ref: 'CH-9' })
    expect(rest.json().payment).toMatchObject({ state: 'paid', remaining: 0 })
  })

  it('voids a payment with a reason and keeps it in the list', async () => {
    const { call, quote } = await setup()
    await call('POST', `/api/admin/quotes/${quote.id}/status`, { status: 'sent' })
    const paid = (await call('POST', `/api/admin/quotes/${quote.id}/payments`, { amount: 10_000_000, method: 'cheque' })).json()
    const pid = paid.payments[0].id as string
    expect((await call('DELETE', `/api/admin/quotes/${quote.id}/payments/${pid}`, { reason: '' })).statusCode).toBe(400)
    const voided = await call('DELETE', `/api/admin/quotes/${quote.id}/payments/${pid}`, { reason: 'چک برگشت خورد' })
    expect(voided.json().payment.paid).toBe(0)
    expect(voided.json().payments[0]).toMatchObject({ status: 'void', voidReason: 'چک برگشت خورد' })
    expect((await call('DELETE', `/api/admin/quotes/${quote.id}/payments/${pid}`, { reason: 'دوباره' })).statusCode).toBe(400)
  })

  it('takes an online deposit: asks the bank, verifies on return, never trusts a failed or foreign callback', async () => {
    const z = fakeZarinpal()
    const { app, call, quote, db } = await setup(z)
    await call('POST', `/api/admin/quotes/${quote.id}/status`, { status: 'sent' })

    // no merchant id yet
    expect((await app.inject({ method: 'POST', url: `/api/public/quotes/${quote.token}/pay`, payload: { kind: 'deposit' } })).statusCode).toBe(503)
    expect((await call('PUT', '/api/admin/settings', { payment: { merchantId: 'short' } })).statusCode).toBe(400)
    expect((await call('PUT', '/api/admin/settings', { payment: { merchantId: MERCHANT, sandbox: true } })).statusCode).toBe(200)

    const started = await app.inject({ method: 'POST', url: `/api/public/quotes/${quote.token}/pay`, payload: { kind: 'deposit' } })
    expect(started.statusCode).toBe(200)
    expect(started.json().url).toContain('sandbox.zarinpal.com/pg/StartPay/')
    expect(z.calls[0]!.body.amount).toBe(60_000_000)
    const cb = new URL(z.calls[0]!.body.callback_url as string)
    const pending = db.quotes.get(quote.id)!.payments![0]!
    expect(pending.status).toBe('pending')

    // a callback with a wrong authority is refused, and nothing is marked paid
    expect((await app.inject({ method: 'GET', url: `${cb.pathname}${cb.search}&Authority=WRONG&Status=OK` })).statusCode).toBe(400)
    expect(db.quotes.get(quote.id)!.payments![0]!.status).toBe('pending')

    const back = await app.inject({ method: 'GET', url: `${cb.pathname}${cb.search}&Authority=${pending.authority}&Status=OK` })
    expect(back.statusCode).toBe(302)
    expect(back.headers.location).toBe(`/q/${quote.token}?pay=ok`)
    const after = db.quotes.get(quote.id)!
    expect(after.payments![0]).toMatchObject({ status: 'paid', ref: '987654321', cardPan: '603799******1234' })
    expect(after.status).toBe('accepted')
    // the same callback again changes nothing
    expect((await app.inject({ method: 'GET', url: `${cb.pathname}${cb.search}&Authority=${pending.authority}&Status=OK` })).headers.location).toContain('pay=ok')
    expect(db.quotes.get(quote.id)!.payments).toHaveLength(1)

    // the customer's page shows what was paid, without card details or staff names
    const pub = (await app.inject({ method: 'GET', url: `/api/public/quotes/${quote.token}` })).json()
    expect(pub.payment).toMatchObject({ paid: 60_000_000, state: 'partial' })
    expect(JSON.stringify(pub)).not.toContain('603799')
    expect(JSON.stringify(pub)).not.toContain('authority')

    // deposit is covered: only "the rest" can still be paid
    expect((await app.inject({ method: 'POST', url: `/api/public/quotes/${quote.token}/pay`, payload: { kind: 'deposit' } })).statusCode).toBe(400)
  })

  it('marks a payment failed when the customer abandons the bank page', async () => {
    const z = fakeZarinpal()
    const { app, call, quote, db } = await setup(z)
    await call('POST', `/api/admin/quotes/${quote.id}/status`, { status: 'sent' })
    await call('PUT', '/api/admin/settings', { payment: { merchantId: MERCHANT } })
    await app.inject({ method: 'POST', url: `/api/public/quotes/${quote.token}/pay`, payload: { kind: 'rest' } })
    const cb = new URL(z.calls[0]!.body.callback_url as string)
    const pending = db.quotes.get(quote.id)!.payments![0]!
    expect(pending.amount).toBe(200_000_000)
    const back = await app.inject({ method: 'GET', url: `${cb.pathname}${cb.search}&Authority=${pending.authority}&Status=NOK` })
    expect(back.headers.location).toBe(`/q/${quote.token}?pay=failed`)
    expect(db.quotes.get(quote.id)!.payments![0]!.status).toBe('failed')
    expect(db.quotes.get(quote.id)!.status).toBe('sent')
  })
})
