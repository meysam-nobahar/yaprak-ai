/** Quotes (پیش‌فاکتور). Money is always an integer number of rial; screens show toman (rial / 10). */

export const QUOTE_STATUSES = ['draft', 'sent', 'viewed', 'accepted', 'rejected', 'expired'] as const
export type QuoteStatus = (typeof QUOTE_STATUSES)[number]

export interface QuoteFabric {
  fabricId?: string
  name: string
  hex?: string
  /** per-meter: pricePerMeter × meters. total: one price for the fabric of the whole line. */
  mode: 'per-meter' | 'total'
  pricePerMeter?: number
  meters?: number
  total?: number
}

export interface QuoteLine {
  id: string
  /** Set when the line was picked from the catalog; the name, SKU and image below are a copy taken at that moment. */
  productId?: string
  name: string
  sku?: string
  image?: string
  note?: string
  qty: number
  /** Unit of measure printed in the invoice's own column: عدد، دست، متر… */
  unit?: string
  /** Price of one unit, without fabric. */
  unitPrice: number
  fabric?: QuoteFabric
  /** Filled by the server: qty × unitPrice + fabric amount. */
  lineTotal: number
  fabricAmount: number
}

export interface QuoteDiscount {
  enabled: boolean
  type: 'percent' | 'amount'
  /** percent: 0–100. amount: rial. */
  value: number
}

export interface QuoteTotals {
  subtotal: number
  discount: number
  taxable: number
  vat: number
  total: number
}

/** Who buys, as an invoice needs it. All optional: a retail customer often gives only a name and a phone. */
export interface QuoteBuyer {
  /** National id (کد ملی) of a person, or the company's national id (شناسه ملی). */
  nationalId?: string
  /** Economic code (کد اقتصادی). */
  economicCode?: string
  address?: string
  postalCode?: string
}

/** Money received against a quote. Amounts are rial. */
export interface QuotePayment {
  id: string
  amount: number
  method: 'cash' | 'card' | 'transfer' | 'cheque' | 'gateway'
  /** pending: sent to the bank page, not confirmed yet. paid: money arrived. failed: the customer did not complete it. void: cancelled by the team. */
  status: 'pending' | 'paid' | 'failed' | 'void'
  at: string
  /** Team member who recorded it, or "درگاه" for an online payment. */
  by: string
  /** Receipt, tracking or cheque number. */
  ref?: string
  note?: string
  /** Gateway: the bank-page id and the masked card. */
  authority?: string
  cardPan?: string
  voidReason?: string
  voidedBy?: string
}

/** A payment promised for a future date (an instalment). Amount is rial; reminders fire before `dueAt`. */
export interface ScheduledPayment {
  id: string
  amount: number
  /** ISO moment the money is due. */
  dueAt: string
  note?: string
  status: 'pending' | 'paid'
  createdBy: string
  createdAt: string
  /** Reminder offsets (minutes before dueAt; 0 = at the due time) already sent to the team, so none repeats. */
  notified?: number[]
  /** When the customer was last sent this instalment (SMS or WhatsApp). */
  sentAt?: string
  paidAt?: string
}

export interface Quote {
  id: string
  /** PF-1405-0001 */
  number: string
  customerId: string
  /** Name and phone as they were when the quote was written (the print must not change if the customer is edited). */
  customer: { name: string; phone: string }
  status: QuoteStatus
  lines: QuoteLine[]
  discount: QuoteDiscount
  vat: { enabled: boolean; rate: number }
  totals: QuoteTotals
  issuedAt: string
  validDays: number
  validUntil: string
  delivery: { /** Jalali "1405/08/01" */ date?: string; note?: string }
  note?: string
  terms: string[]
  /** Unguessable id of the public page /q/:token. */
  token: string
  createdBy: { id: string; name: string }
  createdAt: string
  updatedAt: string
  sentAt?: string
  viewedAt?: string
  decidedAt?: string
  /** How many times the lines or prices were changed after the first save. */
  revision: number
  /** Share of the total asked up front (1–100). */
  depositPercent?: number
  payments?: QuotePayment[]
  /** Future payments the customer agreed to, with due dates. */
  schedule?: ScheduledPayment[]
  buyer?: QuoteBuyer
  /** How the sale is paid: cash (نقدی) or on credit / by instalments (غیرنقدی). Printed on the invoice. */
  saleType?: 'cash' | 'credit'
  /** Set once the quote became a sales invoice: from then on it is locked (no edits, no going back, no delete). */
  invoice?: { number: string; at: string; by: string }
  /** Hidden from the list (kept for the record); can be brought back. */
  archived?: boolean
}

/** How the A5 sheet looks. Versioned so an old saved template can be upgraded when the layout grows. */
export interface QuoteTemplate {
  version: 1
  paper: 'A5'
  orientation: 'portrait' | 'landscape'
  brand: { title: string; subtitle: string; logo?: string }
  seller: { name: string; phone: string; address: string; economicCode?: string; nationalId?: string; registrationNo?: string; postalCode?: string }
  showImages: boolean
  showFabric: boolean
  showSku: boolean
  signatures: { seller: string; customer: string }
  footer: string
}

export interface QuoteSettings {
  id: 'default'
  template: QuoteTemplate
  defaults: { validDays: number; vatEnabled: boolean; vatRate: number; terms: string[] }
  updatedAt: string
}

export const DEFAULT_TEMPLATE: QuoteTemplate = {
  version: 1,
  paper: 'A5',
  orientation: 'portrait',
  brand: { title: 'YAPRAK', subtitle: 'مبلمان و طراحی داخلی' },
  seller: { name: 'یاپراک', phone: '', address: '' },
  showImages: true,
  showFabric: true,
  showSku: true,
  signatures: { seller: 'مهر و امضای فروشنده', customer: 'امضای خریدار' },
  footer: 'این پیش‌فاکتور فقط تا تاریخ اعتبار درج‌شده معتبر است.',
}

export const DEFAULT_QUOTE_SETTINGS = (): QuoteSettings => ({
  id: 'default',
  template: structuredClone(DEFAULT_TEMPLATE),
  defaults: {
    validDays: 7,
    vatEnabled: false,
    vatRate: 10,
    terms: ['قیمت‌ها به تومان و بر اساس کالا و پارچه‌ی انتخاب‌شده است.', 'تغییر پارچه یا ابعاد، قیمت را تغییر می‌دهد.'],
  },
  updatedAt: new Date(0).toISOString(),
})
