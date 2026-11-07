import type { ToolDefinition } from '../openrouter/client'
import { CRM_STAGES } from '../contracts'

/** How a tool reaches the panel's own API, as the linked team member (so the panel's permissions apply). */
export interface InternalApi {
  get(path: string): Promise<unknown>
  send(method: 'POST' | 'PATCH', path: string, body: unknown): Promise<unknown>
}

/** The assistant's own notebook for this manager: memory, reminders and the daily report. */
export interface BotLocal {
  remember(text: string): { id: string }
  forget(id: string): boolean
  memories(): { id: string; text: string }[]
  addReminder(r: { at: Date; text: string; repeat: 'none' | 'daily' | 'weekly' | 'monthly'; customerId?: string }): { id: string; when: string }
  reminders(): { id: string; text: string; when: string; repeat: string; customerId?: string }[]
  cancelReminder(id: string): boolean
  setBrief(time: string | null): void
  setAlerts(on: boolean): void
  /** The chat's current morning report time and notices switch. */
  schedule(): { briefTime: string | null; alerts: boolean }
}

/** What a tool can do besides the API: start a picture and show photos in the chat. */
export interface ToolHost {
  /** Absent outside a linked chat (tests of the loop). */
  bot?: BotLocal
  api: InternalApi
  /** The last photo the manager sent in this chat (an upload id), if any. */
  photoId?: string
  /** Starts a preview; returns the job id. The result is sent to the chat when it is ready. */
  generate(input: { photoId: string; productId: string; fabricId: string; customerId?: string; notes?: string }): Promise<string>
  sendImage(url: string, caption?: string): Promise<void>
}

interface Tool {
  def: ToolDefinition
  /** Changes something or costs money: runs only after the manager presses "do it". */
  confirm?: (args: Record<string, unknown>, host: ToolHost) => Promise<string>
  run(args: Record<string, unknown>, host: ToolHost): Promise<unknown>
}

const fn = (name: string, description: string, properties: Record<string, unknown> = {}, required: string[] = []): ToolDefinition => ({
  type: 'function',
  function: { name, description, parameters: { type: 'object', properties, required, additionalProperties: false } },
})

const str = (description: string) => ({ type: 'string', description })
const asText = (v: unknown, fallback = '') => (typeof v === 'string' ? v.trim() : fallback)
const q = (v: unknown) => encodeURIComponent(asText(v))

interface P { id: string; name: string; sku?: string; category?: string; collection?: string; status?: string; seats?: string; dimensions?: { width: number; depth: number; height: number }; compatibleFabrics?: string[]; images?: string[]; description?: string; commercial?: unknown }
interface F { id: string; name: string; code?: string; hex?: string; collectionId?: string; textures?: string[]; properties?: unknown; commercial?: unknown }

const match = (needle: string, ...hay: (string | undefined)[]) => {
  const n = needle.toLowerCase().replace(/[\s‌]+/g, '')
  return !n || hay.some((h) => h && h.toLowerCase().replace(/[\s‌]+/g, '').includes(n))
}

async function findProduct(api: InternalApi, id: string): Promise<P | undefined> {
  const all = (await api.get('/api/admin/products')) as P[]
  return all.find((p) => p.id === id)
}
async function findFabric(api: InternalApi, id: string): Promise<F | undefined> {
  const all = (await api.get('/api/admin/fabrics')) as F[]
  return all.find((f) => f.id === id)
}
async function customerName(api: InternalApi, id: string): Promise<string> {
  const c = (await api.get(`/api/admin/crm/customers/${id}`).catch(() => null)) as { name?: string } | null
  return c?.name ?? id
}

/** Money is stored in rial; the model reports toman, so it only ever sees toman (and a name that says so). */
const toman = (rial: number) => Math.round(rial / 10)
const commercialView = (c: unknown) => {
  if (!c || typeof c !== 'object') return undefined
  const { price, ...rest } = c as { price?: number }
  return { ...rest, ...(typeof price === 'number' ? { price_toman: toman(price) } : {}) }
}

export const STAGE_FA: Record<string, string> = { new: 'جدید', interested: 'علاقه‌مند', consultation: 'مشاوره', quotation: 'پیش‌فاکتور', purchase: 'خرید' }

export const TOOLS: Record<string, Tool> = {
  dashboard: {
    def: fn('dashboard', 'Key numbers of the business for the last N days (new customers, previews built, consultation requests, accepted sales in toman, hot leads) plus recent activity.', { days: { type: 'integer', minimum: 1, maximum: 365, description: 'Period in days, default 7' } }),
    run: (a, h) => h.api.get(`/api/admin/dashboard?days=${Number(a.days) || 7}`),
  },
  search_customers: {
    def: fn('search_customers', 'Find customers in the CRM by name, phone number, product, fabric or tag. Empty query lists the most recent. Returns id, name, phone, sales stage, last activity, what they built.', { query: str('Name, phone or keyword (Persian or English)'), stage: { type: 'string', enum: [...CRM_STAGES], description: 'Only this sales stage' } }),
    async run(a, h) {
      const list = (await h.api.get(`/api/admin/crm/customers?query=${q(a.query)}${a.stage ? `&stage=${q(a.stage)}` : ''}`)) as Record<string, unknown>[]
      return list.slice(0, 15).map(({ images: _i, notes: _n, ...c }) => c)
    },
  },
  customer_details: {
    def: fn('customer_details', "One customer's full file: contact details, city, sales stage, owner, tags, notes, timeline, previews they built (with image links), conversations.", { customer_id: str('Customer id from search_customers') }, ['customer_id']),
    async run(a, h) {
      const d = (await h.api.get(`/api/admin/crm/customers/${q(a.customer_id)}`)) as Record<string, unknown>
      const timeline = Array.isArray(d.timeline) ? d.timeline.slice(0, 25) : d.timeline
      return { ...d, timeline }
    },
  },
  list_products: {
    def: fn('list_products', 'Search the product catalog (sofas, chairs, tables...). Returns id, name, sku, category, collection, seats, size in cm, status, compatible fabric ids (empty = every fabric), internal price in toman and stock if recorded.', { query: str('Name, sku or collection; empty = all') }),
    async run(a, h) {
      const all = (await h.api.get('/api/admin/products')) as P[]
      return all.filter((p) => match(asText(a.query), p.name, p.sku, p.collection)).slice(0, 40).map((p) => ({ id: p.id, name: p.name, sku: p.sku, category: p.category, collection: p.collection, seats: p.seats, size: p.dimensions, status: p.status, fabrics: p.compatibleFabrics?.length ? p.compatibleFabrics : 'all', commercial: commercialView(p.commercial) }))
    },
  },
  list_fabrics: {
    def: fn('list_fabrics', 'Search fabrics by name, code (e.g. 8543) or colour word. Returns id, name, code, main colour hex, collection id, properties, internal price per metre in toman if recorded.', { query: str('Name or code; empty = all') }),
    async run(a, h) {
      const all = (await h.api.get('/api/admin/fabrics')) as F[]
      return all.filter((f) => match(asText(a.query), f.name, f.code, f.id)).slice(0, 40).map((f) => ({ id: f.id, name: f.name, code: f.code, hex: f.hex, collection: f.collectionId, properties: f.properties, commercial: commercialView(f.commercial) }))
    },
  },
  show_product: {
    def: fn('show_product', "Sends the product's photo to the chat with a short caption. Use when the manager wants to see a product.", { product_id: str('Product id') }, ['product_id']),
    async run(a, h) {
      const p = await findProduct(h.api, asText(a.product_id))
      if (!p) return { error: 'product not found' }
      const img = p.images?.[0]
      if (img) await h.sendImage(img, `${p.name}${p.dimensions?.width ? ` · ${p.dimensions.width}×${p.dimensions.depth}×${p.dimensions.height} سانتی‌متر` : ''}`)
      return { sent: Boolean(img), name: p.name }
    },
  },
  show_fabric: {
    def: fn('show_fabric', "Sends a close-up photo of the fabric to the chat.", { fabric_id: str('Fabric id') }, ['fabric_id']),
    async run(a, h) {
      const f = await findFabric(h.api, asText(a.fabric_id))
      if (!f) return { error: 'fabric not found' }
      const img = f.textures?.[0]
      if (img) await h.sendImage(img, `${f.name}${f.code ? ` · ${f.code}` : ''}`)
      return { sent: Boolean(img), name: f.name }
    },
  },
  bookings: {
    def: fn('bookings', 'Consultation bookings (requests for a visit or a call), the most recently requested first, with customer, date, time and status. Dates are Gregorian YYYY-MM-DD; filter by date to answer about a given day.', {
      from: str('Only from this date on, YYYY-MM-DD (Tehran)'),
      to: str('Only up to this date, YYYY-MM-DD (Tehran)'),
      status: { type: 'string', enum: ['requested', 'confirmed', 'done', 'cancelled', 'no_show'], description: 'Only this status' },
    }),
    async run(a, h) {
      const filter = [a.from && `from=${q(a.from)}`, a.to && `to=${q(a.to)}`, a.status && `status=${q(a.status)}`].filter(Boolean).join('&')
      const list = (await h.api.get(`/api/admin/bookings${filter ? `?${filter}` : ''}`)) as { createdAt: string }[]
      // the panel's list runs in date order, so its first rows are the oldest
      return [...list].sort((x, y) => y.createdAt.localeCompare(x.createdAt)).slice(0, 20)
    },
  },
  quotes: {
    def: fn('quotes', 'Quotes (pre-invoices) with customer, total and paid in toman, status and dates, newest first.', {
      query: str('Quote number, customer name or phone'),
      status: { type: 'string', enum: ['draft', 'sent', 'viewed', 'accepted', 'rejected', 'expired'], description: 'Only this status' },
    }),
    async run(a, h) {
      const filter = [a.query && `query=${q(a.query)}`, a.status && `status=${q(a.status)}`].filter(Boolean).join('&')
      const list = (await h.api.get(`/api/admin/quotes${filter ? `?${filter}` : ''}`)) as { total: number; paid: number }[]
      return list.slice(0, 20).map(({ total, paid, ...rest }) => ({ ...rest, total_toman: toman(total), paid_toman: toman(paid) }))
    },
  },
  conversations: {
    def: fn('conversations', 'Website chat conversations, the ones waiting for a person first, with how many there are in each state.'),
    async run(_a, h) {
      const { items, counts } = (await h.api.get('/api/admin/conversations')) as { items: unknown[]; counts: unknown }
      return { counts, items: items.slice(0, 20) }
    },
  },
  recent_previews: {
    def: fn('recent_previews', 'The latest "sofa in your room" previews built by customers or the team, with product, fabric, status and image links.'),
    async run(_a, h) {
      const list = (await h.api.get('/api/admin/projects')) as unknown
      return Array.isArray(list) ? list.slice(0, 15) : list
    },
  },

    todo_today: {
    def: fn('todo_today', 'What needs a person today, most urgent first: customers waiting in the website chat (with how long), hot leads to follow up, customers without an owner, quotes waiting for an answer, consultations today, failed pictures, catalog gaps.'),
    run: (_a, h) => h.api.get('/api/admin/ops/inbox'),
  },

  /* ---------- the assistant's own notebook (no confirmation: it only affects the bot) ---------- */

  remember: {
    def: fn('remember', 'Save a lasting fact or preference the manager wants you to keep in mind across conversations (a supplier, a policy, how they like reports, a family birthday...). Save it on your own when the manager shares something clearly lasting; then mention briefly that you will remember it.', { text: str('The fact, short and self-contained, in Persian') }, ['text']),
    run: async (a, h) => (h.bot ? h.bot.remember(asText(a.text).slice(0, 400)) : { error: 'not available' }),
  },
  forget_memory: {
    def: fn('forget_memory', 'Delete one saved memory by its id (shown in brackets in LONG-TERM MEMORY).', { memory_id: str('Memory id') }, ['memory_id']),
    run: async (a, h) => ({ deleted: h.bot?.forget(asText(a.memory_id)) ?? false }),
  },
  set_reminder: {
    def: fn('set_reminder', 'Remind the manager at a given time (sent as a message in this chat). Work out the exact time from what they said, relative to NOW in the system prompt, and pass it as ISO 8601 with the +03:30 offset. Repeats daily, weekly or monthly if asked. If no time of day is given, use 09:00.', {
      at: str('ISO 8601 time with +03:30, e.g. 2026-10-29T10:00:00+03:30'),
      text: str('What to remind, in Persian, as the reminder will read'),
      repeat: { type: 'string', enum: ['none', 'daily', 'weekly', 'monthly'], description: 'Default none' },
      customer_id: str('Optional: the customer this is about'),
    }, ['at', 'text']),
    async run(a, h) {
      if (!h.bot) return { error: 'not available' }
      const at = new Date(asText(a.at))
      if (Number.isNaN(at.getTime())) return { error: 'time is not valid ISO 8601' }
      if (at.getTime() < Date.now() - 60_000) return { error: 'that time has already passed; ask the manager or pick the next occurrence' }
      const repeat = (['daily', 'weekly', 'monthly'].includes(asText(a.repeat)) ? asText(a.repeat) : 'none') as 'none' | 'daily' | 'weekly' | 'monthly'
      return h.bot.addReminder({ at, text: asText(a.text).slice(0, 500), repeat, customerId: asText(a.customer_id) || undefined })
    },
  },
  list_reminders: {
    def: fn('list_reminders', 'The reminders still to come, with their ids and times.'),
    run: async (_a, h) => h.bot?.reminders() ?? [],
  },
  cancel_reminder: {
    def: fn('cancel_reminder', 'Cancel a reminder by id (use list_reminders first if needed).', { reminder_id: str('Reminder id') }, ['reminder_id']),
    run: async (a, h) => ({ cancelled: h.bot?.cancelReminder(asText(a.reminder_id)) ?? false }),
  },
  set_daily_brief: {
    def: fn('set_daily_brief', 'Turn the daily morning report on at a Tehran time ("08:30"), or off ("off"). The report has the numbers of the day before, the consultations of the day, what needs a person, and the reminders of the day.', { time: str('"HH:MM" (24h, Tehran) or "off"') }, ['time']),
    async run(a, h) {
      const t = asText(a.time)
      if (t === 'off') { h.bot?.setBrief(null); return { brief: 'off' } }
      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(t)) return { error: 'time must be HH:MM' }
      h.bot?.setBrief(t)
      return { brief: t }
    },
  },
  set_alerts: {
    def: fn('set_alerts', 'Turn instant notices on or off: new consultation bookings, new sign-ups, accepted quotes, and customers waiting for a person in the website chat.', { on: { type: 'boolean', description: 'true = on' } }, ['on']),
    run: async (a, h) => { h.bot?.setAlerts(a.on === true); return { alerts: a.on === true } },
  },

  /* ---------- changes: only after the manager confirms ---------- */

  send_whatsapp: {
    def: fn('send_whatsapp', "Sends a WhatsApp text message to a customer from Yaprak's WhatsApp (the manager confirms first). Write the message yourself in warm, polite Persian unless the manager dictates it.", { customer_id: str('Customer id'), text: str('The message, up to 1000 characters') }, ['customer_id', 'text']),
    confirm: async (a, h) => `پیام واتس‌اپ به ${await customerName(h.api, asText(a.customer_id))}:
«${asText(a.text).slice(0, 1000)}»`,
    run: (a, h) => h.api.send('POST', '/api/admin/whatsapp/send', { customerId: asText(a.customer_id), text: asText(a.text).slice(0, 1000) }).then(() => ({ queued: true })),
  },
  send_preview_whatsapp: {
    def: fn('send_preview_whatsapp', "Sends a finished preview picture to a customer on WhatsApp (the manager confirms first). job_id comes from customer_details previews or a picture built in this chat.", { job_id: str('Preview (job) id'), customer_id: str('Customer id, needed when the picture was not filed with a customer'), caption: str('Optional caption in Persian') }, ['job_id']),
    confirm: async (a, h) => `فرستادن تصویر پیش‌نمایش در واتس‌اپ${a.customer_id ? ` به ${await customerName(h.api, asText(a.customer_id))}` : ' به مشتری همین تصویر'}${a.caption ? ` با متن «${asText(a.caption).slice(0, 1000)}»` : ''}`,
    run: (a, h) => h.api.send('POST', '/api/admin/whatsapp/send-preview', { jobId: asText(a.job_id), customerId: asText(a.customer_id) || undefined, caption: asText(a.caption).slice(0, 1000) || undefined }).then(() => ({ queued: true })),
  },


  generate_preview: {
    def: fn(
      'generate_preview',
      'Builds a photorealistic picture of a product, upholstered in a fabric, placed in a room photo. Uses the last photo the manager sent in this chat unless another upload id is given. Costs AI credit, so the manager confirms first. The finished picture is sent to the chat automatically.',
      { product_id: str('Product id (from list_products)'), fabric_id: str('Fabric id (from list_fabrics)'), customer_id: str('Optional: file the picture with this customer'), notes: str('Optional placement notes in English or Persian, e.g. "against the window wall"') },
      ['product_id', 'fabric_id'],
    ),
    async confirm(a, h) {
      if (!h.photoId) throw new Error('NO_PHOTO')
      const [p, f] = await Promise.all([findProduct(h.api, asText(a.product_id)), findFabric(h.api, asText(a.fabric_id))])
      if (!p) throw new Error('محصول پیدا نشد.')
      if (!f) throw new Error('پارچه پیدا نشد.')
      const who = a.customer_id ? ` · در پروندهٔ ${await customerName(h.api, asText(a.customer_id))}` : ''
      return `ساخت تصویر: «${p.name}» با پارچهٔ «${f.name}»${f.code ? ` (${f.code})` : ''} روی همین عکسی که فرستادید${who}.`
    },
    async run(a, h) {
      if (!h.photoId) return { error: 'no room photo in this chat; ask the manager to send one' }
      const job = await h.generate({ photoId: h.photoId, productId: asText(a.product_id), fabricId: asText(a.fabric_id), customerId: asText(a.customer_id) || undefined, notes: asText(a.notes) || undefined })
      return { started: true, jobId: job }
    },
  },
  add_customer_note: {
    def: fn('add_customer_note', "Adds a note to a customer's file in the CRM (the manager confirms first).", { customer_id: str('Customer id'), text: str('The note, in Persian, up to 500 characters') }, ['customer_id', 'text']),
    confirm: async (a, h) => `یادداشت برای ${await customerName(h.api, asText(a.customer_id))}: «${asText(a.text).slice(0, 500)}»`,
    run: (a, h) => h.api.send('POST', `/api/admin/crm/customers/${q(a.customer_id)}/notes`, { text: asText(a.text).slice(0, 500) }).then(() => ({ ok: true })),
  },
  set_customer_stage: {
    def: fn('set_customer_stage', "Moves a customer to another sales stage (the manager confirms first).", { customer_id: str('Customer id'), stage: { type: 'string', enum: [...CRM_STAGES], description: 'new, interested, consultation, quotation or purchase' } }, ['customer_id', 'stage']),
    confirm: async (a, h) => `انتقال ${await customerName(h.api, asText(a.customer_id))} به مرحلهٔ «${STAGE_FA[asText(a.stage)] ?? asText(a.stage)}»`,
    run: (a, h) => h.api.send('PATCH', `/api/admin/crm/customers/${q(a.customer_id)}`, { stage: asText(a.stage) }).then(() => ({ ok: true })),
  },
}

export const TOOL_DEFS: ToolDefinition[] = Object.values(TOOLS).map((t) => t.def)

/** A tool's result as text for the model, kept short enough for the context. */
export function resultText(v: unknown, max = 7000): string {
  const s = typeof v === 'string' ? v : JSON.stringify(v)
  return s.length > max ? `${s.slice(0, max)}… (truncated)` : s
}
