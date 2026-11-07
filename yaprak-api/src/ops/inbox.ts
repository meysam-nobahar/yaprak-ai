import { instantOf } from '../bookings/slots'
import type { Db } from '../db/store'
import { whenText } from '../routes/bookings'
import { isHot } from '../routes/crm'
import { effectiveStatus } from '../quotes/service'
import type { EffectiveSettings } from '../settings'
import { catalogHealth } from './health'
import { durationText, slaOf } from './sla'

export type OpsSeverity = 'critical' | 'high' | 'normal' | 'info'

/** One thing that needs a person today, with the page that fixes it. Built from real records only. */
export interface OpsItem {
  id: string
  kind: 'sla' | 'hot' | 'unowned' | 'failed' | 'quote' | 'data' | 'booking'
  severity: OpsSeverity
  title: string
  detail: string
  href: string
  at: string
  count?: number
}

const RANK: Record<OpsSeverity, number> = { critical: 0, high: 1, normal: 2, info: 3 }
const HOUR = 3_600_000

export function buildInbox(db: Db, settings: EffectiveSettings, now = Date.now()): OpsItem[] {
  const items: OpsItem[] = []
  const nameOf = (customerId?: string) => (customerId ? db.customers.get(customerId)?.name : undefined) ?? 'مهمان'

  for (const c of db.conversations.filter((x) => x.status === 'waiting_human')) {
    const sla = slaOf(c, settings.ops, settings.assistant, now)
    if (!sla) continue
    const owner = c.assignedAdminId ? db.users.get(c.assignedAdminId)?.name : undefined
    items.push({
      id: `sla-${c.id}`,
      kind: 'sla',
      severity: sla.state === 'critical' ? 'critical' : sla.state === 'late' ? 'high' : 'normal',
      title: `${nameOf(c.customerId)} منتظر پاسخ کارشناس است`,
      detail: `${durationText(sla.waitingMinutes)} منتظر${sla.state === 'ok' ? ` (تا ${durationText(sla.minutesLeft)} دیگر مهلت دارید)` : ' · از مهلت گذشته'} · تیکت ${c.ticketNo} · ${owner ? `مسئول: ${owner}` : 'بدون مسئول'}`,
      href: `/admin/conversations?c=${c.id}`,
      at: c.handoffAt ?? c.createdAt,
    })
  }

  const customers = db.customers.filter((c) => Boolean(c.mobile))
  const unowned = customers.filter((c) => !c.ownerId)
  if (unowned.length > 0) {
    items.push({
      id: 'unowned',
      kind: 'unowned',
      severity: 'high',
      title: `${unowned.length} مشتری بدون مسئول`,
      detail: 'برای هر مشتری یک مسئول پیگیری تعیین کنید؛ بدون مسئول، کسی پیگیری نمی‌کند.',
      href: '/admin/customers?owner=none',
      at: unowned.map((c) => c.createdAt).sort().at(-1)!,
      count: unowned.length,
    })
  }

  for (const c of customers.filter((x) => isHot(db, x)).slice(0, 5)) {
    items.push({
      id: `hot-${c.id}`,
      kind: 'hot',
      severity: 'normal',
      title: `${c.name} آماده‌ی پیگیری است`,
      detail: `چند پیش‌نمایش ساخته یا در مرحله‌ی مشاوره/پیشنهاد قیمت است.${c.ownerId ? '' : ' بدون مسئول.'}`,
      href: `/admin/customers?c=${c.id}`,
      at: c.lastLoginAt ?? c.createdAt,
    })
  }

  const failed = db.generations.filter((j) => j.status === 'failed' && !j.archived && now - Date.parse(j.createdAt) < 48 * HOUR)
  if (failed.length > 0) {
    const reasons = [...new Set(failed.map((j) => j.error?.code ?? 'UNKNOWN'))].slice(0, 3).join('، ')
    items.push({
      id: 'failed',
      kind: 'failed',
      severity: failed.length >= 3 ? 'high' : 'normal',
      title: `${failed.length} ساخت ناموفق در ۴۸ ساعت اخیر`,
      detail: `علت‌ها: ${reasons}`,
      href: '/admin/projects',
      at: failed.map((j) => j.createdAt).sort().at(-1)!,
      count: failed.length,
    })
  }

  for (const q of db.quotes.list()) {
    const st = effectiveStatus(q, now)
    const left = Date.parse(q.validUntil) - now
    if ((st === 'sent' || st === 'viewed') && left < 48 * HOUR) {
      items.push({ id: `quote-${q.id}`, kind: 'quote', severity: left < 12 * HOUR ? 'high' : 'normal', title: `پیش‌فاکتور ${q.number} به‌زودی منقضی می‌شود`, detail: `${q.customer.name} · ${st === 'viewed' ? 'مشتری دیده است' : 'هنوز دیده نشده'}`, href: `/admin/quotes?q=${q.id}`, at: q.validUntil })
    } else if (st === 'expired' && now - Date.parse(q.validUntil) < 7 * 24 * HOUR) {
      items.push({ id: `quote-${q.id}`, kind: 'quote', severity: 'normal', title: `پیش‌فاکتور ${q.number} منقضی شد`, detail: `${q.customer.name} · برای تمدید یا پیگیری، آن را باز کنید.`, href: `/admin/quotes?q=${q.id}`, at: q.validUntil })
    }
  }

  // consultations: a request nobody confirmed yet, and a confirmed one that is about to start without anyone in charge
  for (const b of db.bookings.filter((x) => x.status === 'requested' || x.status === 'confirmed')) {
    const starts = instantOf(b.date, b.time)
    if (starts < now - HOUR) continue
    const soon = starts - now < 24 * HOUR
    const owner = b.assigneeId ? db.users.get(b.assigneeId)?.name : undefined
    if (b.status === 'requested') {
      items.push({ id: `booking-${b.id}`, kind: 'booking', severity: soon ? 'high' : 'normal', title: `${b.name} مشاوره خواسته و منتظر تأیید است`, detail: `${whenText(b.date, b.time)}${b.topic ? ` · ${b.topic}` : ''} · ${owner ? `مسئول: ${owner}` : 'بدون مسئول'}`, href: `/admin/bookings?b=${b.id}`, at: b.createdAt })
    } else if (!owner && soon) {
      items.push({ id: `booking-${b.id}`, kind: 'booking', severity: 'high', title: `مشاوره ${b.name} مسئول ندارد`, detail: `${whenText(b.date, b.time)} · کمتر از ۲۴ ساعت مانده است.`, href: `/admin/bookings?b=${b.id}`, at: b.createdAt })
    }
  }

  const health = catalogHealth(db)
  const blocked = health.totals.blockedProducts + health.totals.blockedFabrics
  if (blocked > 0) {
    items.push({
      id: 'data',
      kind: 'data',
      severity: 'high',
      title: `${blocked} مورد کاتالوگ برای هوش مصنوعی آماده نیست`,
      detail: `${health.totals.blockedFabrics} پارچه بدون عکس بافت و ${health.totals.blockedProducts} محصول بدون عکس.`,
      href: '/admin/health',
      at: new Date(now).toISOString(),
      count: blocked,
    })
  }

  return items.sort((a, b) => RANK[a.severity] - RANK[b.severity] || b.at.localeCompare(a.at))
}
