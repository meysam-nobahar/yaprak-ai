import type { QuoteStatus } from '@/types/quotes'
import { toEn, toFa } from '@/utils/format'
import { formatJalali, jalaliOf, parseJalali } from './jalali'

export const STATUS_LABEL: Record<QuoteStatus, string> = {
  draft: 'پیش‌نویس',
  sent: 'ارسال‌شده',
  viewed: 'دیده‌شده',
  accepted: 'پذیرفته‌شده',
  rejected: 'ردشده',
  expired: 'منقضی',
}

/** What the document is called: a quote until it is converted, then a sales invoice. */
export const docTitle = (q: { invoice?: unknown }) => (q.invoice ? 'فاکتور فروش' : 'پیش‌فاکتور')
export const SALE_TYPE_LABEL = { cash: 'نقدی', credit: 'غیرنقدی' } as const
export const UNITS = ['عدد', 'دست', 'متر', 'جفت', 'سری', 'کیلوگرم'] as const

/** Tone names understood by ToneBadge. */
export const STATUS_TONE: Record<QuoteStatus, 'gray' | 'blue' | 'amber' | 'green' | 'red'> = {
  draft: 'gray',
  sent: 'blue',
  viewed: 'amber',
  accepted: 'green',
  rejected: 'red',
  expired: 'gray',
}

/** Rial (what is stored) to toman (what people read). */
export const toToman = (rial: number) => Math.round(rial / 10)
export const toRial = (toman: number) => Math.round(toman * 10)

/** "۱۲٬۵۰۰٬۰۰۰" — toman with Persian digits and thousands separators. */
export const formatToman = (rial: number) => toFa(toToman(rial).toLocaleString('en-US').replace(/,/g, '٬'))

/** Reads what the user typed in a money box (any digits, any separators) as a whole number. */
export function readMoney(text: string): number {
  const n = Number(toEn(text).replace(/[^\d]/g, ''))
  return Number.isFinite(n) ? n : 0
}

/** Shows a number in a money box with separators, Latin digits so editing stays predictable. */
export const moneyText = (n: number) => (n ? n.toLocaleString('en-US') : '')

/** "1405/07/22" → "۱۴۰۵/۰۷/۲۲" for printing. */
export const jalaliFa = (text: string) => toFa(text)

export function dateFa(iso: string): string {
  return toFa(formatJalali(jalaliOf(iso)))
}

/** Today + n days as a Jalali "1405/08/01" (for the quick buttons next to the delivery date). */
export function jalaliAfterDays(days: number): string {
  return formatJalali(jalaliOf(Date.now() + days * 24 * 3600 * 1000))
}

export const isValidJalali = (text: string) => parseJalali(text) !== null
