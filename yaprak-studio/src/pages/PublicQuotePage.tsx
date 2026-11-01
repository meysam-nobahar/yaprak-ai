import { useEffect, useState } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { CircleCheck, CreditCard, FileX2, Printer, TriangleAlert } from 'lucide-react'
import { toast } from 'sonner'
import { FitSheet } from '@/components/Quotes/FitSheet'
import { QuotePrintCopy, QuoteSheet, printQuote } from '@/components/Quotes/QuoteSheet'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Spinner } from '@/components/ui/spinner'
import { dateFa, formatToman } from '@/lib/quote'
import { quotesService } from '@/services/quotes.service'
import type { PublicQuote } from '@/services/quotes.service'
import { toFa } from '@/utils/format'

/** /q/:token — what the customer sees when they open the link we sent: the A5 sheet and a print button. */
export function PublicQuotePage() {
  const { token = '' } = useParams()
  const [quote, setQuote] = useState<PublicQuote | null>(null)
  const [failed, setFailed] = useState(false)
  const [paying, setPaying] = useState<'deposit' | 'rest' | null>(null)
  const [params] = useSearchParams()
  const back = params.get('pay')

  useEffect(() => {
    document.title = 'پیش‌فاکتور | یاپراک'
    let alive = true
    quotesService.publicView(token).then((q) => { if (alive) { setQuote(q); document.title = `${q.invoice ? 'فاکتور' : 'پیش‌فاکتور'} ${toFa(q.invoice?.number ?? q.number)} | یاپراک` } }).catch(() => { if (alive) setFailed(true) })
    return () => { alive = false }
  }, [token])

  const pay = async (kind: 'deposit' | 'rest') => {
    setPaying(kind)
    try {
      window.location.href = (await quotesService.payOnline(token, kind)).url
    } catch (e) {
      setPaying(null)
      toast.error('پرداخت شروع نشد', { description: e instanceof Error ? e.message : undefined })
    }
  }

  if (failed) {
    return (
      <main dir="rtl" lang="fa" className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-canvas p-6 text-center">
        <FileX2 className="size-12 text-text-muted" aria-hidden />
        <h1 className="text-h3 font-bold">این پیش‌فاکتور پیدا نشد</h1>
        <p className="max-w-sm text-body text-text-secondary">لینک ناقص است یا پیش‌فاکتور برداشته شده. از فروشگاه بخواهید لینک تازه بفرستد.</p>
      </main>
    )
  }

  const expired = quote?.status === 'expired'
  return (
    <main dir="rtl" lang="fa" className="min-h-dvh bg-canvas px-4 py-6 sm:py-10">
      <div className="mx-auto flex max-w-[210mm] flex-col gap-4">
        {!quote && <Skeleton className="mx-auto h-[420px] w-full max-w-[148mm] rounded-lg" />}
        {quote && (
          <>
            {expired && !quote.invoice && <p role="status" className="rounded-lg bg-warning/10 p-4 text-center text-label text-warning">اعتبار این پیش‌فاکتور در {dateFa(quote.validUntil)} تمام شده است. برای قیمت روز با فروشگاه تماس بگیرید.</p>}
            {back === 'ok' && <p role="status" className="flex items-center justify-center gap-2 rounded-lg bg-success/10 p-4 text-center text-label font-semibold text-success"><CircleCheck className="size-4" aria-hidden /> پرداخت شما با موفقیت ثبت شد. سپاس از اعتماد شما.</p>}
            {back === 'failed' && <p role="alert" className="flex items-center justify-center gap-2 rounded-lg bg-error/10 p-4 text-center text-label font-semibold text-error"><TriangleAlert className="size-4" aria-hidden /> پرداخت کامل نشد. اگر مبلغی از حساب شما کم شده، طبق قانون بانکی تا ۷۲ ساعت برمی‌گردد. می‌توانید دوباره امتحان کنید.</p>}
            {quote.status !== 'draft' && !expired && (quote.payment.deposit > 0 || quote.payment.paid > 0) && (
              <section aria-label="پرداخت" className="flex flex-col gap-3 rounded-xl border border-border-soft bg-surface p-4">
                <dl className="grid grid-cols-3 gap-2 text-center">
                  {([['جمع', quote.totals.total], ['پرداخت‌شده', quote.payment.paid], ['باقی‌مانده', quote.payment.remaining]] as const).map(([l, v]) => (
                    <div key={l}><dt className="text-caption text-text-muted">{l}</dt><dd className="text-body font-bold">{formatToman(v)} <span className="text-caption font-normal text-text-muted">تومان</span></dd></div>
                  ))}
                </dl>
                {quote.payment.depositRemaining > 0 && <p className="text-center text-label">بیعانهٔ این سفارش {formatToman(quote.payment.deposit)} تومان ({toFa(quote.depositPercent ?? 0)}٪) است.</p>}
                {quote.payOnline && quote.payment.remaining > 0 && (
                  <div className="flex flex-wrap justify-center gap-2">
                    {quote.payment.depositRemaining > 0 && <Button size="lg" disabled={paying !== null} onClick={() => void pay('deposit')}>{paying === 'deposit' ? <Spinner data-icon="inline-start" /> : <CreditCard data-icon="inline-start" aria-hidden />} پرداخت بیعانه · {formatToman(quote.payment.depositRemaining)} تومان</Button>}
                    <Button size="lg" variant={quote.payment.depositRemaining > 0 ? 'outline' : 'default'} disabled={paying !== null} onClick={() => void pay('rest')}>{paying === 'rest' ? <Spinner data-icon="inline-start" /> : <CreditCard data-icon="inline-start" aria-hidden />} پرداخت {quote.payment.paid > 0 ? 'باقی‌مانده' : 'کل مبلغ'} · {formatToman(quote.payment.remaining)} تومان</Button>
                  </div>
                )}
                {!quote.payOnline && quote.payment.remaining > 0 && <p className="text-center text-caption text-text-muted">برای پرداخت با فروشگاه هماهنگ کنید{quote.template.seller.phone ? ' (' + toFa(quote.template.seller.phone) + ')' : ''}.</p>}
              </section>
            )}
            <div className="pb-2">
              <FitSheet><QuoteSheet quote={quote} template={quote.template} className="max-w-none" /></FitSheet>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <Button size="lg" onClick={() => printQuote(quote.template.orientation)}><Printer data-icon="inline-start" aria-hidden /> چاپ یا ذخیره PDF</Button>
              {quote.template.seller.phone && <Button size="lg" variant="outline" asChild><a href={`tel:${quote.template.seller.phone}`}>تماس با {toFa(quote.template.seller.phone)}</a></Button>}
            </div>
            <QuotePrintCopy quote={quote} template={quote.template} />
          </>
        )}
      </div>
    </main>
  )
}
