import { describe, expect, it } from 'vitest'
import { failureText, withRetry } from '../src/adminbot/service'
import { BotApi } from '../src/adminbot/botapi'
import { RELAY_WORKER } from '../src/adminbot/relay'
import { OpenRouterError, fromResponse } from '../src/openrouter/errors'
import { probe } from '../src/ops/connectivity'
import { ADMIN_EMAIL, ADMIN_PASSWORD, makeApp } from './helpers'

const html = (status: number) => new Response('<html><head><title>403 Forbidden</title></head><body>blocked</body></html>', { status, headers: { 'content-type': 'text/html' } })

describe('a filtered or unstable route to OpenRouter', () => {
  it('treats a web page instead of JSON as a route failure worth retrying, but a JSON 403 as a key problem', async () => {
    const page = await fromResponse(html(403))
    expect(page.kind).toBe('ROUTE')
    expect(page.retryable).toBe(true)
    expect(page.message).toContain('403 Forbidden')
    const json = await fromResponse(new Response(JSON.stringify({ error: { code: 403, message: 'Key disabled' } }), { status: 403 }))
    expect(json.kind).toBe('AUTH')
    // the relay's own refusal is told apart from OpenRouter's: the fix is in Cloudflare, not in the OpenRouter key
    const relay = await fromResponse(new Response(JSON.stringify({ error: { code: 403, message: 'relay key mismatch' } }), { status: 403 }))
    expect(relay.kind).toBe('RELAY')
    expect(relay.retryable).toBe(false)
  })

  it('retries what a retry can fix, and gives up on the rest at once', async () => {
    let calls = 0
    const ok = await withRetry(async () => {
      calls++
      if (calls < 3) throw new OpenRouterError('UNAVAILABLE', 'route blocked', 403)
      return 'done'
    }, [1, 1])
    expect(ok).toBe('done')
    expect(calls).toBe(3)

    let auth = 0
    await expect(withRetry(async () => { auth++; throw new OpenRouterError('AUTH', 'bad key', 401) }, [1, 1])).rejects.toThrow('bad key')
    expect(auth).toBe(1)
    expect(failureText(new OpenRouterError('UNAVAILABLE', 'x', 403))).toContain('رله')
    expect(failureText(new OpenRouterError('UNAVAILABLE', 'x', 403))).not.toContain('403')
  })

  it('says what each route answered: works, slow, a web page, or nothing', async () => {
    const fake = (async (url: string | URL | Request) => {
      const u = String(url)
      if (u.includes('ok')) return new Response('{"data":{}}', { status: 200 })
      if (u.includes('page')) return html(403)
      if (u.includes('relaykey')) return new Response('{"error":{"code":403,"message":"relay key mismatch"}}', { status: 403 })
      throw new TypeError('fetch failed')
    }) as typeof fetch
    const out = await probe([
      { id: 'a', label: 'a', url: 'https://ok.example' },
      { id: 'b', label: 'b', url: 'https://page.example' },
      { id: 'c', label: 'c', url: 'https://relaykey.example' },
      { id: 'd', label: 'd', url: 'https://down.example' },
    ], fake)
    expect(out.map((p) => p.ok)).toEqual([true, false, false, false])
    expect(out[1]!.note).toContain('فیلتر')
    expect(out[2]!.note).toContain('RELAY_KEY')
    expect(out[3]!.note).toContain('قطع')
  })

  it('the relay forwards OpenRouter as well as Telegram', () => {
    expect(RELAY_WORKER).toContain("'https://openrouter.ai'")
    expect(RELAY_WORKER).toContain("'https://api.telegram.org'")
  })

  it('saves a relay for OpenRouter in the settings, and the Telegram bot uses it when it has none of its own', async () => {
    const urls: string[] = []
    const fetchImpl = (async (input: string | URL | Request) => {
      urls.push(String(input))
      return new Response(JSON.stringify({ ok: true, result: { id: 1, username: 'yaprak_bot' } }), { status: 200 })
    }) as typeof fetch
    const ctx = await makeApp({ adminBotApi: (_c, opts) => new BotApi({ ...opts, fetchImpl }) })
    const token = (await ctx.app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD } })).json().token as string
    const h = { authorization: `Bearer ${token}` }
    const saved = await ctx.app.inject({ method: 'PUT', url: '/api/admin/settings', headers: h, payload: { openrouter: { relayUrl: 'https://relay.example.workers.dev/', relayKey: 'relay-secret-1' } } })
    expect(saved.statusCode).toBe(200)
    expect(saved.json().openrouter.relay).toEqual({ url: 'https://relay.example.workers.dev', keyConfigured: true })
    expect(JSON.stringify(saved.json())).not.toContain('relay-secret-1')
    expect((await ctx.app.inject({ method: 'PUT', url: '/api/admin/settings', headers: h, payload: { openrouter: { relayUrl: 'http://insecure.example' } } })).statusCode).toBe(400)

    const res = await ctx.app.inject({ method: 'PUT', url: '/api/admin/assistant-bot/telegram', headers: h, payload: { token: '123456789:ABCDEFGHIJKLMNOPQRSTUVWXYZabcd', enabled: true } })
    expect(res.statusCode).toBe(200)
    expect(urls[0]!.startsWith('https://relay.example.workers.dev/bot123456789:')).toBe(true)
  })
})
