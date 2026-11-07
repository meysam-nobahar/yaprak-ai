import { describe, expect, it } from 'vitest'
import { allocateReferences } from '../src/generation/service'
import { analyzeRoom } from '../src/generation/analysis'
import { OpenRouterClient } from '../src/openrouter/client'
import { OpenRouterError, fromErrorBody } from '../src/openrouter/errors'
import { OpenRouterImageProvider, fitReferences, nearestAspectRatio, pickQuality, pickResolution } from '../src/openrouter/image-provider'
import type { ProviderImage } from '../src/generation/providers/types'
import { ADMIN_EMAIL, ADMIN_PASSWORD, makeApp } from './helpers'

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==', 'base64')
const json = (status: number, body: unknown, headers: Record<string, string> = {}) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } })
const image = (role: ProviderImage['role']): ProviderImage => ({ role, mime: 'image/jpeg', data: Buffer.from(role) })

interface Call { url: string; method: string; headers: Record<string, string>; body: any }
/** A fake OpenRouter: records every call and answers by path. */
function fakeOpenRouter(handlers: Record<string, (call: Call) => Response>) {
  const calls: Call[] = []
  const fetchImpl = (async (url: string, init: RequestInit = {}) => {
    const path = new URL(url).pathname.replace('/api/v1', '')
    const call: Call = { url, method: init.method ?? 'GET', headers: init.headers as Record<string, string>, body: init.body ? JSON.parse(String(init.body)) : undefined }
    calls.push(call)
    const h = handlers[path]
    if (!h) return json(404, { error: { code: 404, message: `no handler for ${path}` } })
    return h(call)
  }) as unknown as typeof fetch
  return { calls, client: new OpenRouterClient({ apiKey: 'sk-or-test-1234567890', fetchImpl, referer: 'https://yaprak.example', title: 'Yaprak test' }) }
}

const CAPS = {
  data: [
    { id: 'google/gemini-3-pro-image', supported_parameters: { resolution: { type: 'enum', values: ['1K', '2K', '4K'] }, aspect_ratio: { type: 'enum', values: ['1:1', '3:2', '2:3', '16:9', '9:16', '4:3', '3:4', 'auto'] }, input_references: { type: 'range', min: 0, max: 14 } } },
    { id: 'openai/gpt-image-2.5-sunburst', supported_parameters: { quality: { type: 'enum', values: ['auto', 'low', 'medium', 'high'] }, aspect_ratio: { type: 'enum', values: ['1:1', '3:2', '2:3'] }, input_references: { type: 'range', min: 0, max: 16 } } },
  ],
}
const OK_IMAGE = { data: [{ b64_json: PNG.toString('base64'), media_type: 'image/png' }], usage: { cost: 0.04 } }

describe('error mapping', () => {
  it.each([
    [401, {}, 'AUTH', false],
    [402, {}, 'QUOTA', false],
    [403, { reasons: ['sexual'] }, 'MODERATION', false],
    [403, { limit_source: 'openrouter_guardrail_budget' }, 'QUOTA', false],
    [403, {}, 'AUTH', false],
    [408, {}, 'TIMEOUT', true],
    [429, {}, 'RATE_LIMIT', true],
    [502, {}, 'UNAVAILABLE', true],
    [503, {}, 'UNAVAILABLE', true],
    [400, {}, 'BAD_REQUEST', false],
  ])('HTTP %i %j is %s (retryable: %s)', (status, meta, kind, retryable) => {
    const e = fromErrorBody(status, { error: { code: status, message: 'x', metadata: meta } })
    expect(e).toBeInstanceOf(OpenRouterError)
    expect(e.kind).toBe(kind)
    expect(e.retryable).toBe(retryable)
  })

  it('reads Retry-After on a rate limit', () => {
    expect(fromErrorBody(429, { error: { code: 429, message: 'slow down' } }, '7').retryAfterMs).toBe(7000)
  })
})

describe('OpenRouterClient images', () => {
  it('posts to the dedicated image API with references, ratio, resolution and the attribution headers', async () => {
    const { client, calls } = fakeOpenRouter({ '/images': () => json(200, OK_IMAGE) })
    const out = await client.generateImage({ model: 'google/gemini-3-pro-image', prompt: 'p', references: [{ mime: 'image/jpeg', data: Buffer.from('room') }, { mime: 'image/jpeg', data: Buffer.from('sofa') }], aspectRatio: '3:2', resolution: '2K' })
    expect(out.image.equals(PNG)).toBe(true)
    expect(out.costUsd).toBe(0.04)
    const c = calls[0]!
    expect(c.url).toBe('https://openrouter.ai/api/v1/images')
    expect(c.method).toBe('POST')
    expect(c.headers.authorization).toBe('Bearer sk-or-test-1234567890')
    expect(c.headers['x-openrouter-title']).toBe('Yaprak test')
    expect(c.headers['http-referer']).toBe('https://yaprak.example')
    expect(c.body).toMatchObject({ model: 'google/gemini-3-pro-image', prompt: 'p', aspect_ratio: '3:2', resolution: '2K' })
    expect(c.body.input_references).toHaveLength(2)
    expect(c.body.input_references[0]).toEqual({ type: 'image_url', image_url: { url: `data:image/jpeg;base64,${Buffer.from('room').toString('base64')}` } })
    expect(c.body.quality).toBeUndefined()
  })

  it('turns an error inside a 200 body, a missing picture and HTTP errors into typed errors', async () => {
    const run = (res: Response) => fakeOpenRouter({ '/images': () => res }).client.generateImage({ model: 'm', prompt: 'p', references: [] })
    await expect(run(json(200, { error: { code: 429, message: 'busy' } }))).rejects.toMatchObject({ kind: 'RATE_LIMIT' })
    await expect(run(json(200, { data: [] }))).rejects.toMatchObject({ kind: 'NO_OUTPUT' })
    await expect(run(json(402, { error: { code: 402, message: 'credits' } }))).rejects.toMatchObject({ kind: 'QUOTA' })
    await expect(run(json(429, { error: { code: 429, message: 'slow' } }, { 'retry-after': '3' }))).rejects.toMatchObject({ kind: 'RATE_LIMIT', retryAfterMs: 3000 })
  })

  it('reports a network failure as a ROUTE failure (with the real reason) and an abort as TIMEOUT', async () => {
    const down = new OpenRouterClient({ apiKey: 'k'.repeat(12), fetchImpl: (async () => { throw Object.assign(new TypeError('fetch failed'), { cause: { code: 'ECONNRESET' } }) }) as unknown as typeof fetch })
    const err = await down.generateImage({ model: 'm', prompt: 'p', references: [] }).catch((e) => e)
    expect(err).toMatchObject({ kind: 'ROUTE', retryable: true })
    expect(err.message).toContain('ECONNRESET')
    const aborted = new OpenRouterClient({ apiKey: 'k'.repeat(12), fetchImpl: (async () => { throw new DOMException('aborted', 'AbortError') }) as unknown as typeof fetch })
    await expect(aborted.generateImage({ model: 'm', prompt: 'p', references: [] })).rejects.toMatchObject({ kind: 'TIMEOUT' })
  })

  it('reads model capabilities once (cached) and survives a failing list', async () => {
    const { client, calls } = fakeOpenRouter({ '/images/models': () => json(200, CAPS) })
    const caps = await client.imageModels()
    expect(caps.get('google/gemini-3-pro-image')).toMatchObject({ maxReferences: 14, resolutions: ['1K', '2K', '4K'] })
    expect(caps.get('openai/gpt-image-2.5-sunburst')?.qualities).toContain('high')
    await client.imageModels()
    expect(calls.filter((c) => c.url.endsWith('/images/models'))).toHaveLength(1)
    const broken = fakeOpenRouter({ '/images/models': () => json(500, { error: { code: 500, message: 'x' } }) }).client
    expect((await broken.imageModels()).size).toBe(0)
  })
})

describe('shaping a request to a model', () => {
  it('picks the supported aspect ratio closest to the photo', () => {
    const set = ['1:1', '3:2', '2:3', '16:9', '9:16', '4:3', '3:4', 'auto']
    expect(nearestAspectRatio(1600, 900, set)).toBe('16:9')
    expect(nearestAspectRatio(1200, 1200, set)).toBe('1:1')
    expect(nearestAspectRatio(900, 1600, set)).toBe('9:16')
    expect(nearestAspectRatio(2400, 1000, set)).toBe('16:9')
    expect(nearestAspectRatio(1000, 1000, ['auto'])).toBeUndefined()
    expect(nearestAspectRatio(1000, 1000, [])).toBeUndefined()
  })

  it('asks for the wanted size when it exists, else the nearest lower one', () => {
    expect(pickResolution('2K', ['1K', '2K', '4K'])).toBe('2K')
    expect(pickResolution('auto', ['1K', '2K', '4K'])).toBe('2K')
    expect(pickResolution('4K', ['1K', '2K'])).toBe('2K')
    expect(pickResolution('1K', ['2K', '4K'])).toBe('2K')
    expect(pickResolution('2K', [])).toBeUndefined()
    expect(pickQuality('auto', ['auto', 'low', 'high'])).toBe('high')
    expect(pickQuality('medium', ['low', 'high'])).toBeUndefined()
    expect(pickQuality('high', [])).toBeUndefined()
  })

  it('keeps the room, one piece photo and one fabric photo when the model takes few references', () => {
    const imgs = [image('room'), image('product'), image('product'), image('product'), image('fabric'), image('fabric')]
    expect(fitReferences(imgs, 14)).toHaveLength(6)
    expect(fitReferences(imgs, 3).map((i) => i.role)).toEqual(['room', 'product', 'fabric'])
    expect(fitReferences(imgs, 5).map((i) => i.role)).toEqual(['room', 'product', 'product', 'product', 'fabric'])
    expect(fitReferences(imgs, 1).map((i) => i.role)).toEqual(['room'])
  })

  it('splits the allowance between piece and fabric photos so the prompt never promises a dropped photo', () => {
    expect(allocateReferences(3)).toEqual({ product: 1, fabric: 1 })
    expect(allocateReferences(4)).toEqual({ product: 2, fabric: 1 })
    expect(allocateReferences(10)).toEqual({ product: 4, fabric: 2 })
    expect(allocateReferences(14)).toEqual({ product: 4, fabric: 2 })
    for (const max of [3, 4, 5, 8, 10, 14, 16]) {
      const a = allocateReferences(max)
      expect(1 + a.product + a.fabric).toBeLessThanOrEqual(max)
    }
  })
})

describe('OpenRouterImageProvider', () => {
  const req = { prompt: 'p', images: [image('room'), image('product'), image('fabric')], timeoutMs: 1000, size: { width: 1600, height: 900 } }

  it('sends only what the model supports', async () => {
    const { client, calls } = fakeOpenRouter({ '/images/models': () => json(200, CAPS), '/images': () => json(200, OK_IMAGE) })
    const gemini = new OpenRouterImageProvider({ client, model: 'google/gemini-3-pro-image', quality: 'auto', resolution: 'auto' })
    await gemini.generate(req)
    const b1 = calls.find((c) => c.url.endsWith('/images'))!.body
    expect(b1).toMatchObject({ model: 'google/gemini-3-pro-image', aspect_ratio: '16:9', resolution: '2K' })
    expect(b1.quality).toBeUndefined()

    const gpt = new OpenRouterImageProvider({ client, model: 'openai/gpt-image-2.5-sunburst', quality: 'auto', resolution: 'auto' })
    await gpt.generate(req)
    const b2 = calls.filter((c) => c.url.endsWith('/images')).at(-1)!.body
    expect(b2.quality).toBe('high')
    expect(b2.resolution).toBeUndefined()
    expect(b2.aspect_ratio).toBe('3:2')
  })

  it('knows how many references the model takes', async () => {
    const { client } = fakeOpenRouter({ '/images/models': () => json(200, CAPS) })
    expect(await new OpenRouterImageProvider({ client, model: 'google/gemini-3-pro-image', quality: 'auto', resolution: 'auto' }).limits()).toEqual({ maxReferences: 14 })
    const offline = fakeOpenRouter({ '/images/models': () => json(500, { error: { code: 500, message: 'x' } }) }).client
    expect(await new OpenRouterImageProvider({ client: offline, model: 'google/gemini-3-pro-image', quality: 'auto', resolution: 'auto' }).limits()).toEqual({ maxReferences: 14 })
  })

  it('maps failures to provider errors and uses the fallback model only when the main one is down', async () => {
    const used: string[] = []
    const { client } = fakeOpenRouter({
      '/images/models': () => json(200, CAPS),
      '/images': (c) => { used.push(c.body.model); return c.body.model === 'google/gemini-3-pro-image' ? json(503, { error: { code: 503, message: 'no provider' } }) : json(200, OK_IMAGE) },
    })
    const p = new OpenRouterImageProvider({ client, model: 'google/gemini-3-pro-image', fallbackModel: 'openai/gpt-image-2.5-sunburst', quality: 'auto', resolution: 'auto' })
    const out = await p.generate(req)
    expect(used).toEqual(['google/gemini-3-pro-image', 'openai/gpt-image-2.5-sunburst'])
    expect(out.model).toBe('openai/gpt-image-2.5-sunburst')

    const quota = fakeOpenRouter({ '/images/models': () => json(200, CAPS), '/images': () => json(402, { error: { code: 402, message: 'credits' } }) }).client
    await expect(new OpenRouterImageProvider({ client: quota, model: 'google/gemini-3-pro-image', fallbackModel: 'openai/gpt-image-2.5-sunburst', quality: 'auto', resolution: 'auto' }).generate(req)).rejects.toMatchObject({ code: 'QUOTA', retryable: false })
    const moderated = fakeOpenRouter({ '/images/models': () => json(200, CAPS), '/images': () => json(403, { error: { code: 403, message: 'flagged', metadata: { reasons: ['x'] } } }) }).client
    await expect(new OpenRouterImageProvider({ client: moderated, model: 'google/gemini-3-pro-image', quality: 'auto', resolution: 'auto' }).generate(req)).rejects.toMatchObject({ code: 'SAFETY_BLOCKED' })
    const noKey = fakeOpenRouter({ '/images/models': () => json(200, CAPS), '/images': () => json(401, { error: { code: 401, message: 'bad key' } }) }).client
    await expect(new OpenRouterImageProvider({ client: noKey, model: 'google/gemini-3-pro-image', quality: 'auto', resolution: 'auto' }).generate(req)).rejects.toMatchObject({ code: 'AUTH' })
  })

  it('on a retry asks the fallback model first, and the main model only if the fallback is down', async () => {
    const used: string[] = []
    const { client } = fakeOpenRouter({ '/images/models': () => json(200, CAPS), '/images': (c) => { used.push(c.body.model); return json(200, OK_IMAGE) } })
    const p = new OpenRouterImageProvider({ client, model: 'google/gemini-3-pro-image', fallbackModel: 'openai/gpt-image-2.5-sunburst', quality: 'auto', resolution: 'auto' })
    expect((await p.generate({ ...req, preferFallback: true })).model).toBe('openai/gpt-image-2.5-sunburst')
    expect(used).toEqual(['openai/gpt-image-2.5-sunburst'])
    // without a fallback set, a retry simply asks the main model again
    const solo = new OpenRouterImageProvider({ client, model: 'google/gemini-3-pro-image', quality: 'auto', resolution: 'auto' })
    expect((await solo.generate({ ...req, preferFallback: true })).model).toBe('google/gemini-3-pro-image')
  })

  it('a route failure is retryable but does not switch models (the route, not the model, is the problem)', async () => {
    const used: string[] = []
    const { client } = fakeOpenRouter({ '/images/models': () => json(200, CAPS), '/images': (c) => { used.push(c.body.model); return new Response('<html><title>403 Forbidden</title></html>', { status: 403 }) } })
    const p = new OpenRouterImageProvider({ client, model: 'google/gemini-3-pro-image', fallbackModel: 'openai/gpt-image-2.5-sunburst', quality: 'auto', resolution: 'auto' })
    await expect(p.generate(req)).rejects.toMatchObject({ code: 'ROUTE', retryable: true })
    expect(used).toEqual(['google/gemini-3-pro-image'])
  })
})

describe('room analysis over OpenRouter', () => {
  const answer = '{"room":"living room","light":"soft","existingSeating":[],"bestSpot":{"position":"left","wallWidthCm":300,"basis":"door"},"camera":"eye level"}'

  it('asks for JSON from the chosen model and turns the answer into plain instructions', async () => {
    const { client, calls } = fakeOpenRouter({ '/chat/completions': () => json(200, { choices: [{ message: { content: answer } }] }) })
    const text = await analyzeRoom(Buffer.from('x'), 'image/jpeg', client, { enabled: true, model: 'google/gemini-3.8-flash' }, { name: 'S', dimensions: { width: 210, depth: 90, height: 80 } })
    expect(text).toContain('SCALE PLAN')
    expect(calls[0]!.body).toMatchObject({ model: 'google/gemini-3.8-flash', response_format: { type: 'json_object' } })
  })

  it('stays silent when disabled, without a client, or when the call fails', async () => {
    const { client } = fakeOpenRouter({ '/chat/completions': () => json(500, { error: { code: 500, message: 'x' } }) })
    expect(await analyzeRoom(Buffer.from('x'), 'image/jpeg', client, { enabled: false, model: 'm' })).toBe('')
    expect(await analyzeRoom(Buffer.from('x'), 'image/jpeg', null, { enabled: true, model: 'm' })).toBe('')
    expect(await analyzeRoom(Buffer.from('x'), 'image/jpeg', client, { enabled: true, model: 'm' })).toBe('')
  })
})

describe('settings', () => {
  const login = async (ctx: Awaited<ReturnType<typeof makeApp>>) => ({ authorization: `Bearer ${(await ctx.app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD } })).json().token}` })

  it('runs offline with the defaults until a key is saved, and never leaks the key', async () => {
    const ctx = await makeApp()
    const h = await login(ctx)
    const before = (await ctx.app.inject({ method: 'GET', url: '/api/admin/settings', headers: h })).json().openrouter
    expect(before).toMatchObject({ ready: false, key: { configured: false }, image: { model: 'google/gemini-nano-banana-2.1', fallbackModel: 'google/gemini-3.1-flash-image' } })
    expect(before.catalog.image.length).toBeGreaterThan(3)
    expect((await ctx.app.inject({ method: 'GET', url: '/api/admin/system', headers: h })).json().provider).toMatchObject({ name: 'mock', keyConfigured: false })

    const saved = await ctx.app.inject({ method: 'PUT', url: '/api/admin/settings', headers: h, payload: { openrouter: { apiKey: 'sk-or-secret-123456', imageModel: 'openai/gpt-image-2.5-sunburst', imageFallbackModel: 'google/gemini-3-pro-image' } } })
    expect(saved.statusCode).toBe(200)
    expect(saved.json().openrouter).toMatchObject({ ready: true, key: { configured: true, hint: '••••3456', source: 'admin' }, image: { model: 'openai/gpt-image-2.5-sunburst', fallbackModel: 'google/gemini-3-pro-image' } })
    expect(JSON.stringify(saved.json())).not.toContain('sk-or-secret')
    const sys = (await ctx.app.inject({ method: 'GET', url: '/api/admin/system', headers: h })).json()
    expect(sys.provider).toMatchObject({ name: 'openrouter', model: 'openai/gpt-image-2.5-sunburst', keyConfigured: true })
    expect((await ctx.app.inject('/api/health')).json().ai).toBe('openrouter')
  })

  it('carries an older database forward: the OpenRouter key stays, other services\' keys are dropped on the next save', async () => {
    const ctx = await makeApp()
    const h = await login(ctx)
    ctx.db.settings.upsert({
      id: 'main', updatedAt: new Date().toISOString(),
      image: { openrouterApiKey: 'sk-or-old-key-9999', openrouterModel: 'google/gemini-2.5-flash-image', kieApiKey: 'kie-key', geminiApiKey: 'gem-key' } as never,
      chat: { apiKey: 'cleanapis-key', model: 'x' },
    } as never)
    const view = (await ctx.app.inject({ method: 'GET', url: '/api/admin/settings', headers: h })).json().openrouter
    expect(view.key).toMatchObject({ configured: true, hint: '••••9999' })
    expect(view.image.model).toBe('google/gemini-nano-banana-2.1') // the old model is not in the curated list: the default
    await ctx.app.inject({ method: 'PUT', url: '/api/admin/settings', headers: h, payload: { openrouter: { chatModel: 'openai/gpt-6-luna' } } })
    const stored = JSON.stringify(ctx.db.settings.get('main'))
    expect(stored).toContain('sk-or-old-key-9999')
    for (const gone of ['kie-key', 'gem-key', 'cleanapis-key']) expect(stored).not.toContain(gone)
  })

  it('tests the connection without generating a picture', async () => {
    const ctx = await makeApp()
    const h = await login(ctx)
    const none = await ctx.app.inject({ method: 'POST', url: '/api/admin/settings/test', headers: h, payload: { target: 'image' } })
    expect(none.json()).toMatchObject({ ok: false })
  })
})
