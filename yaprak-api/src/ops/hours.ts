import type { AssistantSettings } from '../assistant/settings'

/** Iran has had no daylight saving since 2022: Tehran is a fixed UTC+3:30. */
const OFFSET_MS = 210 * 60_000
const DAY_MS = 86_400_000

type Hours = Pick<AssistantSettings, 'hoursEnabled' | 'hoursFrom' | 'hoursTo' | 'hoursDays'>

const minuteOf = (hhmm: string) => {
  const [h = '0', m = '0'] = hhmm.split(':')
  return Number(h) * 60 + Number(m)
}

/** 0 = Saturday ... 6 = Friday, the numbering the working-days setting uses. */
const dayIndex = (utcMidnightLocal: number) => (new Date(utcMidnightLocal + OFFSET_MS).getUTCDay() + 1) % 7

/**
 * Minutes between two instants that fall inside the team's working hours (Tehran time). Without working hours
 * every minute counts. An overnight shift (22:00 to 02:00) belongs to the day it starts on.
 */
export function workingMinutes(fromMs: number, toMs: number, h: Hours): number {
  if (toMs <= fromMs) return 0
  if (!h.hoursEnabled) return Math.floor((toMs - fromMs) / 60_000)
  const open = minuteOf(h.hoursFrom)
  const close = minuteOf(h.hoursTo)
  let total = 0
  // start one day early so an overnight shift that began the evening before is counted
  let dayStart = Math.floor((fromMs + OFFSET_MS) / DAY_MS) * DAY_MS - OFFSET_MS - DAY_MS
  for (; dayStart < toMs; dayStart += DAY_MS) {
    if (!h.hoursDays.includes(dayIndex(dayStart))) continue
    const segments: [number, number][] = open <= close ? [[open, close]] : [[open, 24 * 60 + close]]
    for (const [a, b] of segments) {
      const start = Math.max(fromMs, dayStart + a * 60_000)
      const end = Math.min(toMs, dayStart + b * 60_000)
      if (end > start) total += end - start
    }
  }
  return Math.floor(total / 60_000)
}
