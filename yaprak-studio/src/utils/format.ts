const FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹'
const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩'

export function toFa(value: number | string): string {
  return String(value).replace(/\d/g, (d) => FA_DIGITS[Number(d)]).replace('.', '٫')
}

/** Persian and Arabic-Indic digits become 0-9; everything else is kept. */
export function toEn(input: string): string {
  return input.replace(/[۰-۹]/g, (d) => String(FA_DIGITS.indexOf(d))).replace(/[٠-٩]/g, (d) => String(AR_DIGITS.indexOf(d)))
}

export function parseNumber(input: string): number {
  const latin = input
    .replace(/[۰-۹]/g, (d) => String(FA_DIGITS.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String(AR_DIGITS.indexOf(d)))
    .replace(/[٫,،]/g, '.')
  const n = parseFloat(latin)
  return Number.isFinite(n) ? n : 0
}

export function nowFa(): string {
  const d = new Date()
  return toFa(`${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`)
}

export function formatPhoneFa(phone: string): string {
  const d = phone.replace(/\D/g, '')
  return toFa(d.length === 11 ? `${d.slice(0, 4)} ${d.slice(4, 7)} ${d.slice(7)}` : d)
}
