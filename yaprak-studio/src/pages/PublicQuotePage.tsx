import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { FileX2, Printer } from 'lucide-react'
import { QuotePrintCopy, QuoteSheet, printQuote } from '@/components/Quotes/QuoteSheet'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { dateFa } from '@/lib/quote'
import { quotesService } from '@/services/quotes.service'
import type { PublicQuote } from '@/services/quotes.service'
import { toFa } from '@/utils/format'

/** /q/:token — what the customer sees when they open the link we sent: the A5 sheet and a print button. */
export function PublicQuotePage() {
  const { token = '' } = useParams()
  const [quote, setQuote] = useState<PublicQuote | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    document.title = 'پیش‌فاکتور | یاپراک'
    let alive = true
    quotesService.publicView(token).then((q) => { if (alive) setQuote(q) }).catch(() => { if (alive) setFailed(true) })
    return () => { alive = false }
  }, [token])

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
            {expired && <p role="status" className="rounded-lg bg-warning/10 p-4 text-center text-label text-warning">اعتبار این پیش‌فاکتور در {dateFa(quote.validUntil)} تمام شده است. برای قیمت روز با فروشگاه تماس بگیرید.</p>}
            <div className="overflow-x-auto pb-2">
              <QuoteSheet quote={quote} template={quote.template} />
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
