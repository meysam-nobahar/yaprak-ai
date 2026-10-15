import type { Customer } from '../contracts'
import type { Db } from '../db/store'
import { paymentSummary } from '../quotes/paysummary'

const DAY = 86_400_000

export const FUNNEL_STEPS = [
  { id: 'signup', label: 'ثبت‌نام / ورود به فهرست' },
  { id: 'preview', label: 'پیش‌نمایش ساخت' },
  { id: 'contact', label: 'با تیم صحبت کرد یا مشاوره خواست' },
  { id: 'quote', label: 'پیش‌فاکتور برایش ارسال شد' },
  { id: 'won', label: 'پذیرفت یا پرداخت کرد' },
] as const
export type FunnelStep = (typeof FUNNEL_STEPS)[number]['id']

export const isFunnelStep = (s: string | undefined): s is FunnelStep => FUNNEL_STEPS.some((f) => f.id === s)

/**
 * A cohort funnel: the customers who joined in the last `days` days and the furthest step each one reached. A customer who
 * has a paid quote counts for every step before it too (a shop customer may never have made a preview), so the numbers
 * never grow going down.
 */
export function funnelMembers(db: Db, days: number, now = Date.now()): Record<FunnelStep, Customer[]> {
  const since = now - days * DAY
  const cohort = db.customers.filter((c) => Boolean(c.mobile) && Date.parse(c.createdAt) >= since)
  const previewed = new Set(db.generations.filter((j) => j.status === 'succeeded' && Boolean(j.customerId)).map((j) => j.customerId!))
  const talked = new Set([
    ...db.conversations.filter((c) => Boolean(c.handoffAt && c.customerId)).map((c) => c.customerId!),
    ...db.bookings.filter((b) => b.status !== 'cancelled').map((b) => b.customerId),
  ])
  const quoted = new Set(db.quotes.filter((q) => q.status !== 'draft').map((q) => q.customerId))
  const won = new Set(db.quotes.filter((q) => q.status === 'accepted' || paymentSummary(q).paid > 0).map((q) => q.customerId))

  const furthest = (c: Customer): number => {
    if (won.has(c.id)) return 4
    if (quoted.has(c.id) || c.stage === 'quotation' || c.stage === 'purchase') return 3
    if (talked.has(c.id) || c.stage === 'consultation') return 2
    if (previewed.has(c.id)) return 1
    return 0
  }
  const out = {} as Record<FunnelStep, Customer[]>
  FUNNEL_STEPS.forEach((s, i) => (out[s.id] = cohort.filter((c) => furthest(c) >= i)))
  return out
}

export function funnelSummary(db: Db, days: number, now = Date.now()) {
  const members = funnelMembers(db, days, now)
  const top = members.signup.length
  return FUNNEL_STEPS.map((s, i) => {
    const count = members[s.id].length
    const before = i === 0 ? count : members[FUNNEL_STEPS[i - 1]!.id].length
    return {
      id: s.id,
      label: s.label,
      count,
      /** Share of the people who reached the previous step. */
      stepRate: before ? Math.round((count / before) * 100) : 0,
      /** Share of everyone who joined. */
      overallRate: top ? Math.round((count / top) * 100) : 0,
      href: `/admin/customers?funnel=${s.id}&days=${days}`,
    }
  })
}
