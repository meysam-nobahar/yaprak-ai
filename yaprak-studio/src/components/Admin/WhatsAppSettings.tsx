import { useCallback, useEffect, useState } from 'react'
import { Copy, KeyRound, MessageCircle, RotateCw, Save, X } from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Spinner } from '@/components/ui/spinner'
import { Switch } from '@/components/ui/switch'
import { cn } from '@/lib/utils'
import { WA_STATUS_LABEL, resetWhatsAppCache, whatsappService } from '@/services/whatsapp.service'
import type { WaGatewayStatus, WaOutboxRow } from '@/services/whatsapp.service'
import { timeAgoFa } from '@/utils/time'
import { toEn, toFa } from '@/utils/format'

const errorText = (e: unknown) => (e instanceof Error ? e.message : 'انجام نشد.')
const STATE_LABEL = { connected: 'وصل است', qr: 'منتظر اسکن QR', starting: 'در حال راه‌اندازی', disconnected: 'سرویس واتس‌اپ خاموش یا قطع است' } as const
const TONE: Record<WaOutboxRow['status'], string> = { queued: 'bg-surface-soft text-text-secondary', sending: 'bg-brand-sage/60 text-brand-green', sent: 'bg-success/10 text-success', failed: 'bg-error/10 text-error', cancelled: 'bg-surface-soft text-text-muted' }

/** Settings → "واتس‌اپ": the connection to the gateway service, its speed limits and the queue of messages. */
export function WhatsAppSettings() {
  const [s, setS] = useState<WaGatewayStatus | null | undefined>(undefined)
  const [rows, setRows] = useState<WaOutboxRow[]>([])
  const [limits, setLimits] = useState({ hourlyLimit: 30, minGapSeconds: 10 })
  const [busy, setBusy] = useState<string | null>(null)
  const [key, setKey] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      const [st, out] = await Promise.all([whatsappService.status(), whatsappService.outbox({ limit: 30 })])
      setS(st)
      setRows(out)
      if (st) setLimits({ hourlyLimit: st.hourlyLimit, minGapSeconds: st.minGapSeconds })
    } catch {
      setS(null)
    }
  }, [])

  useEffect(() => { void load() }, [load])
  // the QR and the connection change while the page is open
  useEffect(() => {
    const t = setInterval(() => void load(), 8000)
    return () => clearInterval(t)
  }, [load])

  if (s === undefined) return <Skeleton className="h-96 rounded-xl" />
  if (s === null) return <Card><CardContent className="px-6 text-text-muted">برای واتس‌اپ، برنامه باید به سرور وصل باشد.</CardContent></Card>

  const run = async (name: string, fn: () => Promise<void>, ok?: string) => {
    setBusy(name)
    try {
      await fn()
      resetWhatsAppCache()
      if (ok) toast.success(ok)
      await load()
    } catch (e) {
      toast.error('انجام نشد', { description: errorText(e) })
    } finally {
      setBusy(null)
    }
  }

  const num = (v: string) => Math.max(0, Math.round(Number(toEn(v).replace(/[^\d]/g, '')) || 0))

  return (
    <div className="flex max-w-3xl flex-col gap-4">
      <Card data-anim="block">
        <CardHeader className="px-6">
          <CardTitle className="flex flex-wrap items-center gap-2"><MessageCircle className="size-5 text-brand-green" aria-hidden />ارسال با واتس‌اپ
            <Badge variant={s.gateway.state === 'connected' ? 'default' : 'secondary'}>{STATE_LABEL[s.gateway.state]}</Badge>
          </CardTitle>
          <CardDescription>مدیر و کارمندان می‌توانند عکس ساخته‌شده، پیش‌فاکتور و پیام را با یک کلیک برای مشتری بفرستند. پیام‌ها در صف می‌روند و سرویس جداگانهٔ <bdi dir="ltr">yaprak-wa</bdi> (با شمارهٔ جدا) یکی‌یکی می‌فرستد؛ سرعت را همین‌جا محدود می‌کنید.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-5 px-6">
          <label className="flex min-h-16 cursor-pointer items-center justify-between gap-4 rounded-sm border border-border-soft px-4 py-3">
            <span className="flex flex-col gap-0.5"><span className="text-body font-semibold">ارسال با واتس‌اپ فعال باشد</span><span className="text-caption text-text-muted">اگر خاموش باشد دکمه‌های واتس‌اپ در پنل دیده نمی‌شود. روشن کردنش کلید اتصال می‌خواهد.</span></span>
            <Switch checked={s.enabled} disabled={busy === 'enable'} aria-label="ارسال با واتس‌اپ فعال باشد" onCheckedChange={(v) => void run('enable', () => whatsappService.saveSettings({ enabled: v }))} />
          </label>

          {s.qr && (
            <div className="flex flex-col items-center gap-3 rounded-lg border border-brand-green/30 bg-brand-sage/20 p-4 text-center">
              <img src={s.qr} alt="QR واتس‌اپ" className="size-56 rounded-sm bg-white p-2" />
              <p className="text-label">در گوشی شمارهٔ جدا: واتس‌اپ ← دستگاه‌های متصل ← اتصال دستگاه، و این کد را اسکن کنید.</p>
            </div>
          )}
          {s.gateway.state === 'connected' && s.gateway.phone && <p className="text-label text-text-secondary">شمارهٔ فرستنده: <bdi dir="ltr" className="font-semibold text-text-primary">{s.gateway.phone}</bdi></p>}

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {([['در صف', s.stats.queued], ['ناموفق (۲۴ ساعت)', s.stats.failed], ['امروز فرستاده شد', s.stats.sentToday], ['ساعت گذشته', s.stats.sentLastHour]] as const).map(([l, v]) => (
              <div key={l} className="flex flex-col gap-1 rounded-lg border border-border-soft p-3"><span className="text-caption text-text-muted">{l}</span><span className="text-h3 font-bold">{toFa(v)}</span></div>
            ))}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field>
              <FieldLabel htmlFor="wa-hour">سقف پیام در ساعت</FieldLabel>
              <Input id="wa-hour" dir="ltr" inputMode="numeric" value={String(limits.hourlyLimit)} onChange={(e) => setLimits({ ...limits, hourlyLimit: num(e.target.value) })} className="h-12 text-start" />
              <FieldDescription>برای کم‌خطر ماندن شماره، عدد کوچک بگذارید (پیشنهاد: ۳۰).</FieldDescription>
            </Field>
            <Field>
              <FieldLabel htmlFor="wa-gap">حداقل فاصلهٔ دو پیام (ثانیه)</FieldLabel>
              <Input id="wa-gap" dir="ltr" inputMode="numeric" value={String(limits.minGapSeconds)} onChange={(e) => setLimits({ ...limits, minGapSeconds: num(e.target.value) })} className="h-12 text-start" />
            </Field>
          </div>
          <div className="flex flex-wrap gap-3">
            <Button size="lg" disabled={busy === 'limits'} onClick={() => void run('limits', () => whatsappService.saveSettings(limits), 'ذخیره شد')}>{busy === 'limits' ? <Spinner data-icon="inline-start" /> : <Save data-icon="inline-start" aria-hidden />} ذخیره</Button>
            <Button size="lg" variant="outline" disabled={busy === 'key'} onClick={() => void run('key', async () => { setKey(await whatsappService.newKey()) })}>
              {busy === 'key' ? <Spinner data-icon="inline-start" /> : <KeyRound data-icon="inline-start" aria-hidden />} {s.key.configured ? 'ساخت کلید تازه' : 'ساخت کلید اتصال'}
            </Button>
          </div>
          {s.key.configured && <p className="text-caption text-text-muted">کلید فعلی: <bdi dir="ltr">{s.key.hint}</bdi>. کلید تازه، کلید قبلی را از کار می‌اندازد و باید در سرویس واتس‌اپ عوض شود.</p>}
          <p className="rounded-lg bg-warning/10 p-3 text-caption text-warning">این اتصال با کتابخانهٔ غیررسمی open-wa است و خلاف شرایط استفادهٔ واتس‌اپ؛ شمارهٔ فرستنده ممکن است بسته شود. فقط پیام‌های تکی و کم‌حجم به مشتری‌ای که شماره‌اش را داده، و فقط با شمارهٔ جدا. راه‌اندازی سرویس در <bdi dir="ltr">yaprak-wa/README.md</bdi> است.</p>
        </CardContent>
      </Card>

      <Card data-anim="block" className="gap-0 overflow-hidden py-0">
        <CardHeader className="px-6 py-5"><CardTitle>آخرین پیام‌ها</CardTitle><CardDescription>پیام ناموفق را دوباره امتحان کنید و پیام در صف را لغو کنید.</CardDescription></CardHeader>
        {rows.length === 0 ? (
          <CardContent className="px-6 pb-6 text-label text-text-muted">هنوز پیامی فرستاده نشده است.</CardContent>
        ) : (
          <ul className="flex flex-col px-6 pb-3">
            {rows.map((m) => (
              <li key={m.id} className="flex flex-wrap items-center gap-3 border-b border-border-soft py-3 last:border-b-0">
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-label font-semibold">{m.kind === 'image' ? '🖼 ' : ''}{m.text || '(تصویر)'}</span>
                  <span className="text-caption text-text-muted">{m.by} · {timeAgoFa(m.createdAt)}{m.about ? ` · ${m.about}` : ''}{m.error ? ` · ${m.error}` : ''}</span>
                </span>
                <Badge className={cn(TONE[m.status])}>{WA_STATUS_LABEL[m.status]}</Badge>
                {m.status === 'failed' && <Button size="icon-sm" variant="ghost" aria-label="دوباره امتحان" onClick={() => void run(m.id, async () => { await whatsappService.retry(m.id) })}><RotateCw aria-hidden /></Button>}
                {m.status === 'queued' && <Button size="icon-sm" variant="ghost" aria-label="لغو" onClick={() => void run(m.id, async () => { await whatsappService.cancel(m.id) })}><X aria-hidden /></Button>}
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Dialog open={Boolean(key)} onOpenChange={(o) => !o && setKey(null)}>
        <DialogContent dir="rtl" className="max-w-md gap-4">
          <DialogTitle>کلید اتصال سرویس واتس‌اپ</DialogTitle>
          <DialogDescription>این کلید فقط همین یک بار نشان داده می‌شود. آن را به‌عنوان <bdi dir="ltr">GATEWAY_KEY</bdi> در سرویس <bdi dir="ltr">yaprak-wa</bdi> بگذارید.</DialogDescription>
          <code dir="ltr" className="break-all rounded-sm bg-surface-soft p-3 text-start text-caption">{key}</code>
          <Button onClick={() => { void navigator.clipboard?.writeText(key ?? ''); toast.success('کپی شد') }}><Copy data-icon="inline-start" aria-hidden /> کپی کلید</Button>
        </DialogContent>
      </Dialog>
    </div>
  )
}
