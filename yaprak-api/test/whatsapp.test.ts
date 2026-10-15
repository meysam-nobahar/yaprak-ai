import { describe, expect, it } from 'vitest'
import { createDb } from '../src/db/store'
import { WhatsAppService } from '../src/whatsapp/service'
import { ADMIN_EMAIL, ADMIN_PASSWORD, makeApp } from './helpers'

const by = { id: 'u1', name: 'کارمند' }

async function service() {
  const db = await createDb()
  let t = Date.parse('2026-10-15T10:00:00Z')
  const wa = new WhatsAppService(db, () => t)
  db.customers.upsert({ id: 'c1', mobile: '09121234567', name: 'سارا', createdAt: new Date(t).toISOString() })
  db.customers.upsert({ id: 'c2', mobile: '09351234567', name: 'علی', createdAt: new Date(t).toISOString() })
  wa.rotateKey()
  wa.saveConfig({ enabled: true, minGapSeconds: 10, hourlyLimit: 3 })
  return { db, wa, advance: (s: number) => (t += s * 1000) }
}

describe('whatsapp outbox rules', () => {
  it('refuses to send while off or without a key, and checks the recipient and the text', async () => {
    const db = await createDb()
    const wa = new WhatsAppService(db)
    db.customers.upsert({ id: 'c1', mobile: '09121234567', name: 'سارا', createdAt: new Date().toISOString() })
    expect(() => wa.saveConfig({ enabled: true })).toThrow('کلید')
    wa.rotateKey()
    expect(() => wa.enqueue({ customerId: 'c1', kind: 'text', text: 'سلام', by })).toThrow('فعال نیست')
    wa.saveConfig({ enabled: true })
    expect(() => wa.enqueue({ customerId: 'nope', kind: 'text', text: 'سلام', by })).toThrow()
    expect(() => wa.enqueue({ customerId: 'c1', kind: 'text', text: ' ', by })).toThrow('متن')
    expect(() => wa.enqueue({ customerId: 'c1', kind: 'image', fileUrl: 'https://evil.example/x.jpg', by })).toThrow('فایل')
    expect(() => wa.enqueue({ customerId: 'c1', kind: 'image', fileUrl: '/files/../secret', by })).toThrow('فایل')
    expect(wa.enqueue({ customerId: 'c1', kind: 'image', fileUrl: '/files/results/a.jpg', text: 'نتیجه', by }).status).toBe('queued')
  })

  it('stops a double click and caps messages per person per day', async () => {
    const { wa } = await service()
    wa.enqueue({ customerId: 'c1', kind: 'text', text: 'سلام سارا', by })
    expect(() => wa.enqueue({ customerId: 'c1', kind: 'text', text: 'سلام سارا', by })).toThrow('در صف')
    for (let i = 0; i < 19; i++) wa.enqueue({ customerId: 'c1', kind: 'text', text: `پیام ${i}`, by })
    expect(() => wa.enqueue({ customerId: 'c1', kind: 'text', text: 'یکی دیگر', by })).toThrow('زیادی')
  })

  it('hands out one message at a time, oldest first, honouring the gap and the hourly cap', async () => {
    const { wa, advance } = await service()
    wa.enqueue({ customerId: 'c1', kind: 'text', text: 'اول', by })
    advance(1)
    wa.enqueue({ customerId: 'c2', kind: 'text', text: 'دوم', by })

    const first = wa.claim()
    expect(first.message?.text).toBe('اول')
    // the server holds the gateway back: a second message waits for the gap
    const early = wa.claim()
    expect(early.message).toBeNull()
    expect(early.waitSeconds).toBeGreaterThan(0)
    expect(wa.report(first.message!.id, { ok: true }).status).toBe('sent')

    advance(11)
    const two = wa.claim().message!
    expect(two.text).toBe('دوم')
    wa.report(two.id, { ok: true })
    // the cap is 3 an hour: a third goes, a fourth waits
    advance(11)
    wa.enqueue({ customerId: 'c1', kind: 'text', text: 'سوم', by })
    wa.enqueue({ customerId: 'c2', kind: 'text', text: 'چهارم', by })
    const three = wa.claim().message!
    wa.report(three.id, { ok: true })
    advance(11)
    const capped = wa.claim()
    expect(capped.message).toBeNull()
    expect(capped.waitSeconds).toBe(120)
  })

  it('retries a temporary failure with back-off, gives up after three tries and never retries a permanent one', async () => {
    const { wa, advance, db } = await service()
    const m = wa.enqueue({ customerId: 'c1', kind: 'text', text: 'سلام', by })
    let c = wa.claim().message!
    expect(wa.report(c.id, { ok: false, error: 'شبکه' }).status).toBe('queued')
    // not before the back-off
    advance(11)
    expect(wa.claim().message).toBeNull()
    advance(70)
    c = wa.claim().message!
    expect(c.attempts).toBe(2)
    wa.report(c.id, { ok: false, error: 'شبکه' })
    advance(200)
    c = wa.claim().message!
    expect(wa.report(c.id, { ok: false, error: 'شبکه' }).status).toBe('failed')
    expect(wa.retry(m.id).status).toBe('queued')
    wa.cancel(m.id)

    const p = wa.enqueue({ customerId: 'c2', kind: 'text', text: 'سلام علی', by })
    advance(20)
    const claimed = wa.claim().message!
    expect(claimed.id).toBe(p.id)
    expect(wa.report(claimed.id, { ok: false, error: 'در واتس‌اپ نیست', permanent: true }).status).toBe('failed')
    expect(db.waOutbox.get(p.id)?.error).toContain('واتس‌اپ')
  })

  it('puts a message the gateway took and never answered back in line', async () => {
    const { wa, advance } = await service()
    wa.enqueue({ customerId: 'c1', kind: 'text', text: 'سلام', by })
    const taken = wa.claim().message!
    advance(60 * 4)
    expect(wa.claim().message?.id).toBe(taken.id)
  })

  it('writes a sent message into the customer history and lets a queued one be cancelled only', async () => {
    const { wa, db, advance } = await service()
    const a = wa.enqueue({ customerId: 'c1', kind: 'text', text: 'سلام', by, about: 'پیش‌فاکتور PF-1' })
    const b = wa.enqueue({ customerId: 'c2', kind: 'text', text: 'سلام علی', by })
    wa.report(wa.claim().message!.id, { ok: true })
    expect(db.customers.get('c1')!.history![0]).toMatchObject({ kind: 'whatsapp', by: 'کارمند' })
    expect(() => wa.cancel(a.id)).toThrow('در صف')
    advance(15)
    expect(wa.cancel(b.id).status).toBe('cancelled')
    expect(wa.claim().message).toBeNull()
  })
})

describe('whatsapp over HTTP', () => {
  async function setup() {
    const ctx = await makeApp()
    const owner = (await ctx.app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD } })).json().token as string
    const call = (method: 'GET' | 'POST' | 'PUT', url: string, payload?: object, token = owner) => ctx.app.inject({ method, url, headers: { authorization: `Bearer ${token}` }, payload })
    const key = (await call('POST', '/api/admin/whatsapp/key')).json().key as string
    const gw = (url: string, payload: object = {}, k: string | undefined = key) => ctx.app.inject({ method: 'POST', url, headers: k ? { 'x-gateway-key': k } : {}, payload })
    const customer = ctx.db.customers.upsert({ id: 'cus-1', mobile: '09121234567', name: 'سارا', createdAt: new Date().toISOString() })
    return { ...ctx, owner, call, key, gw, customer }
  }

  it('lets only the gateway key reach the gateway routes, and a new key retires the old one', async () => {
    const { gw, call, key } = await setup()
    expect((await gw('/api/wa-gateway/claim', {}, '')).statusCode).toBe(401)
    expect((await gw('/api/wa-gateway/claim', {}, 'wa_wrong')).statusCode).toBe(401)
    expect((await gw('/api/wa-gateway/claim')).statusCode).toBe(200)
    const fresh = (await call('POST', '/api/admin/whatsapp/key')).json().key as string
    expect(fresh).not.toBe(key)
    expect((await gw('/api/wa-gateway/claim')).statusCode).toBe(401)
    expect((await gw('/api/wa-gateway/claim', {}, fresh)).statusCode).toBe(200)
  })

  it('shows the QR to the owner only and treats a silent gateway as off', async () => {
    const { gw, call, db, app } = await setup()
    await gw('/api/wa-gateway/heartbeat', { state: 'qr', qr: 'data:image/png;base64,AAAA' })
    const asOwner = (await call('GET', '/api/admin/whatsapp/status')).json()
    expect(asOwner.gateway.state).toBe('qr')
    expect(asOwner.qr).toBe('data:image/png;base64,AAAA')

    const sara = (await call('POST', '/api/admin/team', { name: 'سارا فروش', email: 'sara@yaprak.ir', role: 'support' })).json()
    const staff = (await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: 'sara@yaprak.ir', password: sara.tempPassword } })).json().token as string
    expect((await call('GET', '/api/admin/whatsapp/status', undefined, staff)).json().qr).toBeNull()
    expect((await call('PUT', '/api/admin/whatsapp/settings', { enabled: true }, staff)).statusCode).toBe(403)
    expect((await call('POST', '/api/admin/whatsapp/key', undefined, staff)).statusCode).toBe(403)
    void db
  })

  it('sends text and a finished preview through the queue and the gateway reports back', async () => {
    const { gw, call, db, customer } = await setup()
    expect((await call('POST', '/api/admin/whatsapp/send', { customerId: customer.id, text: 'سلام' })).statusCode).toBe(409)
    expect((await call('PUT', '/api/admin/whatsapp/settings', { enabled: true, minGapSeconds: 3 })).statusCode).toBe(200)

    db.generations.upsert({ id: 'j1', clientId: 'x', customerId: customer.id, status: 'succeeded', createdAt: new Date().toISOString(), snapshot: { product: { id: 'p', name: 'میلان' }, fabric: { id: 'f', name: 'کتان', hex: '#aaaaaa' } }, roomPhotoUrl: '/files/r.jpg', input: {}, result: { imageUrl: '/files/results/j1.jpg' } } as never)
    const img = await call('POST', '/api/admin/whatsapp/send-preview', { jobId: 'j1' })
    expect(img.statusCode).toBe(201)
    expect(img.json()).toMatchObject({ kind: 'image', hasFile: true, status: 'queued' })
    expect(img.json().text).toContain('میلان')

    const taken = (await gw('/api/wa-gateway/claim')).json()
    expect(taken.message).toMatchObject({ to: '989121234567', kind: 'image', fileUrl: '/files/results/j1.jpg' })
    expect((await gw(`/api/wa-gateway/${taken.message.id}/result`, { ok: true })).json().status).toBe('sent')
    const list = (await call('GET', `/api/admin/whatsapp/outbox?customerId=${customer.id}`)).json()
    expect(list[0]).toMatchObject({ status: 'sent', by: 'مدیر یاپراک' })
    // a preview that is not finished cannot be sent
    db.generations.upsert({ ...db.generations.get('j1')!, id: 'j2', status: 'running', result: null } as never)
    expect((await call('POST', '/api/admin/whatsapp/send-preview', { jobId: 'j2' })).statusCode).toBe(404)
  })

  it('sends a quote link through WhatsApp from the share menu and marks the quote sent', async () => {
    const { call, db, customer } = await setup()
    await call('PUT', '/api/admin/whatsapp/settings', { enabled: true })
    const q = (await call('POST', '/api/admin/quotes', { customerId: customer.id, lines: [{ name: 'مبل', qty: 1, unitPrice: 100_000_000 }] })).json()
    const shared = await call('POST', `/api/admin/quotes/${q.id}/share`, { channel: 'wa' })
    expect(shared.statusCode).toBe(200)
    expect(shared.json().quote.status).toBe('sent')
    const queued = db.waOutbox.list()
    expect(queued).toHaveLength(1)
    expect(queued[0]!.text).toContain('/q/')
    expect(queued[0]!.about).toContain(q.number)
  })

  it('removes a deleted customer\'s messages', async () => {
    const { app, db, call, customer } = await setup()
    await call('PUT', '/api/admin/whatsapp/settings', { enabled: true })
    await call('POST', '/api/admin/whatsapp/send', { customerId: customer.id, text: 'سلام' })
    expect(db.waOutbox.size).toBe(1)
    const { deleteCustomerData } = await import('../src/ops/retention')
    await deleteCustomerData(db, (await makeApp()).storage, customer.id)
    expect(db.waOutbox.size).toBe(0)
    void app
  })
})
