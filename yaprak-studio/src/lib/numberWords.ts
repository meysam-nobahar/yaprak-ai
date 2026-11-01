const ONES = ['', 'یک', 'دو', 'سه', 'چهار', 'پنج', 'شش', 'هفت', 'هشت', 'نه']
const TEENS = ['ده', 'یازده', 'دوازده', 'سیزده', 'چهارده', 'پانزده', 'شانزده', 'هفده', 'هجده', 'نوزده']
const TENS = ['', '', 'بیست', 'سی', 'چهل', 'پنجاه', 'شصت', 'هفتاد', 'هشتاد', 'نود']
const HUNDREDS = ['', 'صد', 'دویست', 'سیصد', 'چهارصد', 'پانصد', 'ششصد', 'هفتصد', 'هشتصد', 'نهصد']
const SCALES = ['', 'هزار', 'میلیون', 'میلیارد', 'هزار میلیارد']

/** 0 to 999 in words. */
function below1000(n: number): string {
  const parts: string[] = []
  const h = Math.floor(n / 100)
  const r = n % 100
  if (h) parts.push(HUNDREDS[h]!)
  if (r >= 10 && r < 20) parts.push(TEENS[r - 10]!)
  else {
    if (Math.floor(r / 10)) parts.push(TENS[Math.floor(r / 10)]!)
    if (r % 10) parts.push(ONES[r % 10]!)
  }
  return parts.join(' و ')
}

/**
 * A whole number in Persian words, as an invoice prints its total: 12500000 → «دوازده میلیون و پانصد هزار».
 * Numbers up to about 10^15 (more than any invoice); negatives and fractions are not expected and read as zero.
 */
export function numberToWords(value: number): string {
  const n = Math.floor(value)
  if (!Number.isFinite(n) || n <= 0) return 'صفر'
  const groups: number[] = []
  for (let rest = n; rest > 0; rest = Math.floor(rest / 1000)) groups.push(rest % 1000)
  const parts: string[] = []
  for (let i = groups.length - 1; i >= 0; i--) {
    const g = groups[i]!
    if (!g) continue
    // "هزار" alone is "یک هزار" only in the middle of a number; the scale words above are handled the same way
    parts.push(`${below1000(g)}${i ? ` ${SCALES[i]}` : ''}`)
  }
  return parts.join(' و ')
}
