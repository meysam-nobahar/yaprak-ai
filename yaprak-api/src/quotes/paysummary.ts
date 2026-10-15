import type { Quote } from './types'

export interface PaymentSummary {
  /** Sum of payments that really arrived. */
  paid: number
  /** Total minus paid (never negative). */
  remaining: number
  /** The deposit the quote asks for, in rial (0 when none). */
  deposit: number
  /** Deposit still to pay. */
  depositRemaining: number
  state: 'none' | 'partial' | 'paid'
}

export const depositOf = (q: Pick<Quote, 'totals' | 'depositPercent'>): number => (q.depositPercent ? Math.round((q.totals.total * q.depositPercent) / 100) : 0)

export function paymentSummary(q: Pick<Quote, 'totals' | 'depositPercent' | 'payments'>): PaymentSummary {
  const paid = (q.payments ?? []).filter((p) => p.status === 'paid').reduce((a, p) => a + p.amount, 0)
  const deposit = depositOf(q)
  return { paid, remaining: Math.max(0, q.totals.total - paid), deposit, depositRemaining: Math.max(0, deposit - paid), state: paid <= 0 ? 'none' : paid >= q.totals.total ? 'paid' : 'partial' }
}
