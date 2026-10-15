import type { AssistantSettings } from '../assistant/settings'
import type { OpsSettings } from '../ops/settings'
import { HOLDS_SLOT } from './types'
import type { Booking } from './types'

/** Tehran is a fixed UTC+3:30 (no daylight saving since 2022). */
const OFFSET_MS = 210 * 60_000
const DAY_MS = 86_400_000

const pad = (n: number) => String(n).padStart(2, '0')
const minuteOf = (hhmm: string) => {
  const [h = '0', m = '0'] = hhmm.split(':')
  return Number(h) * 60 + Number(m)
}
export const timeText = (minutes: number) => `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`

/** The instant a Tehran local date and time ("2026-10-20", "14:30") happen. */
export function instantOf(date: string, time: string): number {
  const [y = 0, m = 1, d = 1] = date.split('-').map(Number)
  return Date.UTC(y, m - 1, d) + minuteOf(time) * 60_000 - OFFSET_MS
}

export interface SlotDay {
  date: string
  times: string[]
}

/**
 * Free consultation times for the next days, inside the team's working hours (Settings → Assistant; 09:00 to 18:00
 * when none are set), cut into `bookingSlotMinutes`. A time is free while fewer than `bookingParallel` bookings hold it.
 * `except` lets a booking being moved ignore itself.
 */
export function availableSlots(bookings: Booking[], ops: OpsSettings, hours: AssistantSettings, now = Date.now(), except?: string): SlotDay[] {
  if (!ops.bookingEnabled) return []
  const open = minuteOf(hours.hoursFrom || '09:00')
  let close = minuteOf(hours.hoursTo || '18:00')
  if (close <= open) close = 24 * 60
  const step = ops.bookingSlotMinutes
  const earliest = now + ops.bookingLeadHours * 3_600_000
  const held = new Map<string, number>()
  for (const b of bookings) {
    if (b.id === except || !HOLDS_SLOT.includes(b.status)) continue
    const k = `${b.date} ${b.time}`
    held.set(k, (held.get(k) ?? 0) + 1)
  }
  const out: SlotDay[] = []
  const todayStart = Math.floor((now + OFFSET_MS) / DAY_MS) * DAY_MS - OFFSET_MS
  for (let i = 0; i <= ops.bookingDaysAhead; i++) {
    const dayStart = todayStart + i * DAY_MS
    const local = new Date(dayStart + OFFSET_MS)
    const dayIdx = (local.getUTCDay() + 1) % 7 // 0 = Saturday ... 6 = Friday
    if (!hours.hoursDays.includes(dayIdx)) continue
    const date = `${local.getUTCFullYear()}-${pad(local.getUTCMonth() + 1)}-${pad(local.getUTCDate())}`
    const times: string[] = []
    for (let t = open; t + step <= close; t += step) {
      const at = dayStart + t * 60_000
      if (at < earliest) continue
      if ((held.get(`${date} ${timeText(t)}`) ?? 0) >= ops.bookingParallel) continue
      times.push(timeText(t))
    }
    if (times.length) out.push({ date, times })
  }
  return out
}

export const isFree = (days: SlotDay[], date: string, time: string) => days.some((d) => d.date === date && d.times.includes(time))
