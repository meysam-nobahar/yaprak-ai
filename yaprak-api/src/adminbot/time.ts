/** Iran has kept +03:30 all year since 2022 (no daylight saving). */
export const TEHRAN_OFFSET = '+03:30'

/** The Tehran calendar day ("2026-10-28") and clock time ("08:30") of a moment. */
export function tehran(d: Date): { day: string; hm: string } {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tehran', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(d).map((p) => [p.type, p.value]))
  return { day: `${parts.year}-${parts.month}-${parts.day}`, hm: `${parts.hour}:${parts.minute}` }
}

/** ISO time with the Tehran offset, as the model should write it back ("2026-10-28T16:40:00+03:30"). */
export function tehranIso(d: Date): string {
  const { day, hm } = tehran(d)
  return `${day}T${hm}:00${TEHRAN_OFFSET}`
}

/** A moment at the given Tehran day and time. */
export function atTehran(day: string, hm: string): Date {
  return new Date(`${day}T${hm}:00${TEHRAN_OFFSET}`)
}

/** Persian wording of a moment for messages: «پنجشنبه ۸ آبان، ساعت ۱۶:۴۰». */
export function faMoment(d: Date): string {
  const day = new Intl.DateTimeFormat('fa-IR-u-ca-persian', { timeZone: 'Asia/Tehran', weekday: 'long', day: 'numeric', month: 'long' }).format(d)
  const time = new Intl.DateTimeFormat('fa-IR', { timeZone: 'Asia/Tehran', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(d)
  return `${day}، ساعت ${time}`
}

/** The next time a repeating reminder is due, after `from`. */
export function nextDue(due: Date, repeat: 'daily' | 'weekly' | 'monthly', from: Date): Date {
  const next = new Date(due)
  do {
    if (repeat === 'daily') next.setUTCDate(next.getUTCDate() + 1)
    else if (repeat === 'weekly') next.setUTCDate(next.getUTCDate() + 7)
    else next.setUTCMonth(next.getUTCMonth() + 1)
  } while (next <= from)
  return next
}
