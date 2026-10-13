import { ToneBadge } from '@/components/Admin/ToneBadge'
import { formatToman, STATUS_LABEL, STATUS_TONE, dateFa } from '@/lib/quote'
import type { QuoteSummary } from '@/types/quotes'
import { toFa } from '@/utils/format'

/** Quotes as tappable rows. `showCustomer` is off inside one customer's file. */
export function QuoteList({ items, onOpen, showCustomer = true }: { items: QuoteSummary[]; onOpen: (id: string) => void; showCustomer?: boolean }) {
  return (
    <ul className="flex flex-col gap-2">
      {items.map((q) => (
        <li key={q.id}>
          <button type="button" onClick={() => onOpen(q.id)} className="flex min-h-16 w-full flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border border-border-soft bg-surface p-4 text-start transition-colors hover:bg-surface-soft focus-visible:outline-2 focus-visible:outline-brand-green">
            <span className="flex min-w-0 flex-1 flex-col">
              <bdi dir="ltr" className="w-fit text-body font-bold">{toFa(q.number)}</bdi>
              <span className="truncate text-caption text-text-muted">
                {showCustomer ? `${q.customer.name} · ` : ''}{dateFa(q.issuedAt)} · {toFa(q.lines)} ردیف · {q.createdBy}
              </span>
            </span>
            <span className="flex items-center gap-3">
              <span className="text-label font-bold">{formatToman(q.total)} <small className="font-normal text-text-muted">تومان</small></span>
              <ToneBadge tone={STATUS_TONE[q.status]}>{STATUS_LABEL[q.status]}</ToneBadge>
            </span>
          </button>
        </li>
      ))}
    </ul>
  )
}
