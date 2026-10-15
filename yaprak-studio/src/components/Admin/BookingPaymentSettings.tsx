import { useEffect, useState } from 'react'
import { CalendarClock, CreditCard, Save } from 'lucide-react'
import { toast } from 'sonner'
import { KeyField } from '@/components/Admin/KeyField'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Spinner } from '@/components/ui/spinner'
import { Switch } from '@/components/ui/switch'
import { adminSettingsService } from '@/services/adminSettings.service'
import type { AdminSettings, OpsSettings } from '@/services/adminSettings.service'
import { toEn } from '@/utils/format'

const errorText = (e: unknown) => (e instanceof Error ? e.message : 'انجام نشد.')
const BOOKING_KEYS = ['bookingEnabled', 'bookingSlotMinutes', 'bookingDaysAhead', 'bookingParallel', 'bookingLeadHours'] as const

/** Settings → "رزرو و پرداخت": when customers can book a consultation, and the online payment gateway for quotes. */
export function BookingPaymentSettings() {
  const [s, setS] = useState<AdminSettings | null>(null)
  const [ops, setOps] = useState<Pick<OpsSettings, (typeof BOOKING_KEYS)[number]> | null>(null)
  const [merchant, setMerchant] = useState('')
  const [sandbox, setSandbox] = useState(false)
  const [busy, setBusy] = useState<'booking' | 'payment' | null>(null)

  const hydrate = (next: AdminSettings) => {
    setS(next)
    setOps({ bookingEnabled: next.ops.bookingEnabled, bookingSlotMinutes: next.ops.bookingSlotMinutes, bookingDaysAhead: next.ops.bookingDaysAhead, bookingParallel: next.ops.bookingParallel, bookingLeadHours: next.ops.bookingLeadHours })
    setSandbox(next.payment.sandbox)
  }
  useEffect(() => { adminSettingsService.load().then((x) => x && hydrate(x)).catch(() => undefined) }, [])

  if (!s || !ops) return <Skeleton className="h-96 rounded-xl" />

  const num = (v: string) => Math.max(0, Math.round(Number(toEn(v).replace(/[^\d]/g, '')) || 0))
  const set = <K extends keyof typeof ops>(k: K, v: (typeof ops)[K]) => setOps({ ...ops, [k]: v })

  const run = async (which: 'booking' | 'payment', patch: Parameters<typeof adminSettingsService.save>[0], done: string) => {
    setBusy(which)
    try {
      hydrate(await adminSettingsService.save(patch))
      setMerchant('')
      toast.success(done)
    } catch (e) {
      toast.error('ذخیره نشد', { description: errorText(e) })
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="flex max-w-3xl flex-col gap-4">
      <Card data-anim="block">
        <CardHeader className="px-6">
          <CardTitle className="flex items-center gap-2"><CalendarClock className="size-5 text-brand-green" aria-hidden />رزرو مشاوره</CardTitle>
          <CardDescription>مشتری وارد‌شده می‌تواند از صفحهٔ نتیجه وقت مشاوره بگیرد. زمان‌ها از «ساعت و روزهای کاری» در تب «دستیار پاسخگو» ساخته می‌شود.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-5 px-6">
          <label className="flex min-h-16 cursor-pointer items-center justify-between gap-4 rounded-sm border border-border-soft px-4 py-3">
            <span className="flex flex-col gap-0.5"><span className="text-body font-semibold">رزرو مشاوره فعال باشد</span><span className="text-caption text-text-muted">اگر خاموش شود، دکمهٔ رزرو به مشتری نشان داده نمی‌شود.</span></span>
            <Switch checked={ops.bookingEnabled} onCheckedChange={(v) => set('bookingEnabled', v)} aria-label="رزرو مشاوره فعال باشد" />
          </label>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field>
              <FieldLabel htmlFor="bk-slot">طول هر مشاوره (دقیقه)</FieldLabel>
              <Input id="bk-slot" dir="ltr" inputMode="numeric" value={String(ops.bookingSlotMinutes)} onChange={(e) => set('bookingSlotMinutes', num(e.target.value))} className="h-12 text-start" />
            </Field>
            <Field>
              <FieldLabel htmlFor="bk-par">مشاوره‌ی هم‌زمان</FieldLabel>
              <Input id="bk-par" dir="ltr" inputMode="numeric" value={String(ops.bookingParallel)} onChange={(e) => set('bookingParallel', num(e.target.value))} className="h-12 text-start" />
              <FieldDescription>چند نفر از تیم هم‌زمان مشاوره می‌دهند.</FieldDescription>
            </Field>
            <Field>
              <FieldLabel htmlFor="bk-days">تا چند روز آینده قابل رزرو باشد</FieldLabel>
              <Input id="bk-days" dir="ltr" inputMode="numeric" value={String(ops.bookingDaysAhead)} onChange={(e) => set('bookingDaysAhead', num(e.target.value))} className="h-12 text-start" />
            </Field>
            <Field>
              <FieldLabel htmlFor="bk-lead">حداقل فاصله تا وقت (ساعت)</FieldLabel>
              <Input id="bk-lead" dir="ltr" inputMode="numeric" value={String(ops.bookingLeadHours)} onChange={(e) => set('bookingLeadHours', num(e.target.value))} className="h-12 text-start" />
              <FieldDescription>برای آماده شدن تیم؛ زمان‌های نزدیک‌تر از این نشان داده نمی‌شود.</FieldDescription>
            </Field>
          </div>
          <div><Button size="lg" disabled={busy === 'booking'} onClick={() => void run('booking', { ops }, 'تنظیمات رزرو ذخیره شد')}>{busy === 'booking' ? <Spinner data-icon="inline-start" /> : <Save data-icon="inline-start" aria-hidden />} ذخیره</Button></div>
        </CardContent>
      </Card>

      <Card data-anim="block">
        <CardHeader className="px-6">
          <CardTitle className="flex items-center gap-2"><CreditCard className="size-5 text-brand-green" aria-hidden />پرداخت آنلاین (زرین‌پال)</CardTitle>
          <CardDescription>با ثبت کد پذیرنده، مشتری می‌تواند بیعانه یا باقی‌مانده را از صفحهٔ پیش‌فاکتور بپردازد. پرداخت دستی (نقد، کارت‌خوان، چک) بدون این تنظیم هم ثبت می‌شود.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-5 px-6">
          <KeyField id="zp-merchant" label="کد پذیرنده (مرچنت)" state={s.payment.key} value={merchant} onChange={setMerchant} />
          <label className="flex min-h-16 cursor-pointer items-center justify-between gap-4 rounded-sm border border-border-soft px-4 py-3">
            <span className="flex flex-col gap-0.5"><span className="text-body font-semibold">حالت آزمایشی (Sandbox)</span><span className="text-caption text-text-muted">برای امتحان بدون پول واقعی. پیش از شروع فروش واقعی خاموش کنید.</span></span>
            <Switch checked={sandbox} onCheckedChange={setSandbox} aria-label="حالت آزمایشی" />
          </label>
          <p className="rounded-lg bg-warning/10 p-3 text-caption text-warning">این اتصال با مستندات زرین‌پال و سرور آزمایشی ساخته شده، ولی اولین پرداخت واقعی در حالت آزمایشی را خودتان امتحان کنید.</p>
          <div className="flex flex-wrap gap-3">
            <Button size="lg" disabled={busy === 'payment'} onClick={() => void run('payment', { payment: { sandbox, ...(merchant.trim() ? { merchantId: merchant.trim() } : {}) } }, 'تنظیمات پرداخت ذخیره شد')}>{busy === 'payment' ? <Spinner data-icon="inline-start" /> : <Save data-icon="inline-start" aria-hidden />} ذخیره</Button>
            {s.payment.key.configured && s.payment.key.source === 'admin' && (
              <Button size="lg" variant="outline" disabled={busy === 'payment'} onClick={() => void run('payment', { payment: { merchantId: null } }, 'پرداخت آنلاین خاموش شد')}>حذف کد پذیرنده</Button>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
