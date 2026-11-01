import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { BellRing, CalendarClock, ChevronDown, MessageCircle, MessageSquareText, Send, Settings2 } from 'lucide-react'
import { toast } from 'sonner'
import { ToneBadge } from '@/components/Admin/ToneBadge'
import { Button } from '@/components/ui/button'
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Spinner } from '@/components/ui/spinner'
import { formatToman } from '@/lib/quote'
import { momentFa, offsetFa, REMINDER_PRESETS, sendWhatsApp, whenFa } from '@/lib/schedule'
import { cn } from '@/lib/utils'
import { quotesService } from '@/services/quotes.service'
import { remindersService } from '@/services/reminders.service'
import type { ReminderRow, RemindersData, ReminderState } from '@/services/reminders.service'
import { toEn, toFa } from '@/utils/format'

const TONE: Record<ReminderState, { dot: string; badge: 'red' | 'amber' | 'blue' | 'gray' }> = {
  overdue: { dot: 'bg-error', badge: 'red' },
  today: { dot: 'bg-warning', badge: 'amber' },
  soon: { dot: 'bg-info', badge: 'blue' },
  later: { dot: 'bg-border', badge: 'gray' },
}
const errorText = (e: unknown) => (e instanceof Error ? e.message : 'انجام نشد.')

/** The home page's list of payments the team is waiting for, nearest first, with the reminder settings behind the gear. */
export function RemindersCard({ className }: { className?: string }) {
  const [data, setData] = useState<RemindersData | null>(null)
  const [failed, setFailed] = useState(false)
  const [configuring, setConfiguring] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)

  const load = useCallback(() => {
    remindersService.load().then((d) => { setData(d); setFailed(false) }).catch(() => setFailed(true))
  }, [])
  useEffect(() => {
    load()
    // the list is time-based; refresh it while the page stays open
    const t = setInterval(load, 60_000)
    return () => clearInterval(t)
  }, [load])

  const send = async (r: ReminderRow, channel: 'sms' | 'wa' | 'app' | 'web') => {
    setBusy(r.id)
    try {
      if (channel === 'sms' || channel === 'wa') {
        await quotesService.sendScheduled(r.quoteId, r.id, channel)
        toast.success(channel === 'sms' ? 'پیامک فرستاده شد' : 'در صف ارسال واتس‌اپ قرار گرفت')
      } else await sendWhatsApp(r.quoteId, r.id, channel)
      load()
    } catch (e) {
      toast.error('انجام نشد', { description: errorText(e) })
    } finally {
      setBusy(null)
    }
  }

  const items = data?.items ?? []
  const overdue = items.filter((i) => i.state === 'overdue').length

  return (
    <Card className={className}>
      <CardHeader className="px-5">
        <CardTitle className="flex flex-wrap items-center gap-2"><BellRing className="size-5 text-brand-green" aria-hidden /> یادآوری‌های پرداخت {overdue > 0 && <ToneBadge tone="red">{toFa(overdue)} سررسید گذشته</ToneBadge>}</CardTitle>
        <CardDescription>پرداخت‌هایی که مشتری‌ها قرار است در آینده انجام دهند.</CardDescription>
        <CardAction><Button variant="outline" size="icon" aria-label="تنظیم یادآورها" title="تنظیم یادآورها" onClick={() => setConfiguring(true)}><Settings2 aria-hidden /></Button></CardAction>
      </CardHeader>
      <CardContent className="flex flex-col px-5">
        {data === null && !failed && <Skeleton className="h-28" />}
        {failed && <p role="alert" className="text-label text-error">فهرست یادآوری‌ها بارگذاری نشد.</p>}
        {data && items.length === 0 && (
          <p className="flex items-center gap-3 rounded-lg bg-surface-soft p-4 text-label leading-relaxed text-text-secondary"><CalendarClock className="size-5 shrink-0 text-brand-green" aria-hidden /> پرداخت آینده‌ای ثبت نشده است. در هر فاکتور، «زمان‌بندی پرداخت» را بزنید تا اینجا و در یادآورها دیده شود.</p>
        )}
        <ul className="flex flex-col">
          {items.slice(0, 8).map((r) => (
            <li key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-border-soft py-3 last:border-b-0">
              <span className={cn('size-2.5 shrink-0 rounded-full', TONE[r.state].dot)} aria-hidden />
              <Link to={`/admin/quotes?q=${r.quoteId}`} className="flex min-w-0 flex-1 basis-48 flex-col gap-0.5 rounded-md focus-visible:outline-2 focus-visible:outline-brand-green">
                <span className="truncate text-label font-bold">{r.customer} · {formatToman(r.amount)} <span className="font-normal text-text-muted">تومان</span></span>
                <span className="truncate text-caption text-text-secondary"><bdi dir="ltr">{toFa(r.number)}</bdi> · {momentFa(r.dueAt)}{r.note ? ` · ${r.note}` : ''}</span>
              </Link>
              <ToneBadge tone={TONE[r.state].badge}>{r.state === 'overdue' ? 'گذشته · ' : ''}{whenFa(r.dueAt)}</ToneBadge>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button size="sm" variant={r.sentAt ? 'ghost' : 'outline'} disabled={busy === r.id} aria-label={`ارسال یادآوری برای ${r.customer}`}>
                    {busy === r.id ? <Spinner data-icon="inline-start" /> : <Send data-icon="inline-start" aria-hidden />} {r.sentAt ? 'ارسال دوباره' : 'ارسال'} <ChevronDown data-icon="inline-end" aria-hidden />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-60">
                  <DropdownMenuItem onSelect={() => void send(r, 'sms')}><MessageSquareText aria-hidden /> پیامک به {toFa(r.phone)}</DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => void send(r, 'app')}><MessageCircle aria-hidden /> واتس‌اپ گوشی</DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => void send(r, 'web')}><MessageCircle aria-hidden /> واتس‌اپ وب</DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => void send(r, 'wa')}><MessageCircle aria-hidden /> واتس‌اپ (ارسال خودکار)</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </li>
          ))}
        </ul>
        {items.length > 8 && <p className="pt-2 text-caption text-text-muted">و {toFa(items.length - 8)} مورد دیگر؛ هر کدام را در فاکتورش ببینید.</p>}
      </CardContent>
      {data && configuring && <ReminderSettingsDialog open onOpenChange={setConfiguring} settings={data.settings} onSaved={load} />}
    </Card>
  )
}

function ReminderSettingsDialog({ open, onOpenChange, settings, onSaved }: { open: boolean; onOpenChange: (o: boolean) => void; settings: RemindersData['settings']; onSaved: () => void }) {
  const [offsets, setOffsets] = useState<number[]>(settings.offsets)
  const [smsMe, setSmsMe] = useState(settings.smsMe)
  const [mobile, setMobile] = useState('')
  const [custom, setCustom] = useState('')
  const [busy, setBusy] = useState(false)

  const toggle = (m: number) => setOffsets((cur) => (cur.includes(m) ? cur.filter((x) => x !== m) : [...cur, m].sort((a, b) => b - a)))
  const addCustom = () => {
    const n = Math.round(Number(toEn(custom)))
    if (!Number.isFinite(n) || n < 5 || n > 43_200) return toast.error('عددی بین ۵ دقیقه تا ۳۰ روز بنویسید.')
    setOffsets((cur) => [...new Set([...cur, n])].sort((a, b) => b - a))
    setCustom('')
  }
  const needsMobile = smsMe && !settings.mobileHint && mobile.trim() === ''

  const save = async () => {
    setBusy(true)
    try {
      await remindersService.save({ ...(settings.canEditOffsets ? { offsets } : {}), smsMe, ...(mobile.trim() ? { mobile: toEn(mobile.trim()) } : {}) })
      toast.success('تنظیم یادآورها ذخیره شد')
      onSaved()
      onOpenChange(false)
    } catch (e) {
      toast.error('ذخیره نشد', { description: errorText(e) })
    } finally {
      setBusy(false)
    }
  }

  const all = [...new Set([...REMINDER_PRESETS, ...offsets])].sort((a, b) => a - b)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent dir="rtl" className="max-w-md gap-4">
        <DialogTitle>تنظیم یادآورهای پرداخت</DialogTitle>
        <DialogDescription>پیش از سررسید هر پرداخت آینده، در همین زمان‌ها یادآوری می‌شود. خودِ لحظهٔ سررسید هم همیشه یادآوری دارد.</DialogDescription>

        <fieldset className="flex flex-col gap-2" disabled={settings.canEditOffsets === false}>
          <legend className="mb-1 text-label font-bold">چه مدت قبل از پرداخت؟</legend>
          <div className="grid grid-cols-3 gap-2">
            {all.map((m) => (
              <Button key={m} type="button" size="sm" className="px-2" variant={offsets.includes(m) ? 'default' : 'outline'} aria-pressed={offsets.includes(m)} onClick={() => toggle(m)}>{offsetFa(m)}</Button>
            ))}
          </div>
          <div className="flex items-end gap-2">
            <Field className="flex-1">
              <FieldLabel htmlFor="rem-custom">زمان دلخواه (دقیقه)</FieldLabel>
              <Input id="rem-custom" dir="ltr" inputMode="numeric" value={custom} placeholder="۴۵" onChange={(e) => setCustom(toEn(e.target.value).replace(/\D/g, ''))} onKeyDown={(e) => e.key === 'Enter' && addCustom()} className="h-11 text-start" />
            </Field>
            <Button type="button" variant="outline" className="h-11" onClick={addCustom}>افزودن</Button>
          </div>
          {settings.canEditOffsets === false && <p className="text-caption text-text-muted">زمان‌ها را مدیر یا سرپرست فروش تعیین می‌کند.</p>}
        </fieldset>

        <div className="flex flex-col gap-3 rounded-lg border border-border-soft p-3">
          <label className="flex cursor-pointer items-start gap-3">
            <Checkbox checked={smsMe} onCheckedChange={(v) => setSmsMe(v === true)} className="mt-1" />
            <span className="flex flex-col gap-0.5">
              <span className="text-label font-semibold">یادآورها را برای من پیامک هم بفرست</span>
              <span className="text-caption text-text-secondary">{settings.mobileHint ? `به شمارهٔ ${toFa(settings.mobileHint)}` : 'شمارهٔ موبایل خودتان را بنویسید.'}</span>
            </span>
          </label>
          {smsMe && (
            <Field>
              <FieldLabel htmlFor="rem-mobile">{settings.mobileHint ? 'شمارهٔ دیگر (اختیاری)' : 'شمارهٔ موبایل'}</FieldLabel>
              <Input id="rem-mobile" dir="ltr" inputMode="tel" value={mobile} placeholder="09123456789" onChange={(e) => setMobile(toEn(e.target.value).replace(/[^\d+]/g, ''))} className="h-11 text-start" />
            </Field>
          )}
        </div>

        <Button size="lg" disabled={busy || needsMobile} onClick={() => void save()}>{busy && <Spinner data-icon="inline-start" />} ذخیره</Button>
      </DialogContent>
    </Dialog>
  )
}
