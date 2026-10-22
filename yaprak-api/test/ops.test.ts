import { describe, expect, it } from 'vitest'
import { DEFAULT_ASSISTANT } from '../src/assistant/settings'
import { workingMinutes } from '../src/ops/hours'
import { pickOwner } from '../src/ops/assignment'
import { DEFAULT_OPS } from '../src/ops/settings'
import { slaOf } from '../src/ops/sla'
import { ADMIN_EMAIL, ADMIN_PASSWORD, makeApp, multipart, roomJpeg, signUp } from './helpers'
import type { MockSms } from '../src/sms/mock'

const CLIENT = { 'x-client-id': 'client-aaaaaaaa' }
/** Tehran is UTC+3:30 all year. */
const tehran = (iso: string) => Date.parse(`${iso}+03:30`)
// 2026-10-17 is a Saturday (the first working day of the Iranian week)
const SHIFT = { hoursEnabled: true, hoursFrom: '09:00', hoursTo: '17:00', hoursDays: [0, 1, 2, 3, 4] }

describe('working minutes', () => {
  it('counts every minute when working hours are off', () => {
    expect(workingMinutes(tehran('2026-10-17T08:00:00'), tehran('2026-10-17T10:30:00'), { ...SHIFT, hoursEnabled: false })).toBe(150)
  })

  it('counts only the minutes inside the shift', () => {
    expect(workingMinutes(tehran('2026-10-17T08:00:00'), tehran('2026-10-17T11:00:00'), SHIFT)).toBe(120)
    expect(workingMinutes(tehran('2026-10-17T18:00:00'), tehran('2026-10-17T23:00:00'), SHIFT)).toBe(0)
  })

  it('skips days off: Wednesday afternoon to Saturday morning is two short stretches', () => {
    // Wed 16:00-17:00 = 60, Thursday and Friday are off, Sat 09:00-10:00 = 60
    expect(workingMinutes(tehran('2026-10-14T16:00:00'), tehran('2026-10-17T10:00:00'), SHIFT)).toBe(120)
  })

  it('belongs an overnight shift to the day it starts on', () => {
    const night = { hoursEnabled: true, hoursFrom: '22:00', hoursTo: '02:00', hoursDays: [0] }
    // Saturday 21:00 to Sunday 03:00: 22:00-24:00 on Saturday and 00:00-02:00 after midnight = 240
    expect(workingMinutes(tehran('2026-10-17T21:00:00'), tehran('2026-10-18T03:00:00'), night)).toBe(240)
    // Sunday evening is not on the list
    expect(workingMinutes(tehran('2026-10-18T22:00:00'), tehran('2026-10-19T02:00:00'), night)).toBe(0)
  })
})

describe('answer-time status', () => {
  const waiting = (at: string) => ({ status: 'waiting_human' as const, handoffAt: new Date(tehran(at)).toISOString() })
  const around = { ...DEFAULT_ASSISTANT, hoursEnabled: false }

  it('is ok, late and critical by the minutes waited', () => {
    const at = '2026-10-17T10:00:00'
    expect(slaOf(waiting(at), DEFAULT_OPS, around, tehran('2026-10-17T10:10:00'))).toMatchObject({ state: 'ok', waitingMinutes: 10, minutesLeft: 20 })
    expect(slaOf(waiting(at), DEFAULT_OPS, around, tehran('2026-10-17T10:45:00'))).toMatchObject({ state: 'late', minutesLeft: 0 })
    expect(slaOf(waiting(at), DEFAULT_OPS, around, tehran('2026-10-17T12:30:00'))).toMatchObject({ state: 'critical' })
  })

  it('has no status unless the customer is waiting for a person', () => {
    expect(slaOf({ status: 'human', handoffAt: new Date().toISOString() }, DEFAULT_OPS, around)).toBeNull()
    expect(slaOf({ status: 'ai' }, DEFAULT_OPS, around)).toBeNull()
  })

  it('does not run while the team is off when only working hours count', () => {
    const at = '2026-10-16T12:00:00' // Friday noon, a day off
    const s = slaOf(waiting(at), DEFAULT_OPS, { ...DEFAULT_ASSISTANT, ...SHIFT }, tehran('2026-10-17T09:20:00'))!
    expect(s.elapsedMinutes).toBeGreaterThan(1000)
    expect(s.waitingMinutes).toBe(20)
    expect(s.state).toBe('ok')
  })
})

async function setup() {
  const ctx = await makeApp()
  const token = (await ctx.app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD } })).json().token as string
  const h = { authorization: `Bearer ${token}` }
  const call = (method: 'GET' | 'POST' | 'PUT' | 'PATCH', url: string, payload?: object) => ctx.app.inject({ method, url, headers: h, payload })
  const addStaff = async (name: string, email: string) => (await call('POST', '/api/admin/team', { name, email, role: 'support' })).json().member as { id: string }
  return { ...ctx, h, call, addStaff }
}

describe('who gets new work', () => {
  it('picks the least busy active team member and keeps the owner for last', async () => {
    const { db, call, addStaff } = await setup()
    expect(pickOwner(db)?.role).toBe('admin') // nobody else yet
    const a = await addStaff('کارمند الف', 'a@test.ir')
    const b = await addStaff('کارمند ب', 'b@test.ir')
    expect(['کارمند الف', 'کارمند ب']).toContain(pickOwner(db)?.name)
    // give A a customer: B is now the least busy
    const c = (await call('POST', '/api/admin/crm/customers', { name: 'مشتری یک', phone: '09120000001' })).json()
    await call('PATCH', `/api/admin/crm/customers/${c.id}`, { ownerId: a.id })
    expect(pickOwner(db)?.id).toBe(b.id)
    // a deactivated member is never picked
    await call('PATCH', `/api/admin/team/${b.id}`, { active: false })
    expect(pickOwner(db)?.id).toBe(a.id)
  })

  it('gives a customer registered by hand to whoever registered them, and a new sign-up to the least busy member', async () => {
    const { app, db, sms, call, addStaff } = await setup()
    const staff = await addStaff('کارمند', 'staff@test.ir')
    const made = (await call('POST', '/api/admin/crm/customers', { name: 'ثبت دستی', phone: '09120000002' })).json()
    expect(db.customers.get(made.id)!.ownerId).toBeTruthy()
    await signUp(app, sms as MockSms, '09123456780', 'ثبت‌نام‌کننده', 30)
    const created = db.customers.find((c) => c.mobile === '09123456780')!
    expect(created.ownerId).toBe(staff.id)
    expect(created.history?.[0]?.text).toContain('خودکار')
  })

  it('shows customers without an owner, and hands them out on request', async () => {
    const { db, call, addStaff } = await setup()
    await addStaff('کارمند', 'staff2@test.ir')
    const c = db.customers.upsert({ id: 'cus-orphan', mobile: '09120000003', name: 'بی‌مسئول', createdAt: new Date().toISOString() })
    expect((await call('GET', '/api/admin/crm/customers?ownerId=none')).json().map((x: { id: string }) => x.id)).toContain(c.id)
    const res = await call('POST', '/api/admin/crm/assign-unowned')
    expect(res.json().assigned).toBeGreaterThanOrEqual(1)
    expect(db.customers.get(c.id)!.ownerId).toBeTruthy()
    expect((await call('GET', '/api/admin/crm/customers?ownerId=none')).json()).toHaveLength(0)
  })
})

describe('a customer waiting for a person', () => {
  it('gets an owner at once, shows an answer-time status, and is flagged once late', async () => {
    const { app, db, call, addStaff } = await setup()
    await addStaff('کارمند', 'staff3@test.ir')
    const asked = await app.inject({ method: 'POST', url: '/api/chat/human', headers: CLIENT })
    expect(asked.json().conversation.status).toBe('waiting_human')
    const conv = db.conversations.list()[0]!
    expect(conv.assignedAdminId).toBeTruthy()

    const list = (await call('GET', '/api/admin/conversations')).json()
    expect(list.items[0].sla).toMatchObject({ state: 'ok', slaMinutes: 30 })
    expect(list.counts).toMatchObject({ atRisk: 0 })

    // two hours later nobody has answered
    db.conversations.upsert({ ...conv, handoffAt: new Date(Date.now() - 3 * 3600_000).toISOString() })
    await call('PUT', '/api/admin/settings', { assistant: { hoursEnabled: false } })
    const late = (await call('GET', '/api/admin/conversations?risk=1')).json()
    expect(late.items).toHaveLength(1)
    expect(late.items[0].sla.state).toBe('critical')
    expect(late.counts.atRisk).toBe(1)

    const inbox = (await call('GET', '/api/admin/ops/inbox')).json()
    expect(inbox.items[0]).toMatchObject({ kind: 'sla', severity: 'critical', href: `/admin/conversations?c=${conv.id}` })
    expect(inbox.counts.critical).toBe(1)
  })

  it('can be left unassigned when auto-assignment is off', async () => {
    const { app, db, call, addStaff } = await setup()
    await addStaff('کارمند', 'staff4@test.ir')
    await call('PUT', '/api/admin/settings', { ops: { autoAssignHandoffs: false } })
    await app.inject({ method: 'POST', url: '/api/chat/human', headers: CLIENT })
    expect(db.conversations.list()[0]!.assignedAdminId).toBeUndefined()
    expect((await call('GET', '/api/admin/conversations')).json().counts.unassigned).toBe(1)
  })

  it('refuses nonsense answer-time settings', async () => {
    const { call } = await setup()
    expect((await call('PUT', '/api/admin/settings', { ops: { slaMinutes: 60, slaCriticalMinutes: 30 } })).json().error.code).toBe('BAD_SLA')
    const ok = await call('PUT', '/api/admin/settings', { ops: { slaMinutes: 20, slaCriticalMinutes: 90 } })
    expect(ok.json().ops).toMatchObject({ slaMinutes: 20, slaCriticalMinutes: 90 })
  })
})

describe('operations inbox and data health', () => {
  it('lists only real records and links each to its page', async () => {
    const { db, call } = await setup()
    db.customers.upsert({ id: 'cus-x', mobile: '09120000009', name: 'بی‌مسئول', createdAt: new Date().toISOString() })
    const inbox = (await call('GET', '/api/admin/ops/inbox')).json()
    const kinds = inbox.items.map((i: { kind: string }) => i.kind)
    expect(kinds).toContain('unowned')
    expect(inbox.items.find((i: { kind: string }) => i.kind === 'unowned').href).toBe('/admin/customers?owner=none')
    expect(JSON.stringify(inbox)).not.toContain('سارا احمدی')
  })

  it('reports products without a photo and fabrics without a texture', async () => {
    const { db, call } = await setup()
    const fabric = db.fabrics.list()[0]!
    db.fabrics.upsert({ ...fabric, textures: [], texture: undefined })
    const health = (await call('GET', '/api/admin/ops/health')).json()
    expect(health.issues.find((i: { id: string }) => i.id === fabric.id)).toMatchObject({ kind: 'fabric', blocking: true, problems: ['بدون عکس بافت'] })
    expect(health.totals.blockedFabrics).toBeGreaterThanOrEqual(1)
  })
})

describe('quality gate', () => {
  it('hides what the AI cannot reproduce from customers, unless nothing is ready', async () => {
    const { app, db, call } = await setup()
    await call('PUT', '/api/admin/settings', { ops: { requireCompleteCatalog: true } })
    const stamp = new Date().toISOString()
    db.fabrics.upsert({ id: 'fab-bare', name: 'بدون بافت', code: 'BARE-1', hex: '#aaaaaa', collectionId: db.collections.list()[0]!.id, textures: [], properties: { durability: 3, lightness: 3, warmth: 3 }, createdAt: stamp, updatedAt: stamp })
    const fabrics = db.fabrics.list()
    const textured = fabrics.filter((f) => f.textures.length > 0 || f.texture)
    expect(textured.length).toBeGreaterThan(0)
    expect(textured.length).toBeLessThan(fabrics.length)
    const shown = (await app.inject('/api/catalog/fabrics')).json() as { id: string }[]
    expect(shown).toHaveLength(textured.length)

    // with nothing ready the shop must not go empty
    for (const f of fabrics) db.fabrics.upsert({ ...f, textures: [], texture: undefined })
    expect(((await app.inject('/api/catalog/fabrics')).json() as unknown[]).length).toBe(fabrics.length)
    await call('PUT', '/api/admin/settings', { ops: { requireCompleteCatalog: false } })
    for (const f of fabrics) db.fabrics.upsert(f)
    expect(((await app.inject('/api/catalog/fabrics')).json() as unknown[]).length).toBe(fabrics.length)
  })

  it('refuses a preview with a fabric that is hidden, and a published product without a photo', async () => {
    const { app, db, call } = await setup()
    await call('PUT', '/api/admin/settings', { ops: { requireCompleteCatalog: true } })
    const stamp = new Date().toISOString()
    db.fabrics.upsert({ id: 'fab-bare', name: 'بدون بافت', code: 'BARE-1', hex: '#aaaaaa', collectionId: db.collections.list()[0]!.id, textures: [], properties: { durability: 3, lightness: 3, warmth: 3 }, createdAt: stamp, updatedAt: stamp })
    const bare = db.fabrics.list().find((f) => f.textures.length === 0 && !f.texture)!
    const product = db.products.filter((p) => p.status === 'active')[0]!
    const m = multipart(await roomJpeg())
    const up = (await app.inject({ method: 'POST', url: '/api/uploads', payload: m.payload, headers: { ...m.headers, ...CLIENT } })).json()
    const res = await app.inject({ method: 'POST', url: '/api/generations', headers: CLIENT, payload: { roomPhotoId: up.id, productId: product.id, fabricId: bare.id } })
    expect(res.statusCode).toBe(400)
    expect(res.json().error.code).toBe('CATALOG_INCOMPLETE')

    const draft = await call('POST', '/api/admin/products', { ...product, id: undefined, sku: undefined, name: 'بدون عکس', images: [], referenceImages: [], status: 'active', createdAt: undefined, updatedAt: undefined })
    expect(draft.statusCode).toBe(400)
    expect(draft.json().error.code).toBe('PRODUCT_INCOMPLETE')
    const asDraft = await call('POST', '/api/admin/products', { ...product, id: undefined, sku: undefined, name: 'پیش‌نویس بدون عکس', images: [], referenceImages: [], status: 'draft', createdAt: undefined, updatedAt: undefined })
    expect(asDraft.statusCode).toBe(201)
  })
})

describe('commercial data', () => {
  it('is saved by the team and never shown to customers', async () => {
    const { app, db, call } = await setup()
    const product = db.products.filter((p) => p.status === 'active')[0]!
    const fabric = db.fabrics.list()[0]!
    const saved = await call('PUT', `/api/admin/products/${product.id}`, { ...product, commercial: { price: 1_200_000_000, leadTimeDays: 30, stock: 'order', supplier: 'کارگاه الف' } })
    expect(saved.statusCode).toBe(200)
    expect(saved.json().commercial).toMatchObject({ price: 1_200_000_000, leadTimeDays: 30, stock: 'order' })
    await call('PUT', `/api/admin/fabrics/${fabric.id}`, { ...fabric, commercial: { price: 20_000_000, stock: 'in-stock' } })

    const publicProducts = (await app.inject('/api/catalog/products')).json() as Record<string, unknown>[]
    const publicFabrics = (await app.inject('/api/catalog/fabrics')).json() as Record<string, unknown>[]
    expect(JSON.stringify([publicProducts, publicFabrics])).not.toContain('commercial')
    expect(JSON.stringify([publicProducts, publicFabrics])).not.toContain('کارگاه الف')
    expect((await call('GET', '/api/admin/products')).json().find((p: { id: string }) => p.id === product.id).commercial.price).toBe(1_200_000_000)
    expect((await call('PUT', `/api/admin/products/${product.id}`, { ...product, commercial: { price: -5 } })).statusCode).toBe(400)
  })
})

describe('AI operations', () => {
  const job = (over: Record<string, unknown>) => ({
    id: `gen_${Math.random().toString(16).slice(2, 10)}`, clientId: 'c-aaaaaaaa', status: 'succeeded', stage: 'done', progress: 100, input: { roomPhotoId: 'up_x', productId: 'p', fabricId: 'f' }, roomPhotoUrl: '/files/rooms/x.jpg',
    snapshot: { product: { id: 'p', name: 'مبل', category: 'sofa', seats: '', images: [] }, fabric: { id: 'f', name: 'پارچه', hex: '#111111', properties: { durability: 3, lightness: 3, warmth: 3 }, images: [] } },
    result: null, error: null, attempts: 1, createdAt: new Date().toISOString(), ...over,
  }) as never

  it('reports percentiles, cost per model and failure reasons', async () => {
    const { db, call } = await setup()
    const ok = (sec: number, cost: number | undefined, model = 'google/gemini-3-pro-image') => job({ result: { imageUrl: '/files/g.jpg', width: 1, height: 1, model, promptVersion: 'v', durationMs: sec * 1000, ...(cost === undefined ? {} : { costUsd: cost }) }, finishedAt: new Date().toISOString() })
    for (const s of [10, 20, 30, 40, 100]) db.generations.upsert(ok(s, 0.1))
    db.generations.upsert(ok(15, undefined, 'google/gemini-nano-banana-2.1'))
    db.generations.upsert(job({ status: 'failed', error: { code: 'QUOTA', message: 'x' }, requestedModel: 'google/gemini-3-pro-image' }))
    db.generations.upsert(job({ status: 'failed', error: { code: 'QUOTA', message: 'x' }, createdAt: new Date(Date.now() - 90 * 86_400_000).toISOString() })) // outside the 30 days
    const s = (await call('GET', '/api/admin/ops/ai-stats?days=30')).json()
    expect(s.totals).toMatchObject({ jobs: 7, succeeded: 6, failed: 1, p50Seconds: 20, p95Seconds: 100, costUsd: 0.5, avgCostUsd: 0.083, withoutCost: 1 })
    const pro = s.models.find((m: { model: string }) => m.model === 'google/gemini-3-pro-image')
    expect(pro).toMatchObject({ jobs: 6, succeeded: 5, failed: 1, successRate: 83, costUsd: 0.5, avgCostUsd: 0.1 })
    expect(s.failures).toEqual([{ code: 'QUOTA', count: 1 }])
    expect(s.daily).toHaveLength(30)
    expect(s.daily.at(-1)).toMatchObject({ jobs: 6 })
  })

  it('runs a past picture again with the same inputs, and says when the photo is gone', async () => {
    const { app, db, call, jobs } = await setup()
    const m = multipart(await roomJpeg())
    const up = (await app.inject({ method: 'POST', url: '/api/uploads', payload: m.payload, headers: { ...m.headers, ...CLIENT } })).json()
    const product = db.products.filter((p) => p.status === 'active')[0]!
    const first = (await app.inject({ method: 'POST', url: '/api/generations', headers: CLIENT, payload: { roomPhotoId: up.id, productId: product.id, fabricId: db.fabrics.list()[0]!.id } })).json()
    await jobs.idle()
    const again = await call('POST', `/api/admin/generations/${first.id}/rerun`)
    expect(again.statusCode).toBe(202)
    await jobs.idle()
    const row = db.generations.get(again.json().id)!
    expect(row).toMatchObject({ rerunOf: first.id, status: 'succeeded' })
    expect(row.input).toEqual(db.generations.get(first.id)!.input)
    db.uploads.remove(up.id)
    expect((await call('POST', `/api/admin/generations/${first.id}/rerun`)).json().error.code).toBe('PHOTO_GONE')
    expect((await call('POST', '/api/admin/generations/gen_missing/rerun')).statusCode).toBe(404)
  })
})
