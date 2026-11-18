import { describe, expect, it } from 'vitest'
import { ProviderError } from '../src/generation/providers/types'
import type { ImageProvider } from '../src/generation/providers/types'
import { SmsIrProvider } from '../src/sms/smsir'
import { normalizeMobile } from '../src/sms/mobile'
import type { MockSms } from '../src/sms/mock'
import { ADMIN_EMAIL, ADMIN_PASSWORD, makeApp, multipart, roomJpeg, signUp } from './helpers'

const CLIENT = { 'x-client-id': 'client-aaaaaaaa' }
const post = (app: Awaited<ReturnType<typeof makeApp>>['app'], url: string, payload: object, headers: Record<string, string> = {}) => app.inject({ method: 'POST', url, payload, headers })

describe('mobile numbers', () => {
  it('accepts the common ways of writing an Iranian mobile number', () => {
    for (const s of ['09123456789', '۰۹۱۲۳۴۵۶۷۸۹', '+989123456789', '00989123456789', '9123456789', '0912 345 6789', '0912-345-6789']) expect(normalizeMobile(s)).toBe('09123456789')
    for (const s of ['0912345678', '08123456789', '021 1234 5678', 'abc', '']) expect(normalizeMobile(s)).toBeNull()
  })
})

describe('sign-up and sign-in with a verification code', () => {
  it('signs a new customer up: name, phone and age, then the code', async () => {
    const { app, sms, db } = await makeApp()
    const { res, code } = await signUp(app, sms as MockSms, '۰۹۱۲۳۴۵۶۷۸۹', 'سارا', 24)
    expect(res.statusCode).toBe(201)
    expect(code).toMatch(/^\d{5}$/)
    expect(res.json()).toMatchObject({ isNew: true, customer: { mobile: '09123456789', name: 'سارا', age: 24 } })
    expect(db.customers.list()).toHaveLength(1)
    const me = await app.inject({ method: 'GET', url: '/api/customers/me', headers: { authorization: `Bearer ${res.json().token}` } })
    expect(me.json().customer.name).toBe('سارا')
    // the code itself is never stored, only a hash
    expect(JSON.stringify(db.otps.list())).not.toContain(code)
  })

  it('lets a signed-in customer fix their own name and age, but nobody else', async () => {
    const { app, sms } = await makeApp()
    const { res } = await signUp(app, sms as MockSms, '09123456789', 'سارا', 24)
    const auth = { authorization: `Bearer ${res.json().token}` }
    const edit = await app.inject({ method: 'PATCH', url: '/api/customers/me', headers: auth, payload: { name: 'سارا احمدی', age: 27 } })
    expect(edit.json().customer).toMatchObject({ name: 'سارا احمدی', age: 27, mobile: '09123456789' })
    expect((await app.inject({ method: 'PATCH', url: '/api/customers/me', headers: auth, payload: { name: 'x' } })).statusCode).toBe(400)
    expect((await app.inject({ method: 'PATCH', url: '/api/customers/me', payload: { name: 'سارا' } })).statusCode).toBe(401)
  })

  it('does not create the account until the code is confirmed', async () => {
    const { app, db } = await makeApp()
    await post(app, '/api/auth/otp/request', { intent: 'signup', acceptTerms: true, city: 'تهران', mobile: '09123456789', name: 'سارا', age: 24 })
    expect(db.customers.list()).toHaveLength(0)
  })

  it('signs up with only a name and a mobile number: the city is asked later, on the account page', async () => {
    const { app } = await makeApp()
    const res = await post(app, '/api/auth/otp/request', { intent: 'signup', acceptTerms: true, mobile: '09123456789', name: 'سارا', age: 24 })
    expect(res.statusCode).toBe(200)
  })

  it('lets an existing customer sign in with the phone only', async () => {
    const { app, sms } = await makeApp()
    await signUp(app, sms as MockSms)
    // a second code for the same number is blocked for a while, so use another customer for the login path
    await signUp(app, sms as MockSms, '09351112233', 'علی', 30)
    const unknown = await post(app, '/api/auth/otp/request', { intent: 'login', mobile: '09190000000' })
    expect(unknown.statusCode).toBe(404)
    const again = await post(app, '/api/auth/otp/request', { intent: 'signup', acceptTerms: true, city: 'تهران', mobile: '09351112233', name: 'علی', age: 30 })
    expect(again.statusCode).toBe(409)
    expect(again.json().error.code).toBe('ALREADY_REGISTERED')
  })

  it('rate-limits resends per number and rejects bad input', async () => {
    const { app } = await makeApp()
    const ok = await post(app, '/api/auth/otp/request', { intent: 'signup', acceptTerms: true, city: 'تهران', mobile: '09123456789', name: 'سارا', age: 24 })
    expect(ok.statusCode).toBe(200)
    const resend = await post(app, '/api/auth/otp/request', { intent: 'signup', acceptTerms: true, city: 'تهران', mobile: '09123456789', name: 'سارا', age: 24 })
    expect(resend.statusCode).toBe(429)
    expect(resend.json().error.code).toBe('OTP_COOLDOWN')
    expect((await post(app, '/api/auth/otp/request', { intent: 'signup', acceptTerms: true, city: 'تهران', mobile: '12345', name: 'سارا', age: 24 })).statusCode).toBe(400)
    expect((await post(app, '/api/auth/otp/request', { intent: 'signup', acceptTerms: true, city: 'تهران', mobile: '09121112222', age: 24 })).json().error.code).toBe('NAME_REQUIRED')
    // place and age are optional: a name and a number are enough
    expect((await post(app, '/api/auth/otp/request', { intent: 'signup', acceptTerms: true, city: 'تهران', mobile: '09121112222', name: 'سارا', age: 9 })).statusCode).toBe(400)
  })

  it('keeps the place and the Jalali birth date, and works out the age from it', async () => {
    const { app, sms } = await makeApp()
    const req = await post(app, '/api/auth/otp/request', { intent: 'signup', acceptTerms: true, mobile: '09125556677', name: 'نیما', province: 'فارس', city: 'شیراز', address: 'خیابان زند', birthDate: '۱۳۷۰/۶/۲۱' })
    expect(req.statusCode).toBe(200)
    const res = await post(app, '/api/auth/otp/verify', { mobile: '09125556677', code: (sms as MockSms).outbox.filter((m) => m.mobile === '09125556677' && m.otp).at(-1)!.text })
    const c = res.json().customer
    expect(c).toMatchObject({ province: 'فارس', city: 'شیراز', address: 'خیابان زند', birthDate: '1370/06/21' })
    expect(c.age).toBeGreaterThanOrEqual(33)
    // a month 13 does not exist
    expect((await post(app, '/api/auth/otp/request', { intent: 'signup', acceptTerms: true, city: 'شیراز', mobile: '09121112233', name: 'سارا', birthDate: '1399/13/01' })).statusCode).toBe(400)
  })

  it('applies the minimum age from the admin settings', async () => {
    const { app } = await makeApp()
    const token = (await post(app, '/api/auth/login', { email: ADMIN_EMAIL, password: ADMIN_PASSWORD })).json().token as string
    const put = await app.inject({ method: 'PUT', url: '/api/admin/settings', headers: { authorization: `Bearer ${token}` }, payload: { auth: { minAge: 18 } } })
    expect(put.json().auth.minAge).toBe(18)
    const young = await post(app, '/api/auth/otp/request', { intent: 'signup', acceptTerms: true, city: 'تهران', mobile: '09121112222', name: 'سارا', age: 16 })
    expect(young.json().error.code).toBe('AGE_TOO_LOW')
    // when age is switched off the form stops asking for it
    await app.inject({ method: 'PUT', url: '/api/admin/settings', headers: { authorization: `Bearer ${token}` }, payload: { auth: { askAge: false } } })
    const cfg = (await app.inject('/api/auth/config')).json()
    expect(cfg.askAge).toBe(false)
    expect((await post(app, '/api/auth/otp/request', { intent: 'signup', acceptTerms: true, city: 'تهران', mobile: '09121112222', name: 'سارا' })).statusCode).toBe(200)
  })

  it('blocks a code after too many wrong guesses and after it is used', async () => {
    const { app, sms } = await makeApp()
    await post(app, '/api/auth/otp/request', { intent: 'signup', acceptTerms: true, city: 'تهران', mobile: '09123456789', name: 'سارا', age: 24 })
    const code = (sms as MockSms).outbox.at(-1)!.text
    const wrong = code === '55555' ? '44444' : '55555'
    for (let i = 0; i < 5; i++) expect((await post(app, '/api/auth/otp/verify', { mobile: '09123456789', code: wrong })).json().error.code).toBe('OTP_INVALID')
    // even the right code no longer works
    expect((await post(app, '/api/auth/otp/verify', { mobile: '09123456789', code })).statusCode).toBe(400)

    const { sms: sms2, app: app2 } = await makeApp()
    const first = await signUp(app2, sms2 as MockSms, '09351112233', 'علی', 30)
    expect(first.res.statusCode).toBe(201)
    expect((await post(app2, '/api/auth/otp/verify', { mobile: '09351112233', code: first.code })).statusCode).toBe(400)
  })

  it('reads Persian digits in the code and shows the code only in development with the offline sender', async () => {
    const { app, sms } = await makeApp()
    const req = await post(app, '/api/auth/otp/request', { intent: 'signup', acceptTerms: true, city: 'تهران', mobile: '09123456789', name: 'سارا', age: 24 })
    const code = (sms as MockSms).outbox.at(-1)!.text
    expect(req.json().devCode).toBe(code)
    const persian = code.replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)])
    expect((await post(app, '/api/auth/otp/verify', { mobile: '۰۹۱۲۳۴۵۶۷۸۹', code: persian })).statusCode).toBe(201)

    const prod = await makeApp({ config: { NODE_ENV: 'production', JWT_SECRET: 'j'.repeat(40), ADMIN_PASSWORD, ASSETS_DIR: '../yaprak-studio/public' } })
    const res = await post(prod.app, '/api/auth/otp/request', { intent: 'signup', acceptTerms: true, city: 'تهران', mobile: '09123456789', name: 'سارا', age: 24 })
    expect(res.statusCode).toBe(200)
    expect(res.json().devCode).toBeUndefined()
  })

  it('reports the SMS service as not ready in production until sms.ir is configured', async () => {
    const prod = await makeApp({ config: { NODE_ENV: 'production', JWT_SECRET: 'j'.repeat(40), ADMIN_PASSWORD, ASSETS_DIR: '../yaprak-studio/public' } })
    expect((await prod.app.inject('/api/auth/config')).json().smsReady).toBe(false)
    const dev = await makeApp()
    expect((await dev.app.inject('/api/auth/config')).json().smsReady).toBe(true)
  })
})

describe('free images before signing up', () => {
  const upload = async (app: Awaited<ReturnType<typeof makeApp>>['app'], headers = CLIENT) => {
    const m = multipart(await roomJpeg())
    return (await app.inject({ method: 'POST', url: '/api/uploads', payload: m.payload, headers: { ...m.headers, ...headers } })).json()
  }
  const gen = (app: Awaited<ReturnType<typeof makeApp>>['app'], roomPhotoId: string, headers: Record<string, string> = CLIENT) =>
    app.inject({ method: 'POST', url: '/api/generations', payload: { roomPhotoId, productId: 'prd-chilan', fabricId: 'fab-8543' }, headers })

  it('allows two images per device, then asks the visitor to sign up', async () => {
    const { app, jobs } = await makeApp({ config: { FREE_GENERATIONS: '2' } })
    const up = await upload(app)
    expect((await app.inject({ method: 'GET', url: '/api/session', headers: CLIENT })).json()).toMatchObject({ signedIn: false, freeLimit: 2, freeUsed: 0 })
    expect((await gen(app, up.id)).statusCode).toBe(202)
    expect((await gen(app, up.id)).statusCode).toBe(202)
    await jobs.idle()
    const third = await gen(app, up.id)
    expect(third.statusCode).toBe(401)
    expect(third.json().error.code).toBe('SIGNUP_REQUIRED')
    expect((await app.inject({ method: 'GET', url: '/api/session', headers: CLIENT })).json()).toMatchObject({ freeUsed: 2 })
    // another device still has its own two
    const other = { 'x-client-id': 'client-bbbbbbbb' }
    expect((await gen(app, (await upload(app, other)).id, other)).statusCode).toBe(202)
  })

  it('lets a signed-up customer continue on the same device', async () => {
    const { app, jobs, sms } = await makeApp({ config: { FREE_GENERATIONS: '1' } })
    const up = await upload(app)
    expect((await gen(app, up.id)).statusCode).toBe(202)
    await jobs.idle()
    expect((await gen(app, up.id)).statusCode).toBe(401)
    const { token } = await signUp(app, sms as MockSms)
    const again = await gen(app, up.id, { ...CLIENT, authorization: `Bearer ${token}` })
    expect(again.statusCode).toBe(202)
    expect((await app.inject({ method: 'GET', url: '/api/session', headers: { ...CLIENT, authorization: `Bearer ${token}` } })).json()).toMatchObject({ signedIn: true })
  })

  it('does not use up the allowance when an image fails', async () => {
    class Failing implements ImageProvider {
      readonly name = 'failing'
      async generate(): Promise<never> {
        throw new ProviderError('INVALID_REQUEST', 'nope')
      }
    }
    const { app, jobs } = await makeApp({ provider: new Failing(), config: { FREE_GENERATIONS: '1' } })
    const up = await upload(app)
    expect((await gen(app, up.id)).statusCode).toBe(202)
    await jobs.idle()
    expect((await gen(app, up.id)).statusCode).toBe(202)
  })

  it('can be changed from the admin panel', async () => {
    const { app, jobs } = await makeApp({ config: { FREE_GENERATIONS: '1' } })
    const token = (await post(app, '/api/auth/login', { email: ADMIN_EMAIL, password: ADMIN_PASSWORD })).json().token as string
    await app.inject({ method: 'PUT', url: '/api/admin/settings', headers: { authorization: `Bearer ${token}` }, payload: { auth: { freeGenerations: 3 } } })
    const up = await upload(app)
    for (let i = 0; i < 3; i++) expect((await gen(app, up.id)).statusCode).toBe(202)
    await jobs.idle()
    expect((await gen(app, up.id)).statusCode).toBe(401)
  })
})

describe('admin SMS settings and tools', () => {
  const admin = async () => {
    const ctx = await makeApp()
    const token = (await post(ctx.app, '/api/auth/login', { email: ADMIN_EMAIL, password: ADMIN_PASSWORD })).json().token as string
    return { ...ctx, h: { authorization: `Bearer ${token}` } }
  }

  it('saves the sms.ir settings without ever returning the key', async () => {
    const { app, h } = await admin()
    const put = (payload: object) => app.inject({ method: 'PUT', url: '/api/admin/settings', headers: h, payload })
    expect((await put({ sms: { provider: 'smsir' } })).json().error.code).toBe('KEY_REQUIRED')
    expect((await put({ sms: { provider: 'smsir', apiKey: 'smsir-secret-key-1234' } })).json().error.code).toBe('TEMPLATE_REQUIRED')
    const ok = await put({ sms: { provider: 'smsir', apiKey: 'smsir-secret-key-1234', templateId: 100200, lineNumber: 3000, paramName: 'Code' } })
    expect(ok.statusCode).toBe(200)
    expect(ok.json().sms).toMatchObject({ provider: 'smsir', ready: true, templateId: 100200, lineNumber: 3000, key: { configured: true, hint: '••••1234', source: 'admin' } })
    expect(JSON.stringify(ok.json())).not.toContain('smsir-secret-key')
    expect((await put({ sms: { paramName: 'bad name!' } })).statusCode).toBe(400)
  })

  it('sends a single and a bulk message and keeps a history', async () => {
    const { app, h, sms } = await admin()
    const send = (payload: object) => app.inject({ method: 'POST', url: '/api/admin/sms/send', headers: h, payload })
    const one = await send({ audience: 'numbers', mobiles: ['09123456789'], text: 'سلام، مبل شما آماده است.' })
    expect(one.statusCode).toBe(200)
    expect(one.json()).toMatchObject({ sent: 1, invalid: [] })
    const bulk = await send({ audience: 'numbers', mobiles: ['09123456789', '۰۹۳۵۱۱۱۲۲۳۳', 'bad', '09123456789'], text: 'تخفیف ویژه' })
    expect(bulk.json()).toMatchObject({ sent: 2, invalid: ['bad'] })
    expect((sms as MockSms).outbox.filter((m) => !m.otp)).toHaveLength(3)
    const log = (await app.inject({ method: 'GET', url: '/api/admin/sms/log', headers: h })).json()
    expect(log.map((e: { kind: string }) => e.kind).sort()).toEqual(['bulk', 'single'])
    expect(JSON.stringify(log)).not.toContain('09123456789')
    expect((await send({ audience: 'numbers', mobiles: ['x'], text: 'سلام' })).statusCode).toBe(400)
  })

  it('sends to every registered customer', async () => {
    const { app, h, sms } = await admin()
    await signUp(app, sms as MockSms, '09123456789')
    await signUp(app, sms as MockSms, '09351112233', 'علی', 30)
    const res = await app.inject({ method: 'POST', url: '/api/admin/sms/send', headers: h, payload: { audience: 'customers', text: 'اطلاعیه' } })
    expect(res.json().sent).toBe(2)
  })

  it('needs an admin token', async () => {
    const { app } = await makeApp()
    expect((await post(app, '/api/admin/sms/send', { audience: 'customers', text: 'x' })).statusCode).toBe(401)
    expect((await app.inject('/api/admin/sms/log')).statusCode).toBe(401)
  })
})

describe('sms.ir client', () => {
  const reply = (status: number, body: unknown) => (async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch

  it('sends the verification template with the code and the API key', async () => {
    let seen: { url: string; init: RequestInit } | undefined
    const f = (async (url: string, init: RequestInit) => {
      seen = { url, init }
      return new Response(JSON.stringify({ status: 1, message: 'ok', data: { messageId: 77, cost: 1 } }), { status: 200 })
    }) as unknown as typeof fetch
    const p = new SmsIrProvider({ apiKey: 'k'.repeat(12), templateId: 555, paramName: 'Code', fetchImpl: f })
    expect(await p.sendOtp('09123456789', '12345')).toEqual({ messageId: 77 })
    expect(seen!.url).toBe('https://api.sms.ir/v1/send/verify')
    expect(JSON.parse(seen!.init.body as string)).toEqual({ mobile: '09123456789', templateId: 555, parameters: [{ name: 'Code', value: '12345' }] })
    expect((seen!.init.headers as Record<string, string>)['x-api-key']).toBe('k'.repeat(12))
  })

  it('maps failures to clear error codes', async () => {
    const mk = (f: typeof fetch) => new SmsIrProvider({ apiKey: 'k'.repeat(12), templateId: 1, lineNumber: 3000, fetchImpl: f })
    await expect(mk(reply(401, { message: 'x' })).sendOtp('09123456789', '1')).rejects.toMatchObject({ code: 'AUTH' })
    await expect(mk(reply(500, { message: 'x' })).sendOtp('09123456789', '1')).rejects.toMatchObject({ code: 'UNAVAILABLE' })
    await expect(mk(reply(400, { message: 'اعتبار کافی نیست' })).sendOtp('09123456789', '1')).rejects.toMatchObject({ code: 'CREDIT' })
    await expect(mk(reply(200, { status: 0, message: 'خطا' })).sendOtp('09123456789', '1')).rejects.toMatchObject({ code: 'UNKNOWN' })
    await expect(new SmsIrProvider({ apiKey: 'k'.repeat(12), fetchImpl: reply(200, {}) }).sendOtp('09123456789', '1')).rejects.toMatchObject({ code: 'NOT_CONFIGURED' })
    expect(await mk(reply(200, { status: 1, data: 250000 })).credit()).toBe(250000)
  })
})
