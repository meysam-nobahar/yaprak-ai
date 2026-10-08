import { describe, expect, it } from 'vitest'
import { CleanApisChat } from '../src/chat/cleanapis'
import { ChatError } from '../src/chat/types'
import { customerSystemPrompt } from '../src/chat/prompt'
import type { MockSms } from '../src/sms/mock'
import { makeApp, signUp } from './helpers'

const CLIENT = { 'x-client-id': 'client-aaaaaaaa' }

describe('customers', () => {
  it('a customer token never opens the admin area', async () => {
    const { app, sms } = await makeApp()
    const { token } = await signUp(app, sms as MockSms)
    const headers = { authorization: `Bearer ${token}` }
    expect((await app.inject({ method: 'GET', url: '/api/admin/products', headers })).statusCode).toBe(401)
    expect((await app.inject({ method: 'GET', url: '/api/admin/system', headers })).statusCode).toBe(401)
    expect((await app.inject({ method: 'POST', url: '/api/admin/assistant', headers, payload: { messages: [{ role: 'user', content: 'سلام' }] } })).statusCode).toBe(401)
  })
})

describe('chat', () => {
  const events = (body: string) => body.split('\n\n').filter(Boolean).map((l) => JSON.parse(l.replace(/^data: /, '')) as { delta?: string; done?: boolean })

  it('streams an answer as server-sent events and ends with done', async () => {
    const { app } = await makeApp()
    const res = await app.inject({ method: 'POST', url: '/api/chat', headers: CLIENT, payload: { messages: [{ role: 'user', content: 'پارچه ضد لک برای گربه می‌خوام' }] } })
    expect(res.headers['content-type']).toContain('text/event-stream')
    const ev = events(res.body)
    expect(ev.at(-1)).toEqual({ done: true })
    expect(ev.filter((e) => e.delta).map((e) => e.delta).join('')).toContain('ضدلک')
  })

  it('validates the body and needs a client id', async () => {
    const { app } = await makeApp()
    expect((await app.inject({ method: 'POST', url: '/api/chat', payload: { messages: [{ role: 'user', content: 'x' }] } })).statusCode).toBe(400)
    expect((await app.inject({ method: 'POST', url: '/api/chat', headers: CLIENT, payload: { messages: [] } })).statusCode).toBe(400)
    expect((await app.inject({ method: 'POST', url: '/api/chat', headers: CLIENT, payload: { messages: [{ role: 'system', content: 'x' }] } })).statusCode).toBe(400)
  })

  it('puts only real catalog items and the selection into the system prompt', async () => {
    const { db } = await makeApp()
    const text = customerSystemPrompt(db, { productId: 'prd-chilan', fabricId: 'fab-101', versions: 2 })
    expect(text).toContain('چیلان')
    expect(text).toContain('کتان بستانی')
    expect(text).not.toContain('میلانو')
    expect(text).toContain('قیمت')
  })
})

describe('CleanApisChat', () => {
  const sse = (...chunks: string[]) =>
    new Response(new ReadableStream({ start(c) { chunks.forEach((x) => c.enqueue(new TextEncoder().encode(x))); c.close() } }), { status: 200 })
  const delta = (s: string) => `data: ${JSON.stringify({ choices: [{ delta: { content: s } }] })}\n\n`
  const collect = async (g: AsyncGenerator<string>) => { let out = ''; for await (const p of g) out += p; return out }

  it('parses streamed deltas split across chunks', async () => {
    const line = delta('سلام ')
    const fetchImpl = (async () => sse(line.slice(0, 20), line.slice(20) + delta('دوست'), 'data: [DONE]\n\n')) as unknown as typeof fetch
    const chat = new CleanApisChat({ apiKey: 'k'.repeat(12), model: 'm1', fetchImpl })
    expect(await collect(chat.stream({ system: 's', messages: [{ role: 'user', content: 'hi' }] }))).toBe('سلام دوست')
  })

  it('falls back to the second model when the first is down, but not on auth errors', async () => {
    const used: string[] = []
    const fetchImpl = (async (_u: string, init: RequestInit) => {
      const model = (JSON.parse(String(init.body)) as { model: string }).model
      used.push(model)
      return model === 'm1' ? new Response('bad gateway', { status: 502 }) : sse(delta('ok'), 'data: [DONE]\n\n')
    }) as unknown as typeof fetch
    const chat = new CleanApisChat({ apiKey: 'k'.repeat(12), model: 'm1', fallbackModel: 'm2', fetchImpl })
    expect(await collect(chat.stream({ system: 's', messages: [{ role: 'user', content: 'hi' }] }))).toBe('ok')
    expect(used).toEqual(['m1', 'm2'])

    const denied = new CleanApisChat({ apiKey: 'k'.repeat(12), model: 'm1', fallbackModel: 'm2', fetchImpl: (async () => new Response('no', { status: 401 })) as unknown as typeof fetch })
    await expect(collect(denied.stream({ system: 's', messages: [{ role: 'user', content: 'hi' }] }))).rejects.toBeInstanceOf(ChatError)
  })
})

describe('chat gateway problems', () => {
  const sse = (text: string) => new Response(new ReadableStream({ start(c) { c.enqueue(new TextEncoder().encode(text)); c.close() } }), { status: 200 })
  const collect = async (g: AsyncGenerator<string>) => { let out = ''; for await (const p of g) out += p; return out }

  it('treats an error event inside the stream (e.g. billing) as a failure', async () => {
    const fetchImpl = (async () => sse('data: {"error":{"message":"Billing verification failed."}}\n\ndata: [DONE]\n\n')) as unknown as typeof fetch
    const chat = new CleanApisChat({ apiKey: 'k'.repeat(12), model: 'm1', fetchImpl })
    await expect(collect(chat.stream({ system: 's', messages: [{ role: 'user', content: 'hi' }] }))).rejects.toBeInstanceOf(ChatError)
  })

  it('answers from the offline rules when the provider fails before the first word', async () => {
    const { app } = await makeApp()
    const broken = { name: 'broken', model: 'x', async *stream() { throw new ChatError('UNAVAILABLE', 'down') } }
    const { buildApp } = await import('../src/server')
    const { createDb } = await import('../src/db/store')
    const { createMemoryStorage } = await import('../src/storage')
    const { MockProvider } = await import('../src/generation/providers/mock')
    const { testConfig } = await import('./helpers')
    void app
    const built = await buildApp({ config: testConfig(), db: await createDb(), storage: createMemoryStorage(), provider: new MockProvider(0), chat: broken })
    const res = await built.app.inject({ method: 'POST', url: '/api/chat', headers: CLIENT, payload: { messages: [{ role: 'user', content: 'پارچه ضد لک می‌خوام' }] } })
    expect(res.body).toContain('ضدلک')
    expect(res.body).toContain('"done":true')
  })
})
