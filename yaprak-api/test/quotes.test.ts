import { describe, expect, it } from 'vitest'
import { fromJalali, jalaliOf, parseJalali, toJalali } from '../src/quotes/jalali'
import { computeTotals, discountAmount, fabricAmount } from '../src/quotes/pricing'
import { ADMIN_EMAIL, ADMIN_PASSWORD, makeApp } from './helpers'

describe('jalali', () => {
  it('converts both ways on known dates', () => {
    expect(toJalali(2026, 3, 21)).toEqual({ jy: 1405, jm: 1, jd: 1 })
    expect(toJalali(2024, 3, 20)).toEqual({ jy: 1403, jm: 1, jd: 1 })
    expect(fromJalali(1403, 12, 30)).toEqual({ gy: 2025, gm: 3, gd: 20 })
    expect(toJalali(2026, 10, 14)).toEqual({ jy: 1405, jm: 7, jd: 22 })
    for (const [y, m, d] of [[1399, 12, 30], [1400, 1, 1], [1405, 6, 31], [1408, 12, 30]] as const) {
      const g = fromJalali(y, m, d)
      expect(toJalali(g.gy, g.gm, g.gd)).toEqual({ jy: y, jm: m, jd: d })
    }
    expect(jalaliOf('2026-10-14T12:00:00Z').jy).toBe(1405)
  })

  it('parses Persian digits and refuses days that do not exist', () => {
    expect(parseJalali('۱۴۰۵/۷/۲۲')).toEqual({ jy: 1405, jm: 7, jd: 22 })
    expect(parseJalali('1405-07-22')).toEqual({ jy: 1405, jm: 7, jd: 22 })
    expect(parseJalali('1405/07/31')).toBeNull()
    expect(parseJalali('1405/12/30')).toBeNull()
    expect(parseJalali('1403/12/30')).not.toBeNull()
    expect(parseJalali('hello')).toBeNull()
  })
})

describe('pricing', () => {
  it('prices fabric per meter or as a total', () => {
    expect(fabricAmount({ name: 'a', mode: 'per-meter', pricePerMeter: 1_500_000, meters: 7.5 })).toBe(11_250_000)
    expect(fabricAmount({ name: 'a', mode: 'total', total: 9_000_000 })).toBe(9_000_000)
    expect(fabricAmount(undefined)).toBe(0)
  })

  it('applies a discount only when on, never below zero, and VAT on the discounted amount', () => {
    expect(discountAmount(1_000_000, { enabled: false, type: 'percent', value: 10 })).toBe(0)
    expect(discountAmount(1_000_000, { enabled: true, type: 'percent', value: 10 })).toBe(100_000)
    expect(discountAmount(1_000_000, { enabled: true, type: 'amount', value: 5_000_000 })).toBe(1_000_000)
    expect(computeTotals([600_000, 400_000], { enabled: true, type: 'percent', value: 10 }, { enabled: true, rate: 10 })).toEqual({ subtotal: 1_000_000, discount: 100_000, taxable: 900_000, vat: 90_000, total: 990_000 })
    expect(computeTotals([1_000_000], { enabled: false, type: 'percent', value: 50 }, { enabled: false, rate: 10 }).total).toBe(1_000_000)
  })
})

async function setup() {
  const ctx = await makeApp()
  const login = await ctx.app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD } })
  const owner = login.json().token as string
  const call = (method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', url: string, token: string, payload?: object) => ctx.app.inject({ method, url, headers: { authorization: `Bearer ${token}` }, payload })
  const created = await call('POST', '/api/admin/crm/customers', owner, { name: 'مشتری فروشگاه', phone: '09121112233' })
  return { ...ctx, owner, call, customerId: created.json().id as string }
}

const lines = [
  { name: 'مبل میلان', qty: 1, unitPrice: 120_000_000, fabric: { name: 'مخمل', mode: 'per-meter', pricePerMeter: 2_000_000, meters: 6 } },
  { name: 'پاف', qty: 2, unitPrice: 8_000_000 },
]

describe('quotes API', () => {
  it('writes a numbered quote with server-side totals, and numbers count up', async () => {
    const { call, owner, customerId, db } = await setup()
    const r = await call('POST', '/api/admin/quotes', owner, { customerId, lines, discount: { enabled: true, type: 'percent', value: 5 }, delivery: { date: '۱۴۰۵/۰۸/۱۵', note: 'تحویل درب منزل' } })
    expect(r.statusCode).toBe(201)
    const q = r.json()
    expect(q.number).toMatch(/^PF-14\d\d-0001$/)
    expect(q.status).toBe('draft')
    expect(q.lines[0]).toMatchObject({ fabricAmount: 12_000_000, lineTotal: 132_000_000 })
    expect(q.lines[1].lineTotal).toBe(16_000_000)
    expect(q.totals).toEqual({ subtotal: 148_000_000, discount: 7_400_000, taxable: 140_600_000, vat: 0, total: 140_600_000 })
    expect(q.delivery.date).toBe('1405/08/15')
    expect(q.customer).toEqual({ name: 'مشتری فروشگاه', phone: '09121112233' })
    expect(q.validDays).toBe(7)
    expect(q.token.length).toBeGreaterThan(20)
    expect((await call('POST', '/api/admin/quotes', owner, { customerId, lines })).json().number).toMatch(/-0002$/)
    expect(db.customers.get(customerId)!.history?.[0]?.kind).toBe('quote')
  })

  it('copies name, SKU and image from a catalog product and rejects bad input', async () => {
    const { call, owner, customerId, db } = await setup()
    const product = db.products.list()[0]!
    const ok = await call('POST', '/api/admin/quotes', owner, { customerId, lines: [{ productId: product.id, qty: 1, unitPrice: 50_000_000 }] })
    expect(ok.json().lines[0]).toMatchObject({ productId: product.id, name: product.name, sku: product.sku })
    for (const bad of [
      { lines: [] },
      { lines: [{ name: 'x', qty: 0, unitPrice: 1 }] },
      { lines: [{ name: 'x', qty: 1, unitPrice: 1.5 }] },
      { lines: [{ name: 'x', qty: 1, unitPrice: -5 }] },
      { lines: [{ name: 'x', qty: 1, unitPrice: 1, fabric: { name: 'f', mode: 'per-meter' } }] },
      { lines: [{ productId: 'nope', qty: 1, unitPrice: 1 }] },
      { lines: [{ name: 'x', qty: 1, unitPrice: 100 }], discount: { enabled: true, type: 'amount', value: 500 } },
      { lines: [{ name: 'x', qty: 1, unitPrice: 100 }], delivery: { date: '1405/13/40' } },
    ]) {
      expect((await call('POST', '/api/admin/quotes', owner, { customerId, ...bad })).statusCode).toBe(400)
    }
    expect((await call('POST', '/api/admin/quotes', owner, { customerId: 'missing', lines })).statusCode).toBe(404)
  })

  it('uses the saved defaults for VAT and terms, and the sales lead can change them', async () => {
    const { call, owner, customerId } = await setup()
    const s = (await call('GET', '/api/admin/quotes/settings', owner)).json()
    expect(s.defaults).toMatchObject({ validDays: 7, vatEnabled: false })
    const saved = await call('PUT', '/api/admin/quotes/settings', owner, { template: { ...s.template, seller: { ...s.template.seller, phone: '021-123' } }, defaults: { validDays: 3, vatEnabled: true, vatRate: 10, terms: ['شرط یک'] } })
    expect(saved.statusCode).toBe(200)
    const q = (await call('POST', '/api/admin/quotes', owner, { customerId, lines: [{ name: 'x', qty: 1, unitPrice: 1_000_000 }] })).json()
    expect(q).toMatchObject({ validDays: 3, vat: { enabled: true, rate: 10 }, terms: ['شرط یک'] })
    expect(q.totals).toMatchObject({ vat: 100_000, total: 1_100_000 })
  })

  it('edits only drafts, walks the status flow, moves the funnel stage and logs it', async () => {
    const { call, owner, customerId, db } = await setup()
    const q = (await call('POST', '/api/admin/quotes', owner, { customerId, lines })).json()
    const edited = await call('PATCH', `/api/admin/quotes/${q.id}`, owner, { lines: [{ name: 'مبل', qty: 1, unitPrice: 10_000_000 }] })
    expect(edited.json()).toMatchObject({ revision: 1, totals: { total: 10_000_000 } })

    expect((await call('POST', `/api/admin/quotes/${q.id}/status`, owner, { status: 'accepted' })).statusCode).toBe(409)
    const sent = await call('POST', `/api/admin/quotes/${q.id}/status`, owner, { status: 'sent' })
    expect(sent.json().status).toBe('sent')
    expect(db.customers.get(customerId)!.stage).toBe('quotation')
    expect((await call('PATCH', `/api/admin/quotes/${q.id}`, owner, { lines })).statusCode).toBe(409)
    expect((await call('DELETE', `/api/admin/quotes/${q.id}`, owner)).statusCode).toBe(400)

    const back = await call('POST', `/api/admin/quotes/${q.id}/status`, owner, { status: 'draft' })
    expect(back.json().status).toBe('draft')
    await call('POST', `/api/admin/quotes/${q.id}/status`, owner, { status: 'sent' })
    expect((await call('POST', `/api/admin/quotes/${q.id}/status`, owner, { status: 'accepted' })).json().status).toBe('accepted')
    expect(db.customers.get(customerId)!.stage).toBe('purchase')
    expect((await call('POST', `/api/admin/quotes/${q.id}/status`, owner, { status: 'draft' })).statusCode).toBe(409)
    const timeline = (await call('GET', `/api/admin/crm/customers/${customerId}`, owner)).json().timeline
    expect(timeline.some((e: { kind: string; title: string }) => e.kind === 'quote' && e.title.includes('پذیرفته'))).toBe(true)
  })

  it('shows a sent quote as expired once its date has passed, and a reopened one gets a fresh window', async () => {
    const { call, owner, customerId, db } = await setup()
    const q = (await call('POST', '/api/admin/quotes', owner, { customerId, lines, validDays: 1 })).json()
    await call('POST', `/api/admin/quotes/${q.id}/status`, owner, { status: 'sent' })
    db.quotes.upsert({ ...db.quotes.get(q.id)!, validUntil: new Date(Date.now() - 1000).toISOString() })
    expect((await call('GET', `/api/admin/quotes/${q.id}`, owner)).json().status).toBe('expired')
    expect((await call('GET', '/api/admin/quotes?status=expired', owner)).json()).toHaveLength(1)
    expect((await call('POST', `/api/admin/quotes/${q.id}/status`, owner, { status: 'accepted' })).statusCode).toBe(409)
    const again = (await call('POST', `/api/admin/quotes/${q.id}/status`, owner, { status: 'draft' })).json()
    expect(Date.parse(again.validUntil)).toBeGreaterThan(Date.now())
  })

  it('duplicates into a new draft, lists and filters, deletes drafts', async () => {
    const { call, owner, customerId } = await setup()
    const q = (await call('POST', '/api/admin/quotes', owner, { customerId, lines })).json()
    const copy = (await call('POST', `/api/admin/quotes/${q.id}/duplicate`, owner)).json()
    expect(copy.id).not.toBe(q.id)
    expect(copy.number).not.toBe(q.number)
    expect(copy.totals.total).toBe(q.totals.total)
    expect((await call('GET', `/api/admin/quotes?customerId=${customerId}`, owner)).json()).toHaveLength(2)
    expect((await call('GET', `/api/admin/quotes?query=${q.number}`, owner)).json()).toHaveLength(1)
    expect((await call('DELETE', `/api/admin/quotes/${copy.id}`, owner)).statusCode).toBe(204)
    expect((await call('GET', `/api/admin/quotes/${copy.id}`, owner)).statusCode).toBe(404)
  })

  it('lets a sales employee write quotes but not change the sheet settings', async () => {
    const { call, owner, customerId } = await setup()
    const made = (await call('POST', '/api/admin/team', owner, { name: 'کارمند فروش', email: 'staff@test.ir', role: 'support' })).json()
    const login = await call('POST', '/api/auth/login', '', { email: 'staff@test.ir', password: made.tempPassword })
    const staff = login.json().token as string
    const q = await call('POST', '/api/admin/quotes', staff, { customerId, lines })
    expect(q.statusCode).toBe(201)
    expect(q.json().createdBy.name).toBe('کارمند فروش')
    const s = (await call('GET', '/api/admin/quotes/settings', staff)).json()
    expect(s.template.paper).toBe('A5')
    expect((await call('PUT', '/api/admin/quotes/settings', staff, s)).statusCode).toBe(403)
  })
})
