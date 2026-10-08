const PERSIAN = '۰۱۲۳۴۵۶۷۸۹'
const ARABIC = '٠١٢٣٤٥٦٧٨٩'

/** Persian and Arabic-Indic digits become ASCII; everything else is kept. */
export function toAsciiDigits(input: string): string {
  return input.replace(/[۰-۹٠-٩]/g, (d) => String(PERSIAN.includes(d) ? PERSIAN.indexOf(d) : ARABIC.indexOf(d)))
}

/** Returns an Iranian mobile number as 09xxxxxxxxx, or null when it is not one. */
export function normalizeMobile(input: string): string | null {
  let s = toAsciiDigits(input).replace(/[\s\-()]/g, '')
  if (s.startsWith('+98')) s = '0' + s.slice(3)
  else if (s.startsWith('0098')) s = '0' + s.slice(4)
  else if (s.startsWith('98') && s.length === 12) s = '0' + s.slice(2)
  else if (/^9\d{9}$/.test(s)) s = '0' + s
  return /^09\d{9}$/.test(s) ? s : null
}

export const maskMobile = (m: string) => `${m.slice(0, 4)}***${m.slice(-4)}`
