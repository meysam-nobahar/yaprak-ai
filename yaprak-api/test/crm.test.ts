import { describe, expect, it } from 'vitest'
import type { MockSms } from '../src/sms/mock'
import { ADMIN_EMAIL, ADMIN_PASSWORD, makeApp, multipart, roomJpeg, signUp } from './helpers'

const CLIENT = { 'x-client-id': 'client-aaaaaaaa' }

async function admin() {
  const ctx = await makeApp()
  const token = (await ctx.app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD } })).json().token as string
  const h = { authorization: `Bearer ${token}` }
  const call = (method: 'GET' | 'POST' | 'PATCH', url: string, payload?: object) => ctx.app.inject({ method, url, headers: h, payload })
  return { ...ctx, h, call }
}

describe('crm customers', () => {
  it('lists registered customers with what they built, newest activity first', async () => {
    const { app, jobs, sms, call } = await admin()
    const { token } = await signUp(app, sms as MockSms, '09123456789', 'سارا', 26)
    const m = multipart(await roomJpeg())
    const up = (await app.inject({ method: 'POST', url: '/api/uploads', payload: m.payload, headers: { ...m.headers, ...CLIENT } })).json()
    const gen = await app.inject({ method: 'POST', url: '/api/generations', headers: { ...CLIENT, authorization: `Bearer ${token}` }, payload: { roomPhotoId: up.id, productId: 'prd-chilan', fabricId: 'fab-8543' } })
    expect(gen.statusCode).toBe(202)
    await jobs.idle()

    const list = (await call('GET', '/api/admin/crm/customers')).json()
    expect(list).toHaveLength(1)
    expect(list[0]).toMatchObject({ name: 'سارا', phone: '09123456789', stage: 'new', age: 26, registered: true, previews: 1, product: 'چیلان' })
    expect(list[0].images.length).toBeGreaterThan(0)
    expect(JSON.stringify(list)).not.toContain('passwordHash')

    const detail = (await call('GET', `/api/admin/crm/customers/${list[0].id}`)).json()
    expect(detail.timeline.map((e: { kind: string }) => e.kind)).toEqual(expect.arrayContaining(['signup', 'preview']))
    expect(detail.previewList[0]).toMatchObject({ product: 'چیلان', status: 'succeeded' })
    expect(detail.previewList[0].after).toBeTruthy()
  })

  it('adds a lead by hand, which later becomes an account without losing its history', async () => {
    const { app, sms, call, db } = await admin()
    const lead = await call('POST', '/api/admin/crm/customers', { name: 'نگار رضایی', phone: '۰۹۱۹۸۷۶۴۷۳۲', stage: 'interested', source: 'اینستاگرام' })
    expect(lead.statusCode).toBe(201)
    expect(lead.json()).toMatchObject({ phone: '09198764732', stage: 'interested', registered: false, source: 'اینستاگرام' })
    expect((await call('POST', '/api/admin/crm/customers', { name: 'نگار', phone: '09198764732' })).statusCode).toBe(409)
    expect((await call('POST', '/api/admin/crm/customers', { name: 'نگار', phone: '123' })).statusCode).toBe(400)

    const id = lead.json().id as string
    await call('POST', `/api/admin/crm/customers/${id}/notes`, { text: 'فردا تماس گرفته شود.' })

    // a lead cannot sign in, but can sign up with the same number: the record is kept
    const login = await app.inject({ method: 'POST', url: '/api/auth/otp/request', payload: { intent: 'login', mobile: '09198764732' } })
    expect(login.statusCode).toBe(404)
    const { res } = await signUp(app, sms as MockSms, '09198764732', 'نگار رضایی', 29)
    expect(res.statusCode).toBe(201)
    expect(res.json().customer.id).toBe(id)
    expect(db.customers.list()).toHaveLength(1)
    const after = (await call('GET', `/api/admin/crm/customers/${id}`)).json()
    expect(after).toMatchObject({ registered: true, stage: 'interested', age: 29 })
    expect(after.notes).toHaveLength(1)
  })

  it('moves a stage, sets an owner and tags, and writes each change to the history', async () => {
    const { call, h } = await admin()
    const id = (await call('POST', '/api/admin/crm/customers', { name: 'علی', phone: '09351112233' })).json().id as string
    const owner = (await call('GET', '/api/admin/team')).json()[0].id as string

    const patched = (await call('PATCH', `/api/admin/crm/customers/${id}`, { stage: 'consultation', ownerId: owner, tags: ['فوری', 'گربه دارد', 'فوری'] })).json()
    expect(patched).toMatchObject({ stage: 'consultation', ownerId: owner, tags: ['فوری', 'گربه دارد'] })
    const kinds = patched.timeline.filter((e: { by?: string }) => e.by).map((e: { kind: string }) => e.kind).sort()
    expect(kinds).toEqual(['owner', 'stage', 'tags'])
    expect(patched.timeline.find((e: { kind: string }) => e.kind === 'stage').title).toContain('مشاوره')

    expect((await call('PATCH', `/api/admin/crm/customers/${id}`, { stage: 'nonsense' })).statusCode).toBe(400)
    expect((await call('PATCH', `/api/admin/crm/customers/${id}`, { ownerId: 'adm-404' })).statusCode).toBe(400)
    expect((await call('PATCH', '/api/admin/crm/customers/nope', { stage: 'new' })).statusCode).toBe(404)

    // filters
    expect((await call('GET', '/api/admin/crm/customers?stage=quotation')).json()).toHaveLength(0)
    expect((await call('GET', '/api/admin/crm/customers?stage=consultation')).json()).toHaveLength(1)
    expect((await call('GET', '/api/admin/crm/customers?query=فوری')).json()).toHaveLength(1)
    expect((await call('GET', '/api/admin/crm/customers?query=zzz')).json()).toHaveLength(0)
    expect(h.authorization).toBeTruthy()
  })

  it('records notes with the author and keeps a message sent from the profile in the history', async () => {
    const { call, sms } = await admin()
    const id = (await call('POST', '/api/admin/crm/customers', { name: 'علی', phone: '09351112233' })).json().id as string
    const noted = (await call('POST', `/api/admin/crm/customers/${id}/notes`, { text: 'ابعاد درِ ورودی را تأیید کرد.' })).json()
    expect(noted.notes[0]).toMatchObject({ text: 'ابعاد درِ ورودی را تأیید کرد.', author: 'مدیر یاپراک' })
    expect((await call('POST', `/api/admin/crm/customers/${id}/notes`, { text: '  ' })).statusCode).toBe(400)

    const sent = await call('POST', '/api/admin/sms/send', { audience: 'numbers', mobiles: ['09351112233'], text: 'مبل شما آماده بازدید است.', customerId: id })
    expect(sent.statusCode).toBe(200)
    expect((sms as MockSms).outbox.some((m) => m.mobile === '09351112233' && !m.otp)).toBe(true)
    const detail = (await call('GET', `/api/admin/crm/customers/${id}`)).json()
    expect(detail.timeline.some((e: { kind: string; title: string }) => e.kind === 'sms' && e.title.includes('مبل شما آماده'))).toBe(true)
  })

  it('does not message people who only exist as leads when sending to all customers', async () => {
    const { call, sms, app } = await admin()
    await call('POST', '/api/admin/crm/customers', { name: 'علی', phone: '09351112233' })
    await signUp(app, sms as MockSms, '09123456789')
    const res = await call('POST', '/api/admin/sms/send', { audience: 'customers', text: 'اطلاعیه' })
    expect(res.json().sent).toBe(1)
  })

  it('needs an admin token', async () => {
    const { app } = await makeApp()
    for (const url of ['/api/admin/crm/customers', '/api/admin/team', '/api/admin/notifications', '/api/admin/projects', '/api/admin/dashboard']) {
      expect((await app.inject(url)).statusCode).toBe(401)
    }
  })
})

describe('admin projects, notifications and dashboard', () => {
  it('shows real builds, archives one and reports numbers from the database', async () => {
    const { app, jobs, sms, call } = await admin()
    const { token } = await signUp(app, sms as MockSms)
    const m = multipart(await roomJpeg())
    const up = (await app.inject({ method: 'POST', url: '/api/uploads', payload: m.payload, headers: { ...m.headers, ...CLIENT } })).json()
    for (const fabricId of ['fab-8543', 'fab-8541']) {
      await app.inject({ method: 'POST', url: '/api/generations', headers: { ...CLIENT, authorization: `Bearer ${token}` }, payload: { roomPhotoId: up.id, productId: 'prd-chilan', fabricId } })
    }
    await jobs.idle()

    const projects = (await call('GET', '/api/admin/projects')).json()
    expect(projects).toHaveLength(2)
    expect(projects[0]).toMatchObject({ customerName: 'سارا', status: 'completed', productName: 'چیلان', versions: 2 })
    expect((await call('POST', `/api/admin/projects/${projects[0].id}/archive`)).statusCode).toBe(204)
    expect((await call('GET', '/api/admin/projects')).json()).toHaveLength(1)

    const dash = (await call('GET', '/api/admin/dashboard')).json()
    expect(dash.kpis.map((k: { id: string }) => k.id)).toEqual(['new', 'done', 'booking', 'sales', 'hot', 'handoff'])
    expect(dash.kpis.find((k: { id: string }) => k.id === 'new').value).toBe(1)
    expect(dash.kpis.find((k: { id: string }) => k.id === 'done').value).toBe(2)
    expect(dash.weekly).toHaveLength(7)
    expect(dash.weekly.at(-1)).toMatchObject({ projects: 2, customers: 1 })
    // the funnel counts the people who joined in the period: one customer, who made previews
    expect(dash.funnel.map((f: { id: string }) => f.id)).toEqual(['signup', 'preview', 'contact', 'quote', 'won'])
    expect(dash.funnel[0].count).toBe(1)
    expect(dash.funnel[1].count).toBe(1)
    expect(dash.topFabrics.length).toBeGreaterThan(0)
    expect(dash.activities.length).toBeGreaterThan(0)

    const notes = (await call('GET', '/api/admin/notifications')).json()
    expect(notes.some((n: { title: string }) => n.title === 'مشتری جدید')).toBe(true)
  })
})
