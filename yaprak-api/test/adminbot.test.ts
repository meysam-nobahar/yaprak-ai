import { describe, expect, it } from 'vitest'
import { runAgent, systemPrompt } from '../src/adminbot/agent'
import type { AgentLlm } from '../src/adminbot/agent'
import { BotApi } from '../src/adminbot/botapi'
import { chunks } from '../src/adminbot/service'
import { canAccess } from '../src/routes/permissions'
import type { ToolChatMessage, ToolChatResult } from '../src/openrouter/client'
import { ADMIN_EMAIL, ADMIN_PASSWORD, makeApp, roomJpeg, signUp } from './helpers'
import type { MockSms } from '../src/sms/mock'

const TOKEN = '123456789:ABCDEFGHIJKLMNOPQRSTUVWXYZabcd'
const RELAY = 'https://relay.example.workers.dev'

interface Sent { method: string; url: string; body: Record<string, unknown>; headers: Record<string, string> }

/** A pretend Telegram behind the relay: records what the bot sends and serves one photo. */
function fakeTelegram(photo: Buffer) {
  const sent: Sent[] = []
  const fetchImpl = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input)
    const headers = Object.fromEntries(new Headers(init?.headers).entries())
    if (url.includes('/file/bot')) return new Response(new Uint8Array(photo), { status: 200 })
    const method = url.split('/').pop()!
    let body: Record<string, unknown> = {}
    if (init?.body instanceof FormData) body = Object.fromEntries([...init.body.entries()].map(([k, v]) => [k, typeof v === 'string' ? v : '[file]']))
    else if (typeof init?.body === 'string') body = JSON.parse(init.body) as Record<string, unknown>
    sent.push({ method, url, body, headers })
    const result: Record<string, unknown> = {
      getMe: { id: 1, username: 'yaprak_manager_bot', first_name: 'Yaprak' },
      getFile: { file_path: 'photos/room.jpg', file_size: photo.length },
      getUpdates: [],
    }
    return new Response(JSON.stringify({ ok: true, result: result[method] ?? { message_id: sent.length } }), { status: 200, headers: { 'content-type': 'application/json' } })
  }) as typeof fetch
  return { sent, fetchImpl, texts: () => sent.filter((s) => s.method === 'sendMessage').map((s) => String(s.body.text)) }
}

/** A chat model that follows a script: each step looks at the conversation so far and answers or calls tools. */
function scripted(steps: ((messages: ToolChatMessage[]) => Partial<ToolChatResult>)[]) {
  const seen: ToolChatMessage[][] = []
  const llm: AgentLlm = {
    async chat({ messages }) {
      seen.push(messages)
      const step = steps.shift()
      const out = step ? step(messages) : { text: 'باشه' }
      return { text: out.text ?? '', calls: out.calls ?? [], model: 'test' }
    },
  }
  return { llm, seen }
}

async function setup(steps: Parameters<typeof scripted>[0] = []) {
  const tg = fakeTelegram(await roomJpeg(1000, 700))
  const script = scripted(steps)
  const ctx = await makeApp({ adminBotApi: (_c, opts) => new BotApi({ ...opts, fetchImpl: tg.fetchImpl }), adminBotLlm: () => script.llm })
  const token = (await ctx.app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD } })).json().token as string
  const h = { authorization: `Bearer ${token}` }
  const call = (method: 'GET' | 'POST' | 'PUT' | 'DELETE', url: string, payload?: object) => ctx.app.inject({ method, url, headers: h, payload })
  return { ...ctx, tg, script, call }
}

let updateId = 1
const say = (chatId: number, text: string, extra: Record<string, unknown> = {}) => ({ update_id: updateId++, message: { message_id: updateId, chat: { id: chatId, type: 'private' }, from: { id: chatId, first_name: 'میثم' }, text, ...extra } })

async function linked(steps: Parameters<typeof scripted>[0] = []) {
  const s = await setup(steps)
  const res = await s.call('PUT', '/api/admin/assistant-bot/telegram', { token: TOKEN, relayUrl: RELAY, relayKey: 'secret-key', enabled: true })
  expect(res.statusCode).toBe(200)
  const { code } = (await s.call('POST', '/api/admin/assistant-bot/code')).json()
  s.adminBots.receive('telegram', say(42, `/start ${code}`))
  await s.adminBots.idle()
  return s
}

describe('manager assistant bot', () => {
  it('connects through the relay, links the owner with a one-time code and ignores everyone else', async () => {
    const s = await setup()
    const res = await s.call('PUT', '/api/admin/assistant-bot/telegram', { token: TOKEN, relayUrl: RELAY, relayKey: 'secret-key', enabled: true })
    expect(res.json()).toMatchObject({ enabled: true, botUsername: 'yaprak_manager_bot', hasToken: true, tokenHint: 'abcd', hasRelayKey: true })
    // every call goes to the relay, with its key; the token never comes back to the panel
    expect(s.tg.sent[0]!.url.startsWith(`${RELAY}/bot${TOKEN}/getMe`)).toBe(true)
    expect(s.tg.sent[0]!.headers['x-relay-key']).toBe('secret-key')
    expect(JSON.stringify((await s.call('GET', '/api/admin/assistant-bot')).json())).not.toContain(TOKEN)

    const code = (await s.call('POST', '/api/admin/assistant-bot/code')).json()
    expect(code.telegram).toBe(`https://t.me/yaprak_manager_bot?start=${code.code}`)

    s.adminBots.receive('telegram', say(77, 'سلام'))
    s.adminBots.receive('telegram', say(42, '/start wrongcode'))
    s.adminBots.receive('telegram', say(42, `/start ${code.code}`))
    await s.adminBots.idle()
    expect(s.tg.texts()[0]).toContain('خصوصی')
    expect(s.tg.texts()[1]).toContain('معتبر نیست')
    expect(s.tg.texts()[2]).toContain('وصل شد')
    expect(s.db.adminBotLinks.list()).toHaveLength(1)

    // the code works once
    s.adminBots.receive('telegram', say(55, `/start ${code.code}`))
    await s.adminBots.idle()
    expect(s.tg.texts().at(-1)).toContain('معتبر نیست')
  })

  it('answers with live data: the model calls a tool and the reply uses what it returned', async () => {
    const s = await linked([
      () => ({ calls: [{ id: 'c1', name: 'search_customers', arguments: '{"query":"سارا"}' }] }),
      (m) => {
        const tool = m.find((x) => x.role === 'tool') as { content: string }
        return { text: tool.content.includes('سارا') ? 'سارا احمدی پیدا شد.' : 'کسی نبود.' }
      },
    ])
    await signUp(s.app, s.sms as MockSms, '09123456789', 'سارا احمدی', 30)
    s.adminBots.receive('telegram', say(42, 'سارا رو پیدا کن'))
    await s.adminBots.idle()
    expect(s.tg.texts().at(-1)).toBe('سارا احمدی پیدا شد.')
    // the model saw the manager's own name and today's date
    expect(String(s.script.seen[0]![0]!.content)).toContain('مدیر یاپراک')
  })

  it('takes a room photo, proposes a picture, and builds and sends it only after the button', async () => {
    const s = await linked([
      (m) => {
        const last = m.at(-1) as { content: { type: string }[] }
        expect(Array.isArray(last.content) && last.content.some((p) => p.type === 'image_url')).toBe(true)
        return { calls: [{ id: 'g1', name: 'generate_preview', arguments: '{"product_id":"prd-chilan","fabric_id":"fab-8543"}' }] }
      },
      () => ({ text: 'با تأیید شما ساخته می‌شود.' }),
    ])
    s.adminBots.receive('telegram', say(42, '', { text: undefined, caption: 'چیلان با ۸۵۴۳ بساز', photo: [{ file_id: 'small' }, { file_id: 'big' }] }))
    await s.adminBots.idle()
    const ask = s.tg.sent.filter((x) => x.method === 'sendMessage').at(-1)!
    expect(String(ask.body.text)).toContain('چیلان')
    const data = ((ask.body.reply_markup as { inline_keyboard: { callback_data: string }[][] }).inline_keyboard[0]![0]!).callback_data
    expect(data).toMatch(/^ok:/)
    expect(s.db.generations.list()).toHaveLength(0) // nothing built before the button

    s.adminBots.receive('telegram', { update_id: updateId++, callback_query: { id: 'cb1', data, from: { id: 42 }, message: { message_id: 9, chat: { id: 42 } } } })
    await s.adminBots.idle()
    const job = s.db.generations.list()[0]!
    expect(job).toMatchObject({ clientId: 'staff-bot', input: { productId: 'prd-chilan', fabricId: 'fab-8543' } })
    await s.jobs.idle()
    await new Promise((r) => setTimeout(r, 2300))
    expect(s.tg.sent.some((x) => x.method === 'sendPhoto' && String(x.body.caption).includes('چیلان'))).toBe(true)

    // the same button twice does nothing
    s.adminBots.receive('telegram', { update_id: updateId++, callback_query: { id: 'cb2', data, from: { id: 42 }, message: { message_id: 9, chat: { id: 42 } } } })
    await s.adminBots.idle()
    expect(s.db.generations.list()).toHaveLength(1)
  }, 20_000)

  it('cancels a proposed change, and a note is written only after confirming', async () => {
    const s = await linked()
    await signUp(s.app, s.sms as MockSms, '09123456789', 'سارا', 30)
    const customer = s.db.customers.list()[0]!
    s.script.llm.chat = (async () => ({ text: '', calls: [{ id: 'n1', name: 'add_customer_note', arguments: JSON.stringify({ customer_id: customer.id, text: 'فردا تماس' }) }], model: 't' })) as AgentLlm['chat']
    let step = 0
    const orig = s.script.llm.chat
    s.script.llm.chat = (async (req) => (step++ === 0 ? orig(req) : { text: 'تأیید کنید.', calls: [], model: 't' })) as AgentLlm['chat']
    s.adminBots.receive('telegram', say(42, 'برای سارا یادداشت بذار فردا تماس'))
    await s.adminBots.idle()
    const markup = s.tg.sent.filter((x) => x.method === 'sendMessage').at(-1)!.body.reply_markup as { inline_keyboard: { callback_data: string }[][] }
    const [ok, no] = markup.inline_keyboard[0]!.map((b) => b.callback_data)
    s.adminBots.receive('telegram', { update_id: updateId++, callback_query: { id: 'x', data: no!, from: { id: 42 }, message: { message_id: 3, chat: { id: 42 } } } })
    await s.adminBots.idle()
    expect(s.db.customers.get(customer.id)!.notes ?? []).toHaveLength(0)
    // a cancelled one cannot be confirmed afterwards
    s.adminBots.receive('telegram', { update_id: updateId++, callback_query: { id: 'y', data: ok!, from: { id: 42 }, message: { message_id: 3, chat: { id: 42 } } } })
    await s.adminBots.idle()
    expect(s.db.customers.get(customer.id)!.notes ?? []).toHaveLength(0)
  })

  it('is the owner\'s only', () => {
    expect(canAccess('manager', 'GET', '/api/admin/assistant-bot')).toBe(false)
    expect(canAccess('admin', 'PUT', '/api/admin/assistant-bot/telegram')).toBe(true)
  })
})

describe('agent loop', () => {
  it('stops after a few tool rounds and splits long answers', async () => {
    const llm: AgentLlm = { chat: async () => ({ text: '', calls: [{ id: 'a', name: 'dashboard', arguments: '{}' }], model: 't' }) }
    const out = await runAgent({ llm, system: systemPrompt({ managerName: 'م' }), history: [], user: { text: 'x' }, host: { api: { get: async () => ({}), send: async () => ({}) }, generate: async () => 'j', sendImage: async () => undefined } })
    expect(out.text).toContain('نتوانستم')
    expect(chunks('a'.repeat(9000)).length).toBe(3)
  })
})
