import { randomUUID } from 'node:crypto'
import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { CRM_STAGES } from '../contracts'
import type { CrmStage, Customer, CustomerEvent, GenerationJob } from '../contracts'
import type { Db } from '../db/store'
import { badRequest, conflict, notFound } from '../lib/errors'
import { pickOwner } from '../ops/assignment'
import { funnelMembers, funnelSummary, isFunnelStep } from '../ops/funnel'
import { durationText, slaOf } from '../ops/sla'
import { normalizeMobile } from '../sms/mobile'
import type { Ctx } from './context'

const STAGE_LABEL: Record<CrmStage, string> = { new: 'جدید', interested: 'علاقه‌مند', consultation: 'مشاوره', quotation: 'پیشنهاد قیمت', purchase: 'خرید / پیگیری' }
const ROOM_LABEL: Record<string, string> = { 'living-room': 'اتاق نشیمن', bedroom: 'اتاق خواب', office: 'دفتر کار', 'dining-room': 'پذیرایی' }
const DAY = 24 * 3600 * 1000

const tehran = { timeZone: 'Asia/Tehran' } as const
const weekday = (d: Date) => new Intl.DateTimeFormat('fa-IR', { ...tehran, weekday: 'long' }).format(d)
const pct = (cur: number, prev: number) => (prev > 0 ? Math.round(((cur - prev) / prev) * 100) : cur > 0 ? 100 : 0)

const jobsOf = (db: Db, c: Customer) => db.generations.filter((j) => j.customerId === c.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
const stageOf = (c: Customer): CrmStage => c.stage ?? 'new'
export const isHot = (db: Db, c: Customer) => {
  const since = Date.now() - 7 * DAY
  const recent = jobsOf(db, c).filter((j) => Date.parse(j.createdAt) >= since && j.status !== 'failed').length
  return recent >= 3 || stageOf(c) === 'consultation' || stageOf(c) === 'quotation'
}

/** Appends a team action to the customer's history (newest first, bounded). */
export function pushHistory(db: Db, customerId: string, ev: Omit<CustomerEvent, 'id' | 'at'>) {
  const c = db.customers.get(customerId)
  if (!c) return
  const entry: CustomerEvent = { id: `ev-${randomUUID().slice(0, 8)}`, at: new Date().toISOString(), ...ev }
  db.customers.upsert({ ...c, history: [entry, ...(c.history ?? [])].slice(0, 100) })
}

function lastActivity(db: Db, c: Customer): string {
  const times = [c.createdAt, c.lastLoginAt, jobsOf(db, c)[0]?.createdAt, c.notes?.[0]?.at, c.history?.[0]?.at].filter((t): t is string => Boolean(t))
  return times.sort().at(-1)!
}

/** The card the pipeline and the list show; shaped like the app's CrmCustomer. */
function crmView(db: Db, c: Customer) {
  const jobs = jobsOf(db, c)
  const done = jobs.filter((j) => j.status === 'succeeded' && j.result)
  const last = jobs[0]
  const images = [...new Set([...done.slice(0, 4).map((j) => j.result!.imageUrl), ...jobs.slice(0, 3).map((j) => j.roomPhotoUrl)])].slice(0, 6)
  const fresh = stageOf(c) === 'new' && Date.now() - Date.parse(c.createdAt) < DAY
  const badge = isHot(db, c)
    ? { label: 'داغ', tone: 'red' as const }
    : fresh
      ? { label: c.lead ? 'ثبت دستی' : 'جدید', tone: 'amber' as const }
      : last && last.status === 'succeeded' && Date.now() - Date.parse(last.createdAt) < 2 * DAY
        ? { label: 'پیش‌نمایش ساخته', tone: 'blue' as const }
        : c.lead
          ? { label: 'ثبت دستی', tone: 'gray' as const }
          : undefined
  return {
    id: c.id,
    name: c.name,
    phone: c.mobile,
    stage: stageOf(c),
    ownerId: c.ownerId,
    registeredBy: c.registeredBy ?? null,
    tags: c.tags ?? [],
    product: last?.snapshot.product.name,
    fabric: last ? { name: last.snapshot.fabric.name, hex: last.snapshot.fabric.hex } : undefined,
    badge,
    lastActivityAt: lastActivity(db, c),
    images,
    notes: c.notes ?? [],
    source: c.source ?? (c.lead ? 'ثبت دستی' : 'سایت'),
    age: c.age ?? null,
    city: c.city ?? null,
    province: c.province ?? null,
    address: c.address ?? null,
    birthDate: c.birthDate ?? null,
    registered: !c.lead,
    previews: jobs.length,
  }
}

type Kind = 'signup' | 'login' | 'preview' | 'stage' | 'owner' | 'tags' | 'sms' | 'note' | 'lead' | 'chat' | 'quote' | 'booking' | 'whatsapp'

/** Everything known about one customer, in time order, for the profile's history tab. */
function detailView(db: Db, c: Customer) {
  const jobs = jobsOf(db, c)
  const events: { id: string; at: string; kind: Kind; title: string; detail?: string; by?: string; image?: string; status?: string }[] = []
  events.push(c.lead ? { id: 'e-create', at: c.createdAt, kind: 'lead', title: 'افزوده شد به فهرست مشتریان', detail: c.source } : { id: 'e-signup', at: c.createdAt, kind: 'signup', title: 'ثبت‌نام در سایت' })
  if (c.lastLoginAt && c.lastLoginAt !== c.createdAt) events.push({ id: 'e-login', at: c.lastLoginAt, kind: 'login', title: 'آخرین ورود' })
  for (const j of jobs) {
    const state = j.status === 'succeeded' ? 'ساخته شد' : j.status === 'failed' ? 'ناموفق بود' : 'در حال ساخت'
    events.push({ id: j.id, at: j.createdAt, kind: 'preview', title: `پیش‌نمایش ${j.snapshot.product.name} · ${j.snapshot.fabric.name}`, detail: state, status: j.status, image: j.result?.imageUrl })
  }
  for (const cv of db.conversations.filter((x) => x.customerId === c.id)) {
    events.push({ id: cv.id, at: cv.createdAt, kind: 'chat', title: `گفتگو · تیکت ${cv.ticketNo}`, detail: cv.lastMessagePreview || undefined })
  }
  for (const n of c.notes ?? []) events.push({ id: n.id, at: n.at, kind: 'note', title: n.text, by: n.author })
  for (const h of c.history ?? []) events.push({ id: h.id, at: h.at, kind: h.kind, title: h.text, by: h.by })
  events.sort((a, b) => b.at.localeCompare(a.at))

  const previews = jobs.map((j) => ({
    id: j.id,
    at: j.createdAt,
    status: j.status,
    before: j.roomPhotoUrl,
    after: j.result?.imageUrl ?? null,
    product: j.snapshot.product.name,
    fabric: j.snapshot.fabric.name,
    hex: j.snapshot.fabric.hex,
    room: ROOM_LABEL[j.input.profile?.type ?? ''] ?? 'اتاق',
  }))
  const chats = db.conversations.filter((x) => x.customerId === c.id).sort((a, b) => b.lastMessageAt.localeCompare(a.lastMessageAt)).map((x) => ({ id: x.id, ticketNo: x.ticketNo, status: x.status, lastMessageAt: x.lastMessageAt, lastMessagePreview: x.lastMessagePreview }))
  return { ...crmView(db, c), createdAt: c.createdAt, lastLoginAt: c.lastLoginAt ?? null, timeline: events.slice(0, 80), previewList: previews, memory: c.memory ?? null, conversations: chats }
}

const TagsSchema = z.array(z.string().trim().min(1).max(24)).max(12)

export function registerCrmAdmin(admin: FastifyInstance, { db, settings }: Ctx) {
  const who = (req: { adminUser?: { name: string } }): string => req.adminUser?.name || 'تیم'
  const find = (id: string) => {
    const c = db.customers.get(id)
    if (!c) throw notFound('مشتری پیدا نشد.')
    return c
  }

  admin.get<{ Querystring: { query?: string; stage?: string; ownerId?: string; funnel?: string; days?: string } }>('/api/admin/crm/customers', async (req) => {
    const q = req.query.query?.trim().toLowerCase()
    const days = z.coerce.number().int().min(1).max(365).catch(30).parse(req.query.days)
    const inFunnel = isFunnelStep(req.query.funnel) ? new Set(funnelMembers(db, days)[req.query.funnel].map((c) => c.id)) : undefined
    return db.customers
      .filter((c) => Boolean(c.mobile) && (!inFunnel || inFunnel.has(c.id)))
      .map((c) => crmView(db, c))
      .filter((c) => (!req.query.stage || req.query.stage === 'all' || c.stage === req.query.stage) && (!req.query.ownerId || req.query.ownerId === 'all' || (req.query.ownerId === 'none' ? !c.ownerId : c.ownerId === req.query.ownerId)))
      .filter((c) => !q || [c.name, c.phone, c.product, c.fabric?.name, ...c.tags].some((v) => v?.toLowerCase().includes(q)))
      .sort((a, b) => b.lastActivityAt.localeCompare(a.lastActivityAt))
  })

  admin.get<{ Params: { id: string } }>('/api/admin/crm/customers/:id', async (req) => detailView(db, find(req.params.id)))

  admin.post('/api/admin/crm/customers', async (req, reply) => {
    const body = z.object({ name: z.string().trim().min(2, 'نام را کامل بنویسید.').max(60), phone: z.string(), stage: z.enum(CRM_STAGES).optional(), source: z.string().trim().max(40).optional() }).parse(req.body)
    const mobile = normalizeMobile(body.phone)
    if (!mobile) throw badRequest('INVALID_MOBILE', 'شمارهٔ موبایل را درست وارد کنید.')
    if (db.customers.find((c) => c.mobile === mobile)) throw conflict('CUSTOMER_EXISTS', 'مشتری با این شماره قبلاً ثبت شده است.')
    const c = db.customers.upsert({ id: `cus-${randomUUID().slice(0, 8)}`, mobile, name: body.name, createdAt: new Date().toISOString(), stage: body.stage ?? 'new', source: body.source || 'ثبت دستی', lead: true, registeredBy: req.adminUser ? { id: req.adminUser.id, name: req.adminUser.name } : undefined, ...(req.adminUser ? { ownerId: req.adminUser.id } : {}) })
    if (c.ownerId) pushHistory(db, c.id, { kind: 'owner', text: `مسئول پیگیری: ${req.adminUser?.name ?? 'تیم'} (ثبت‌کننده)`, by: who(req) })
    return reply.code(201).send(crmView(db, c))
  })

  /** Gives every customer that has no owner to the least-busy team members, one by one. */
  admin.post('/api/admin/crm/assign-unowned', async (req) => {
    let assigned = 0
    for (const c of db.customers.filter((x) => Boolean(x.mobile) && !x.ownerId)) {
      const owner = pickOwner(db)
      if (!owner) break
      db.customers.upsert({ ...c, ownerId: owner.id })
      pushHistory(db, c.id, { kind: 'owner', text: `مسئول پیگیری (تقسیم خودکار): ${owner.name}`, by: who(req) })
      assigned += 1
    }
    return { assigned }
  })

  admin.patch<{ Params: { id: string } }>('/api/admin/crm/customers/:id', async (req) => {
    const body = z.object({ stage: z.enum(CRM_STAGES).optional(), ownerId: z.string().max(40).nullable().optional(), tags: TagsSchema.optional() }).parse(req.body)
    let c = find(req.params.id)
    const by = who(req)
    if (body.ownerId && !db.users.get(body.ownerId)) throw badRequest('OWNER_NOT_FOUND', 'مسئول انتخاب‌شده پیدا نشد.')
    const log: Omit<CustomerEvent, 'id' | 'at'>[] = []
    if (body.stage && body.stage !== stageOf(c)) log.push({ kind: 'stage', text: `مرحله از «${STAGE_LABEL[stageOf(c)]}» به «${STAGE_LABEL[body.stage]}» تغییر کرد`, by })
    if (body.ownerId !== undefined && (body.ownerId ?? undefined) !== c.ownerId) log.push({ kind: 'owner', text: body.ownerId ? `مسئول پیگیری: ${db.users.get(body.ownerId)!.name}` : 'مسئول پیگیری برداشته شد', by })
    if (body.tags && body.tags.join('|') !== (c.tags ?? []).join('|')) log.push({ kind: 'tags', text: body.tags.length ? `برچسب‌ها: ${body.tags.join('، ')}` : 'برچسب‌ها پاک شد', by })
    c = db.customers.upsert({
      ...c,
      ...(body.stage ? { stage: body.stage } : {}),
      ...(body.ownerId !== undefined ? { ownerId: body.ownerId ?? undefined } : {}),
      ...(body.tags ? { tags: [...new Set(body.tags)] } : {}),
    })
    for (const ev of log) pushHistory(db, c.id, ev)
    return detailView(db, find(c.id))
  })

  admin.post<{ Params: { id: string } }>('/api/admin/crm/customers/:id/notes', async (req) => {
    const { text } = z.object({ text: z.string().trim().min(1, 'متن یادداشت را بنویسید.').max(500) }).parse(req.body)
    const c = find(req.params.id)
    const note = { id: `n-${randomUUID().slice(0, 8)}`, author: who(req), text, at: new Date().toISOString() }
    db.customers.upsert({ ...c, notes: [note, ...(c.notes ?? [])].slice(0, 200) })
    return detailView(db, find(c.id))
  })

  /* team (the admin accounts that exist on the server) */

  /* notifications, derived from what happened recently; "read" is remembered by the browser */
  admin.get('/api/admin/notifications', async () => {
    const since = Date.now() - 3 * DAY
    const signups = db.customers.filter((c) => !c.lead && Date.parse(c.createdAt) >= since).map((c) => ({ id: `n-cus-${c.id}`, title: 'مشتری جدید', body: `${c.name} ثبت‌نام کرد.`, at: c.createdAt, read: false, href: `/admin/customers?c=${c.id}` }))
    const failed = db.generations.filter((j) => j.status === 'failed' && Date.parse(j.createdAt) >= since).map((j) => ({ id: `n-gen-${j.id}`, title: 'ساخت تصویر ناموفق', body: `${j.snapshot.product.name} · ${j.snapshot.fabric.name}: ${j.error?.message ?? 'خطا'}`, at: j.createdAt, read: false, href: '/admin/projects' }))
    const { ops, assistant } = settings.effective()
    // a waiting customer shows up again (unread) each time the wait crosses a threshold: late, then critical
    const waiting = db.conversations.filter((c) => c.status === 'waiting_human').map((c) => {
      const sla = slaOf(c, ops, assistant)
      const late = sla && sla.state !== 'ok'
      const who = (c.customerId ? db.customers.get(c.customerId)?.name : undefined) ?? 'مهمان'
      return {
        id: `n-chat-${c.id}-${c.handoffAt ?? c.createdAt}-${sla?.state ?? 'ok'}`,
        title: sla?.state === 'critical' ? 'پاسخ به مشتری بحرانی شد' : late ? 'پاسخ به مشتری دیر شده' : 'درخواست پاسخ انسانی',
        body: `${who} (تیکت ${c.ticketNo})${sla ? ' · ' + durationText(sla.waitingMinutes) + ' منتظر' : ''}: ${c.lastMessagePreview}`,
        at: c.handoffAt ?? c.lastMessageAt,
        read: false,
        href: `/admin/conversations?c=${c.id}`,
      }
    })
    return [...waiting, ...signups, ...failed].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 20)
  })

  /* design projects = the previews customers built */
  const projectView = (j: GenerationJob) => {
    const customer = j.customerId ? db.customers.get(j.customerId) : undefined
    return {
      id: j.id,
      customerId: j.customerId ?? j.clientId,
      customerName: customer?.name ?? 'مهمان',
      title: `${j.snapshot.product.name} · ${j.snapshot.fabric.name}`,
      roomType: ROOM_LABEL[j.input.profile?.type ?? ''] ?? 'اتاق',
      status: j.status === 'succeeded' ? ('completed' as const) : j.status === 'failed' ? ('draft' as const) : ('in-progress' as const),
      productName: j.snapshot.product.name,
      fabricName: j.snapshot.fabric.name,
      fabricHex: j.snapshot.fabric.hex,
      versions: db.generations.filter((x) => x.roomPhotoUrl === j.roomPhotoUrl && x.status !== 'failed').length,
      image: j.result?.imageUrl ?? j.roomPhotoUrl,
      updatedAt: j.finishedAt ?? j.createdAt,
      error: j.error ? { code: j.error.code, detail: j.error.detail ?? j.error.message } : null,
    }
  }
  admin.get('/api/admin/projects', async () => db.generations.filter((j) => !j.archived).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 200).map(projectView))
  admin.post<{ Params: { id: string } }>('/api/admin/projects/:id/archive', async (req, reply) => {
    const j = db.generations.get(req.params.id)
    if (!j) throw notFound('پروژه پیدا نشد.')
    db.generations.upsert({ ...j, archived: true })
    return reply.code(204).send()
  })

  /* dashboard numbers, all computed from the database */
  admin.get<{ Querystring: { days?: string } }>('/api/admin/dashboard', async (req) => {
    const now = Date.now()
    const days = z.coerce.number().int().min(1).max(365).catch(7).parse(req.query.days)
    const since = now - days * DAY
    const prevSince = since - days * DAY
    const customers = db.customers.list()
    const jobs = db.generations.list()
    const ok = jobs.filter((j) => j.status === 'succeeded' && j.result)
    const within = (iso: string | undefined, from: number, to: number) => {
      const ts = iso ? Date.parse(iso) : NaN
      return ts >= from && ts < to
    }
    const cur = (iso?: string) => within(iso, since, now + 1)
    const prev = (iso?: string) => within(iso, prevSince, since)

    const newNow = customers.filter((c) => cur(c.createdAt)).length
    const newPrev = customers.filter((c) => prev(c.createdAt)).length
    const doneNow = ok.filter((j) => cur(j.createdAt)).length
    const donePrev = ok.filter((j) => prev(j.createdAt)).length
    const wonRial = (from: (iso?: string) => boolean) => db.quotes.filter((q) => q.status === 'accepted' && from(q.decidedAt)).reduce((a, q) => a + q.totals.total, 0)
    const salesNow = Math.round(wonRial(cur) / 10)
    const salesPrev = Math.round(wonRial(prev) / 10)
    const bookNow = db.bookings.filter((b) => cur(b.createdAt)).length
    const bookPrev = db.bookings.filter((b) => prev(b.createdAt)).length
    const note = days === 1 ? 'نسبت به روز قبل' : `نسبت به ${new Intl.NumberFormat('fa-IR').format(days)} روز قبل`
    const kpis = [
      { id: 'new', label: 'مشتری جدید', value: newNow, delta: pct(newNow, newPrev), hint: note },
      { id: 'done', label: 'پیش‌نمایش ساخته‌شده', value: doneNow, delta: pct(doneNow, donePrev), hint: note },
      { id: 'booking', label: 'درخواست مشاوره', value: bookNow, delta: pct(bookNow, bookPrev), hint: note },
      { id: 'sales', label: 'فروش پذیرفته‌شده', value: salesNow, unit: 'تومان', delta: pct(salesNow, salesPrev), hint: note },
      { id: 'hot', label: 'سرنخ داغ', value: customers.filter((c) => isHot(db, c)).length, delta: 0, hint: 'آماده‌ی پیگیری (هم‌اکنون)' },
      { id: 'handoff', label: 'نیازمند پاسخ انسانی', value: db.conversations.filter((c) => c.status === 'waiting_human').length, delta: 0, hint: 'منتظر کارشناس (هم‌اکنون)' },
    ]

    // up to a month: one point a day; beyond that: one point a week
    const step = days <= 31 ? 1 : 7
    const points = Math.ceil(days / step)
    const label = (ms: number) => (days <= 7 ? weekday(new Date(ms)) : new Intl.DateTimeFormat('fa-IR', { ...tehran, day: 'numeric', month: 'short' }).format(new Date(ms)))
    const weekly = Array.from({ length: points }, (_, i) => {
      const from = now - (points - i) * step * DAY
      const to = from + step * DAY
      return { day: label(to - DAY), projects: jobs.filter((j) => within(j.createdAt, from, to)).length, customers: customers.filter((c) => within(c.createdAt, from, to)).length }
    })

    const funnel = funnelSummary(db, days, now)

    const activities = [
      ...customers.map((c) => ({ id: `a-c-${c.id}`, text: c.lead ? `${c.name} به فهرست مشتریان اضافه شد` : `${c.name} ثبت‌نام کرد`, at: c.createdAt, kind: 'customer' as const })),
      ...jobs.filter((j) => j.status !== 'queued' && j.status !== 'running').map((j) => ({
        id: `a-j-${j.id}`,
        text: `${j.status === 'succeeded' ? 'پیش‌نمایش ساخته شد' : 'ساخت ناموفق بود'}: ${j.snapshot.product.name} · ${j.snapshot.fabric.name}`,
        at: j.finishedAt ?? j.createdAt,
        kind: 'project' as const,
      })),
    ].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 12)

    const share = new Map<string, { name: string; hex: string; n: number }>()
    const okNow = ok.filter((x) => cur(x.createdAt))
    for (const j of okNow) {
      const entry = share.get(j.snapshot.fabric.id) ?? { name: j.snapshot.fabric.name, hex: j.snapshot.fabric.hex, n: 0 }
      entry.n++
      share.set(j.snapshot.fabric.id, entry)
    }
    const topFabrics = [...share.values()].sort((a, b) => b.n - a.n).slice(0, 4).map((f) => ({ name: f.name, hex: f.hex, share: Math.round((f.n / Math.max(1, okNow.length)) * 100) }))

    return { kpis, weekly, funnel, activities, topFabrics }
  })
}
