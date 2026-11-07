import { describe, expect, it } from 'vitest'
import { runAgent, systemPrompt } from '../src/adminbot/agent'
import type { AgentLlm } from '../src/adminbot/agent'
import { BotApi } from '../src/adminbot/botapi'
import { chunks } from '../src/adminbot/service'
import { TOOLS } from '../src/adminbot/tools'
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
  const state = { refuseSends: false }
  const fetchImpl = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input)
    const headers = Object.fromEntries(new Headers(init?.headers).entries())
    if (url.includes('/file/bot')) return new Response(new Uint8Array(photo), { status: 200 })
    const method = url.split('/').pop()!
    if (state.refuseSends && method === 'sendMessage') return new Response(JSON.stringify({ ok: false, error_code: 400, description: 'refused' }), { status: 400 })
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
  return { sent, fetchImpl, state, texts: () => sent.filter((s) => s.method === 'sendMessage').map((s) => String(s.body.text)) }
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

  it('offers cheap models such as DeepSeek and GLM, and gives a text-only model no picture', async () => {
    const s = await linked([
      (m) => {
        const last = m.at(-1) as { content: unknown }
        return { text: typeof last.content === 'string' && last.content.includes('cannot see it') ? 'ok-text' : 'saw-image' }
      },
    ])
    const state = (await s.call('GET', '/api/admin/assistant-bot')).json()
    expect(state.models.map((m: { id: string }) => m.id)).toEqual(expect.arrayContaining(['deepseek/deepseek-v4.1-flash', 'z-ai/glm-5.3-flash']))
    expect((await s.call('PUT', '/api/admin/assistant-bot/telegram', { model: 'deepseek/deepseek-v4-pro-0813' })).json().model).toBe('deepseek/deepseek-v4-pro-0813')
    expect((await s.call('PUT', '/api/admin/assistant-bot/telegram', { model: 'nope/model' })).statusCode).toBe(400)
    s.adminBots.receive('telegram', say(42, '', { text: undefined, caption: 'این چه سبکیه؟', photo: [{ file_id: 'big' }] }))
    await s.adminBots.idle()
    expect(s.tg.texts().at(-1)).toBe('ok-text')
  })

  it('is the owner\'s only', () => {
    expect(canAccess('manager', 'GET', '/api/admin/assistant-bot')).toBe(false)
    expect(canAccess('admin', 'PUT', '/api/admin/assistant-bot/telegram')).toBe(true)
  })
})

describe('assistant notebook: memory, reminders, morning report, notices', () => {
  it('remembers what it is told and carries it into every later conversation', async () => {
    const s = await linked([
      () => ({ calls: [{ id: 'm1', name: 'remember', arguments: '{"text":"تأمین‌کنندهٔ مخمل‌ها آقای رضایی است"}' }] }),
      () => ({ text: 'به خاطر سپردم.' }),
      (m) => ({ text: String(m[0]!.content).includes('آقای رضایی') ? 'رضایی' : 'نمی‌دانم' }),
    ])
    s.adminBots.receive('telegram', say(42, 'یادت باشه تأمین‌کنندهٔ مخمل‌ها آقای رضاییه'))
    await s.adminBots.idle()
    expect(s.db.adminBotMemory.list()).toHaveLength(1)
    s.adminBots.receive('telegram', say(42, '/new'))
    s.adminBots.receive('telegram', say(42, 'تأمین‌کنندهٔ مخمل کیه؟'))
    await s.adminBots.idle()
    expect(s.tg.texts().at(-1)).toBe('رضایی')
    s.adminBots.receive('telegram', say(42, '/memory'))
    await s.adminBots.idle()
    expect(s.tg.texts().at(-1)).toContain('آقای رضایی')
    // the panel sees and deletes it
    const nb = (await s.call('GET', '/api/admin/assistant-bot')).json().notebook
    expect(nb.memories[0].text).toContain('رضایی')
    expect((await s.call('DELETE', `/api/admin/assistant-bot/memories/${nb.memories[0].id}`)).statusCode).toBe(200)
    expect(s.db.adminBotMemory.list()).toHaveLength(0)
  })

  it('sets a reminder, sends it when due with snooze buttons, and repeats a weekly one', async () => {
    const at = new Date(Date.now() + 2 * 3600_000)
    const s = await linked([
      () => ({ calls: [
        { id: 'r1', name: 'set_reminder', arguments: JSON.stringify({ at: at.toISOString(), text: 'تماس با خانم احمدی' }) },
        { id: 'r2', name: 'set_reminder', arguments: JSON.stringify({ at: at.toISOString(), text: 'موجودی پارچه', repeat: 'weekly' }) },
        { id: 'r3', name: 'set_reminder', arguments: JSON.stringify({ at: '2020-01-01T09:00:00+03:30', text: 'گذشته' }) },
      ] }),
      (m) => {
        const errors = m.filter((x) => x.role === 'tool').map((x) => (x as { content: string }).content)
        expect(errors[2]).toContain('already passed')
        return { text: 'یادآوری‌ها ثبت شد.' }
      },
    ])
    s.adminBots.receive('telegram', say(42, 'یادم بنداز'))
    await s.adminBots.idle()
    expect(s.db.adminBotReminders.list()).toHaveLength(2)

    // nothing before it is due
    await s.adminBots.tick(new Date(Date.now() + 3600_000))
    expect(s.tg.texts().some((t) => t.includes('⏰'))).toBe(false)

    const due = new Date(at.getTime() + 60_000)
    await s.adminBots.tick(due)
    const sent = s.tg.sent.filter((x) => x.method === 'sendMessage' && String(x.body.text).includes('⏰'))
    expect(sent).toHaveLength(2)
    const once = s.db.adminBotReminders.list().find((r) => r.repeat === 'none')!
    const weekly = s.db.adminBotReminders.list().find((r) => r.repeat === 'weekly')!
    expect(once.done).toBe(true)
    expect(Date.parse(weekly.dueAt) - at.getTime()).toBe(7 * 86_400_000)

    // "one hour later" brings the one-off back
    const kb = (sent.find((x) => String(x.body.text).includes('احمدی'))!.body.reply_markup as { inline_keyboard: { callback_data: string }[][] }).inline_keyboard[0]!
    s.adminBots.receive('telegram', { update_id: updateId++, callback_query: { id: 's', data: kb[1]!.callback_data, from: { id: 42 }, message: { message_id: 5, chat: { id: 42 } } } })
    await s.adminBots.idle()
    const back = s.db.adminBotReminders.get(once.id)!
    expect(back.done).toBe(false)
    expect(Date.parse(back.dueAt)).toBeGreaterThan(Date.now() + 55 * 60_000)
  })

  it('sends the morning report once a day at its time, and notices about new bookings and sign-ups', async () => {
    const s = await linked()
    expect((await s.call('PUT', '/api/admin/assistant-bot/schedule', { briefTime: '08:30', alerts: true })).statusCode).toBe(200)
    const link = s.db.adminBotLinks.list()[0]!
    s.db.adminBotLinks.upsert({ ...link, lastBriefDay: '2000-01-01' })
    const morning = new Date('2026-11-02T08:31:00+03:30')
    const before = s.tg.texts().length
    await s.adminBots.tick(new Date('2026-11-02T08:00:00+03:30'))
    expect(s.tg.texts().length).toBe(before)
    await s.adminBots.tick(morning)
    expect(s.tg.texts().at(-1)).toContain('گزارش')
    await s.adminBots.tick(new Date('2026-11-02T09:00:00+03:30'))
    expect(s.tg.texts().filter((t) => t.includes('☀️'))).toHaveLength(1)

    // a sign-up after the last check is announced once
    s.db.adminBotLinks.upsert({ ...s.db.adminBotLinks.list()[0]!, alertCursor: new Date(Date.now() - 1000).toISOString() })
    await signUp(s.app, s.sms as MockSms, '09121112233', 'نگار', 28)
    await s.adminBots.tick(new Date(Date.now() + 1000))
    expect(s.tg.texts().at(-1)).toContain('نگار')
    const count = s.tg.texts().length
    await s.adminBots.tick(new Date(Date.now() + 2000))
    expect(s.tg.texts().length).toBe(count)
  })

  it('asks before messaging a customer on WhatsApp', async () => {
    const s = await linked()
    await signUp(s.app, s.sms as MockSms, '09123456789', 'سارا', 30)
    const c = s.db.customers.list()[0]!
    await s.call('POST', '/api/admin/whatsapp/key')
    expect((await s.call('PUT', '/api/admin/whatsapp/settings', { enabled: true })).statusCode).toBe(200)
    let step = 0
    s.script.llm.chat = (async () => (step++ === 0 ? { text: '', calls: [{ id: 'w', name: 'send_whatsapp', arguments: JSON.stringify({ customer_id: c.id, text: 'سلام سارا جان، پیش‌فاکتور آماده است.' }) }], model: 't' } : { text: 'تأیید کنید.', calls: [], model: 't' })) as AgentLlm['chat']
    s.adminBots.receive('telegram', say(42, 'به سارا بگو پیش‌فاکتور آماده‌ست'))
    await s.adminBots.idle()
    expect(s.db.waOutbox.list()).toHaveLength(0)
    const ask = s.tg.sent.filter((x) => x.method === 'sendMessage').at(-1)!
    expect(String(ask.body.text)).toContain('واتس‌اپ')
    const ok = (ask.body.reply_markup as { inline_keyboard: { callback_data: string }[][] }).inline_keyboard[0]![0]!.callback_data
    s.adminBots.receive('telegram', { update_id: updateId++, callback_query: { id: 'k', data: ok, from: { id: 42 }, message: { message_id: 7, chat: { id: 42 } } } })
    await s.adminBots.idle()
    expect(s.db.waOutbox.list()).toHaveLength(1)
  })
})

const press = (data: string, messageId = 9) => ({ update_id: updateId++, callback_query: { id: `cb${updateId}`, data, from: { id: 42 }, message: { message_id: messageId, chat: { id: 42 } } } })
const inline = (s: Sent) => (s.body.reply_markup as { inline_keyboard: { text: string; callback_data: string }[][] }).inline_keyboard.flat()
const lastSend = (s: { tg: { sent: Sent[] } }) => s.tg.sent.filter((x) => x.method === 'sendMessage').at(-1)!

describe('the menu', () => {
  /** A model that fails the test if the menu ever reaches it. */
  const noAi = (): Parameters<typeof scripted>[0] => [() => { throw new Error('the menu must not call the AI') }]

  it('puts the big menu under the chat on linking and answers from the records without the AI', async () => {
    const s = await linked(noAi())
    const welcome = s.tg.sent.filter((x) => x.method === 'sendMessage').at(-1)!
    const rows = (welcome.body.reply_markup as { keyboard: { text: string }[][] }).keyboard
    expect(rows.flat().map((b) => b.text)).toEqual(expect.arrayContaining(['📋 کارهای امروز', '📊 گزارش', '👥 مشتریان', '⚙️ تنظیمات']))
    for (const label of rows.flat().map((b) => b.text)) {
      s.adminBots.receive('telegram', say(42, label))
      await s.adminBots.idle()
      expect(lastSend(s).body.text).not.toContain('نتوانستم')
    }
    expect(s.script.seen).toHaveLength(0)
  })

  it('opens every section and tab with what the panel really returns', async () => {
    const s = await linked(noAi())
    await signUp(s.app, s.sms as MockSms, '09123456789', 'سارا احمدی', 30)
    const routes = ['t:u', 't:a', 'r', 'r:7', 'r:30', 'r:ai', 'r:hl', 'b:t', 'b:n', 'b:w', 'q:s', 'q:e', 'q:a', 'q:p', 'c:w', 'c:l', 'c:u', 'u', 'u:h', 'u:x', 'u:s:new', 'd', 's']
    for (const route of routes) {
      s.adminBots.receive('telegram', press(`m:${route}`))
      await s.adminBots.idle()
      const edit = s.tg.sent.filter((x) => x.method === 'editMessageText').at(-1)!
      expect(String(edit.body.text), route).not.toContain('نتوانستم')
    }
    expect(s.script.seen).toHaveLength(0)
  })

  it('finds a customer by the next message, shows the card, then goes back to the AI', async () => {
    const s = await linked([() => ({ text: 'پاسخ هوش مصنوعی' })])
    await signUp(s.app, s.sms as MockSms, '09123456789', 'سارا احمدی', 30)
    s.adminBots.receive('telegram', press('m:u:f'))
    s.adminBots.receive('telegram', say(42, 'سارا'))
    await s.adminBots.idle()
    const found = lastSend(s)
    expect(String(found.body.text)).toContain('سارا احمدی')
    expect(s.script.seen).toHaveLength(0)
    const open = inline(found).find((b) => b.callback_data.startsWith('m:u:o:'))!
    expect(Buffer.byteLength(open.callback_data)).toBeLessThanOrEqual(64)
    s.adminBots.receive('telegram', press(open.callback_data))
    await s.adminBots.idle()
    expect(String(s.tg.sent.filter((x) => x.method === 'editMessageText').at(-1)!.body.text)).toContain('09123456789')
    s.adminBots.receive('telegram', say(42, 'سلام'))
    await s.adminBots.idle()
    expect(s.tg.texts().at(-1)).toBe('پاسخ هوش مصنوعی')
  })

  it('changes the report time and the notices from settings, and cancels a reminder', async () => {
    const s = await linked(noAi())
    s.adminBots.receive('telegram', press('m:s:b:0900'))
    s.adminBots.receive('telegram', press('m:s:a'))
    await s.adminBots.idle()
    expect(s.db.adminBotLinks.list()[0]).toMatchObject({ briefTime: '09:00', alerts: true })
    s.adminBots.receive('telegram', press('m:s:b:off'))
    await s.adminBots.idle()
    expect(s.db.adminBotLinks.list()[0]!.briefTime).toBeUndefined()

    s.db.adminBotReminders.upsert({ id: 'r1', adminId: s.db.adminBotLinks.list()[0]!.adminId, channel: 'telegram', chatId: '42', text: 'تماس', dueAt: new Date(Date.now() + 3600_000).toISOString(), repeat: 'none', createdAt: new Date().toISOString() })
    s.adminBots.receive('telegram', press('m:d:x:r1'))
    await s.adminBots.idle()
    expect(s.db.adminBotReminders.list()).toHaveLength(0)
  })

  it('a stranger cannot open it', async () => {
    const s = await linked(noAi())
    s.adminBots.receive('telegram', { update_id: updateId++, callback_query: { id: 'z', data: 'm:u', from: { id: 77 }, message: { message_id: 1, chat: { id: 77 } } } })
    await s.adminBots.idle()
    expect(s.tg.sent.filter((x) => x.method === 'editMessageText')).toHaveLength(0)
  })
})

describe('the fixes of the review', () => {
  const reminder = (adminId: string, chatId = '42') => ({ id: `r${chatId}`, adminId, channel: 'telegram' as const, chatId, text: 'تماس', dueAt: new Date(Date.now() - 1000).toISOString(), repeat: 'none' as const, createdAt: new Date().toISOString() })

  it('sends nothing to a chat after it is unlinked', async () => {
    const s = await linked()
    const link = s.db.adminBotLinks.list()[0]!
    s.db.adminBotReminders.upsert(reminder(link.adminId))
    // one left from before this fix, whose link is already gone
    s.db.adminBotReminders.upsert(reminder(link.adminId, '555'))
    expect((await s.call('DELETE', `/api/admin/assistant-bot/links/${link.id}`)).statusCode).toBe(200)
    expect(s.db.adminBotReminders.get('r42')).toBeUndefined()
    await s.adminBots.tick()
    expect(s.tg.texts().some((t) => t.includes('⏰'))).toBe(false)
  })

  it('moves the reminders to the manager\'s other chat when there is one', async () => {
    const s = await linked()
    const link = s.db.adminBotLinks.list()[0]!
    s.db.adminBotLinks.upsert({ ...link, id: 'other', chatId: '43' })
    s.db.adminBotReminders.upsert(reminder(link.adminId))
    await s.call('DELETE', `/api/admin/assistant-bot/links/${link.id}`)
    expect(s.db.adminBotReminders.get('r42')!.chatId).toBe('43')
  })

  it('reads the latest bookings, not the oldest', async () => {
    const list = Array.from({ length: 25 }, (_, i) => ({ id: `b${i}`, createdAt: new Date(2026, 0, i + 1).toISOString() }))
    const out = (await TOOLS.bookings!.run({}, { api: { get: async () => list, send: async () => ({}) }, generate: async () => 'j', sendImage: async () => undefined })) as { id: string }[]
    expect(out).toHaveLength(20)
    expect(out[0]!.id).toBe('b24')
  })

  it('gives the model money in toman', async () => {
    const host = (rows: unknown) => ({ api: { get: async () => rows, send: async () => ({}) }, generate: async () => 'j', sendImage: async () => undefined })
    const quotes = (await TOOLS.quotes!.run({}, host([{ id: 'q', total: 50_000_000, paid: 10_000_000 }]))) as Record<string, unknown>[]
    expect(quotes[0]).toEqual({ id: 'q', total_toman: 5_000_000, paid_toman: 1_000_000 })
    const products = (await TOOLS.list_products!.run({}, host([{ id: 'p', name: 'x', commercial: { price: 1000, stock: 'out' } }]))) as { commercial: unknown }[]
    expect(products[0]!.commercial).toEqual({ stock: 'out', price_toman: 100 })
  })

  it('shows the whole text in the confirmation', async () => {
    const host = { api: { get: async () => ({ name: 'سارا' }), send: async () => ({}) }, generate: async () => 'j', sendImage: async () => undefined }
    const text = 'ی'.repeat(900)
    expect(await TOOLS.send_whatsapp!.confirm!({ customer_id: 'c', text }, host)).toContain(text)
    const note = 'ن'.repeat(450)
    expect(await TOOLS.add_customer_note!.confirm!({ customer_id: 'c', text: note }, host)).toContain(note)
  })

  it('sends every notice, and keeps them when the route drops', async () => {
    const s = await linked()
    await s.call('PUT', '/api/admin/assistant-bot/schedule', { alerts: true })
    const adminCursor = new Date(Date.now() - 1000).toISOString()
    s.db.adminBotLinks.upsert({ ...s.db.adminBotLinks.list()[0]!, alertCursor: adminCursor })
    await signUp(s.app, s.sms as MockSms, '09120000000', 'مشتری0x', 30)
    // the rest are copies (the sign-up route is rate limited)
    const base = s.db.customers.list()[0]!
    for (let i = 1; i < 12; i++) s.db.customers.upsert({ ...base, id: `c${i}`, name: `مشتری${i}x`, mobile: `0912000${String(i).padStart(4, '0')}` })

    s.tg.state.refuseSends = true
    await s.adminBots.tick(new Date(Date.now() + 1000))
    expect(s.db.adminBotLinks.list()[0]!.alertCursor).toBe(adminCursor)

    s.tg.state.refuseSends = false
    await s.adminBots.tick(new Date(Date.now() + 1000))
    const told = s.tg.texts().join('\n')
    for (let i = 0; i < 12; i++) expect(told).toContain(`مشتری${i}x`)
  })

  it('tries the morning report again when sending it failed', async () => {
    const s = await linked()
    await s.call('PUT', '/api/admin/assistant-bot/schedule', { briefTime: '08:30' })
    s.db.adminBotLinks.upsert({ ...s.db.adminBotLinks.list()[0]!, lastBriefDay: '2000-01-01' })
    s.tg.state.refuseSends = true
    await s.adminBots.tick(new Date('2026-11-02T08:31:00+03:30'))
    expect(s.db.adminBotLinks.list()[0]!.lastBriefDay).toBe('2000-01-01')
    s.tg.state.refuseSends = false
    await s.adminBots.tick(new Date('2026-11-02T08:32:00+03:30'))
    expect(s.tg.texts().filter((t) => t.includes('☀️'))).toHaveLength(1)
    expect(s.db.adminBotLinks.list()[0]!.lastBriefDay).toBe('2026-11-02')
  })

  it('does not send a reminder twice when two checks overlap', async () => {
    const s = await linked()
    s.db.adminBotReminders.upsert(reminder(s.db.adminBotLinks.list()[0]!.adminId))
    await Promise.all([s.adminBots.tick(), s.adminBots.tick()])
    expect(s.tg.texts().filter((t) => t.includes('⏰'))).toHaveLength(1)
  })

  it('lets a failed action be tried again with the same button', async () => {
    let step = 0
    const s = await linked()
    s.script.llm.chat = (async () => (step++ === 0 ? { text: '', calls: [{ id: 'n', name: 'add_customer_note', arguments: '{"customer_id":"nobody","text":"فردا تماس"}' }], model: 't' } : { text: 'تأیید کنید.', calls: [], model: 't' })) as AgentLlm['chat']
    s.adminBots.receive('telegram', say(42, 'یادداشت بذار'))
    await s.adminBots.idle()
    const ok = inline(lastSend(s))[0]!.callback_data
    s.adminBots.receive('telegram', press(ok))
    await s.adminBots.idle()
    const failed = s.tg.sent.filter((x) => x.method === 'editMessageText').at(-1)!
    expect(String(failed.body.text)).toContain('انجام نشد')
    expect(inline(failed)[0]!.callback_data).toBe(ok)
    expect(s.db.adminBotPending.list()[0]!.doneAt).toBeUndefined()
  })

  it('builds on the photo of the proposal even if another one came after it', async () => {
    const s = await linked([
      () => ({ calls: [{ id: 'g', name: 'generate_preview', arguments: '{"product_id":"prd-chilan","fabric_id":"fab-8543"}' }] }),
      () => ({ text: 'تأیید کنید.' }),
      () => ({ text: 'عکس دوم رسید.' }),
    ])
    s.adminBots.receive('telegram', say(42, '', { text: undefined, caption: 'بساز', photo: [{ file_id: 'one' }] }))
    await s.adminBots.idle()
    const ok = inline(lastSend(s))[0]!.callback_data
    const first = s.db.adminBotThreads.list()[0]!.photoId
    s.adminBots.receive('telegram', say(42, '', { text: undefined, caption: 'این هم', photo: [{ file_id: 'two' }] }))
    await s.adminBots.idle()
    expect(s.db.adminBotThreads.list()[0]!.photoId).not.toBe(first)
    s.adminBots.receive('telegram', press(ok))
    await s.adminBots.idle()
    expect(s.db.generations.list()[0]!.input.roomPhotoId).toBe(first)
    await s.jobs.idle()
  }, 20_000)

  it('records what each answer cost and shows it in the report', async () => {
    const s = await linked()
    let n = 0
    s.script.llm.chat = (async () => ({ text: 'باشه', calls: [], model: 't', ...(n++ === 0 ? { costUsd: 0.25 } : {}) })) as AgentLlm['chat']
    s.adminBots.receive('telegram', say(42, 'یک'))
    s.adminBots.receive('telegram', say(42, 'دو'))
    await s.adminBots.idle()
    expect(s.adminBots.usage(1)).toEqual({ costUsd: 0.25, turns: 2, unpriced: 1 })
    expect(s.adminBots.usage(30, new Date(Date.now() + 40 * 86_400_000)).turns).toBe(0)
    s.adminBots.receive('telegram', press('m:r:ai'))
    await s.adminBots.idle()
    expect(String(s.tg.sent.filter((x) => x.method === 'editMessageText').at(-1)!.body.text)).toContain('0.25$')
  })

  it('shows a memory the assistant saved and can take it back', async () => {
    const s = await linked([
      () => ({ calls: [{ id: 'm', name: 'remember', arguments: '{"text":"تأمین‌کننده آقای رضایی است"}' }] }),
      () => ({ text: 'باشه.' }),
    ])
    s.adminBots.receive('telegram', say(42, 'یادت باشه'))
    await s.adminBots.idle()
    const notice = lastSend(s)
    expect(String(notice.body.text)).toContain('آقای رضایی')
    s.adminBots.receive('telegram', press(inline(notice)[0]!.callback_data))
    await s.adminBots.idle()
    expect(s.db.adminBotMemory.list()).toHaveLength(0)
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

describe('the bot connection on an unstable route', () => {
  const api = (fetchImpl: typeof fetch) => new BotApi({ token: '123:abc', baseUrl: 'https://relay.example', relayKey: 'k'.repeat(12), fetchImpl, retryScale: 0 })

  it('reads a web page from a filter or a missing relay as a network problem, never as a bad token', async () => {
    const page = (async () => new Response('<html><title>404 Not Found</title></html>', { status: 404 })) as unknown as typeof fetch
    await expect(api(page).getMe()).rejects.toMatchObject({ code: 'NETWORK' })
    // the Bot API's own JSON 404 is still a bad token
    const real = (async () => new Response(JSON.stringify({ ok: false, error_code: 404, description: 'Not Found' }), { status: 404 })) as unknown as typeof fetch
    await expect(api(real).getMe()).rejects.toMatchObject({ code: 'INVALID_TOKEN' })
  })

  it('says plainly when the relay refuses its key', async () => {
    const refused = (async () => new Response(JSON.stringify({ error: { code: 403, message: 'relay key mismatch' } }), { status: 403 })) as unknown as typeof fetch
    const err = await api(refused).sendMessage('1', 'hi').catch((e) => e)
    expect(err.code).toBe('BAD_REQUEST')
    expect(err.message).toContain('RELAY_KEY')
  })

  it('tries a dropped send again, but leaves long polling to its own loop', async () => {
    let n = 0
    const flaky = (async () => { if (++n < 3) throw new TypeError('fetch failed'); return new Response(JSON.stringify({ ok: true, result: { message_id: 5 } })) }) as unknown as typeof fetch
    expect(await api(flaky).sendMessage('1', 'hi')).toEqual({ message_id: 5 })
    expect(n).toBe(3)
    let polls = 0
    const down = (async () => { polls++; throw new TypeError('fetch failed') }) as unknown as typeof fetch
    await expect(api(down).getUpdates(0, 1)).rejects.toMatchObject({ code: 'NETWORK' })
    expect(polls).toBe(1)
  })
})
