import type { ChatStatus, InboxItem } from '@/types/admin'
import { toFa } from '@/utils/format'

export const STATUS_META: Record<ChatStatus, { label: string; chip: string; dot: string }> = {
  waiting_human: { label: 'منتظر کارشناس', chip: 'bg-warning/10 text-warning', dot: 'bg-warning' },
  human: { label: 'با کارشناس', chip: 'bg-success/10 text-success', dot: 'bg-success' },
  ai: { label: 'دستیار', chip: 'bg-info/10 text-info', dot: 'bg-info' },
  resolved: { label: 'بسته‌شده', chip: 'bg-border-soft text-text-secondary', dot: 'bg-text-muted' },
}

export const REASON: Record<NonNullable<InboxItem['handoffReason']>, string> = {
  customer: 'مشتری کارشناس خواست',
  keyword: 'کلمهٔ کلیدی در پیام مشتری',
  assistant: 'دستیار تشخیص داد',
  admin: 'تیم وارد گفتگو شد',
}

/** The name to show for a conversation: the customer's, or "guest" when they have not signed up. */
export const displayName = (c: Pick<InboxItem, 'customer' | 'ticketNo'>) => c.customer?.name ?? `مهمان ${toFa(c.ticketNo)}`

/** How long someone has been waiting for a person, in a few words ("۱۲ دقیقه"); null when nobody is waiting. */
export function waitingFor(c: Pick<InboxItem, 'status' | 'handoffAt'>, now = Date.now()): { text: string; late: boolean } | null {
  if (c.status !== 'waiting_human' || !c.handoffAt) return null
  const min = Math.max(0, Math.floor((now - Date.parse(c.handoffAt)) / 60_000))
  const text = min < 1 ? 'کمتر از ۱ دقیقه' : min < 60 ? `${toFa(min)} دقیقه` : min < 1440 ? `${toFa(Math.floor(min / 60))} ساعت` : `${toFa(Math.floor(min / 1440))} روز`
  return { text, late: min >= 15 }
}

const tehran = { timeZone: 'Asia/Tehran' } as const
const dayKey = (iso: string | number) => new Intl.DateTimeFormat('en-CA', tehran).format(new Date(iso))
const dayFmt = new Intl.DateTimeFormat('fa-IR', { ...tehran, weekday: 'long', day: 'numeric', month: 'long' })
const timeFmt = new Intl.DateTimeFormat('fa-IR', { ...tehran, hour: '2-digit', minute: '2-digit', hour12: false })

export const clock = (iso: string) => timeFmt.format(new Date(iso))

/** "امروز", "دیروز" or a date, for the separators between days in a thread. */
export function dayLabel(iso: string): string {
  const key = dayKey(iso)
  if (key === dayKey(Date.now())) return 'امروز'
  if (key === dayKey(Date.now() - 86_400_000)) return 'دیروز'
  return dayFmt.format(new Date(iso))
}

export const sameDay = (a: string, b: string) => dayKey(a) === dayKey(b)
