import { describe, expect, it } from 'vitest'
import { OpenRouterProvider } from '../src/generation/providers/openrouter'
import { ProviderError } from '../src/generation/providers/types'
import { loadConfig } from '../src/config'
import { ADMIN_EMAIL, ADMIN_PASSWORD, makeApp } from './helpers'

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==', 'base64')
const req = { prompt: 'p', images: [{ role: 'room' as const, mime: 'image/jpeg', data: Buffer.from('x') }], timeoutMs: 1000 }

const reply = (status: number, body: unknown) => (async () => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })) as unknown as typeof fetch
const provider = (f: typeof fetch) => new OpenRouterProvider({ apiKey: 'sk-or-test-1234567890', model: 'google/gemini-2.5-flash-image', fetchImpl: f })

describe('OpenRouterProvider', () => {
  it('sends text + data-url photos with image modality and returns the generated picture', async () => {
    let sent: { url: string; init: RequestInit } | undefined
    const f = (async (url: string, init: RequestInit) => {
      sent = { url, init }
      return new Response(JSON.stringify({ choices: [{ message: { images: [{ type: 'image_url', image_url: { url: `data:image/png;base64,${PNG.toString('base64')}` } }] } }] }), { status: 200 })
    }) as unknown as typeof fetch
    const out = await provider(f).generate(req)
    expect(out.image.equals(PNG)).toBe(true)
    expect(out.mime).toBe('image/png')
    expect(sent!.url).toBe('https://openrouter.ai/api/v1/chat/completions')
    const body = JSON.parse(sent!.init.body as string)
    expect(body.modalities).toEqual(['image', 'text'])
    expect(body.messages[0].content[0]).toEqual({ type: 'text', text: 'p' })
    expect(body.messages[0].content[1].image_url.url).toMatch(/^data:image\/jpeg;base64,/)
    expect((sent!.init.headers as Record<string, string>).authorization).toBe('Bearer sk-or-test-1234567890')
  })

  it.each([
    [402, 'QUOTA'],
    [429, 'RATE_LIMIT'],
    [503, 'UNAVAILABLE'],
    [401, 'INVALID_REQUEST'],
  ])('maps HTTP %i to %s', async (status, code) => {
    await expect(provider(reply(status, { error: { code: status, message: 'x' } })).generate(req)).rejects.toMatchObject({ code })
  })

  it('maps a moderation refusal to SAFETY_BLOCKED and a missing picture to NO_IMAGE', async () => {
    await expect(provider(reply(403, { error: { code: 403, message: 'flagged', metadata: { reasons: ['sexual'] } } })).generate(req)).rejects.toMatchObject({ code: 'SAFETY_BLOCKED' })
    const err = await provider(reply(200, { choices: [{ message: { content: 'I cannot draw.' } }] })).generate(req).catch((e) => e)
    expect(err).toBeInstanceOf(ProviderError)
    expect(err.code).toBe('NO_IMAGE')
  })

  it('treats an error object inside a 200 response as a failure', async () => {
    await expect(provider(reply(200, { error: { code: 429, message: 'upstream busy' } })).generate(req)).rejects.toMatchObject({ code: 'RATE_LIMIT', retryable: true })
  })
})

describe('OpenRouter as the default service', () => {
  it('is the default outside tests, falling back to offline until a key exists', () => {
    const base = { ADMIN_EMAIL, ADMIN_PASSWORD, JWT_SECRET: 'j'.repeat(40) }
    expect(loadConfig({ ...base, NODE_ENV: 'development' } as NodeJS.ProcessEnv).provider).toBe('openrouter')
    expect(loadConfig({ ...base, NODE_ENV: 'development', IMAGE_PROVIDER: 'kie', KIE_API_KEY: 'k'.repeat(20) } as NodeJS.ProcessEnv).provider).toBe('kie')
  })

  it('can be chosen in the admin settings, needs a key and never leaks it', async () => {
    const { app } = await makeApp()
    const token = (await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD } })).json().token as string
    const h = { authorization: `Bearer ${token}` }
    const put = (payload: object) => app.inject({ method: 'PUT', url: '/api/admin/settings', headers: h, payload })
    expect((await put({ image: { provider: 'openrouter' } })).json().error.code).toBe('KEY_REQUIRED')
    const ok = await put({ image: { provider: 'openrouter', openrouterApiKey: 'sk-or-secret-123456', openrouterModel: 'openai/gpt-image-1-mini' } })
    expect(ok.statusCode).toBe(200)
    expect(ok.json().image).toMatchObject({ provider: 'openrouter', openrouterModel: 'openai/gpt-image-1-mini', openrouterKey: { configured: true, hint: '••••3456', source: 'admin' } })
    expect(JSON.stringify(ok.json())).not.toContain('sk-or-secret')
    // the other services keep their own settings
    expect(ok.json().image.geminiModel).toBe('gemini-2.5-flash-image')
    expect(ok.json().image.kieModel).toBe('google/nano-banana-edit')
    const sys = (await app.inject({ method: 'GET', url: '/api/admin/system', headers: h })).json()
    expect(sys.provider).toMatchObject({ name: 'openrouter', model: 'openai/gpt-image-1-mini', keyConfigured: true })
  })
})

describe('clearing the admin choice', () => {
  it('returns to the OpenRouter default even before its key exists', async () => {
    const { app } = await makeApp()
    const token = (await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD } })).json().token as string
    const h = { authorization: `Bearer ${token}` }
    const put = (payload: object) => app.inject({ method: 'PUT', url: '/api/admin/settings', headers: h, payload })
    expect((await put({ image: { provider: 'gemini', geminiApiKey: 'g'.repeat(20) } })).json().image.provider).toBe('gemini')
    const back = await put({ image: { provider: null } })
    expect(back.statusCode).toBe(200)
    expect(back.json().image).toMatchObject({ providerSource: 'env', geminiKey: { configured: true } })
  })
})
