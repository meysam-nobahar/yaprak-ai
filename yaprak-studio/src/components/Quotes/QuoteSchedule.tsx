import { useState } from 'react'
import { CalendarClock, CheckCheck, ChevronDown, MessageCircle, MessageSquareText, Pencil, Plus, Send, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { ToneBadge } from '@/components/Admin/ToneBadge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Spinner } from '@/components/ui/spinner'
import { dueIso, dueParts, momentFa, sendWhatsApp, whenFa } from '@/lib/schedule'
import { formatToman, jalaliAfterDays, moneyText, readMoney, toRial } from '@/lib/quote'
import { quotesService } from '@/services/quotes.service'
import { toEn, toFa } from '@/utils/format'
import type { PaymentMethod, Quote, ScheduledPayment } from '@/types/quotes'
import { PAYMENT_METHOD_LABEL } from '@/types/quotes'

type ManualMethod = Exclude<PaymentMethod, 'gateway'>
const MANUAL: ManualMethod[] = ['cash', 'card', 'transfer', 'cheque']
/** "1630" or "16:3" typed with any digits becomes "16:30" as the person types. */
const clockText = (v: string) => {
  const d = toEn(v).replace(/\D/g, '').slice(0, 4)
  return d.length > 2 ? `${d.slice(0, 2)}:${d.slice(2)}` : d
}
const errorText = (e: unknown) => (e instanceof Error ? e.message : 'انجام نشد.')

/** Instalments promised for later: when, how much, who was told, and the button that closes one when the money arrives. */
export function QuoteSchedule({ quote, onChange }: { quote: Quote; onChange: (q: Quote) => void }) {
  const [form, setForm] = useState<{ id?: string; amount: string; date: string; time: string; note: string } | null>(null)
  const [paying, setPaying] = useState<ScheduledPayment | null>(null)
  const [method, setMethod] = useState<ManualMethod>('transfer')
  const [busy, setBusy] = useState<string | null>(null)
  const [now] = useState(() => Date.now())

  const sum = quote.payment
  if (!sum || quote.status === 'draft' || quote.status === 'rejected' || quote.status === 'expired') return null
  const items = [...(quote.schedule ?? [])].sort((a, b) => Date.parse(a.dueAt) - Date.parse(b.dueAt))
  const open = items.filter((s) => s.status === 'pending')
  const promised = open.reduce((a, s) => a + s.amount, 0)
  const room = Math.max(0, sum.remaining - promised)
  if (items.length === 0 && sum.remaining <= 0) return null

  const run = async (key: string, fn: () => Promise<void>, ok?: string) => {
    setBusy(key)
    try {
      await fn()
      if (ok) toast.success(ok)
    } catch (e) {
      toast.error('انجام نشد', { description: errorText(e) })
    } finally {
      setBusy(null)
    }
  }

  const start = (s?: ScheduledPayment) => {
    const p = s ? dueParts(s.dueAt) : null
    setForm({ id: s?.id, amount: moneyText(Math.round((s?.amount ?? room) / 10)), date: p?.jalali ?? jalaliAfterDays(10), time: p?.hm ?? '10:00', note: s?.note ?? '' })
  }

  const timeOk = form === null || /^([01]\d|2[0-3]):[0-5]\d$/.test(form.time)
  const iso = form ? dueIso(toEn(form.date), form.time) : null
  const amountRial = form ? toRial(readMoney(form.amount)) : 0
  const editing = form?.id ? open.find((s) => s.id === form.id) : undefined
  const available = room + (editing?.amount ?? 0)
  const tooMuch = amountRial > available
  const past = iso !== null && Date.parse(iso) < now
  const valid = form !== null && iso !== null && amountRial >= 1000 && !tooMuch

  const save = () =>
    run('save', async () => {
      if (!form || !iso) return
      const payload = { amount: amountRial, dueAt: iso, note: form.note.trim() || undefined }
      onChange(form.id ? await quotesService.updateScheduled(quote.id, form.id, { ...payload, note: form.note.trim() }) : await quotesService.addScheduled(quote.id, payload))
      setForm(null)
    }, form?.id ? 'ذخیره شد' : 'پرداخت آینده ثبت شد')

  return (
    <section aria-label="پرداخت‌های آینده" className="mx-auto mt-4 flex w-full max-w-[148mm] flex-col gap-3 rounded-xl border border-border-soft bg-surface p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="flex items-center gap-2 text-label font-bold"><CalendarClock className="size-4 text-brand-green" aria-hidden /> پرداخت‌های آینده {open.length > 0 && <ToneBadge tone="blue">{toFa(open.length)} مورد</ToneBadge>}</h3>
        {room > 0 && <Button size="sm" variant="outline" onClick={() => start()}><Plus data-icon="inline-start" aria-hidden /> زمان‌بندی پرداخت</Button>}
      </div>

      {items.length === 0 ? (
        <p className="text-caption leading-relaxed text-text-secondary">قسط یا پرداخت بعدی مشتری را با تاریخش بنویسید؛ پیش از موعد برای شما یادآوری می‌آید و می‌توانید آن را با پیامک یا واتس‌اپ برای مشتری بفرستید.</p>
      ) : (
        <ul className="flex flex-col">
          {items.map((s) => {
            const late = s.status === 'pending' && Date.parse(s.dueAt) < now
            return (
              <li key={s.id} className="flex flex-col gap-2 border-b border-border-soft py-3 last:border-b-0">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <span className="text-label font-bold">{formatToman(s.amount)} <span className="font-normal text-text-muted">تومان</span></span>
                    <span className="text-caption text-text-secondary">{momentFa(s.dueAt)}{s.note ? ` · ${s.note}` : ''}</span>
                  </span>
                  <span className="flex flex-wrap items-center gap-1.5">
                    {s.status === 'paid' ? <ToneBadge tone="green">پرداخت شد</ToneBadge> : <ToneBadge tone={late ? 'red' : Date.parse(s.dueAt) - now < 86_400_000 ? 'amber' : 'gray'}>{late ? 'سررسید گذشته · ' : ''}{whenFa(s.dueAt, now)}</ToneBadge>}
                    {s.sentAt && <ToneBadge tone="blue">برای مشتری فرستاده شد</ToneBadge>}
                  </span>
                </div>
                {s.status === 'pending' && (
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" disabled={busy !== null} onClick={() => { setMethod('transfer'); setPaying(s) }}><CheckCheck data-icon="inline-start" aria-hidden /> پرداخت شد</Button>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button size="sm" variant="outline" disabled={busy !== null}>{busy === `send-${s.id}` ? <Spinner data-icon="inline-start" /> : <Send data-icon="inline-start" aria-hidden />} ارسال برای مشتری <ChevronDown data-icon="inline-end" aria-hidden /></Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="start" className="w-60">
                        <DropdownMenuItem onSelect={() => void run(`send-${s.id}`, async () => { await quotesService.sendScheduled(quote.id, s.id, 'sms'); onChange(await quotesService.get(quote.id)) }, 'پیامک فرستاده شد')}><MessageSquareText aria-hidden /> پیامک به {toFa(quote.customer.phone)}</DropdownMenuItem>
                        <DropdownMenuItem onSelect={() => void run(`send-${s.id}`, async () => { await sendWhatsApp(quote.id, s.id, 'app'); onChange(await quotesService.get(quote.id)) })}><MessageCircle aria-hidden /> باز کردن در واتس‌اپ گوشی</DropdownMenuItem>
                        <DropdownMenuItem onSelect={() => void run(`send-${s.id}`, async () => { await sendWhatsApp(quote.id, s.id, 'web'); onChange(await quotesService.get(quote.id)) })}><MessageCircle aria-hidden /> باز کردن در واتس‌اپ وب</DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem onSelect={() => void run(`send-${s.id}`, async () => { await quotesService.sendScheduled(quote.id, s.id, 'wa'); onChange(await quotesService.get(quote.id)) }, 'در صف ارسال واتس‌اپ قرار گرفت')}><MessageCircle aria-hidden /> واتس‌اپ (ارسال خودکار)</DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                    <Button size="icon-sm" variant="ghost" aria-label="ویرایش" onClick={() => start(s)}><Pencil aria-hidden /></Button>
                    <Button size="icon-sm" variant="ghost" className="text-error hover:text-error" aria-label="حذف" disabled={busy !== null} onClick={() => void run(`rm-${s.id}`, async () => onChange(await quotesService.removeScheduled(quote.id, s.id)), 'حذف شد')}><Trash2 aria-hidden /></Button>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
      {open.length > 0 && <p className="text-caption text-text-muted">قول داده‌شده: {formatToman(promised)} تومان{room > 0 ? ` · هنوز زمان‌بندی نشده: ${formatToman(room)} تومان` : ' · همهٔ باقی‌مانده زمان‌بندی شده'}</p>}

      <Dialog open={form !== null} onOpenChange={(o) => !o && setForm(null)}>
        <DialogContent dir="rtl" className="max-w-sm gap-4">
          <DialogTitle>{form?.id ? 'ویرایش پرداخت آینده' : 'زمان‌بندی پرداخت'}</DialogTitle>
          <DialogDescription>مشتری قرار است چه مبلغی را و چه زمانی بپردازد؟ تا {formatToman(available)} تومان می‌شود.</DialogDescription>
          {form && (
            <>
              <Field data-invalid={tooMuch}>
                <FieldLabel htmlFor="sch-amount">مبلغ (تومان)</FieldLabel>
                <Input id="sch-amount" dir="ltr" inputMode="numeric" value={form.amount} onChange={(e) => setForm({ ...form, amount: moneyText(readMoney(e.target.value)) })} className="h-12 text-start" aria-invalid={tooMuch} />
                {tooMuch && <FieldError>از باقی‌ماندهٔ قابل زمان‌بندی بیشتر است.</FieldError>}
              </Field>
              <div className="grid grid-cols-[1fr_7rem] gap-3">
                <Field data-invalid={form.date !== '' && iso === null}>
                  <FieldLabel htmlFor="sch-date">تاریخ (شمسی)</FieldLabel>
                  <Input id="sch-date" dir="ltr" inputMode="numeric" value={form.date} placeholder="1405/08/15" onChange={(e) => setForm({ ...form, date: toEn(e.target.value).replace(/[^\d/-]/g, '') })} className="h-12 text-start" aria-invalid={form.date !== '' && iso === null} />
                </Field>
                <Field>
                  <FieldLabel htmlFor="sch-time">ساعت</FieldLabel>
                  <Input id="sch-time" dir="ltr" inputMode="numeric" value={form.time} placeholder="16:30" maxLength={5} onChange={(e) => setForm({ ...form, time: clockText(e.target.value) })} className="h-12 text-start" aria-invalid={!timeOk} />
                </Field>
              </div>
              <div className="flex flex-wrap gap-2" aria-label="میان‌بر تاریخ">
                {[1, 3, 7, 10, 14, 30].map((d) => <Button key={d} type="button" variant="outline" size="xs" onClick={() => setForm({ ...form, date: jalaliAfterDays(d) })}>{toFa(d)} روز دیگر</Button>)}
              </div>
              <div className="flex flex-wrap gap-2" aria-label="میان‌بر ساعت">
                {['09:00', '12:00', '16:00', '18:00'].map((t) => <Button key={t} type="button" variant={form.time === t ? 'default' : 'outline'} size="xs" onClick={() => setForm({ ...form, time: t })}>{toFa(t)}</Button>)}
              </div>
              {iso !== null && <p className={past ? 'text-caption text-warning-strong' : 'text-caption text-text-secondary'}>{momentFa(iso)}{past ? ' · این زمان گذشته است' : ''}</p>}
              <Field>
                <FieldLabel htmlFor="sch-note">توضیح (اختیاری)</FieldLabel>
                <Input id="sch-note" value={form.note} maxLength={200} placeholder="مثلاً قسط دوم، تسویهٔ نهایی" onChange={(e) => setForm({ ...form, note: e.target.value })} className="h-12" />
              </Field>
              <Button size="lg" disabled={busy !== null || !valid} onClick={() => void save()}>{busy === 'save' && <Spinner data-icon="inline-start" />} {form.id ? 'ذخیره' : 'ثبت'}</Button>
            </>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={paying !== null} onOpenChange={(o) => !o && setPaying(null)}>
        <DialogContent dir="rtl" className="max-w-sm gap-4">
          <DialogTitle>این پرداخت انجام شد</DialogTitle>
          <DialogDescription>{paying && `${formatToman(paying.amount)} تومان به‌عنوان دریافتی ثبت و این مورد بسته می‌شود.`}</DialogDescription>
          <Field>
            <FieldLabel htmlFor="sch-method">روش پرداخت</FieldLabel>
            <Select value={method} onValueChange={(v) => setMethod(v as ManualMethod)} dir="rtl">
              <SelectTrigger id="sch-method" className="h-12 w-full"><SelectValue /></SelectTrigger>
              <SelectContent dir="rtl">{MANUAL.map((m) => <SelectItem key={m} value={m}>{PAYMENT_METHOD_LABEL[m]}</SelectItem>)}</SelectContent>
            </Select>
          </Field>
          <Button size="lg" disabled={busy !== null} onClick={() => void run('paid', async () => { if (!paying) return; onChange(await quotesService.payScheduled(quote.id, paying.id, method)); setPaying(null) }, 'دریافتی ثبت شد')}>{busy === 'paid' && <Spinner data-icon="inline-start" />} ثبت دریافتی</Button>
        </DialogContent>
      </Dialog>
    </section>
  )
}
