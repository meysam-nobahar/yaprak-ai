import { HANDOFF_MARKER } from './prompt'
import type { AssistantSettings } from './settings'

/** Makes Persian text comparable: one form of ی and ک, no zero-width marks, no diacritics, lower case. */
export function normalizeFa(s: string): string {
  return s
    .replace(/[يى]/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/[‌‍‎‏]/g, ' ')
    .replace(/[ً-ٰٟ]/g, '')
    .replace(/\s+/g, ' ')
    .toLowerCase()
    .trim()
}

/** The first of the admin's hand-off words found in the customer's message, if any. */
export function matchHandoffKeyword(text: string, keywords: string[]): string | null {
  const t = normalizeFa(text)
  for (const k of keywords) {
    const n = normalizeFa(k)
    if (n && t.includes(n)) return k
  }
  return null
}

/**
 * Removes the hand-off marker from a stream of text pieces. A piece may end in the middle of the marker, so the
 * tail that could still become the marker is held back until the next piece (or the end) settles it.
 */
export class MarkerFilter {
  private pending = ''
  private seen = false

  push(chunk: string): string {
    this.pending += chunk
    if (this.pending.includes(HANDOFF_MARKER)) {
      this.seen = true
      this.pending = this.pending.split(HANDOFF_MARKER).join('')
    }
    // hold back the longest tail that is a prefix of the marker
    let keep = 0
    for (let n = Math.min(HANDOFF_MARKER.length - 1, this.pending.length); n > 0; n--) {
      if (HANDOFF_MARKER.startsWith(this.pending.slice(-n))) {
        keep = n
        break
      }
    }
    const out = this.pending.slice(0, this.pending.length - keep)
    this.pending = this.pending.slice(this.pending.length - keep)
    return out
  }

  end(): { rest: string; found: boolean } {
    const rest = this.pending
    this.pending = ''
    return { rest, found: this.seen }
  }
}

const tehran = { timeZone: 'Asia/Tehran' } as const
const WEEKDAY: Record<string, number> = { Sat: 0, Sun: 1, Mon: 2, Tue: 3, Wed: 4, Thu: 5, Fri: 6 }

/** Whether the team is on duty at `now` (always true when working hours are not turned on). */
export function withinHours(s: AssistantSettings, now = new Date()): boolean {
  if (!s.hoursEnabled) return true
  const day = WEEKDAY[new Intl.DateTimeFormat('en-US', { ...tehran, weekday: 'short' }).format(now)]
  if (!s.hoursDays.includes(day)) return false
  const clock = new Intl.DateTimeFormat('en-GB', { ...tehran, hour: '2-digit', minute: '2-digit', hour12: false }).format(now)
  return s.hoursFrom <= s.hoursTo ? clock >= s.hoursFrom && clock < s.hoursTo : clock >= s.hoursFrom || clock < s.hoursTo
}
