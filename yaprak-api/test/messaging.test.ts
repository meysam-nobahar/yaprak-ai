import { describe, expect, it } from 'vitest'
import { BaleAdapter } from '../src/messaging/adapters/bale.adapter'
import { decryptSecret, encryptSecret } from '../src/messaging/secret'
import type { ChannelError } from '../src/messaging/types'
import { ADMIN_EMAIL, ADMIN_PASSWORD, makeApp, multipart, roomJpeg } from './helpers'

const CLIENT = { 'x-client-id': 'client-aaaaaaaa' }
const TOKEN = '123456789:AAFakeTokenForTestsOnly'

const fakeFetch = (reply: unknown, status = 200, seen: { url?: string; body?: unknown }[] = []): typeof fetch =>
  (async (url: string, init?: RequestInit) => {
    seen.push({ url, body: init?.body })
    return new Response(JSON.stringify(reply), { status, headers: { 'content-type': 'application/json' } })
  }) as unknown as typeof fetch

describe('Bale adapter', () => {
  it('calls the documented address and sends JSON for text', async () => {
    const seen: { url?: string; body?: unknown }[] = []
    const bale = new BaleAdapter(TOKEN, false, fakeFetch({ ok: true, result: { message_id: 7 } }, 200, seen))
    const sent = await bale.sendText('555', 'سلام', { buttons: [[{ text: 'آخرین پیش‌نمایش', callbackData: 'results' }]] })
    expect(sent.messageId).toBe('7')
    expect(seen[0].url).toBe(`https://tapi.bale.ai/bot${TOKEN}/sendMessage`)
    const body = JSON.parse(seen[0].body as string)
    expect(body).toMatchObject({ chat_id: '555', text: 'سلام', reply_markup: { inline_keyboard: [[{ text: 'آخرین پیش‌نمایش', callback_data: 'results' }]] } })
  })

  it('uploads photos as multipart', async () => {
    const seen: { url?: string; body?: unknown }[] = []
    const bale = new BaleAdapter(TOKEN, false, fakeFetch({ ok: true, result: { message_id: 1 } }, 200, seen))
    await bale.sendPhoto('555', { data: Buffer.from('x'), filename: 'a.jpg', mime: 'image/jpeg' }, 'توضیح')
    expect(seen[0].url).toContain('/sendPhoto')
    expect(seen[0].body).toBeInstanceOf(FormData)
    expect((seen[0].body as FormData).get('chat_id')).toBe('555')
  })

  it('turns provider failures into stable codes, and says which ones are permanent', async () => {
    const fail = (code: number, extra: object = {}) =>
      new BaleAdapter(TOKEN, false, fakeFetch({ ok: false, error_code: code, description: 'x', ...extra }, code), 0).sendText('1', 'a').catch((e: ChannelError) => e)
    expect(await fail(403)).toMatchObject({ code: 'BLOCKED', permanent: true })
    expect(await fail(401)).toMatchObject({ code: 'INVALID_TOKEN', permanent: true })
    expect(await fail(429, { parameters: { retry_after: 12 } })).toMatchObject({ code: 'RATE_LIMITED', retryAfterSeconds: 12, permanent: false })
    expect(await fail(502)).toMatchObject({ code: 'NETWORK', permanent: false })
  })

  it('reads a web page on the route as a network problem (never "blocked"), and tries a dropped call again', async () => {
    let calls = 0
    const page = (async () => { calls++; return new Response('<html><title>403 Forbidden</title></html>', { status: 403 }) }) as unknown as typeof fetch
    expect(await new BaleAdapter(TOKEN, false, page, 0).sendText('1', 'a').catch((e: ChannelError) => e)).toMatchObject({ code: 'NETWORK', permanent: false })
    expect(calls).toBe(3)

    let n = 0
    const flaky = (async () => { if (++n < 3) throw new TypeError('fetch failed'); return new Response(JSON.stringify({ ok: true, result: { message_id: 9 } })) }) as unknown as typeof fetch
    expect(await new BaleAdapter(TOKEN, false, flaky, 0).sendText('1', 'a')).toEqual({ messageId: '9' })
  })

  it('records instead of sending in a dry run', async () => {
    const bale = new BaleAdapter(TOKEN, true, (() => { throw new Error('must not call the network') }) as unknown as typeof fetch)
    await bale.sendText('9', 'سلام')
    await bale.sendDocument('9', { data: Buffer.from('x'), filename: 'f.jpg', mime: 'image/jpeg' }, 'فایل')
    expect(bale.outbox.map((m) => m.kind)).toEqual(['text', 'document'])
  })
})

describe('saved bot tokens', () => {
  it('are encrypted, and unreadable with another server secret', () => {
    const enc = encryptSecret(TOKEN, 'server-secret-aaaaaaaaaaaaaaaa')
    expect(enc).not.toContain('AAFake')
    expect(decryptSecret(enc, 'server-secret-aaaaaaaaaaaaaaaa')).toBe(TOKEN)
    expect(decryptSecret(enc, 'another-secret-bbbbbbbbbbbbbbbb')).toBeUndefined()
  })
})

async function setup() {
  const ctx = await makeApp()
  const login = (await ctx.app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD } })).json()
  const h = { authorization: `Bearer ${login.token}` }
  const call = (method: 'GET' | 'POST' | 'PUT', url: string, payload?: object) => ctx.app.inject({ method, url, headers: h, payload })
  return { ...ctx, call }
}

describe('the Bale bot end to end (dry run)', () => {
  it('keeps the token away from the browser, connects, links a chat, and sends a finished preview', async () => {
    const { app, call, db, jobs, messaging } = await setup()

    expect((await call('PUT', '/api/admin/messaging/bale', { token: TOKEN })).json()).toMatchObject({ hasToken: true, tokenHint: 'Only', enabled: false })
    expect(JSON.stringify((await call('GET', '/api/admin/messaging')).json())).not.toContain('AAFake')
    expect(JSON.stringify(db.channels.list())).not.toContain('AAFake')

    // customers cannot link until the bot is connected
    expect((await app.inject({ method: 'POST', url: '/api/messaging/link', headers: CLIENT })).statusCode).toBe(400)
    expect((await call('POST', '/api/admin/messaging/bale/connect')).json()).toMatchObject({ enabled: true, botUsername: 'dry_run_bot', dryRun: true })

    const status = (await app.inject({ method: 'GET', url: '/api/messaging/status', headers: CLIENT })).json()
    expect(status.channels[0]).toMatchObject({ id: 'bale', available: true })
    const link = (await app.inject({ method: 'POST', url: '/api/messaging/link', headers: CLIENT })).json()
    expect(link.url).toMatch(/^https:\/\/ble\.ir\/dry_run_bot\?start=[\w-]{20}$/)
    const token = link.url.split('start=')[1]

    // the webhook only answers to the secret address
    const secret = messaging.webhookSecret()
    const update = { update_id: 1, message: { message_id: 1, text: `/start ${token}`, chat: { id: 4242, type: 'private' }, from: { id: 4242, username: 'sara', first_name: 'سارا' } } }
    expect((await app.inject({ method: 'POST', url: '/api/bot/bale/wrong-secret', payload: update })).statusCode).toBe(404)
    expect((await app.inject({ method: 'POST', url: `/api/bot/bale/${secret}`, payload: update })).statusCode).toBe(200)

    const after = (await app.inject({ method: 'GET', url: '/api/messaging/status', headers: CLIENT })).json()
    expect(after.identities).toEqual([expect.objectContaining({ channel: 'bale', username: 'sara', status: 'active', newsletter: false })])
    const outbox = (messaging.adapter() as BaleAdapter).outbox
    expect(outbox[0]).toMatchObject({ chatId: '4242', kind: 'text' })
    expect(outbox[0].text).toContain('سارا')

    // a link works once
    await app.inject({ method: 'POST', url: `/api/bot/bale/${secret}`, payload: { ...update, message: { ...update.message, chat: { id: 999, type: 'private' } } } })
    expect(db.identities.list()).toHaveLength(1)

    // a preview finished on this browser is sent as a photo and as the full-quality file
    const before = outbox.length
    const up = multipart(await roomJpeg())
    const room = (await app.inject({ method: 'POST', url: '/api/uploads', headers: { ...CLIENT, ...up.headers }, payload: up.payload })).json()
    const gen = await app.inject({ method: 'POST', url: '/api/generations', headers: CLIENT, payload: { roomPhotoId: room.id, productId: 'prd-chilan', fabricId: 'fab-8543' } })
    expect(gen.statusCode).toBe(202)
    await jobs.idle()
    await new Promise((r) => setTimeout(r, 50))
    expect(outbox.slice(before).map((m) => m.kind)).toEqual(['photo', 'document'])
    expect(outbox.at(-1)?.text).toContain('کیفیت کامل')
  })

  it('lets people switch the newsletter and leave, and records the consent they gave', async () => {
    const { app, call, messaging, db } = await setup()
    await call('PUT', '/api/admin/messaging/bale', { token: TOKEN, consentText: 'متن رضایت آزمایشی' })
    await call('POST', '/api/admin/messaging/bale/connect')
    const token = (await app.inject({ method: 'POST', url: '/api/messaging/link', headers: CLIENT })).json().url.split('start=')[1]
    const secret = messaging.webhookSecret()
    const post = (message: object) => app.inject({ method: 'POST', url: `/api/bot/bale/${secret}`, payload: { message: { chat: { id: 77, type: 'private' }, from: { id: 77 }, ...message } } })
    await post({ text: `/start ${token}` })
    const id = db.identities.list()[0].id

    const on = await app.inject({ method: 'PATCH', url: `/api/messaging/identities/${id}`, headers: CLIENT, payload: { newsletter: true } })
    expect(on.json().newsletter).toBe(true)
    expect(db.identities.get(id)).toMatchObject({ newsletter: true, consentWording: 'متن رضایت آزمایشی' })
    expect(db.identities.get(id)?.consentAt).toBeTruthy()

    await post({ text: '/stop' })
    expect(db.identities.get(id)).toMatchObject({ newsletter: false, status: 'active' })
    await post({ text: '/leave' })
    expect(db.identities.get(id)?.status).toBe('stopped')

    // someone else's browser cannot touch it
    const other = await app.inject({ method: 'PATCH', url: `/api/messaging/identities/${id}`, headers: { 'x-client-id': 'client-zzzzzzzz' }, payload: { newsletter: true } })
    expect(other.statusCode).toBe(404)
  })
})
