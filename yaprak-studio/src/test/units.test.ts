import { describe, expect, it } from 'vitest'
import { dayLabel, jalaliDay } from '@/lib/bookingDates'
import { lineDiff } from '@/lib/lineDiff'

describe('lineDiff', () => {
  it('marks added and removed lines and keeps the rest', () => {
    const d = lineDiff('a\nb\nc', 'a\nc\nd')
    expect(d.map((x) => `${x.kind}:${x.text}`)).toEqual(['same:a', 'del:b', 'same:c', 'add:d'])
  })
  it('reports no change for equal texts', () => {
    expect(lineDiff('x\ny', 'x\ny').every((x) => x.kind === 'same')).toBe(true)
  })
})

describe('booking dates', () => {
  it('shows the Gregorian booking date as Jalali with Persian digits', () => {
    expect(jalaliDay('2026-10-20')).toBe('۱۴۰۵/۰۷/۲۸')
  })
  it('names the weekday of the date in Persian', () => {
    // 2026-10-20 is a Tuesday
    expect(dayLabel('2026-10-20').weekday).toBe('سه‌شنبه')
  })
})
