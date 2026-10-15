import { describe, expect, it } from 'vitest'
import type { MockSms } from '../src/sms/mock'
import { ADMIN_EMAIL, ADMIN_PASSWORD, makeApp } from './helpers'

type App = Awaited<ReturnType<typeof makeApp>>['app']
const login = (app: App, email = ADMIN_EMAIL, password = ADMIN_PASSWORD) => app.inject({ method: 'POST', url: '/api/auth/login', payload: { email, password } })
const as = (token: string) => ({ authorization: `Bearer ${token}` })

async function setup() {
  const ctx = await makeApp()
  const token = (await login(ctx.app)).json().token as string
  const call = (method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', url: string, payload?: object, t = token) => ctx.app.inject({ method, url, headers: as(t), payload })
  const sms = ctx.sms as MockSms
  const lastCode = () => sms.outbox.at(-1)!.text
  return { ...ctx, token, call, lastCode }
}

describe('two-step sign-in', () => {
  it('turns on only after the phone proves itself, then asks for the SMS code after the password', async () => {
    const { app, db, call, lastCode } = await setup()
    expect((await call('POST', '/api/admin/me/two-factor/start', { mobile: '123' })).statusCode).toBe(400)
    expect((await call('POST', '/api/admin/me/two-factor/start', { mobile: '09123456789' })).statusCode).toBe(200)
    // a wrong code does not turn it on
    expect((await call('POST', '/api/admin/me/two-factor/enable', { mobile: '09123456789', code: '000000' })).statusCode).toBe(400)
    expect((await call('GET', '/api/admin/me')).json().twoFactor).toBe(false)
    const on = await call('POST', '/api/admin/me/two-factor/enable', { mobile: '09123456789', code: lastCode() })
    expect(on.statusCode).toBe(200)
    expect(on.json()).toMatchObject({ twoFactor: true, mobileHint: expect.stringContaining('***') })
    expect(JSON.stringify(on.json())).not.toContain('09123456789')

    // password alone no longer gives a token (the resend wait of the enabling code is not what is being tested)
    for (const r of db.otps.list()) db.otps.remove(r.id)
    const step1 = await login(app)
    expect(step1.statusCode).toBe(200)
    expect(step1.json().token).toBeUndefined()
    expect(step1.json()).toMatchObject({ twoFactor: true, challenge: expect.any(String) })
    const challenge = step1.json().challenge as string

    // the challenge opens nothing in the panel
    expect((await app.inject({ method: 'GET', url: '/api/admin/me', headers: as(challenge) })).statusCode).toBe(401)
    // a wrong code, then the right one
    expect((await app.inject({ method: 'POST', url: '/api/auth/login/verify', payload: { challenge, code: '111111' } })).statusCode).toBe(400)
    const ok = await app.inject({ method: 'POST', url: '/api/auth/login/verify', payload: { challenge, code: lastCode() } })
    expect(ok.statusCode).toBe(200)
    expect((await app.inject({ method: 'GET', url: '/api/admin/me', headers: as(ok.json().token) })).statusCode).toBe(200)
    // an ordinary token is not a challenge
    expect((await app.inject({ method: 'POST', url: '/api/auth/login/verify', payload: { challenge: ok.json().token, code: lastCode() } })).statusCode).toBe(401)
  })

  it('lets a second password step reuse the code that was just sent instead of locking the person out', async () => {
    const { app, db, call, lastCode } = await setup()
    await call('POST', '/api/admin/me/two-factor/start', { mobile: '09123456789' })
    await call('POST', '/api/admin/me/two-factor/enable', { mobile: '09123456789', code: lastCode() })
    // right after enabling, the code that proved the phone is spent and the resend wait is running
    expect((await login(app)).statusCode).toBe(429)
    for (const r of db.otps.list()) db.otps.remove(r.id)

    await login(app)
    const code = lastCode()
    const second = await login(app) // closed the tab and tried again within the wait
    expect(second.statusCode).toBe(200)
    expect(second.json()).toMatchObject({ twoFactor: true })
    // the code from the first SMS still works with the second challenge
    const ok = await app.inject({ method: 'POST', url: '/api/auth/login/verify', payload: { challenge: second.json().challenge, code } })
    expect(ok.statusCode).toBe(200)
  })

  it('needs the password to turn it off, after which sign-in is password-only again', async () => {
    const { app, call, lastCode } = await setup()
    await call('POST', '/api/admin/me/two-factor/start', { mobile: '09123456789' })
    await call('POST', '/api/admin/me/two-factor/enable', { mobile: '09123456789', code: lastCode() })
    expect((await call('POST', '/api/admin/me/two-factor/disable', { password: 'wrong-password' })).statusCode).toBe(401)
    expect((await call('POST', '/api/admin/me/two-factor/disable', { password: ADMIN_PASSWORD })).json().twoFactor).toBe(false)
    expect((await login(app)).json().token).toEqual(expect.any(String))
  })
})

describe('audit log, permission table and prompt history', () => {
  it('records sign-ins (also failed ones) and changes, without any values', async () => {
    const { app, call } = await setup()
    await login(app, ADMIN_EMAIL, 'wrong-password-1')
    await call('POST', '/api/admin/categories', { name: 'دستهٔ آزمایشی' })
    const log = (await call('GET', '/api/admin/audit')).json() as { summary: string; path: string; status: number; fields?: string[] }[]
    expect(log.some((e) => e.path === '/api/auth/login' && e.status === 401)).toBe(true)
    expect(log.some((e) => e.path === '/api/auth/login' && e.status === 200)).toBe(true)
    const made = log.find((e) => e.path === '/api/admin/categories')
    expect(made?.summary).toContain('دسته')
    expect(JSON.stringify(log)).not.toContain('دستهٔ آزمایشی')
  })

  it('shows the permission table and keeps the log for the owner only', async () => {
    const { app, call } = await setup()
    const m = (await call('GET', '/api/admin/permissions')).json()
    expect(m.roles.map((r: { id: string }) => r.id)).toEqual(expect.arrayContaining(['admin', 'manager', 'support']))
    expect(m.rows.length).toBeGreaterThan(5)
    const created = (await call('POST', '/api/admin/team', { name: 'سارا فروش', email: 'sara@yaprak.ir', role: 'support' })).json()
    const staff = (await login(app, 'sara@yaprak.ir', created.tempPassword)).json().token as string
    expect((await call('GET', '/api/admin/audit', undefined, staff)).statusCode).toBe(403)
    expect((await call('GET', '/api/admin/permissions', undefined, staff)).statusCode).toBe(200)
  })

  it('keeps every saved prompt and can bring an old one back', async () => {
    const { call } = await setup()
    const live = (await call('GET', '/api/admin/prompt/history')).json().live as string
    await call('PUT', '/api/admin/settings', { promptTemplate: `${live}

نسخهٔ الف.` })
    await new Promise((r) => setTimeout(r, 5))
    await call('PUT', '/api/admin/settings', { promptTemplate: `${live}

نسخهٔ ب.` })
    const hist = (await call('GET', '/api/admin/prompt/history')).json()
    expect(hist.live).toContain('نسخهٔ ب')
    expect(hist.items.length).toBeGreaterThanOrEqual(2)
    const first = hist.items[hist.items.length - 1]
    expect((await call('POST', `/api/admin/prompt/history/${first.id}/restore`)).statusCode).toBe(200)
    const now = (await call('GET', '/api/admin/prompt/history')).json().live as string
    expect(now).toContain('نسخهٔ الف')
    expect(now).not.toContain('نسخهٔ ب')
  })
})
