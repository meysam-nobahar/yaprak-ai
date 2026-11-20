import { useCallback, useEffect, useState } from 'react'
import { CalendarCheck, Clock } from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Spinner } from '@/components/ui/spinner'
import { BOOKING_STATUS_LABEL, bookingsService } from '@/services/bookings.service'
import type { MyBooking, Slots } from '@/services/bookings.service'
import { dayLabel, jalaliDay } from '@/lib/bookingDates'
import { useCustomerStore } from '@/store/customer.store'
import { cn } from '@/lib/utils'
import { toFa } from '@/utils/format'

const ACTIVE: MyBooking['status'][] = ['requested', 'confirmed']

/** Pick a day and a time for a consultation with the team. Needs a signed-in customer (the team texts them back). */
export function BookingDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const signedIn = useCustomerStore((s) => Boolean(s.token && s.token !== 'local'))
  const [slots, setSlots] = useState<Slots | null>(null)
  const [mine, setMine] = useState<MyBooking[]>([])
  const [date, setDate] = useState<string | null>(null)
  const [time, setTime] = useState<string | null>(null)
  const [topic, setTopic] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)

  const load = useCallback(async () => {
    setFailed(false)
    try {
      const [s, m] = await Promise.all([bookingsService.slots(), signedIn ? bookingsService.mine() : Promise.resolve([])])
      setSlots(s)
      setMine(m)
      setDate((d) => (d && s.days.some((x) => x.date === d) ? d : (s.days[0]?.date ?? null)))
      setTime(null)
    } catch {
      setFailed(true)
    }
  }, [signedIn])

  useEffect(() => { if (open) void load() }, [open, load])

  const times = slots?.days.find((d) => d.date === date)?.times ?? []
  const upcoming = mine.filter((b) => ACTIVE.includes(b.status))

  const book = async () => {
    if (!date || !time) return
    setBusy('book')
    try {
      await bookingsService.create({ date, time, ...(topic.trim() ? { topic: topic.trim() } : {}) })
      toast.success('درخواست مشاوره ثبت شد', { description: 'پس از تأیید کارشناس، پیامک تأیید می‌گیرید.' })
      setTopic('')
      await load()
    } catch (e) {
      toast.error('رزرو انجام نشد', { description: e instanceof Error ? e.message : undefined })
      await load()
    } finally {
      setBusy(null)
    }
  }

  const cancel = async (id: string) => {
    setBusy(id)
    try {
      await bookingsService.cancel(id)
      toast.success('رزرو لغو شد')
      await load()
    } catch (e) {
      toast.error('لغو نشد', { description: e instanceof Error ? e.message : undefined })
    } finally {
      setBusy(null)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent dir="rtl" className="max-h-[90dvh] max-w-lg gap-5 overflow-y-auto">
        <div className="flex flex-col gap-1">
          <DialogTitle className="flex items-center gap-2"><CalendarCheck className="size-5 text-brand-green" aria-hidden /> رزرو وقت مشاوره</DialogTitle>
          <DialogDescription>یک کارشناس یاپراک دربارهٔ مبل، پارچه و اندازه با شما صحبت می‌کند.</DialogDescription>
        </div>

        {upcoming.length > 0 && (
          <ul className="flex flex-col gap-2" aria-label="رزروهای شما">
            {upcoming.map((b) => (
              <li key={b.id} className="flex flex-wrap items-center gap-3 rounded-lg border border-border-soft bg-surface-soft p-3">
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="text-label font-bold">{jalaliDay(b.date)} · ساعت {toFa(b.time)}</span>
                  <span className="text-caption text-text-secondary">{b.topic ?? 'مشاوره'}</span>
                </span>
                <Badge variant={b.status === 'confirmed' ? 'default' : 'secondary'}>{BOOKING_STATUS_LABEL[b.status]}</Badge>
                <Button type="button" variant="ghost" size="sm" disabled={busy === b.id} onClick={() => void cancel(b.id)}>لغو</Button>
              </li>
            ))}
          </ul>
        )}

        {failed ? (
          <p role="alert" className="rounded-lg bg-error/10 p-4 text-label text-error">زمان‌ها دریافت نشد. اتصال را بررسی کنید و دوباره باز کنید.</p>
        ) : !slots ? (
          <Skeleton className="h-40 rounded-xl" />
        ) : !slots.enabled ? (
          <p className="rounded-lg bg-surface-soft p-4 text-label text-text-secondary">رزرو آنلاین فعلاً فعال نیست. از دستیار بخواهید کارشناس را خبر کند.</p>
        ) : slots.days.length === 0 ? (
          <p className="rounded-lg bg-surface-soft p-4 text-label text-text-secondary">در روزهای آینده زمان خالی نمانده است. چند روز دیگر دوباره سر بزنید.</p>
        ) : !signedIn ? (
          <div className="flex flex-col gap-3 rounded-lg bg-surface-soft p-4">
            <p className="text-label text-text-secondary">برای رزرو باید وارد شوید تا بتوانیم زمان تأیید را پیامک کنیم.</p>
            <Button type="button" onClick={() => { onOpenChange(false); useCustomerStore.getState().openAuth() }}>ورود یا ثبت‌نام</Button>
          </div>
        ) : (
          <>
            <div className="flex flex-col gap-2">
              <span className="text-label font-bold">روز</span>
              <div className="-mx-1 -my-2 flex gap-2 overflow-x-auto px-1 py-2 [scrollbar-width:none]" role="radiogroup" aria-label="روز مشاوره">
                {slots.days.map((d) => (
                  <button key={d.date} type="button" role="radio" aria-checked={date === d.date} onClick={() => { setDate(d.date); setTime(null) }} className={cn('flex min-h-14 min-w-20 shrink-0 flex-col items-center justify-center rounded-lg border px-3 py-2 text-caption transition-colors', date === d.date ? 'border-brand-green bg-brand-green text-white' : 'border-border-default bg-surface hover:bg-surface-selected')}>
                    <span className="font-bold">{dayLabel(d.date).weekday}</span>
                    <span>{dayLabel(d.date).short}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <span className="flex items-center gap-1.5 text-label font-bold"><Clock className="size-4 text-text-muted" aria-hidden /> ساعت</span>
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-4" role="radiogroup" aria-label="ساعت مشاوره">
                {times.map((t) => (
                  <button key={t} type="button" role="radio" aria-checked={time === t} onClick={() => setTime(t)} className={cn('min-h-11 rounded-lg border text-label font-semibold transition-colors', time === t ? 'border-brand-green bg-brand-green text-white' : 'border-border-default bg-surface hover:bg-surface-selected')}>
                    {toFa(t)}
                  </button>
                ))}
              </div>
            </div>

            <Field>
              <FieldLabel htmlFor="bk-topic">موضوع (اختیاری)</FieldLabel>
              <Input id="bk-topic" value={topic} maxLength={120} onChange={(e) => setTopic(e.target.value)} placeholder="مثلاً انتخاب پارچه یا اندازهٔ مبل" className="h-12" />
            </Field>

            <Button size="lg" disabled={!date || !time || busy === 'book'} onClick={() => void book()}>
              {busy === 'book' ? <Spinner data-icon="inline-start" /> : <CalendarCheck data-icon="inline-start" aria-hidden />} ثبت درخواست{date && time ? ` · ${jalaliDay(date)} ${toFa(time)}` : ''}
            </Button>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
