import { useState } from 'react'
import { Banknote, CircleX, Plus } from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Spinner } from '@/components/ui/spinner'
import { dateFa, formatToman, moneyText, readMoney, toRial } from '@/lib/quote'
import { cn } from '@/lib/utils'
import { quotesService } from '@/services/quotes.service'
import { toFa } from '@/utils/format'
import type { PaymentMethod, Quote } from '@/types/quotes'
import { PAYMENT_METHOD_LABEL } from '@/types/quotes'

type ManualMethod = Exclude<PaymentMethod, 'gateway'>
const MANUAL: ManualMethod[] = ['cash', 'card', 'transfer', 'cheque']
const errorText = (e: unknown) => (e instanceof Error ? e.message : 'انجام نشد.')

/** Money received against one sent or accepted quote: what is paid, what remains, and the list of payments. */
export function QuotePayments({ quote, onChange }: { quote: Quote; onChange: (q: Quote) => void }) {
  const [adding, setAdding] = useState(false)
  const [amount, setAmount] = useState('')
  const [method, setMethod] = useState<ManualMethod>('transfer')
  const [ref, setRef] = useState('')
  const [busy, setBusy] = useState(false)
  const [voiding, setVoiding] = useState<{ id: string; reason: string } | null>(null)

  const sum = quote.payment
  if (!sum || quote.status === 'draft') return null
  const canPay = (quote.status === 'sent' || quote.status === 'viewed' || quote.status === 'accepted') && sum.remaining > 0
  const shown = (quote.payments ?? []).filter((p) => p.status !== 'pending')

  const open = (preset?: number) => {
    setAmount(moneyText(Math.round((preset ?? sum.remaining) / 10)))
    setRef('')
    setAdding(true)
  }

  const submit = async () => {
    setBusy(true)
    try {
      onChange(await quotesService.addPayment(quote.id, { amount: toRial(readMoney(amount)), method, ref: ref.trim() || undefined }))
      setAdding(false)
      toast.success('دریافتی ثبت شد')
    } catch (e) {
      toast.error('ثبت نشد', { description: errorText(e) })
    } finally {
      setBusy(false)
    }
  }

  const voidIt = async () => {
    if (!voiding) return
    setBusy(true)
    try {
      onChange(await quotesService.voidPayment(quote.id, voiding.id, voiding.reason))
      setVoiding(null)
      toast.success('پرداخت باطل شد')
    } catch (e) {
      toast.error('باطل نشد', { description: errorText(e) })
    } finally {
      setBusy(false)
    }
  }

  const stateLabel = sum.state === 'paid' ? 'تسویه شده' : sum.state === 'partial' ? 'بخشی پرداخت شده' : 'پرداختی نشده'

  return (
    <section aria-label="پرداخت‌ها" className="mx-auto mt-4 flex w-full max-w-[148mm] flex-col gap-3 rounded-xl border border-border-soft bg-surface p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="flex items-center gap-2 text-label font-bold"><Banknote className="size-4 text-brand-green" aria-hidden /> پرداخت‌ها <Badge variant={sum.state === 'paid' ? 'default' : 'secondary'}>{stateLabel}</Badge></h3>
        {canPay && (
          <span className="flex flex-wrap gap-2">
            {sum.depositRemaining > 0 && <Button size="sm" variant="outline" onClick={() => open(sum.depositRemaining)}>ثبت بیعانه ({formatToman(sum.depositRemaining)})</Button>}
            <Button size="sm" onClick={() => open()}><Plus data-icon="inline-start" aria-hidden /> ثبت دریافتی</Button>
          </span>
        )}
      </div>

      <dl className="grid grid-cols-1 gap-2 text-center min-[420px]:grid-cols-3">
        {([['جمع پیش‌فاکتور', quote.totals.total], ['دریافت‌شده', sum.paid], ['باقی‌مانده', sum.remaining]] as const).map(([l, v]) => (
          <div key={l} className="rounded-lg border border-border-soft p-2"><dt className="text-caption text-text-muted">{l}</dt><dd className="text-body font-bold">{formatToman(v)} <span className="text-caption font-normal text-text-muted">تومان</span></dd></div>
        ))}
      </dl>
      {sum.deposit > 0 && <p className="text-caption text-text-secondary">بیعانه‌ی درخواستی: {formatToman(sum.deposit)} تومان ({toFa(quote.depositPercent ?? 0)}٪){sum.depositRemaining === 0 ? ' · پرداخت شده' : ` · ${formatToman(sum.depositRemaining)} تومان مانده`}</p>}

      {shown.length > 0 && (
        <ul className="flex flex-col">
          {shown.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center gap-3 border-b border-border-soft py-2 last:border-b-0">
              <span className={cn('flex min-w-0 flex-1 flex-col', p.status !== 'paid' && 'opacity-60')}>
                <span className="text-label font-semibold">{formatToman(p.amount)} تومان · {PAYMENT_METHOD_LABEL[p.method]}{p.ref ? ` · ${p.ref}` : ''}</span>
                <span className="text-caption text-text-muted">{dateFa(p.at)} · {p.by}{p.status === 'void' ? ` · باطل شد: ${p.voidReason ?? ''}` : p.status === 'failed' ? ' · ناموفق' : ''}</span>
              </span>
              {p.status === 'paid' && <Button type="button" variant="ghost" size="icon-sm" aria-label="باطل کردن این پرداخت" onClick={() => setVoiding({ id: p.id, reason: '' })}><CircleX aria-hidden /></Button>}
            </li>
          ))}
        </ul>
      )}

      <Dialog open={adding} onOpenChange={setAdding}>
        <DialogContent dir="rtl" className="max-w-sm gap-4">
          <DialogTitle>ثبت دریافتی</DialogTitle>
          <DialogDescription>پولی که بیرون از سایت دریافت شده؛ بیشتر از باقی‌مانده ({formatToman(sum.remaining)} تومان) ثبت نمی‌شود.</DialogDescription>
          <Field>
            <FieldLabel htmlFor="pay-amount">مبلغ (تومان)</FieldLabel>
            <Input id="pay-amount" dir="ltr" inputMode="numeric" value={amount} onChange={(e) => setAmount(moneyText(readMoney(e.target.value)))} className="h-12 text-start" />
          </Field>
          <Field>
            <FieldLabel htmlFor="pay-method">روش پرداخت</FieldLabel>
            <Select value={method} onValueChange={(v) => setMethod(v as ManualMethod)} dir="rtl">
              <SelectTrigger id="pay-method" className="h-12 w-full"><SelectValue /></SelectTrigger>
              <SelectContent dir="rtl">{MANUAL.map((m) => <SelectItem key={m} value={m}>{PAYMENT_METHOD_LABEL[m]}</SelectItem>)}</SelectContent>
            </Select>
          </Field>
          <Field>
            <FieldLabel htmlFor="pay-ref">شماره پیگیری یا چک (اختیاری)</FieldLabel>
            <Input id="pay-ref" dir="ltr" value={ref} maxLength={60} onChange={(e) => setRef(e.target.value)} className="h-12 text-start" />
          </Field>
          <Button size="lg" disabled={busy || readMoney(amount) <= 0} onClick={() => void submit()}>{busy && <Spinner data-icon="inline-start" />} ثبت</Button>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(voiding)} onOpenChange={(o) => !o && setVoiding(null)}>
        <DialogContent dir="rtl" className="max-w-sm gap-4">
          <DialogTitle>باطل کردن پرداخت</DialogTitle>
          <DialogDescription>پرداخت در فهرست می‌ماند ولی از جمع دریافتی کم می‌شود. علت را بنویسید (مثلاً چک برگشت خورد).</DialogDescription>
          <Input aria-label="علت" value={voiding?.reason ?? ''} maxLength={200} onChange={(e) => voiding && setVoiding({ ...voiding, reason: e.target.value })} className="h-12" />
          <Button size="lg" variant="destructive" disabled={busy || (voiding?.reason.trim().length ?? 0) < 3} onClick={() => void voidIt()}>{busy && <Spinner data-icon="inline-start" />} باطل شود</Button>
        </DialogContent>
      </Dialog>
    </section>
  )
}
