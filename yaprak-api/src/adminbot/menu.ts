import { durationText } from '../ops/sla'
import type { Button } from './botapi'
import { faMoment, tehran } from './time'
import { STAGE_FA } from './tools'
import type { BotLocal, InternalApi } from './tools'

/**
 * The bot's menu: lists and reports built straight from the panel's API, with no AI call, so a tap is instant and
 * free. Buttons carry `m:<route>` (a messenger allows 64 bytes of data per button, so routes stay short).
 */

export interface MenuCtx {
  api: InternalApi
  bot: BotLocal
  brief(): Promise<string>
  usage(days: number): { costUsd: number; turns: number; unpriced: number }
  userName(id: string): string | undefined
  now?: Date
}

export interface MenuView {
  text: string
  buttons?: Button[][]
  /** The next message the manager writes answers this question. */
  awaiting?: 'customer'
}

const LABELS: [string, string][] = [
  ['📋 کارهای امروز', 't'],
  ['📊 گزارش', 'r'],
  ['📅 مشاوره‌ها', 'b'],
  ['🧾 پیش‌فاکتورها', 'q'],
  ['💬 گفتگوها', 'c'],
  ['👥 مشتریان', 'u'],
  ['⏰ یادآوری‌ها', 'd'],
  ['⚙️ تنظیمات', 's'],
]

/** The big menu under the chat box, two buttons a row. */
export const MENU_ROWS: string[][] = LABELS.reduce<string[][]>((rows, [label], i) => {
  if (i % 2 === 0) rows.push([label])
  else rows[rows.length - 1]!.push(label)
  return rows
}, [])

export const routeOfLabel = (text: string) => LABELS.find(([label]) => label === text)?.[1]

export const BOT_COMMANDS = [
  { command: 'menu', description: 'منوی اصلی' },
  { command: 'brief', description: 'گزارش همین حالا' },
  { command: 'reminders', description: 'یادآوری‌ها' },
  { command: 'memory', description: 'چیزهایی که به خاطر سپرده‌ام' },
  { command: 'new', description: 'شروع گفتگوی تازه' },
  { command: 'help', description: 'راهنما' },
]

const PAGE = 8
const fa = (n: number) => new Intl.NumberFormat('fa-IR').format(n)
const toman = (rial: number) => `${fa(Math.round(rial / 10))} تومان`
const usd = (n: number) => `${n.toLocaleString('en-US', { maximumFractionDigits: 3 })}$`
const go = (text: string, route: string): Button => ({ text, data: `m:${route}` })
const SEVERITY_ICON: Record<string, string> = { critical: '🔴', high: '🟠', normal: '🟡', info: '⚪' }

/** One page of a list, with the buttons that move between pages. */
function paged<T>(list: T[], page: number, route: string) {
  const last = Math.max(0, Math.ceil(list.length / PAGE) - 1)
  const at = Math.min(Math.max(0, page || 0), last)
  const nav: Button[] = []
  if (at > 0) nav.push(go('قبلی', `${route}:${at - 1}`))
  if (at < last) nav.push(go('بعدی', `${route}:${at + 1}`))
  return { items: list.slice(at * PAGE, (at + 1) * PAGE), nav: nav.length ? [nav] : [], note: last > 0 ? ` (صفحهٔ ${fa(at + 1)} از ${fa(last + 1)})` : '' }
}

/** The tabs of a section; the open one is marked. */
const tabs = (open: string, ...items: [string, string][]): Button[][] => {
  const rows: Button[][] = []
  items.forEach(([label, route], i) => {
    if (i % 2 === 0) rows.push([])
    rows[rows.length - 1]!.push(go(route === open ? `• ${label}` : label, route))
  })
  return rows
}

/* ---------- today ---------- */

interface OpsItem { severity: string; title: string; detail: string }

async function today(ctx: MenuCtx, all: boolean, page: number): Promise<MenuView> {
  const { items } = (await ctx.api.get('/api/admin/ops/inbox')) as { items: OpsItem[] }
  const list = all ? items : items.filter((i) => i.severity === 'critical' || i.severity === 'high')
  const route = all ? 't:a' : 't:u'
  const p = paged(list, page, route)
  const body = p.items.map((i) => `${SEVERITY_ICON[i.severity] ?? '•'} ${i.title}\n   ${i.detail}`).join('\n\n')
  return {
    text: `📋 ${all ? 'همهٔ کارهای امروز' : 'کارهای فوری امروز'}: ${fa(list.length)}${p.note}\n\n${body || (all ? 'کاری منتظر شما نیست.' : 'کار فوری‌ای نیست.')}`,
    buttons: [...p.nav, ...tabs(route, ['فوری', 't:u'], ['همه', 't:a'])],
  }
}

/* ---------- reports ---------- */

const REPORT_TABS = (open: string) => tabs(open, ['امروز', 'r'], ['۷ روز', 'r:7'], ['۳۰ روز', 'r:30'], ['هزینهٔ هوش مصنوعی', 'r:ai'], ['سلامت کاتالوگ', 'r:hl'])

async function period(ctx: MenuCtx, days: number): Promise<MenuView> {
  const { kpis = [] } = (await ctx.api.get(`/api/admin/dashboard?days=${days}`)) as { kpis?: { id: string; label: string; value: number; unit?: string; delta?: number }[] }
  const lines = kpis.map((k) => `• ${k.label}: ${fa(k.value)}${k.unit ? ` ${k.unit}` : ''}${k.delta ? ` (${k.delta > 0 ? '+' : '−'}${fa(Math.abs(k.delta))}٪)` : ''}`)
  return { text: `📊 گزارش ${fa(days)} روز گذشته\nدرصدها نسبت به دورهٔ قبل است.\n\n${lines.join('\n')}`, buttons: REPORT_TABS(`r:${days}`) }
}

async function aiCost(ctx: MenuCtx): Promise<MenuView> {
  const { totals } = (await ctx.api.get('/api/admin/ops/ai-stats?days=30')) as { totals: { succeeded: number; failed: number; costUsd: number; withoutCost: number } }
  const row = (label: string, days: number) => {
    const u = ctx.usage(days)
    return `• ${label}: ${usd(u.costUsd)} برای ${fa(u.turns)} پاسخ${u.unpriced ? ` (${fa(u.unpriced)} پاسخ بدون قیمت)` : ''}`
  }
  return {
    text: `💰 هزینهٔ هوش مصنوعی\n\nپاسخ‌های این ربات:\n${row('امروز', 1)}\n${row('۷ روز', 7)}\n${row('۳۰ روز', 30)}\n\nساخت تصویر در ۳۰ روز گذشته (همهٔ سایت):\n• ${usd(totals.costUsd)} برای ${fa(totals.succeeded)} تصویر موفق\n• ناموفق: ${fa(totals.failed)}${totals.withoutCost ? `\n• ${fa(totals.withoutCost)} تصویر هزینهٔ ثبت‌شده ندارند.` : ''}`,
    buttons: REPORT_TABS('r:ai'),
  }
}

async function health(ctx: MenuCtx): Promise<MenuView> {
  const { issues, totals } = (await ctx.api.get('/api/admin/ops/health')) as { issues: { name: string; kind: string; blocking: boolean }[]; totals: { products: number; fabrics: number; blockedProducts: number; blockedFabrics: number } }
  const blocked = issues.filter((i) => i.blocking).slice(0, PAGE)
  return {
    text: `🧵 سلامت کاتالوگ\n\n• محصول فعال: ${fa(totals.products)} (${fa(totals.blockedProducts)} بدون عکس)\n• پارچه: ${fa(totals.fabrics)} (${fa(totals.blockedFabrics)} بدون عکس بافت)${blocked.length ? `\n\nآمادهٔ ساخت تصویر نیستند:\n${blocked.map((i) => `• ${i.name}`).join('\n')}` : '\n\nهمه برای ساخت تصویر آماده‌اند.'}`,
    buttons: REPORT_TABS('r:hl'),
  }
}

/* ---------- bookings ---------- */

interface Booking { name: string; date: string; startsAt: string; topic?: string; status: string; assigneeName: string | null }
const BOOKING_STATUS: Record<string, string> = { requested: 'منتظر تأیید', confirmed: 'تأیید شده', done: 'برگزار شد', cancelled: 'لغو شد', no_show: 'حضور نیافت' }

async function bookings(ctx: MenuCtx, tab: string, page: number): Promise<MenuView> {
  const now = ctx.now ?? new Date()
  const day = (offset: number) => tehran(new Date(now.getTime() + offset * 86_400_000)).day
  const open = (b: Booking) => b.status === 'requested' || b.status === 'confirmed'
  let list: Booking[]
  let title: string
  if (tab === 'n') {
    list = ((await ctx.api.get(`/api/admin/bookings?from=${day(1)}&to=${day(1)}`)) as Booking[]).filter(open)
    title = 'مشاوره‌های فردا'
  } else if (tab === 'w') {
    list = ((await ctx.api.get('/api/admin/bookings?status=requested')) as Booking[]).filter((b) => Date.parse(b.startsAt) > now.getTime() - 3_600_000)
    title = 'منتظر تأیید'
  } else {
    list = ((await ctx.api.get(`/api/admin/bookings?from=${day(0)}&to=${day(0)}`)) as Booking[]).filter(open)
    title = 'مشاوره‌های امروز'
  }
  const route = `b:${tab === 'n' || tab === 'w' ? tab : 't'}`
  const p = paged(list, page, route)
  const body = p.items.map((b) => `• ${b.name}\n   ${faMoment(new Date(b.startsAt))}${b.topic ? ` · ${b.topic}` : ''}\n   ${BOOKING_STATUS[b.status] ?? b.status} · ${b.assigneeName ? `مسئول: ${b.assigneeName}` : 'بدون مسئول'}`).join('\n\n')
  return { text: `📅 ${title}: ${fa(list.length)}${p.note}\n\n${body || 'موردی نیست.'}`, buttons: [...p.nav, ...tabs(route, ['امروز', 'b:t'], ['فردا', 'b:n'], ['منتظر تأیید', 'b:w'])] }
}

/* ---------- quotes ---------- */

interface QuoteRow { number: string; customer: { name: string }; status: string; total: number; paid: number; validUntil: string }
const QUOTE_STATUS: Record<string, string> = { draft: 'پیش‌نویس', sent: 'فرستاده شده', viewed: 'مشتری دیده', accepted: 'پذیرفته شده', rejected: 'رد شده', expired: 'منقضی' }
const QUOTE_TABS = (open: string) => tabs(open, ['منتظر پاسخ', 'q:s'], ['رو به انقضا', 'q:e'], ['پذیرفته‌شده', 'q:a'], ['اقساط نزدیک', 'q:p'])

async function quotes(ctx: MenuCtx, tab: string, page: number): Promise<MenuView> {
  const now = (ctx.now ?? new Date()).getTime()
  if (tab === 'p') return instalments(ctx, page)
  const route = `q:${tab === 'e' || tab === 'a' ? tab : 's'}`
  const all = (await ctx.api.get(`/api/admin/quotes${tab === 'a' ? '?status=accepted' : ''}`)) as QuoteRow[]
  const waiting = (q: QuoteRow) => q.status === 'sent' || q.status === 'viewed'
  const list = tab === 'a' ? all : tab === 'e' ? all.filter((q) => waiting(q) && Date.parse(q.validUntil) - now < 48 * 3_600_000).sort((a, b) => a.validUntil.localeCompare(b.validUntil)) : all.filter(waiting)
  const title = tab === 'a' ? 'پیش‌فاکتورهای پذیرفته‌شده' : tab === 'e' ? 'تا ۴۸ ساعت دیگر منقضی می‌شوند' : 'منتظر پاسخ مشتری'
  const p = paged(list, page, route)
  const body = p.items.map((q) => `• ${q.number} · ${q.customer.name}\n   ${toman(q.total)}${q.paid ? ` · پرداخت‌شده: ${toman(q.paid)}` : ''}\n   ${QUOTE_STATUS[q.status] ?? q.status}${waiting(q) ? ` · اعتبار تا ${faMoment(new Date(q.validUntil))}` : ''}`).join('\n\n')
  return { text: `🧾 ${title}: ${fa(list.length)}${p.note}\n\n${body || 'موردی نیست.'}`, buttons: [...p.nav, ...QUOTE_TABS(route)] }
}

async function instalments(ctx: MenuCtx, page: number): Promise<MenuView> {
  const { items } = (await ctx.api.get('/api/admin/reminders')) as { items: { number: string; customer: string; amount: number; dueAt: string; state: string }[] }
  const list = items.filter((r) => r.state !== 'later')
  const p = paged(list, page, 'q:p')
  const body = p.items.map((r) => `${r.state === 'overdue' ? '🔴' : r.state === 'today' ? '🟠' : '🟡'} ${r.customer} · ${r.number}\n   ${toman(r.amount)} · ${faMoment(new Date(r.dueAt))}${r.state === 'overdue' ? ' (گذشته)' : ''}`).join('\n\n')
  return { text: `🧾 اقساط نزدیک و عقب‌افتاده: ${fa(list.length)}${p.note}\n\n${body || 'موردی نیست.'}`, buttons: [...p.nav, ...QUOTE_TABS('q:p')] }
}

/* ---------- conversations ---------- */

interface ConversationRow { id: string; ticketNo: number; status: string; lastMessagePreview: string; assignedName: string | null; sla: { waitingMinutes: number; state: string } | null; customer: { id: string; name: string } | null }
const SENDER: Record<string, string> = { customer: '👤 مشتری', ai: '🤖 دستیار سایت', admin: '🧑‍💼 کارشناس', system: 'ℹ️ سیستم' }
const whoOf = (c: ConversationRow) => c.customer?.name ?? 'مهمان'

async function conversations(ctx: MenuCtx, tab: string, page: number): Promise<MenuView> {
  const query = tab === 'l' ? 'status=open&risk=1' : tab === 'u' ? 'status=open&assigned=none' : 'status=waiting_human'
  const { items } = (await ctx.api.get(`/api/admin/conversations?${query}`)) as { items: ConversationRow[] }
  const route = `c:${tab === 'l' || tab === 'u' ? tab : 'w'}`
  const p = paged(items, page, route)
  const body = p.items.map((c) => `• ${whoOf(c)} · تیکت ${fa(c.ticketNo)}${c.sla ? ` · ${durationText(c.sla.waitingMinutes)} منتظر` : ''}\n   ${c.lastMessagePreview.slice(0, 120)}`).join('\n\n')
  const title = tab === 'l' ? 'پاسخ دیرشده' : tab === 'u' ? 'بدون مسئول' : 'منتظر کارشناس'
  return {
    text: `💬 ${title}: ${fa(items.length)}${p.note}\n\n${body || 'موردی نیست.'}`,
    buttons: [...p.items.map((c) => [go(`خواندن: ${whoOf(c).slice(0, 30)}`, `c:o:${c.id}`)]), ...p.nav, ...tabs(route, ['منتظر کارشناس', 'c:w'], ['دیرشده', 'c:l'], ['بدون مسئول', 'c:u'])],
  }
}

/** The end of one conversation. Reading here does not mark it as read in the panel. */
async function conversation(ctx: MenuCtx, id: string): Promise<MenuView> {
  const { conversation: c, messages } = (await ctx.api.get(`/api/admin/conversations/${encodeURIComponent(id)}/messages`)) as { conversation: ConversationRow; messages: { sender: string; text: string; at: string }[] }
  const lines = messages.slice(-8).map((m) => `${SENDER[m.sender] ?? m.sender} · ${faMoment(new Date(m.at))}\n${m.text.slice(0, 300)}`)
  const buttons: Button[][] = [[go('برگشت به گفتگوها', 'c:w')]]
  if (c.customer) buttons.unshift([go('پروندهٔ مشتری', `u:o:${c.customer.id}`)])
  return { text: `💬 ${whoOf(c)} · تیکت ${fa(c.ticketNo)}\n${c.assignedName ? `مسئول: ${c.assignedName}` : 'بدون مسئول'}\n\n${lines.join('\n\n') || 'پیامی نیست.'}`, buttons }
}

/* ---------- customers ---------- */

interface CustomerRow { id: string; name: string; phone?: string; stage: string; ownerId?: string; product?: string; lastActivityAt: string; badge?: { label: string } }
const CUSTOMER_TABS = (open: string) => tabs(open, ['🔍 جستجو', 'u:f'], ['سرنخ داغ', 'u:h'], ['بدون مسئول', 'u:x'], ...Object.entries(STAGE_FA).map(([id, label]) => [label, `u:s:${id}`] as [string, string]))

const customerButtons = (list: CustomerRow[]) => list.map((c) => [go(`${c.name.slice(0, 30)} · ${STAGE_FA[c.stage] ?? c.stage}`, `u:o:${c.id}`)])
const customerLine = (c: CustomerRow) => `• ${c.name}${c.phone ? ` · ${c.phone}` : ''}\n   ${STAGE_FA[c.stage] ?? c.stage}${c.product ? ` · ${c.product}` : ''} · ${c.ownerId ? 'مسئول دارد' : 'بدون مسئول'}`

async function customers(ctx: MenuCtx, title: string, query: string, route: string, page: number, keep?: (c: CustomerRow) => boolean): Promise<MenuView> {
  const all = (await ctx.api.get(`/api/admin/crm/customers${query ? `?${query}` : ''}`)) as CustomerRow[]
  const list = keep ? all.filter(keep) : all
  const p = paged(list, page, route)
  return {
    text: `👥 ${title}: ${fa(list.length)}${p.note}\n\n${p.items.map(customerLine).join('\n\n') || 'موردی نیست.'}`,
    buttons: [...customerButtons(p.items), ...p.nav, [go('برگشت به مشتریان', 'u')]],
  }
}

/** What the manager wrote after pressing "search"; costs no AI credit. */
export async function customerSearch(ctx: MenuCtx, text: string): Promise<MenuView> {
  const list = (await ctx.api.get(`/api/admin/crm/customers?query=${encodeURIComponent(text.slice(0, 80))}`)) as CustomerRow[]
  const shown = list.slice(0, PAGE)
  return {
    text: `🔍 «${text.slice(0, 80)}»: ${fa(list.length)} مشتری${list.length > PAGE ? `؛ ${fa(PAGE)} مورد اول را می‌بینید، دقیق‌تر بنویسید.` : ''}\n\n${shown.map(customerLine).join('\n\n') || 'کسی پیدا نشد.'}`,
    buttons: [...customerButtons(shown), [go('جستجوی دیگر', 'u:f'), go('برگشت به مشتریان', 'u')]],
  }
}

async function customer(ctx: MenuCtx, id: string): Promise<MenuView> {
  const c = (await ctx.api.get(`/api/admin/crm/customers/${encodeURIComponent(id)}`)) as CustomerRow & { city?: string | null; tags?: string[]; previews?: number; notes?: { text: string }[]; timeline?: { title: string; at: string }[]; conversations?: { id: string; ticketNo: number }[] }
  const lines = [
    `👤 ${c.name}`,
    c.phone && `موبایل: ${c.phone}`,
    c.city && `شهر: ${c.city}`,
    `مرحله: ${STAGE_FA[c.stage] ?? c.stage}`,
    `مسئول: ${(c.ownerId && ctx.userName(c.ownerId)) || 'ندارد'}`,
    c.tags?.length ? `برچسب‌ها: ${c.tags.join('، ')}` : '',
    `پیش‌نمایش‌ها: ${fa(c.previews ?? 0)}`,
    `آخرین فعالیت: ${faMoment(new Date(c.lastActivityAt))}`,
  ].filter(Boolean)
  const events = (c.timeline ?? []).slice(0, 5).map((e) => `• ${e.title.slice(0, 120)}`)
  const buttons = (c.conversations ?? []).slice(0, 2).map((x) => [go(`گفتگو · تیکت ${fa(x.ticketNo)}`, `c:o:${x.id}`)])
  return { text: `${lines.join('\n')}${events.length ? `\n\nتازه‌ترین رویدادها:\n${events.join('\n')}` : ''}`, buttons: [...buttons, [go('برگشت به مشتریان', 'u')]] }
}

/* ---------- reminders and settings ---------- */

function reminders(ctx: MenuCtx, page: number): MenuView {
  const list = ctx.bot.reminders()
  const p = paged(list, page, 'd:p')
  const repeat: Record<string, string> = { daily: ' · هر روز', weekly: ' · هر هفته', monthly: ' · هر ماه' }
  const base = list.indexOf(p.items[0]!) + 1
  return {
    text: list.length ? `⏰ یادآوری‌های پیش رو: ${fa(list.length)}${p.note}\n\n${p.items.map((r, i) => `${fa(base + i)}. ${r.when}${repeat[r.repeat] ?? ''}\n   ${r.text}`).join('\n\n')}\n\nبرای یادآوری تازه کافی است بنویسید، مثلاً «فردا ساعت ۱۰ یادم بنداز…».` : '⏰ یادآوری‌ای ندارید.\n\nبرای ساختن کافی است بنویسید، مثلاً «فردا ساعت ۱۰ یادم بنداز…».',
    buttons: [...p.items.map((r, i) => [go(`لغو یادآوری ${fa(base + i)}`, `d:x:${r.id}`)]), ...p.nav],
  }
}

function settings(ctx: MenuCtx): MenuView {
  const { briefTime, alerts } = ctx.bot.schedule()
  const time = (hm: string) => go(`${briefTime === hm ? '• ' : ''}${fa(Number(hm.slice(0, 2)))} صبح`, `s:b:${hm.replace(':', '')}`)
  return {
    text: `⚙️ تنظیمات این گفتگو\n\nگزارش صبح: ${briefTime ? `هر روز ساعت ${briefTime.replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[+d]!)}` : 'خاموش'}\nخبر فوری: ${alerts ? 'روشن' : 'خاموش'}\n\nساعت دیگری می‌خواهید؟ بنویسید «هر روز ساعت ۷:۳۰ گزارش بده».`,
    buttons: [
      [time('08:00'), time('09:00'), time('10:00')],
      [go(briefTime ? 'خاموش کردن گزارش صبح' : 'گزارش صبح خاموش است', 's:b:off')],
      [go(alerts ? 'خاموش کردن خبر فوری' : 'روشن کردن خبر فوری', 's:a')],
    ],
  }
}

/* ---------- the router ---------- */

export async function menuView(route: string, ctx: MenuCtx): Promise<MenuView> {
  const [section, a, b, c] = route.split(':')
  switch (section) {
    case 't':
      return today(ctx, a === 'a', Number(b))
    case 'r':
      if (a === '7' || a === '30') return period(ctx, Number(a))
      if (a === 'ai') return aiCost(ctx)
      if (a === 'hl') return health(ctx)
      return { text: await ctx.brief(), buttons: REPORT_TABS('r') }
    case 'b':
      return bookings(ctx, a ?? 't', Number(b))
    case 'q':
      return quotes(ctx, a ?? 's', Number(b))
    case 'c':
      if (a === 'o' && b) return conversation(ctx, b)
      return conversations(ctx, a ?? 'w', Number(b))
    case 'u':
      if (a === 'f') return { text: '🔍 نام، موبایل، محصول یا برچسب مشتری را بنویسید.', buttons: [[go('برگشت به مشتریان', 'u')]], awaiting: 'customer' }
      if (a === 'o' && b) return customer(ctx, b)
      if (a === 'h') return customers(ctx, 'سرنخ‌های داغ', '', 'u:h', Number(b), (x) => x.badge?.label === 'داغ')
      if (a === 'x') return customers(ctx, 'بدون مسئول', 'ownerId=none', 'u:x', Number(b))
      if (a === 's' && b && STAGE_FA[b]) return customers(ctx, `مرحلهٔ ${STAGE_FA[b]}`, `stage=${b}`, `u:s:${b}`, Number(c))
      return { text: '👥 مشتریان\nکدام فهرست را می‌خواهید؟', buttons: CUSTOMER_TABS('u') }
    case 'd':
      if (a === 'x' && b) ctx.bot.cancelReminder(b)
      return reminders(ctx, a === 'p' ? Number(b) : 0)
    case 's':
      if (a === 'a') ctx.bot.setAlerts(!ctx.bot.schedule().alerts)
      if (a === 'b' && b === 'off') ctx.bot.setBrief(null)
      else if (a === 'b' && b && /^\d{4}$/.test(b)) ctx.bot.setBrief(`${b.slice(0, 2)}:${b.slice(2)}`)
      return settings(ctx)
    default:
      return { text: 'از منوی پایین صفحه یکی را انتخاب کنید.' }
  }
}
