import { formatJalali, fromJalali, parseJalali, toJalali } from '@/lib/jalali'
import { quotesService } from '@/services/quotes.service'
import { toFa } from '@/utils/format'

/** Iran keeps +03:30 all year, so a Jalali day and clock time map to one moment. */
export function dueIso(jalali: string, hm: string): string | null {
  const j = parseJalali(jalali)
  if (!j || !/^\d{2}:\d{2}$/.test(hm)) return null
  const g = fromJalali(j.jy, j.jm, j.jd)
  const p = (n: number) => String(n).padStart(2, '0')
  return new Date(`${g.gy}-${p(g.gm)}-${p(g.gd)}T${hm}:00+03:30`).toISOString()
}

/** The Jalali day and clock time of an ISO moment, in Tehran. */
export function dueParts(iso: string): { jalali: string; hm: string } {
  const f = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tehran', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(iso)).map((p) => [p.type, p.value]))
  return { jalali: formatJalali(toJalali(Number(f.year), Number(f.month), Number(f.day))), hm: `${f.hour}:${f.minute}` }
}

/** «پنجشنبه ۸ آبان، ساعت ۱۶:۴۰» */
export function momentFa(iso: string): string {
  const d = new Date(iso)
  const day = new Intl.DateTimeFormat('fa-IR-u-ca-persian', { timeZone: 'Asia/Tehran', weekday: 'long', day: 'numeric', month: 'long' }).format(d)
  const time = new Intl.DateTimeFormat('fa-IR', { timeZone: 'Asia/Tehran', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(d)
  return `${day}، ساعت ${time}`
}

/** «۲ ساعت قبل» for a reminder offset in minutes. */
export function offsetFa(min: number): string {
  if (min >= 1440 && min % 1440 === 0) return `${toFa(min / 1440)} روز قبل`
  if (min >= 60 && min % 60 === 0) return `${toFa(min / 60)} ساعت قبل`
  return `${toFa(min)} دقیقه قبل`
}

/** A short «۳ روز دیگر» / «۲ ساعت پیش» for the list. */
export function whenFa(iso: string, now = Date.now()): string {
  const diff = Date.parse(iso) - now
  const abs = Math.abs(diff)
  const m = Math.round(abs / 60_000)
  const text = m < 1 ? 'همین حالا' : m < 60 ? `${toFa(m)} دقیقه` : m < 1440 ? `${toFa(Math.round(m / 60))} ساعت` : `${toFa(Math.round(m / 1440))} روز`
  return m < 1 ? text : diff < 0 ? `${text} پیش` : `${text} دیگر`
}

export const REMINDER_PRESETS = [15, 30, 60, 120, 360, 1440, 2880, 4320] as const

/** Opens the WhatsApp address in a tab that was opened at the click, so the browser does not block it after the request. */
export async function sendWhatsApp(quoteId: string, sid: string, where: 'app' | 'web') {
  const tab = window.open('', '_blank')
  try {
    const r = await quotesService.sendScheduled(quoteId, sid, 'whatsapp')
    const url = where === 'web' ? r.webUrl : r.waUrl
    if (tab) tab.location.href = url
    else window.location.href = url
  } catch (e) {
    tab?.close()
    throw e
  }
}
