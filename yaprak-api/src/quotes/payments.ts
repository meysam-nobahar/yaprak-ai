import { randomUUID } from 'node:crypto'
import type { Db } from '../db/store'
import { badRequest, conflict, notFound } from '../lib/errors'
import { pushHistory } from '../routes/crm'
import { paymentSummary } from './paysummary'
import { changeStatus, effectiveStatus } from './service'
import type { Quote, QuotePayment } from './types'

export { depositOf, paymentSummary } from './paysummary'
export type { PaymentSummary } from './paysummary'

export const METHOD_LABEL: Record<QuotePayment['method'], string> = { cash: 'نقد', card: 'کارت‌خوان', transfer: 'کارت به کارت / حواله', cheque: 'چک', gateway: 'درگاه پرداخت' }

/** A quote that can take money: sent or accepted and still valid. Drafts, rejected and expired ones cannot. */
export function assertPayable(q: Quote) {
  const st = effectiveStatus(q)
  if (st !== 'sent' && st !== 'viewed' && st !== 'accepted') throw conflict('QUOTE_STATE', 'این پیش‌فاکتور در وضعیتی نیست که پرداخت بگیرد (باید ارسال یا پذیرفته شده و معتبر باشد).')
  if (q.totals.total <= 0) throw badRequest('NO_TOTAL', 'جمع این پیش‌فاکتور صفر است.')
}

export interface NewPayment {
  amount: number
  method: QuotePayment['method']
  ref?: string
  note?: string
  /** ISO time the money arrived; now when omitted. */
  at?: string
}

/** The team records money that arrived outside the site (cash, card reader, transfer, cheque). */
export function addManualPayment(db: Db, q: Quote, input: NewPayment, by: string): Quote {
  assertPayable(q)
  const { remaining } = paymentSummary(q)
  if (input.amount > remaining) throw badRequest('OVERPAID', 'مبلغ از باقی‌ماندهٔ پیش‌فاکتور بیشتر است.')
  const payment: QuotePayment = { id: `pay-${randomUUID().slice(0, 8)}`, amount: input.amount, method: input.method, status: 'paid', at: input.at ?? new Date().toISOString(), by, ...(input.ref ? { ref: input.ref } : {}), ...(input.note ? { note: input.note } : {}) }
  return settle(db, q, payment, by)
}

/** Stores a finished payment and moves the quote and customer along: a first payment counts as the customer's acceptance. */
export function settle(db: Db, q: Quote, payment: QuotePayment, by: string): Quote {
  const saved = db.quotes.upsert({ ...q, payments: [...(q.payments ?? []).filter((p) => p.id !== payment.id), payment], updatedAt: new Date().toISOString() })
  const sum = paymentSummary(saved)
  pushHistory(db, q.customerId, { kind: 'quote', text: `${(payment.amount / 10).toLocaleString('fa-IR')} تومان بابت ${q.number} دریافت شد (${METHOD_LABEL[payment.method]})${sum.state === 'paid' ? ' · تسویه کامل' : ''}`, by })
  const st = effectiveStatus(saved)
  return st === 'sent' || st === 'viewed' ? changeStatus(db, saved, 'accepted', by) : saved
}

/** Cancels a recorded payment (a wrong amount, a bounced cheque). It stays in the list, marked void, for the accounts. */
export function voidPayment(db: Db, q: Quote, paymentId: string, reason: string, by: string): Quote {
  const p = (q.payments ?? []).find((x) => x.id === paymentId)
  if (!p) throw notFound('پرداخت پیدا نشد.')
  if (p.status !== 'paid') throw badRequest('NOT_PAID', 'فقط پرداخت ثبت‌شده باطل می‌شود.')
  const saved = db.quotes.upsert({ ...q, payments: (q.payments ?? []).map((x) => (x.id === paymentId ? { ...x, status: 'void' as const, voidReason: reason, voidedBy: by } : x)), updatedAt: new Date().toISOString() })
  pushHistory(db, q.customerId, { kind: 'quote', text: `پرداخت ${(p.amount / 10).toLocaleString('fa-IR')} تومانی ${q.number} باطل شد: ${reason}`, by })
  return saved
}
