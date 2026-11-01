import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import type { Db } from '../db/store'
import { badRequest, conflict, notFound } from '../lib/errors'
import { pushHistory } from '../routes/crm'
import { faMoment } from '../adminbot/time'
import { maskMobile } from '../sms/mobile'
import type { SmsProvider } from '../sms/types'
import type { SettingsService } from '../settings'
import { addManualPayment, paymentSummary } from './payments'
import type { Quote, QuotePayment, ScheduledPayment } from './types'

export const ScheduleInputSchema = z.object({
  amount: z.number().int('مبلغ باید عدد صحیح باشد.').min(1000, 'مبلغ را وارد کنید.').max(10_000_000_000_000),
  dueAt: z.string().refine((v) => !Number.isNaN(Date.parse(v)), 'زمان پرداخت درست نیست.'),
  note: z.string().trim().max(200).optional(),
})
export type ScheduleInput = z.infer<typeof ScheduleInputSchema>

const toman = (rial: number) => (rial / 10).toLocaleString('fa-IR')

function assertRoom(q: Quote, amount: number, ignoreId?: string) {
  if (q.totals.total <= 0) throw badRequest('NO_TOTAL', 'جمع این سند صفر است.')
  const others = (q.schedule ?? []).filter((s) => s.status === 'pending' && s.id !== ignoreId).reduce((a, s) => a + s.amount, 0)
  if (others + amount > paymentSummary(q).remaining) throw badRequest('OVER_SCHEDULE', 'جمع پرداخت‌های آینده از باقی‌ماندهٔ سند بیشتر می‌شود.')
}

const save = (db: Db, q: Quote, schedule: ScheduledPayment[]) => db.quotes.upsert({ ...q, schedule, updatedAt: new Date().toISOString() })

const pick = (q: Quote, id: string) => {
  const s = (q.schedule ?? []).find((x) => x.id === id)
  if (!s) throw notFound('این پرداخت آینده پیدا نشد.')
  return s
}

export function addScheduled(db: Db, q: Quote, input: ScheduleInput, by: string): Quote {
  assertRoom(q, input.amount)
  const item: ScheduledPayment = { id: `sch-${randomUUID().slice(0, 8)}`, amount: input.amount, dueAt: new Date(input.dueAt).toISOString(), status: 'pending', createdBy: by, createdAt: new Date().toISOString(), ...(input.note ? { note: input.note } : {}) }
  pushHistory(db, q.customerId, { kind: 'quote', text: `پرداخت آینده ${toman(item.amount)} تومانی برای ${q.invoice?.number ?? q.number} ثبت شد (${faMoment(new Date(item.dueAt))})`, by })
  return save(db, q, [...(q.schedule ?? []), item])
}

export function updateScheduled(db: Db, q: Quote, id: string, patch: Partial<ScheduleInput>): Quote {
  const cur = pick(q, id)
  if (cur.status !== 'pending') throw conflict('SCHEDULE_DONE', 'این پرداخت انجام شده و تغییر نمی‌کند.')
  const amount = patch.amount ?? cur.amount
  assertRoom(q, amount, id)
  const dueAt = patch.dueAt ? new Date(patch.dueAt).toISOString() : cur.dueAt
  // a moved date starts the reminders over
  const next: ScheduledPayment = { ...cur, amount, dueAt, ...(patch.note !== undefined ? { note: patch.note || undefined } : {}), ...(dueAt !== cur.dueAt ? { notified: [] } : {}) }
  return save(db, q, (q.schedule ?? []).map((s) => (s.id === id ? next : s)))
}

export function removeScheduled(db: Db, q: Quote, id: string): Quote {
  const cur = pick(q, id)
  if (cur.status !== 'pending') throw conflict('SCHEDULE_DONE', 'این پرداخت انجام شده و حذف نمی‌شود.')
  return save(db, q, (q.schedule ?? []).filter((s) => s.id !== id))
}

/** The instalment arrived: it is recorded as a real payment and the item is closed. */
export function payScheduled(db: Db, q: Quote, id: string, method: QuotePayment['method'], by: string, ref?: string): Quote {
  const cur = pick(q, id)
  if (cur.status !== 'pending') throw conflict('SCHEDULE_DONE', 'این پرداخت قبلاً انجام شده است.')
  const paid = addManualPayment(db, q, { amount: Math.min(cur.amount, paymentSummary(q).remaining), method, ref, note: cur.note ? `قسط: ${cur.note}` : 'قسط' }, by)
  const now = new Date().toISOString()
  return save(db, paid, (paid.schedule ?? []).map((s) => (s.id === id ? { ...s, status: 'paid' as const, paidAt: now } : s)))
}

export const markScheduledSent = (db: Db, q: Quote, id: string): Quote => save(db, q, (q.schedule ?? []).map((s) => (s.id === id ? { ...s, sentAt: new Date().toISOString() } : s)))

/** The text a customer gets for an instalment. */
export function customerText(q: Quote, s: ScheduledPayment, url: string): string {
  const doc = q.invoice ? `فاکتور ${q.invoice.number}` : `پیش‌فاکتور ${q.number}`
  return `${q.customer.name} عزیز، یادآوری پرداخت یاپراک: مبلغ ${toman(s.amount)} تومان بابت ${doc} تا ${faMoment(new Date(s.dueAt))}.${s.note ? `\n${s.note}` : ''}\nجزئیات و پرداخت آنلاین: ${url}`
}

export type ReminderState = 'overdue' | 'today' | 'soon' | 'later'

export function stateOf(dueAt: string, now: Date): ReminderState {
  const diff = Date.parse(dueAt) - now.getTime()
  if (diff < 0) return 'overdue'
  if (diff <= 24 * 3_600_000) return 'today'
  if (diff <= 3 * 24 * 3_600_000) return 'soon'
  return 'later'
}

export interface ReminderRow {
  id: string
  quoteId: string
  number: string
  customerId: string
  customer: string
  phone: string
  amount: number
  dueAt: string
  note?: string
  sentAt?: string
  state: ReminderState
}

/** Every open instalment across quotes, soonest first, with who and what for. */
export function listReminders(db: Db, now = new Date()): ReminderRow[] {
  const rows: ReminderRow[] = []
  for (const q of db.quotes.filter(() => true)) {
    if (q.archived) continue
    for (const s of q.schedule ?? []) {
      if (s.status !== 'pending') continue
      rows.push({ id: s.id, quoteId: q.id, number: q.invoice?.number ?? q.number, customerId: q.customerId, customer: q.customer.name, phone: q.customer.phone, amount: s.amount, dueAt: s.dueAt, ...(s.note ? { note: s.note } : {}), ...(s.sentAt ? { sentAt: s.sentAt } : {}), state: stateOf(s.dueAt, now) })
    }
  }
  return rows.sort((a, b) => Date.parse(a.dueAt) - Date.parse(b.dueAt))
}

const span = (o: number) => (o >= 1440 && o % 1440 === 0 ? `${o / 1440} روز` : o >= 60 && o % 60 === 0 ? `${o / 60} ساعت` : `${o} دقیقه`)

/**
 * One pass of the reminder clock: for each open instalment, the latest offset that has come (1 day, 2 hours... then the due time
 * itself) is sent once to every team member who asked for text messages. Offsets that passed while the server was off are marked
 * done without a burst of texts. Returns how many texts went out.
 */
export async function runReminders(deps: { db: Db; sms: SmsProvider; settings: SettingsService }, now = new Date()): Promise<number> {
  const { db, sms, settings } = deps
  const offsets = [...new Set([...settings.effective().ops.payReminderOffsets, 0])]
  const messages: string[] = []
  for (const q of db.quotes.filter((x) => !x.archived && Boolean(x.schedule?.some((s) => s.status === 'pending')))) {
    let changed = false
    const schedule = (q.schedule ?? []).map((s) => {
      if (s.status !== 'pending') return s
      const due = Date.parse(s.dueAt)
      const fresh = offsets.filter((o) => now.getTime() >= due - o * 60_000 && !(s.notified ?? []).includes(o))
      if (fresh.length === 0) return s
      changed = true
      const o = Math.min(...fresh)
      const when = o > 0 ? `سررسید ${span(o)} دیگر` : now.getTime() > due + 60_000 ? 'سررسید گذشته است' : 'همین حالا سررسید است'
      messages.push(`یادآوری پرداخت: ${q.customer.name} · ${toman(s.amount)} تومان · ${q.invoice?.number ?? q.number} · ${when} (${faMoment(new Date(s.dueAt))})`)
      return { ...s, notified: [...new Set([...(s.notified ?? []), ...fresh])] }
    })
    if (changed) db.quotes.upsert({ ...q, schedule })
  }
  const mobiles = [...new Set(db.users.filter((u) => u.active !== false && Boolean(u.remindBySms) && Boolean(u.mobile)).map((u) => u.mobile!))]
  if (mobiles.length === 0) return 0
  let sent = 0
  for (const text of messages) {
    let error: string | undefined
    try {
      await sms.sendBulk(mobiles, text)
      sent++
    } catch (e) {
      error = e instanceof Error ? e.message : 'خطا'
    }
    db.smsLog.upsert({ id: `sms_${randomUUID().slice(0, 12)}`, at: new Date().toISOString(), provider: sms.name, kind: 'single', to: mobiles.map(maskMobile), text, ok: !error, ...(error ? { error } : {}) })
  }
  return sent
}
