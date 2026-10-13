import { createPortal } from 'react-dom'
import { cn } from '@/lib/utils'
import { dateFa, formatToman, STATUS_LABEL } from '@/lib/quote'
import type { QuoteSheetData, QuoteTemplate } from '@/types/quotes'
import { toFa } from '@/utils/format'

const SIZE = { portrait: 'w-[148mm] min-h-[210mm]', landscape: 'w-[210mm] min-h-[148mm]' } as const

/**
 * The A5 sheet. Pure presentation: the team preview, the printed paper and the customer's public page all render this.
 * Colors are fixed (not theme tokens) on purpose, so the paper looks the same on every screen and printer.
 */
export function QuoteSheet({ quote, template, className }: { quote: QuoteSheetData; template: QuoteTemplate; className?: string }) {
  const t = template
  const stamp = quote.status === 'accepted' || quote.status === 'rejected' || quote.status === 'expired'
  return (
    <article
      dir="rtl"
      lang="fa"
      aria-label={`پیش‌فاکتور ${quote.number}`}
      className={cn('quote-sheet relative mx-auto flex max-w-full flex-col gap-4 bg-white p-[8mm] text-[11px] leading-[1.7] text-[#191C18] shadow-sm', SIZE[t.orientation], className)}
    >
      <header className="flex items-start justify-between gap-4 border-b-2 border-[#1F3D2E] pb-3">
        <div className="flex items-center gap-3">
          {t.brand.logo && <img src={t.brand.logo} alt="" className="size-12 object-contain" />}
          <div className="flex flex-col leading-tight">
            <span className="text-[20px] font-bold tracking-[0.18em] text-[#1F3D2E]">{t.brand.title}</span>
            <span className="text-[10px] text-[#80857D]">{t.brand.subtitle}</span>
          </div>
        </div>
        <dl className="grid grid-cols-[auto_auto] gap-x-3 gap-y-0.5 text-[10.5px]">
          <dt className="text-[#80857D]">پیش‌فاکتور</dt>
          <dd className="font-bold" dir="ltr">{toFa(quote.number)}</dd>
          <dt className="text-[#80857D]">تاریخ صدور</dt>
          <dd className="font-semibold">{dateFa(quote.issuedAt)}</dd>
          <dt className="text-[#80857D]">اعتبار تا</dt>
          <dd className="font-semibold">{dateFa(quote.validUntil)}</dd>
        </dl>
      </header>

      <section className="grid grid-cols-2 gap-3 rounded-[6px] bg-[#F6F4EE] p-3 text-[10.5px]">
        <div className="flex flex-col gap-0.5">
          <span className="text-[#80857D]">خریدار</span>
          <span className="text-[12px] font-bold">{quote.customer.name}</span>
          <span dir="ltr" className="w-fit">{toFa(quote.customer.phone)}</span>
        </div>
        <div className="flex flex-col gap-0.5">
          <span className="text-[#80857D]">فروشنده</span>
          <span className="text-[12px] font-bold">{t.seller.name}</span>
          {t.seller.phone && <span dir="ltr" className="w-fit">{toFa(t.seller.phone)}</span>}
          {t.seller.address && <span>{t.seller.address}</span>}
          {t.seller.economicCode && <span>کد اقتصادی: {toFa(t.seller.economicCode)}</span>}
        </div>
      </section>

      <table className="w-full border-collapse text-[10.5px]">
        <thead>
          <tr className="bg-[#1F3D2E] text-white">
            <th className="w-6 px-1.5 py-1.5 text-center font-semibold">#</th>
            <th className="px-1.5 py-1.5 text-start font-semibold">کالا</th>
            <th className="w-9 px-1.5 py-1.5 text-center font-semibold">تعداد</th>
            <th className="w-[22mm] px-1.5 py-1.5 text-end font-semibold">قیمت واحد</th>
            <th className="w-[24mm] px-1.5 py-1.5 text-end font-semibold">جمع (تومان)</th>
          </tr>
        </thead>
        <tbody>
          {quote.lines.map((l, i) => (
            <tr key={l.id} className="break-inside-avoid border-b border-[#E4E1D8] align-top">
              <td className="px-1.5 py-2 text-center text-[#80857D]">{toFa(i + 1)}</td>
              <td className="px-1.5 py-2">
                <div className="flex gap-2">
                  {t.showImages && l.image && <img src={l.image} alt="" className="size-11 shrink-0 rounded-[4px] object-cover" />}
                  <div className="flex min-w-0 flex-col">
                    <span className="text-[11.5px] font-bold">{l.name}</span>
                    {t.showSku && l.sku && <span dir="ltr" className="w-fit text-[9.5px] text-[#80857D]">{l.sku}</span>}
                    {t.showFabric && l.fabric && (
                      <span className="flex items-center gap-1 text-[10px] text-[#4B5148]">
                        {l.fabric.hex && <i className="inline-block size-2.5 rounded-full border border-black/10" style={{ backgroundColor: l.fabric.hex }} />}
                        پارچه: {l.fabric.name}
                        {l.fabric.mode === 'per-meter' ? ` · ${toFa(l.fabric.meters ?? 0)} متر × ${formatToman((l.fabric.pricePerMeter ?? 0))}` : ''}
                        {l.fabricAmount > 0 && ` = ${formatToman(l.fabricAmount)}`}
                      </span>
                    )}
                    {l.note && <span className="text-[10px] text-[#4B5148]">{l.note}</span>}
                  </div>
                </div>
              </td>
              <td className="px-1.5 py-2 text-center">{toFa(l.qty)}</td>
              <td className="px-1.5 py-2 text-end">{formatToman(l.unitPrice)}</td>
              <td className="px-1.5 py-2 text-end font-bold">{formatToman(l.lineTotal)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <section className="ms-auto flex w-[62mm] break-inside-avoid flex-col gap-1 text-[10.5px]">
        <Row label="جمع کل" value={`${formatToman(quote.totals.subtotal)}`} />
        {quote.discount.enabled && quote.totals.discount > 0 && (
          <Row label={quote.discount.type === 'percent' ? `تخفیف (${toFa(quote.discount.value)}٪)` : 'تخفیف'} value={`− ${formatToman(quote.totals.discount)}`} />
        )}
        {quote.vat.enabled && <Row label={`مالیات بر ارزش افزوده (${toFa(quote.vat.rate)}٪)`} value={formatToman(quote.totals.vat)} />}
        <div className="mt-1 flex items-center justify-between rounded-[6px] bg-[#1F3D2E] px-3 py-2 text-white">
          <span className="font-semibold">مبلغ قابل پرداخت</span>
          <span className="text-[13px] font-bold">{formatToman(quote.totals.total)} <small className="text-[9px] font-normal">تومان</small></span>
        </div>
      </section>

      {(quote.delivery.date || quote.delivery.note || quote.note) && (
        <section className="flex break-inside-avoid flex-col gap-1 rounded-[6px] border border-[#E4E1D8] p-3 text-[10.5px]">
          {(quote.delivery.date || quote.delivery.note) && (
            <p><b>تحویل: </b>{quote.delivery.date ? toFa(quote.delivery.date) : ''}{quote.delivery.date && quote.delivery.note ? ' · ' : ''}{quote.delivery.note}</p>
          )}
          {quote.note && <p><b>توضیحات: </b>{quote.note}</p>}
        </section>
      )}

      {quote.terms.length > 0 && (
        <ul className="list-disc ps-4 text-[9.5px] text-[#4B5148]">
          {quote.terms.map((x, i) => <li key={i}>{x}</li>)}
        </ul>
      )}

      <div className="mt-auto grid grid-cols-2 gap-4 pt-6 text-center text-[10px] text-[#80857D]">
        <div className="border-t border-[#C9C6BC] pt-1">{t.signatures.seller}</div>
        <div className="border-t border-[#C9C6BC] pt-1">{t.signatures.customer}</div>
      </div>
      {t.footer && <p className="text-center text-[9.5px] text-[#80857D]">{t.footer}</p>}

      {stamp && (
        <span aria-hidden className="pointer-events-none absolute end-[10mm] top-[34mm] -rotate-12 rounded-[8px] border-[3px] border-current px-4 py-1 text-[22px] font-extrabold opacity-30 print:opacity-30" style={{ color: quote.status === 'accepted' ? '#1F3D2E' : quote.status === 'rejected' ? '#B3261E' : '#80857D' }}>
          {STATUS_LABEL[quote.status]}
        </span>
      )}
    </article>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-[#80857D]">{label}</span>
      <bdi dir="ltr" className="font-semibold">{value}</bdi>
    </div>
  )
}

/**
 * A copy of the sheet that exists only on paper: appended to <body> so the print stylesheet can hide everything else
 * (dialogs and sheets are portals with transforms, which break absolute positioning).
 */
export function QuotePrintCopy({ quote, template }: { quote: QuoteSheetData; template: QuoteTemplate }) {
  return createPortal(
    <div className="quote-print-root hidden">
      <QuoteSheet quote={quote} template={template} className="shadow-none" />
    </div>,
    document.body,
  )
}

/** Opens the browser's print dialog with the right paper orientation. */
export function printQuote(orientation: QuoteTemplate['orientation']) {
  let style = document.getElementById('quote-page-style')
  if (!style) {
    style = document.createElement('style')
    style.id = 'quote-page-style'
    document.head.appendChild(style)
  }
  style.textContent = `@page { size: A5 ${orientation}; margin: 0 }`
  window.print()
}
