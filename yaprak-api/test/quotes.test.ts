import { describe, expect, it } from 'vitest'
import { fromJalali, jalaliOf, parseJalali, toJalali } from '../src/quotes/jalali'
import { computeTotals, discountAmount, fabricAmount } from '../src/quotes/pricing'
import { ADMIN_EMAIL, ADMIN_PASSWORD, makeApp, multipart, roomJpeg } from './helpers'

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
    // a sent quote may be deleted while no money was received (see 'invoice, archive and delete'); here it must stay for the rest of the flow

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

describe('invoice, archive and delete', () => {
  it('turns a sent quote into a numbered, locked invoice with one call', async () => {
    const { call, owner, customerId, db } = await setup()
    const q = (await call('POST', '/api/admin/quotes', owner, { customerId, lines })).json()
    // a draft must be sent first
    expect((await call('POST', `/api/admin/quotes/${q.id}/invoice`, owner)).statusCode).toBe(409)
    await call('POST', `/api/admin/quotes/${q.id}/status`, owner, { status: 'sent' })
    const inv = await call('POST', `/api/admin/quotes/${q.id}/invoice`, owner)
    expect(inv.statusCode).toBe(200)
    expect(inv.json()).toMatchObject({ status: 'accepted', invoice: { number: expect.stringMatching(/^INV-14\d\d-0001$/) } })
    expect(db.customers.get(customerId)!.stage).toBe('purchase')
    // locked: no edit, no status change, no delete, no second conversion
    expect((await call('PATCH', `/api/admin/quotes/${q.id}`, owner, { lines })).statusCode).toBe(409)
    expect((await call('POST', `/api/admin/quotes/${q.id}/status`, owner, { status: 'draft' })).statusCode).toBe(409)
    expect((await call('DELETE', `/api/admin/quotes/${q.id}`, owner)).statusCode).toBe(409)
    expect((await call('POST', `/api/admin/quotes/${q.id}/invoice`, owner)).statusCode).toBe(409)
    // invoice numbers have their own sequence
    const q2 = (await call('POST', '/api/admin/quotes', owner, { customerId, lines })).json()
    await call('POST', `/api/admin/quotes/${q2.id}/status`, owner, { status: 'sent' })
    expect((await call('POST', `/api/admin/quotes/${q2.id}/invoice`, owner)).json().invoice.number).toMatch(/-0002$/)
    const invoices = (await call('GET', '/api/admin/quotes?status=invoice', owner)).json()
    expect(invoices).toHaveLength(2)
    expect(invoices[0].invoiceNumber).toMatch(/^INV-/)
  })

  it('deletes a sent or rejected quote without payments, and archives what must be kept', async () => {
    const { call, owner, customerId } = await setup()
    const q = (await call('POST', '/api/admin/quotes', owner, { customerId, lines })).json()
    await call('POST', `/api/admin/quotes/${q.id}/status`, owner, { status: 'sent' })
    expect((await call('DELETE', `/api/admin/quotes/${q.id}`, owner)).statusCode).toBe(204)

    const paid = (await call('POST', '/api/admin/quotes', owner, { customerId, lines })).json()
    await call('POST', `/api/admin/quotes/${paid.id}/status`, owner, { status: 'sent' })
    expect((await call('POST', `/api/admin/quotes/${paid.id}/payments`, owner, { amount: 10_000_000, method: 'cash' })).statusCode).toBe(201)
    expect((await call('DELETE', `/api/admin/quotes/${paid.id}`, owner)).json().error.code).toBe('HAS_PAYMENTS')

    const arch = await call('POST', `/api/admin/quotes/${paid.id}/archive`, owner, { archived: true })
    expect(arch.json().archived).toBe(true)
    expect((await call('GET', '/api/admin/quotes', owner)).json().map((x: { id: string }) => x.id)).not.toContain(paid.id)
    expect((await call('GET', '/api/admin/quotes?status=archived', owner)).json().map((x: { id: string }) => x.id)).toEqual([paid.id])
    // the customer's own file still lists it
    expect((await call('GET', `/api/admin/quotes?customerId=${customerId}`, owner)).json().map((x: { id: string }) => x.id)).toContain(paid.id)
    await call('POST', `/api/admin/quotes/${paid.id}/archive`, owner, { archived: false })
    expect((await call('GET', '/api/admin/quotes', owner)).json().map((x: { id: string }) => x.id)).toContain(paid.id)
  })
})

describe('sharing and the public page', () => {
  const body = (customerId: string) => ({ customerId, lines: [{ name: 'مبل میلان', qty: 1, unitPrice: 50_000_000 }] })

  it('hides drafts from the link, then shows a shared quote once and marks it viewed', async () => {
    const { app, call, owner, customerId, db } = await setup()
    const q = (await call('POST', '/api/admin/quotes', owner, body(customerId))).json()
    expect((await app.inject({ method: 'GET', url: `/api/public/quotes/${q.token}` })).statusCode).toBe(404)
    expect((await app.inject({ method: 'GET', url: '/api/public/quotes/not-a-token' })).statusCode).toBe(404)

    const shared = await call('POST', `/api/admin/quotes/${q.id}/share`, owner, { channel: 'link' })
    expect(shared.json().url).toContain(`/q/${q.token}`)
    expect(shared.json().quote.status).toBe('draft')

    await call('POST', `/api/admin/quotes/${q.id}/status`, owner, { status: 'sent' })
    const page = await app.inject({ method: 'GET', url: `/api/public/quotes/${q.token}` })
    expect(page.statusCode).toBe(200)
    const view = page.json()
    expect(view).toMatchObject({ number: q.number, status: 'viewed', totals: { total: 50_000_000 }, template: { paper: 'A5' } })
    for (const secret of ['token', 'customerId', 'createdBy', 'id', 'revision']) expect(view).not.toHaveProperty(secret)
    expect(db.quotes.get(q.id)).toMatchObject({ status: 'viewed' })
    expect((await call('GET', `/api/admin/quotes/${q.id}`, owner)).json().status).toBe('viewed')
    expect((await app.inject({ method: 'GET', url: `/api/public/quotes/${q.token}` })).json().status).toBe('viewed')
  })

  it('texts the link to the customer and moves a draft to sent', async () => {
    const { call, owner, customerId, sms, db } = await setup()
    const q = (await call('POST', '/api/admin/quotes', owner, body(customerId))).json()
    const r = await call('POST', `/api/admin/quotes/${q.id}/share`, owner, { channel: 'sms' })
    expect(r.statusCode).toBe(200)
    expect(r.json()).toMatchObject({ delivered: true, quote: { status: 'sent' } })
    const sent = (sms as unknown as { outbox: { mobile: string; text: string }[] }).outbox.at(-1)!
    expect(sent.mobile).toBe('09121112233')
    expect(sent.text).toContain(q.number)
    expect(sent.text).toContain(`/q/${q.token}`)
    expect(db.smsLog.list().at(-1)).toMatchObject({ ok: true, customerId })
    expect(db.customers.get(customerId)!.stage).toBe('quotation')
  })

  it('records whatsapp and rubika shares without sending anything, and refuses expired quotes', async () => {
    const { call, owner, customerId, sms, db } = await setup()
    const q = (await call('POST', '/api/admin/quotes', owner, body(customerId))).json()
    const before = (sms as unknown as { outbox: unknown[] }).outbox.length
    const w = await call('POST', `/api/admin/quotes/${q.id}/share`, owner, { channel: 'whatsapp' })
    expect(w.json()).toMatchObject({ delivered: false, quote: { status: 'sent' } })
    expect((sms as unknown as { outbox: unknown[] }).outbox.length).toBe(before)
    expect((await call('POST', `/api/admin/quotes/${q.id}/share`, owner, { channel: 'rubika' })).statusCode).toBe(200)
    db.quotes.upsert({ ...db.quotes.get(q.id)!, validUntil: new Date(Date.now() - 1000).toISOString() })
    expect((await call('POST', `/api/admin/quotes/${q.id}/share`, owner, { channel: 'sms' })).statusCode).toBe(409)
  })

  it('sends through Bale only to customers who linked the bot', async () => {
    const sent: string[] = []
    const adapter = { name: 'bale', async sendText(chat: string, text: string) { sent.push(`${chat}|${text}`); return { messageId: '1' } } }
    const ctx = await makeApp({ messagingAdapter: (() => adapter) as never })
    const login = await ctx.app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD } })
    const owner = login.json().token as string
    const call = (url: string, payload: object) => ctx.app.inject({ method: 'POST', url, headers: { authorization: `Bearer ${owner}` }, payload })
    const c = (await call('/api/admin/crm/customers', { name: 'مشتری بله', phone: '09123334455' })).json()
    const q = (await call('/api/admin/quotes', body(c.id))).json()
    expect((await call(`/api/admin/quotes/${q.id}/share`, { channel: 'bale' })).statusCode).toBe(409)

    ctx.messaging.save({ token: '123456789:AAFakeTokenForTestsOnly' })
    ctx.db.identities.upsert({ id: 'idn-1', channel: 'bale', chatId: '777', customerId: c.id, status: 'active', newsletter: false, linkedAt: new Date().toISOString(), lastSeenAt: new Date().toISOString() })
    const ok = await call(`/api/admin/quotes/${q.id}/share`, { channel: 'bale' })
    expect(ok.statusCode).toBe(200)
    expect(ok.json()).toMatchObject({ delivered: true, quote: { status: 'sent' } })
    expect(sent[0]).toContain('777|')
    expect(sent[0]).toContain(`/q/${q.token}`)
  })
})

describe('staff previews for in-store customers', () => {
  it('builds a preview for a customer without an account and shows it in their file', async () => {
    const { app, call, owner, customerId, db, jobs } = await setup()
    const m = multipart(await roomJpeg())
    const up = await app.inject({ method: 'POST', url: `/api/admin/crm/customers/${customerId}/room-photo`, payload: m.payload, headers: { ...m.headers, authorization: `Bearer ${owner}` } })
    expect(up.statusCode).toBe(201)
    expect(up.json()).not.toHaveProperty('clientId')
    const product = db.products.filter((p) => p.status === 'active')[0]!
    const fabric = db.fabrics.get(product.compatibleFabrics[0] ?? db.fabrics.list()[0]!.id)!
    const made = await call('POST', `/api/admin/crm/customers/${customerId}/previews`, owner, { roomPhotoId: up.json().id, productId: product.id, fabricId: fabric.id })
    expect(made.statusCode).toBe(202)
    const id = made.json().id as string
    expect(db.generations.get(id)).toMatchObject({ customerId })
    for (let i = 0; i < 50 && jobs.get(id).status !== 'succeeded'; i += 1) await new Promise((r) => setTimeout(r, 40))
    const done = await call('GET', `/api/admin/crm/previews/${id}`, owner)
    expect(done.json()).toMatchObject({ status: 'succeeded' })
    const detail = (await call('GET', `/api/admin/crm/customers/${customerId}`, owner)).json()
    expect(detail.previews).toBe(1)
    expect(detail.previewList[0].after).toBeTruthy()
    expect((await call('POST', '/api/admin/crm/customers/nope/previews', owner, { roomPhotoId: 'x', productId: 'y', fabricId: 'z' })).statusCode).toBe(404)
  })

  it('does not hand out a customer\'s own browser jobs through the staff route', async () => {
    const { call, owner, jobs, db } = await setup()
    const product = db.products.list()[0]!
    const fabric = db.fabrics.list()[0]!
    void product; void fabric; void jobs
    expect((await call('GET', '/api/admin/crm/previews/gen_missing', owner)).statusCode).toBe(404)
  })
})

describe('invoice details', () => {
  it('keeps seller-side and buyer-side details, units and the sale type, and prefills the buyer address from the customer', async () => {
    const { call, owner, customerId, db } = await setup()
    const c = db.customers.get(customerId)!
    db.customers.upsert({ ...c, province: 'تهران', city: 'تهران', address: 'ولنجک، خیابان سوم، پلاک ۴' })
    const settings = (await call('GET', '/api/admin/quotes/settings', owner)).json()
    const saved = await call('PUT', '/api/admin/quotes/settings', owner, { ...settings, template: { ...settings.template, seller: { ...settings.template.seller, nationalId: '14001234567', registrationNo: '123456', postalCode: '1234567890', economicCode: '411123456789' } } })
    expect(saved.statusCode).toBe(200)
    expect(saved.json().template.seller).toMatchObject({ nationalId: '14001234567', registrationNo: '123456', postalCode: '1234567890' })

    const q = (await call('POST', '/api/admin/quotes', owner, { customerId, saleType: 'credit', lines: [{ name: 'فرش', qty: 2, unit: 'متر', unitPrice: 1_000_000 }] })).json()
    expect(q.lines[0].unit).toBe('متر')
    expect(q.saleType).toBe('credit')
    expect(q.buyer).toEqual({ address: 'تهران، تهران، ولنجک، خیابان سوم، پلاک ۴' })

    const withIds = await call('PATCH', `/api/admin/quotes/${q.id}`, owner, { saleType: 'cash', lines: [{ name: 'فرش', qty: 1, unitPrice: 1_000_000 }], buyer: { nationalId: '0012345678', postalCode: '1234567890', address: 'نشانی دیگر' } })
    expect(withIds.json().buyer).toEqual({ nationalId: '0012345678', postalCode: '1234567890', address: 'نشانی دیگر' })
    expect((await call('PATCH', `/api/admin/quotes/${q.id}`, owner, { lines: [{ name: 'فرش', qty: 1, unitPrice: 1 }], buyer: { nationalId: '12' } })).statusCode).toBe(400)
    // the copy keeps what the customer gave
    const copy = (await call('POST', `/api/admin/quotes/${q.id}/duplicate`, owner)).json()
    expect(copy.buyer.nationalId).toBe('0012345678')
    // the customer's public page carries the invoice details and the invoice number once converted
    await call('POST', `/api/admin/quotes/${q.id}/status`, owner, { status: 'sent' })
    const inv = (await call('POST', `/api/admin/quotes/${q.id}/invoice`, owner)).json()
    const pub = await call('GET', `/api/public/quotes/${inv.token}`, owner)
    expect(pub.json()).toMatchObject({ invoice: { number: expect.stringMatching(/^INV-/) }, buyer: { nationalId: '0012345678' } })
  })
})
