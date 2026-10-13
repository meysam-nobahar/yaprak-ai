import { useCallback, useEffect, useState } from 'react'
import { FilePlus2, FileText } from 'lucide-react'
import { QuoteEditor } from '@/components/Quotes/QuoteEditor'
import { QuoteList } from '@/components/Quotes/QuoteList'
import { QuoteViewer } from '@/components/Quotes/QuoteViewer'
import { Button } from '@/components/ui/button'
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty'
import { Skeleton } from '@/components/ui/skeleton'
import { API_ENABLED } from '@/lib/api'
import { quotesService } from '@/services/quotes.service'
import type { QuoteSummary } from '@/types/quotes'

/** The «پیش‌فاکتور» tab in a customer's file: their quotes and a button for a new one. */
export function CustomerQuotes({ customer, onChanged }: { customer: { id: string; name: string; phone: string }; onChanged?: () => void }) {
  const [items, setItems] = useState<QuoteSummary[] | null>(null)
  const [failed, setFailed] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [openId, setOpenId] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      setItems(await quotesService.list({ customerId: customer.id }))
      setFailed(null)
    } catch (e) {
      setFailed(e instanceof Error ? e.message : 'فهرست دریافت نشد.')
    }
  }, [customer.id])

  useEffect(() => { void load() }, [load])

  if (!API_ENABLED) return <p className="rounded-lg bg-surface-soft p-4 text-label text-text-secondary">پیش‌فاکتور فقط وقتی برنامه به سرور وصل است کار می‌کند.</p>

  return (
    <div className="flex flex-col gap-4">
      <Button onClick={() => setCreating(true)} className="w-full sm:w-fit"><FilePlus2 data-icon="inline-start" aria-hidden /> پیش‌فاکتور تازه</Button>
      {failed && <p role="alert" className="rounded-lg bg-error/10 p-4 text-label text-error">{failed}</p>}
      {items === null && !failed && <Skeleton className="h-24 rounded-lg" />}
      {items?.length === 0 && (
        <Empty className="rounded-lg border border-dashed border-border py-10">
          <EmptyHeader>
            <EmptyMedia variant="icon"><FileText aria-hidden /></EmptyMedia>
            <EmptyTitle>هنوز پیش‌فاکتوری نیست</EmptyTitle>
            <EmptyDescription>برای این مشتری اولین پیش‌فاکتور را بنویسید؛ قیمت‌ها را خودتان وارد می‌کنید.</EmptyDescription>
          </EmptyHeader>
        </Empty>
      )}
      {items && items.length > 0 && <QuoteList items={items} onOpen={setOpenId} showCustomer={false} />}

      <QuoteEditor open={creating} onOpenChange={setCreating} customer={customer} onSaved={(q) => { void load(); onChanged?.(); setOpenId(q.id) }} />
      <QuoteViewer quoteId={openId} onClose={() => setOpenId(null)} onChanged={() => { void load(); onChanged?.() }} onOpen={setOpenId} />
    </div>
  )
}
