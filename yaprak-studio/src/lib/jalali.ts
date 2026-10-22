/** Gregorian ⇄ Jalali (Solar Hijri) conversion, after the well-known jalaali algorithm. Pure functions, no dependencies. */

const BREAKS = [-61, 9, 38, 199, 426, 686, 756, 818, 1111, 1181, 1210, 1635, 2060, 2097, 2192, 2262, 2324, 2394, 2456, 3178]

const div = (a: number, b: number) => ~~(a / b)
const mod = (a: number, b: number) => a - ~~(a / b) * b

/** Leap-year info for a Jalali year: how many years since the last leap year, the March day the year starts, and the leap flag. */
function jalCal(jy: number) {
  const bl = BREAKS.length
  const gy = jy + 621
  let leapJ = -14
  let jp = BREAKS[0]!
  let jm = 0
  let jump = 0
  if (jy < jp || jy >= BREAKS[bl - 1]!) throw new RangeError(`Jalali year ${jy} is out of range`)
  for (let i = 1; i < bl; i += 1) {
    jm = BREAKS[i]!
    jump = jm - jp
    if (jy < jm) break
    leapJ += div(jump, 33) * 8 + div(mod(jump, 33), 4)
    jp = jm
  }
  let n = jy - jp
  leapJ += div(n, 33) * 8 + div(mod(n, 33) + 3, 4)
  if (mod(jump, 33) === 4 && jump - n === 4) leapJ += 1
  const leapG = div(gy, 4) - div((div(gy, 100) + 1) * 3, 4) - 150
  const march = 20 + leapJ - leapG
  if (jump - n < 6) n = n - jump + div(jump + 4, 33) * 33
  let leap = mod(mod(n + 1, 33) - 1, 4)
  if (leap === -1) leap = 4
  return { leap, gy, march }
}

const g2d = (gy: number, gm: number, gd: number) => {
  let d = div((gy + div(gm - 8, 6) + 100100) * 1461, 4) + div(153 * mod(gm + 9, 12) + 2, 5) + gd - 34840408
  d = d - div(div(gy + 100100 + div(gm - 8, 6), 100) * 3, 4) + 752
  return d
}

const d2g = (jdn: number) => {
  let j = 4 * jdn + 139361631
  j = j + div(div(4 * jdn + 183187720, 146097) * 3, 4) * 4 - 3908
  const i = div(mod(j, 1461), 4) * 5 + 308
  const gd = div(mod(i, 153), 5) + 1
  const gm = mod(div(i, 153), 12) + 1
  const gy = div(j, 1461) - 100100 + div(8 - gm, 6)
  return { gy, gm, gd }
}

const j2d = (jy: number, jm: number, jd: number) => {
  const r = jalCal(jy)
  return g2d(r.gy, 3, r.march) + (jm - 1) * 31 - div(jm, 7) * (jm - 7) + jd - 1
}

const d2j = (jdn: number) => {
  const gy = d2g(jdn).gy
  let jy = gy - 621
  const r = jalCal(jy)
  const jdn1f = g2d(gy, 3, r.march)
  let k = jdn - jdn1f
  if (k >= 0) {
    if (k <= 185) return { jy, jm: 1 + div(k, 31), jd: mod(k, 31) + 1 }
    k -= 186
  } else {
    jy -= 1
    k += 179
    if (r.leap === 1) k += 1
  }
  return { jy, jm: 7 + div(k, 30), jd: mod(k, 30) + 1 }
}

export interface JalaliDate { jy: number; jm: number; jd: number }

export const toJalali = (gy: number, gm: number, gd: number): JalaliDate => d2j(g2d(gy, gm, gd))

export function fromJalali(jy: number, jm: number, jd: number): { gy: number; gm: number; gd: number } {
  return d2g(j2d(jy, jm, jd))
}

export function isJalaliLeap(jy: number): boolean {
  return jalCal(jy).leap === 0
}

export function jalaliMonthLength(jy: number, jm: number): number {
  if (jm <= 6) return 31
  if (jm <= 11) return 30
  return isJalaliLeap(jy) ? 30 : 29
}

/** Today's (or any instant's) calendar date in Tehran, as a Jalali date. */
export function jalaliOf(date: Date | string | number = new Date()): JalaliDate {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tehran', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(date)).split('-').map(Number)
  return toJalali(parts[0]!, parts[1]!, parts[2]!)
}

const pad = (n: number, w = 2) => String(n).padStart(w, '0')

/** "1405/07/22" */
export const formatJalali = (d: JalaliDate) => `${d.jy}/${pad(d.jm)}/${pad(d.jd)}`

/** Accepts "1405/7/22" or "1405-07-22" (Latin or Persian digits); returns the date or null when it is not a real day. */
export function parseJalali(text: string): JalaliDate | null {
  const latin = text.replace(/[۰-۹]/g, (c) => String(c.charCodeAt(0) - 0x06f0)).replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 0x0660))
  const m = /^(\d{4})[/-](\d{1,2})[/-](\d{1,2})$/.exec(latin.trim())
  if (!m) return null
  const jy = Number(m[1])
  const jm = Number(m[2])
  const jd = Number(m[3])
  if (jy < 1300 || jy > 1600 || jm < 1 || jm > 12 || jd < 1 || jd > jalaliMonthLength(jy, jm)) return null
  return { jy, jm, jd }
}

export const JALALI_MONTHS = ['فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور', 'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند']

/** A complete Jalali date ("1375/06/21"), or nothing. */
export const completeJalali = (v: string) => (/^\d{4}\/\d{2}\/\d{2}$/.test(v) ? v : '')
