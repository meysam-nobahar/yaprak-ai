import { createPortal } from 'react-dom'
import { cn } from '@/lib/utils'
import { docTitle, formatToman } from '@/lib/quote'
import { Parties, SIZE, SheetHeader, Totals, stampOf } from '@/components/Quotes/QuoteSheetHead'
import type { QuoteSheetData, QuoteTemplate } from '@/types/quotes'
import { toFa } from '@/utils/format'

/**
 * The A5 sheet: a quote until it is converted, then a sales invoice with the parts an invoice needs (both parties' ids and
 * addresses, units, the total in words, the sale terms, what was paid and what remains, signatures).
 * Pure presentation: the team preview, the printed paper and the customer's public page all render this.
 * Colors are fixed (not theme tokens) on purpose, so the paper looks the same on every screen and printer.
 */
export function QuoteSheet({ quote, template, className }: { quote: QuoteSheetData; template: QuoteTemplate; className?: string }) {
  const t = template
  const invoice = quote.invoice
  const stamp = stampOf(quote)
  return (
    <article
      dir="rtl"
      lang="fa"
      aria-label={`${docTitle(quote)} ${invoice?.number ?? quote.number}`}
      className={cn('quote-sheet relative mx-auto flex max-w-full flex-col gap-3.5 bg-white p-[8mm] text-[11px] leading-[1.7] text-text-primary shadow-sm', SIZE[t.orientation], className)}
    >
      <SheetHeader quote={quote} template={t} />
      <Parties quote={quote} template={t} />

      <table className="w-full border-collapse text-[10.5px]">
        <thead>
          <tr className="bg-ink text-white">
            <th className="w-7 px-1.5 py-1.5 text-center font-semibold">ردیف</th>
            <th className="px-1.5 py-1.5 text-start font-semibold">شرح کالا</th>
            <th className="w-9 px-1.5 py-1.5 text-center font-semibold">تعداد</th>
            <th className="w-10 px-1.5 py-1.5 text-center font-semibold">واحد</th>
            <th className="w-[22mm] px-1.5 py-1.5 text-end font-semibold">قیمت واحد</th>
            <th className="w-[24mm] px-1.5 py-1.5 text-end font-semibold">مبلغ (تومان)</th>
          </tr>
        </thead>
        <tbody>
          {quote.lines.map((l, i) => (
            <tr key={l.id} className="break-inside-avoid border-b border-border-default align-top">
              <td className="px-1.5 py-2 text-center text-text-muted">{toFa(i + 1)}</td>
              <td className="px-1.5 py-2">
                <div className="flex gap-2">
                  {t.showImages && l.image && <img src={l.image} alt="" className="size-11 shrink-0 rounded-[4px] object-cover" />}
                  <div className="flex min-w-0 flex-col">
                    <span className="text-[11.5px] font-bold">{l.name}</span>
                    {t.showSku && l.sku && <span dir="ltr" className="w-fit text-[9.5px] text-text-muted">{l.sku}</span>}
                    {t.showFabric && l.fabric && (
                      <span className="flex items-center gap-1 text-[10px] text-text-secondary">
                        {l.fabric.hex && <i className="inline-block size-2.5 rounded-full border border-black/10" style={{ backgroundColor: l.fabric.hex }} />}
                        پارچه: {l.fabric.name}
                        {l.fabric.mode === 'per-meter' ? ` · ${toFa(l.fabric.meters ?? 0)} متر × ${formatToman(l.fabric.pricePerMeter ?? 0)}` : ''}
                        {l.fabricAmount > 0 && ` = ${formatToman(l.fabricAmount)}`}
                      </span>
                    )}
                    {l.note && <span className="text-[10px] text-text-secondary">{l.note}</span>}
                  </div>
                </div>
              </td>
              <td className="px-1.5 py-2 text-center">{toFa(l.qty)}</td>
              <td className="px-1.5 py-2 text-center text-text-secondary">{l.unit || 'عدد'}</td>
              <td className="px-1.5 py-2 text-end">{formatToman(l.unitPrice)}</td>
              <td className="px-1.5 py-2 text-end font-bold">{formatToman(l.lineTotal)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <Totals quote={quote} />

      {quote.note && (
        <section className="break-inside-avoid rounded-[6px] border border-border-default p-2.5 text-[10.5px]">
          <p><b>توضیحات: </b>{quote.note}</p>
        </section>
      )}

      {quote.terms.length > 0 && (
        <ul className="list-disc ps-4 text-[9.5px] text-text-secondary">
          {quote.terms.map((x, i) => <li key={i}>{x}</li>)}
        </ul>
      )}

      <div className="mt-auto grid grid-cols-2 gap-4 pt-6 text-center text-[10px] text-text-muted">
        <div className="border-t border-olive-200 pt-1">{t.signatures.seller}</div>
        <div className="border-t border-olive-200 pt-1">{t.signatures.customer}</div>
      </div>
      {invoice ? (
        <p className="text-center text-[9.5px] text-text-muted">این فاکتور بر اساس پیش‌فاکتور شمارهٔ <bdi dir="ltr">{toFa(quote.number)}</bdi> صادر شده است.</p>
      ) : (
        t.footer && <p className="text-center text-[9.5px] text-text-muted">{t.footer}</p>
      )}

      {stamp && (
        <span aria-hidden className="pointer-events-none absolute end-[10mm] top-[34mm] -rotate-12 rounded-[8px] border-[3px] border-current px-4 py-1 text-[22px] font-extrabold opacity-30 print:opacity-30" style={{ color: stamp.color }}>
          {stamp.text}
        </span>
      )}
    </article>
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
