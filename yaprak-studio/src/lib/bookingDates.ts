import { formatJalali, toJalali } from '@/lib/jalali'
import { toFa } from '@/utils/format'

const parts = (date: string) => {
  const [y = 0, m = 1, d = 1] = date.split('-').map(Number)
  return { y, m, d }
}

/** "۱۴۰۵/۰۷/۲۸" for a Gregorian "2026-10-20" (the booking date as the server stores it). */
export function jalaliDay(date: string): string {
  const { y, m, d } = parts(date)
  return toFa(formatJalali(toJalali(y, m, d)))
}

/** The weekday name and a short "۲۸ مهر" for a day chip. Noon UTC keeps the weekday right in every time zone. */
export function dayLabel(date: string): { weekday: string; short: string } {
  const { y, m, d } = parts(date)
  const at = new Date(Date.UTC(y, m - 1, d, 12))
  return {
    weekday: new Intl.DateTimeFormat('fa-IR', { weekday: 'long', timeZone: 'UTC' }).format(at),
    short: new Intl.DateTimeFormat('fa-IR', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(at),
  }
}
