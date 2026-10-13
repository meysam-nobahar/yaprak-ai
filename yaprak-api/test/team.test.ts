import { describe, expect, it } from 'vitest'
import { canAccess } from '../src/routes/permissions'
import { ADMIN_EMAIL, ADMIN_PASSWORD, makeApp } from './helpers'

type App = Awaited<ReturnType<typeof makeApp>>['app']
const login = async (app: App, email: string, password: string) => app.inject({ method: 'POST', url: '/api/auth/login', payload: { email, password } })
const tokenOf = async (app: App, email: string, password: string) => (await login(app, email, password)).json().token as string
const as = (token: string) => ({ authorization: `Bearer ${token}` })

async function setup() {
  const ctx = await makeApp()
  const owner = await tokenOf(ctx.app, ADMIN_EMAIL, ADMIN_PASSWORD)
  const call = (method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', url: string, token: string, payload?: object) => ctx.app.inject({ method, url, headers: as(token), payload })
  return { ...ctx, owner, call }
}

describe('permission table', () => {
  it('opens the sales areas to everyone and keeps system areas for the right roles', () => {
    expect(canAccess('support', 'GET', '/api/admin/crm/customers')).toBe(true)
    expect(canAccess('support', 'POST', '/api/admin/crm/customers/x/notes')).toBe(true)
    expect(canAccess('support', 'GET', '/api/admin/products')).toBe(true)
    expect(canAccess('support', 'POST', '/api/admin/products')).toBe(false)
    expect(canAccess('manager', 'POST', '/api/admin/products')).toBe(true)
    expect(canAccess('manager', 'PUT', '/api/admin/settings')).toBe(false)
    expect(canAccess('manager', 'GET', '/api/admin/messaging')).toBe(false)
    expect(canAccess('admin', 'GET', '/api/admin/messaging')).toBe(true)
    expect(canAccess('support', 'POST', '/api/admin/sms/send')).toBe(false)
    expect(canAccess('manager', 'POST', '/api/admin/sms/send')).toBe(true)
    expect(canAccess('manager', 'GET', '/api/admin/team')).toBe(true)
    expect(canAccess('manager', 'POST', '/api/admin/team')).toBe(false)
    expect(canAccess('support', 'GET', '/api/admin/me')).toBe(true)
  })
})

describe('team accounts', () => {
  it('lets the owner add a person, who signs in with the one-time password and is limited by role', async () => {
    const { app, call, owner } = await setup()
    const created = await call('POST', '/api/admin/team', owner, { name: 'سارا فروش', email: 'Sara@Yaprak.IR', role: 'support' })
    expect(created.statusCode).toBe(201)
    const { member, tempPassword } = created.json()
    expect(member).toMatchObject({ email: 'sara@yaprak.ir', role: 'support', active: true })
    expect(JSON.stringify(created.json())).not.toContain('passwordHash')

    const staff = await tokenOf(app, 'sara@yaprak.ir', tempPassword)
    expect((await call('GET', '/api/admin/crm/customers', staff)).statusCode).toBe(200)
    expect((await call('GET', '/api/admin/products', staff)).statusCode).toBe(200)
    expect((await call('GET', '/api/admin/settings', staff)).statusCode).toBe(403)
    expect((await call('PUT', '/api/admin/settings', staff, {})).statusCode).toBe(403)
    expect((await call('POST', '/api/admin/team', staff, { name: 'x y', email: 'x@y.ir', role: 'admin' })).statusCode).toBe(403)
    expect((await call('POST', '/api/admin/categories', staff, { name: 'نمونه' })).statusCode).toBe(403)
    expect((await call('GET', '/api/admin/messaging', staff)).statusCode).toBe(403)

    // duplicate email
    expect((await call('POST', '/api/admin/team', owner, { name: 'سارا دوم', email: 'sara@yaprak.ir', role: 'support' })).statusCode).toBe(409)
  })

  it('records who registered a customer', async () => {
    const { app, call, owner } = await setup()
    const { tempPassword } = (await call('POST', '/api/admin/team', owner, { name: 'علی فروش', email: 'ali@yaprak.ir', role: 'support' })).json()
    const staff = await tokenOf(app, 'ali@yaprak.ir', tempPassword)
    const c = (await call('POST', '/api/admin/crm/customers', staff, { name: 'مشتری حضوری', phone: '09121112233' })).json()
    expect(c.registeredBy).toMatchObject({ name: 'علی فروش' })
    const detail = (await call('GET', `/api/admin/crm/customers/${c.id}`, owner)).json()
    expect(detail.registeredBy).toMatchObject({ name: 'علی فروش' })
  })

  it('takes effect at once when someone is deactivated or changes role, and protects the last admin', async () => {
    const { app, call, owner, db } = await setup()
    const made = (await call('POST', '/api/admin/team', owner, { name: 'کمک مدیر', email: 'help@yaprak.ir', role: 'manager' })).json()
    const manager = await tokenOf(app, 'help@yaprak.ir', made.tempPassword)
    expect((await call('GET', '/api/admin/crm/customers', manager)).statusCode).toBe(200)
    await call('PATCH', `/api/admin/team/${made.member.id}`, owner, { active: false })
    expect((await call('GET', '/api/admin/crm/customers', manager)).statusCode).toBe(401)
    expect((await login(app, 'help@yaprak.ir', made.tempPassword)).statusCode).toBe(401)

    const ownerId = db.users.find((u) => u.email === ADMIN_EMAIL)!.id
    expect((await call('PATCH', `/api/admin/team/${ownerId}`, owner, { role: 'support' })).statusCode).toBe(400)
    expect((await call('PATCH', `/api/admin/team/${ownerId}`, owner, { active: false })).statusCode).toBe(400)
  })

  it('lets people change their own name and password, and reset by a manager works', async () => {
    const { app, call, owner } = await setup()
    const me = await call('PATCH', '/api/admin/me', owner, { name: 'مدیر تازه' })
    expect(me.json().name).toBe('مدیر تازه')
    expect((await call('POST', '/api/admin/me/password', owner, { current: 'wrong-password', next: 'brand-new-pass-1' })).statusCode).toBe(401)
    expect((await call('POST', '/api/admin/me/password', owner, { current: ADMIN_PASSWORD, next: 'short' })).statusCode).toBe(400)
    expect((await call('POST', '/api/admin/me/password', owner, { current: ADMIN_PASSWORD, next: 'brand-new-pass-1' })).statusCode).toBe(200)
    expect((await login(app, ADMIN_EMAIL, ADMIN_PASSWORD)).statusCode).toBe(401)
    expect((await login(app, ADMIN_EMAIL, 'brand-new-pass-1')).statusCode).toBe(200)

    const made = (await call('POST', '/api/admin/team', owner, { name: 'علی', email: 'a@yaprak.ir', role: 'support' })).json()
    const reset = (await call('POST', `/api/admin/team/${made.member.id}/reset-password`, owner)).json()
    expect(reset.tempPassword).not.toBe(made.tempPassword)
    expect((await login(app, 'a@yaprak.ir', made.tempPassword)).statusCode).toBe(401)
    expect((await login(app, 'a@yaprak.ir', reset.tempPassword)).statusCode).toBe(200)
  })
})
