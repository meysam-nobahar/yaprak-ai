import { ToneBadge } from '@/components/Admin/ToneBadge'
import { formatToman, STATUS_LABEL, STATUS_TONE, dateFa } from '@/lib/quote'
import type { QuoteSummary } from '@/types/quotes'
import { toFa } from '@/utils/format'
import { cn } from '@/lib/utils'

/** Quotes as tappable rows. `showCustomer` is off inside one customer's file. */
export function QuoteList({ items, onOpen, showCustomer = true }: { items: QuoteSummary[]; onOpen: (id: string) => void; showCustomer?: boolean }) {
  return (
    <ul className="flex flex-col gap-2">
      {items.map((q) => (
        <li key={q.id}>
          <button type="button" onClick={() => onOpen(q.id)} className={cn('flex min-h-16 w-full flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border border-border-soft bg-surface p-4 text-start transition-colors hover:bg-surface-soft focus-visible:outline-2 focus-visible:outline-brand-green', q.archived && 'opacity-70')}>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="flex items-center gap-2"><bdi dir="ltr" className="w-fit text-body font-bold">{toFa(q.invoiceNumber ?? q.number)}</bdi>{q.invoiceNumber && <span className="rounded-full bg-leaf-soft px-2 py-0.5 text-caption font-semibold text-brand-ink">فاکتور</span>}{q.archived && <span className="rounded-full bg-surface-soft px-2 py-0.5 text-caption font-semibold text-text-muted">بایگانی</span>}</span>
              <span className="truncate text-caption text-text-muted">
                {showCustomer ? `${q.customer.name} · ` : ''}<bdi>{dateFa(q.issuedAt)}</bdi> · <bdi>{toFa(q.lines)} ردیف</bdi>{q.invoiceNumber && <> · از <bdi dir="ltr">{toFa(q.number)}</bdi></>} · {q.createdBy}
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
