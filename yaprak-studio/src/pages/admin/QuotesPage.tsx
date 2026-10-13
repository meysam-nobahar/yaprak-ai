import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { FileText, Search } from 'lucide-react'
import { AdminPage } from '@/components/Admin/AdminPage'
import { QuoteList } from '@/components/Quotes/QuoteList'
import { QuoteViewer } from '@/components/Quotes/QuoteViewer'
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { API_ENABLED } from '@/lib/api'
import { STATUS_LABEL, formatToman } from '@/lib/quote'
import { quotesService } from '@/services/quotes.service'
import { QUOTE_STATUSES } from '@/types/quotes'
import type { QuoteSummary } from '@/types/quotes'
import { toFa } from '@/utils/format'

const FILTERS = ['all', ...QUOTE_STATUSES] as const

/** All quotes of the shop. New ones are written from a customer's file («پیش‌فاکتور» tab). */
export function QuotesPage() {
  const [params, setParams] = useSearchParams()
  const openId = params.get('q')
  const [status, setStatus] = useState<(typeof FILTERS)[number]>('all')
  const [query, setQuery] = useState('')
  const [items, setItems] = useState<QuoteSummary[] | null>(null)
  const [failed, setFailed] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      setItems(await quotesService.list({ status: status === 'all' ? undefined : status, query: query.trim() || undefined }))
      setFailed(null)
    } catch (e) {
      setFailed(e instanceof Error ? e.message : 'فهرست دریافت نشد.')
    }
  }, [status, query])

  useEffect(() => {
    const t = setTimeout(() => void load(), 200)
    return () => clearTimeout(t)
  }, [load])

  const open = (id: string | null) => setParams(id ? { q: id } : {}, { replace: true })
  const sum = items?.filter((q) => q.status === 'accepted').reduce((a, q) => a + q.total, 0) ?? 0

  return (
    <AdminPage title="پیش‌فاکتورها" description="همه‌ی پیش‌فاکتورهای فروشگاه؛ برای نوشتن تازه، از پرونده‌ی مشتری شروع کنید.">
      {!API_ENABLED && <p className="rounded-lg bg-surface-soft p-4 text-label text-text-secondary">پیش‌فاکتور فقط وقتی برنامه به سرور وصل است کار می‌کند.</p>}
      <div className="flex flex-col gap-3">
        <div className="relative max-w-md">
          <Search className="pointer-events-none absolute start-4 top-1/2 size-[18px] -translate-y-1/2 text-text-muted" aria-hidden />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="شماره، نام یا موبایل…" className="h-12 ps-11" aria-label="جستجوی پیش‌فاکتور" />
        </div>
        <ToggleGroup type="single" value={status} onValueChange={(v) => v && setStatus(v as typeof status)} aria-label="وضعیت" className="flex-wrap justify-start gap-2">
          {FILTERS.map((s) => <ToggleGroupItem key={s} value={s} variant="outline" className="h-10 rounded-full px-4">{s === 'all' ? 'همه' : STATUS_LABEL[s]}</ToggleGroupItem>)}
        </ToggleGroup>
      </div>

      {failed && <p role="alert" className="rounded-lg bg-error/10 p-4 text-label text-error">{failed}</p>}
      {items === null && !failed && <Skeleton className="h-40 rounded-lg" />}
      {items && items.length === 0 && (
        <Empty className="rounded-lg border border-dashed border-border py-12">
          <EmptyHeader>
            <EmptyMedia variant="icon"><FileText aria-hidden /></EmptyMedia>
            <EmptyTitle>پیش‌فاکتوری پیدا نشد</EmptyTitle>
            <EmptyDescription>پیش‌فاکتور تازه را از پرونده‌ی هر مشتری، تب «پیش‌فاکتور» بسازید.</EmptyDescription>
          </EmptyHeader>
        </Empty>
      )}
      {items && items.length > 0 && (
        <>
          <p className="text-label text-text-secondary">{toFa(items.length)} پیش‌فاکتور{sum > 0 ? ` · پذیرفته‌شده‌ها: ${formatToman(sum)} تومان` : ''}</p>
          <QuoteList items={items} onOpen={open} />
        </>
      )}

      <QuoteViewer quoteId={openId} onClose={() => open(null)} onChanged={() => void load()} onOpen={open} />
    </AdminPage>
  )
}
