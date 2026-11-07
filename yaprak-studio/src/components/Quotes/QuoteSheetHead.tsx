import { cn } from '@/lib/utils'
import { dateFa, docTitle, formatToman, SALE_TYPE_LABEL, STATUS_LABEL, toToman } from '@/lib/quote'
import { numberToWords } from '@/lib/numberWords'
import type { QuoteSheetData, QuoteTemplate } from '@/types/quotes'
import { toFa } from '@/utils/format'

export const SIZE = { portrait: 'w-[148mm] min-h-[210mm]', landscape: 'w-[210mm] min-h-[148mm]' } as const

/** A label with its value; nothing is printed when there is no value. */
export function Fact({ label, value, ltr }: { label: string; value?: string | null; ltr?: boolean }) {
  if (!value) return null
  return (
    <div className="flex gap-1.5">
      <dt className="shrink-0 text-text-muted">{label}:</dt>
      <dd className={cn('min-w-0 break-words font-semibold', ltr && 'w-fit')} dir={ltr ? 'ltr' : undefined}>{value}</dd>
    </div>
  )
}

export function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-text-muted">{label}</span>
      <bdi dir="ltr" className="font-semibold">{value}</bdi>
    </div>
  )
}

/** Title, number and dates: «فاکتور فروش» with its own number and the quote it came from, or «پیش‌فاکتور» with its validity. */
export function SheetHeader({ quote, template: t }: { quote: QuoteSheetData; template: QuoteTemplate }) {
  const invoice = quote.invoice
  return (
    <header className="flex items-start justify-between gap-4 border-b-2 border-ink pb-3">
      <div className="flex items-center gap-3">
        <img src={t.brand.logo || '/images/logo.webp'} alt={t.brand.title} className="h-12 w-auto max-w-[40mm] object-contain" />
        <span className="text-[10px] text-text-muted">{t.brand.subtitle}</span>
      </div>
      <div className="flex flex-col items-end gap-1">
        <h2 className="text-[17px] font-extrabold leading-tight text-ink">{docTitle(quote)}</h2>
        <dl className="grid grid-cols-[auto_auto] gap-x-3 gap-y-0.5 text-[10.5px]">
          <dt className="text-text-muted">{invoice ? 'شمارهٔ فاکتور' : 'شماره'}</dt>
          <dd className="font-bold" dir="ltr">{toFa(invoice?.number ?? quote.number)}</dd>
          <dt className="text-text-muted">تاریخ صدور</dt>
          <dd className="font-semibold">{dateFa(invoice?.at ?? quote.issuedAt)}</dd>
          {invoice ? (
            <>
              <dt className="text-text-muted">بر اساس پیش‌فاکتور</dt>
              <dd className="font-semibold" dir="ltr">{toFa(quote.number)}</dd>
            </>
          ) : (
            <>
              <dt className="text-text-muted">اعتبار تا</dt>
              <dd className="font-semibold">{dateFa(quote.validUntil)}</dd>
            </>
          )}
        </dl>
      </div>
    </header>
  )
}

/** Both parties, with the ids and addresses an invoice needs; a missing detail is simply not printed. */
export function Parties({ quote, template: t }: { quote: QuoteSheetData; template: QuoteTemplate }) {
  const b = quote.buyer
  return (
    <section className="grid grid-cols-2 gap-2.5 text-[10px]" aria-label="مشخصات طرفین">
      <div className="flex flex-col gap-1 rounded-[6px] bg-surface-soft p-2.5">
        <span className="text-[10.5px] font-bold text-ink">مشخصات فروشنده</span>
        <span className="text-[12px] font-bold">{t.seller.name}</span>
        <dl className="flex flex-col gap-0.5">
          <Fact label="شناسهٔ ملی" value={t.seller.nationalId && toFa(t.seller.nationalId)} />
          <Fact label="کد اقتصادی" value={t.seller.economicCode && toFa(t.seller.economicCode)} />
          <Fact label="شمارهٔ ثبت" value={t.seller.registrationNo && toFa(t.seller.registrationNo)} />
          <Fact label="نشانی" value={t.seller.address} />
          <Fact label="کد پستی" value={t.seller.postalCode && toFa(t.seller.postalCode)} />
          <Fact label="تلفن" value={t.seller.phone && toFa(t.seller.phone)} ltr />
        </dl>
      </div>
      <div className="flex flex-col gap-1 rounded-[6px] bg-surface-soft p-2.5">
        <span className="text-[10.5px] font-bold text-ink">مشخصات خریدار</span>
        <span className="text-[12px] font-bold">{quote.customer.name}</span>
        <dl className="flex flex-col gap-0.5">
          <Fact label="کد ملی / شناسهٔ ملی" value={b?.nationalId && toFa(b.nationalId)} />
          <Fact label="کد اقتصادی" value={b?.economicCode && toFa(b.economicCode)} />
          <Fact label="نشانی" value={b?.address} />
          <Fact label="کد پستی" value={b?.postalCode && toFa(b.postalCode)} />
          <Fact label="تلفن" value={quote.customer.phone && toFa(quote.customer.phone)} ltr />
        </dl>
      </div>
    </section>
  )
}

/** The total in words and the sale terms on one side, the sums on the other, then what was paid and what remains. */
export function Totals({ quote }: { quote: QuoteSheetData }) {
  const invoice = quote.invoice
  const pay = quote.payment
  const showReceived = Boolean(pay && (invoice || pay.paid > 0))
  return (
    <section className="flex break-inside-avoid items-start justify-between gap-4">
      <div className="flex min-w-0 flex-1 flex-col gap-1 pt-0.5 text-[10px]">
        <p><b>مبلغ به حروف: </b>{numberToWords(toToman(quote.totals.total))} تومان</p>
        <p><b>شرایط فروش: </b>{SALE_TYPE_LABEL[quote.saleType ?? 'cash']}</p>
        {(quote.delivery.date || quote.delivery.note) && <p><b>تحویل: </b>{quote.delivery.date ? toFa(quote.delivery.date) : ''}{quote.delivery.date && quote.delivery.note ? ' · ' : ''}{quote.delivery.note}</p>}
      </div>
      <div className="flex w-[62mm] shrink-0 flex-col gap-1 text-[10.5px]">
        <Row label="جمع کل" value={formatToman(quote.totals.subtotal)} />
        {quote.discount.enabled && quote.totals.discount > 0 && (
          <>
            <Row label={quote.discount.type === 'percent' ? `تخفیف (${toFa(quote.discount.value)}٪)` : 'تخفیف'} value={`− ${formatToman(quote.totals.discount)}`} />
            <Row label="مبلغ پس از تخفیف" value={formatToman(quote.totals.taxable)} />
          </>
        )}
        {quote.vat.enabled && <Row label={`مالیات بر ارزش افزوده (${toFa(quote.vat.rate)}٪)`} value={formatToman(quote.totals.vat)} />}
        <div className="mt-1 flex items-center justify-between rounded-[6px] bg-ink px-3 py-2 text-white">
          <span className="font-semibold">{invoice ? 'جمع نهایی فاکتور' : 'مبلغ قابل پرداخت'}</span>
          <span className="text-[13px] font-bold">{formatToman(quote.totals.total)} <small className="text-[9px] font-normal">تومان</small></span>
        </div>
        {showReceived && pay && (
          <>
            <Row label="دریافت‌شده" value={formatToman(pay.paid)} />
            <Row label="مانده" value={formatToman(pay.remaining)} />
          </>
        )}
      </div>
    </section>
  )
}

/** The rubber stamp across the sheet: «تسویه‌شده» for a paid invoice, or the quote's own outcome. */
export function stampOf(quote: QuoteSheetData): { text: string; color: string } | null {
  const pay = quote.payment
  const settled = Boolean(quote.invoice && pay && quote.totals.total > 0 && pay.paid >= quote.totals.total)
  if (settled) return { text: 'تسویه‌شده', color: 'var(--color-ink)' }
  if (quote.invoice) return null
  if (quote.status === 'accepted') return { text: STATUS_LABEL.accepted, color: 'var(--color-ink)' }
  if (quote.status === 'rejected') return { text: STATUS_LABEL.rejected, color: 'var(--color-error)' }
  if (quote.status === 'expired') return { text: STATUS_LABEL.expired, color: 'var(--color-text-muted)' }
  return null
}
