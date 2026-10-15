/** Quotes (پیش‌فاکتور). Mirrors yaprak-api/src/quotes/types.ts. Money is an integer number of rial; screens show toman. */

export const QUOTE_STATUSES = ['draft', 'sent', 'viewed', 'accepted', 'rejected', 'expired'] as const
export type QuoteStatus = (typeof QUOTE_STATUSES)[number]

export interface QuoteFabric {
  fabricId?: string
  name: string
  hex?: string
  mode: 'per-meter' | 'total'
  pricePerMeter?: number
  meters?: number
  total?: number
}

export interface QuoteLine {
  id: string
  productId?: string
  name: string
  sku?: string
  image?: string
  note?: string
  qty: number
  unitPrice: number
  fabric?: QuoteFabric
  lineTotal: number
  fabricAmount: number
}

export interface QuoteDiscount {
  enabled: boolean
  type: 'percent' | 'amount'
  value: number
}

export interface QuoteTotals {
  subtotal: number
  discount: number
  taxable: number
  vat: number
  total: number
}

export interface QuoteTemplate {
  version: 1
  paper: 'A5'
  orientation: 'portrait' | 'landscape'
  brand: { title: string; subtitle: string; logo?: string }
  seller: { name: string; phone: string; address: string; economicCode?: string }
  showImages: boolean
  showFabric: boolean
  showSku: boolean
  signatures: { seller: string; customer: string }
  footer: string
}

export interface QuoteSettings {
  template: QuoteTemplate
  defaults: { validDays: number; vatEnabled: boolean; vatRate: number; terms: string[] }
}

/** What the sheet prints; the team's full quote and the customer's public page both have this shape. */
export interface QuoteSheetData {
  number: string
  customer: { name: string; phone: string }
  status: QuoteStatus
  lines: QuoteLine[]
  discount: QuoteDiscount
  vat: { enabled: boolean; rate: number }
  totals: QuoteTotals
  issuedAt: string
  validUntil: string
  delivery: { date?: string; note?: string }
  note?: string
  terms: string[]
}

export type PaymentMethod = 'cash' | 'card' | 'transfer' | 'cheque' | 'gateway'
export const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = { cash: 'نقد', card: 'کارت‌خوان', transfer: 'کارت به کارت / حواله', cheque: 'چک', gateway: 'درگاه آنلاین' }

export interface QuotePayment {
  id: string
  amount: number
  method: PaymentMethod
  status: 'pending' | 'paid' | 'failed' | 'void'
  at: string
  by: string
  ref?: string
  note?: string
  cardPan?: string
  voidReason?: string
}

/** Computed by the server from the payments. Rial. */
export interface PaymentInfo {
  paid: number
  remaining: number
  deposit: number
  depositRemaining: number
  state: 'none' | 'partial' | 'paid'
}

export interface Quote extends QuoteSheetData {
  id: string
  customerId: string
  validDays: number
  token: string
  createdBy: { id: string; name: string }
  createdAt: string
  updatedAt: string
  sentAt?: string
  viewedAt?: string
  decidedAt?: string
  revision: number
  depositPercent?: number
  payments?: QuotePayment[]
  payment?: PaymentInfo
}

export interface QuoteSummary {
  id: string
  number: string
  customerId: string
  customer: { name: string; phone: string }
  status: QuoteStatus
  total: number
  lines: number
  issuedAt: string
  validUntil: string
  createdBy: string
  updatedAt: string
  paid?: number
}

/** The body the editor sends (the server computes every total again). */
export interface QuoteInput {
  lines: {
    productId?: string
    name?: string
    sku?: string
    image?: string
    note?: string
    qty: number
    unitPrice: number
    fabric?: QuoteFabric
  }[]
  discount: QuoteDiscount
  vat?: { enabled: boolean; rate: number }
  validDays?: number
  delivery: { date?: string; note?: string }
  note?: string
  terms?: string[]
  /** Share of the total asked up front (1–100). */
  depositPercent?: number
}
