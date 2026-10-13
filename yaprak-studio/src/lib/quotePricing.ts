import type { QuoteDiscount, QuoteFabric, QuoteTotals } from '@/types/quotes'

/** Price of the fabric on one line, in rial. per-meter: price per metre × metres; total: the flat price. */
export function fabricAmount(f: QuoteFabric | undefined): number {
  if (!f) return 0
  if (f.mode === 'total') return Math.round(f.total ?? 0)
  return Math.round((f.pricePerMeter ?? 0) * (f.meters ?? 0))
}

export const lineTotal = (qty: number, unitPrice: number, f: QuoteFabric | undefined): number => qty * unitPrice + fabricAmount(f)

/** Discount in rial for a subtotal; never more than the subtotal, zero when the switch is off. */
export function discountAmount(subtotal: number, d: QuoteDiscount): number {
  if (!d.enabled || d.value <= 0) return 0
  const raw = d.type === 'percent' ? Math.round((subtotal * Math.min(d.value, 100)) / 100) : Math.round(d.value)
  return Math.min(raw, subtotal)
}

/** subtotal − discount = taxable; VAT (optional) is a percentage of the taxable amount. */
export function computeTotals(lineTotals: number[], discount: QuoteDiscount, vat: { enabled: boolean; rate: number }): QuoteTotals {
  const subtotal = lineTotals.reduce((a, b) => a + b, 0)
  const disc = discountAmount(subtotal, discount)
  const taxable = subtotal - disc
  const vatAmount = vat.enabled ? Math.round((taxable * vat.rate) / 100) : 0
  return { subtotal, discount: disc, taxable, vat: vatAmount, total: taxable + vatAmount }
}
