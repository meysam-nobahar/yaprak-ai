import { useCallback, useEffect, useState } from 'react'
import { CircleAlert, ExternalLink, Link2, Plug, PlugZap, Save, Send } from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Spinner } from '@/components/ui/spinner'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { adminMessagingService } from '@/services/adminMessaging.service'
import type { ChannelView } from '@/services/adminMessaging.service'
import { toFa } from '@/utils/format'

const errorText = (e: unknown) => (e instanceof Error ? e.message : 'انجام نشد.')

function Toggle({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex min-h-16 cursor-pointer items-center justify-between gap-4 rounded-lg border border-border-soft px-4 py-3">
      <span className="flex flex-col gap-0.5">
        <span className="text-body font-semibold">{label}</span>
        {hint && <span className="text-caption text-text-muted">{hint}</span>}
      </span>
      <Switch checked={checked} onCheckedChange={onChange} aria-label={label} />
    </label>
  )
}

/** Settings → "ربات‌ها": connect the Bale bot and decide what it says and does. */
export function BotSettings() {
  const [view, setView] = useState<ChannelView | null | undefined>(undefined)
  const [token, setToken] = useState('')
  const [welcome, setWelcome] = useState('')
  const [consent, setConsent] = useState('')
  const [chatId, setChatId] = useState('')
  const [busy, setBusy] = useState<string | null>(null)

  const apply = useCallback((v: ChannelView) => {
    setView(v)
    setWelcome(v.welcomeText)
    setConsent(v.consentText)
  }, [])

  useEffect(() => {
    adminMessagingService.load().then((v) => (v ? apply(v) : setView(null))).catch(() => setView(null))
  }, [apply])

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

  if (view === undefined) return <Skeleton className="h-96 rounded-2xl" />
  if (view === null) return <Card className="p-8 text-center text-text-secondary">برای تنظیم ربات، برنامه باید به سرور وصل باشد.</Card>

  const textsChanged = welcome !== view.welcomeText || consent !== view.consentText

  return (
    <div className="flex flex-col gap-5">
      {view.dryRun && (
        <p role="status" className="flex items-start gap-3 rounded-xl border border-warning/30 bg-warning/10 p-4 text-label">
          <CircleAlert className="mt-0.5 size-5 shrink-0 text-warning" aria-hidden />
          <span>سرور در حالت آزمایشی است: هیچ پیامی واقعاً به بله فرستاده نمی‌شود و فقط ثبت می‌شود. روی سرور اصلی این حالت خاموش است؛ برای آزمایش واقعی در توسعه، متغیر <bdi dir="ltr">MESSAGING_DRY_RUN=false</bdi> را بگذارید.</span>
        </p>
      )}

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-col gap-1">
              <CardTitle className="flex items-center gap-2 text-h3"><Plug className="size-5 text-brand-green" aria-hidden /> ربات بله</CardTitle>
              <CardDescription>مشتری‌ها از سایت وارد ربات می‌شوند و نسخهٔ با کیفیت تصویر را همان‌جا می‌گیرند.</CardDescription>
            </div>
            <Badge variant={view.enabled ? 'secondary' : 'outline'} className={view.enabled ? 'text-success' : ''}>{view.enabled ? 'فعال' : 'غیرفعال'}</Badge>
          </div>
        </CardHeader>
        <CardContent className="flex flex-col gap-5">
          <ol className="flex flex-col gap-1.5 rounded-lg bg-surface-soft p-4 text-label leading-relaxed text-text-secondary">
            <li>۱. در بله به «BotFather» پیام بدهید و یک ربات بسازید؛ توکن و نام کاربری ربات را بگیرید.</li>
            <li>۲. توکن را اینجا ذخیره کنید (رمزشده روی سرور نگه داشته می‌شود و دوباره نشان داده نمی‌شود).</li>
            <li>۳. روی «اتصال و فعال‌سازی» بزنید؛ سایت باید با https باز شده باشد تا بله بتواند پیام‌ها را برساند.</li>
          </ol>

          <Field>
            <FieldLabel htmlFor="bale-token">توکن ربات</FieldLabel>
            <div className="flex gap-2">
              <Input id="bale-token" dir="ltr" type="password" autoComplete="off" value={token} onChange={(e) => setToken(e.target.value)} placeholder={view.hasToken ? `ذخیره‌شده (…${view.tokenHint ?? ''})؛ برای تغییر، توکن تازه را بنویسید` : '123456789:AA…'} className="h-12 text-start" />
              <Button disabled={token.trim().length < 10 || busy !== null} onClick={() => run('token', async () => { apply(await adminMessagingService.save({ token: token.trim() })); setToken('') }, 'توکن ذخیره شد')}>
                {busy === 'token' ? <Spinner /> : <Save data-icon="inline-start" aria-hidden />} ذخیره
              </Button>
            </div>
            {view.hasToken && !view.tokenReadable && <FieldDescription className="text-error">توکن ذخیره‌شده خوانده نمی‌شود (کلید رمزنگاری سرور عوض شده). دوباره آن را وارد کنید.</FieldDescription>}
          </Field>

          <div className="flex flex-wrap items-center gap-3">
            <Button disabled={!view.hasToken || !view.tokenReadable || busy !== null} onClick={() => run('connect', async () => apply(await adminMessagingService.connect()), 'ربات وصل و فعال شد')}>
              {busy === 'connect' ? <Spinner /> : <PlugZap data-icon="inline-start" aria-hidden />} {view.enabled ? 'اتصال دوباره' : 'اتصال و فعال‌سازی'}
            </Button>
            {view.enabled && (
              <Button variant="outline" disabled={busy !== null} onClick={() => run('off', async () => apply(await adminMessagingService.disconnect()), 'ربات غیرفعال شد')}>غیرفعال کردن</Button>
            )}
            {view.botUsername && (
              <a href={`https://ble.ir/${view.botUsername}`} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 text-label font-semibold text-brand-green hover:underline">
                <Link2 className="size-4" aria-hidden /> <bdi dir="ltr">@{view.botUsername}</bdi> <ExternalLink className="size-3.5" aria-hidden />
              </a>
            )}
          </div>
          {view.lastError && <p className="rounded-lg bg-error/10 p-3 text-label text-error">آخرین خطا: {view.lastError}</p>}

          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              ['وصل‌شده', view.stats.linked],
              ['عضو خبرنامه', view.stats.newsletter],
              ['قطع‌کرده', view.stats.stopped],
              ['ربات را بسته‌اند', view.stats.blocked],
            ].map(([label, n]) => (
              <div key={label} className="flex flex-col gap-1 rounded-lg bg-surface-soft p-3">
                <dt className="text-caption text-text-muted">{label}</dt>
                <dd className="text-h3 font-bold">{toFa(Number(n))}</dd>
              </div>
            ))}
          </dl>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-h3">رفتار ربات</CardTitle>
          <CardDescription>پیام‌ها و امکاناتی که مشتری در ربات می‌بیند.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-5">
          <div className="grid gap-3 md:grid-cols-2">
            <Toggle label="ارسال خودکار پیش‌نمایش" hint="هر تصویر تمام‌شده با کیفیت کامل برای مشتریِ وصل‌شده فرستاده می‌شود." checked={view.autoSendResults} onChange={(autoSendResults) => run('auto', async () => apply(await adminMessagingService.save({ autoSendResults })))} />
            <Toggle label="دکمهٔ «آخرین پیش‌نمایش من»" checked={view.modules.results} onChange={(results) => run('mod-r', async () => apply(await adminMessagingService.save({ modules: { results } })))} />
            <Toggle label="خبرنامه" hint="کلید عضویت و /stop در ربات فعال باشد." checked={view.modules.newsletter} onChange={(newsletter) => run('mod-n', async () => apply(await adminMessagingService.save({ modules: { newsletter } })))} />
            <Toggle label="خبرنامه از ابتدا روشن باشد" hint="خاموش بماند تا مشتری خودش آگاهانه فعالش کند (پیشنهاد می‌شود)." checked={view.newsletterDefault} onChange={(newsletterDefault) => run('nl-def', async () => apply(await adminMessagingService.save({ newsletterDefault })))} />
          </div>

          <Field>
            <FieldLabel htmlFor="bot-welcome">پیام خوش‌آمد</FieldLabel>
            <Textarea id="bot-welcome" rows={3} maxLength={500} value={welcome} onChange={(e) => setWelcome(e.target.value)} className="resize-none rounded-sm p-4" />
            <FieldDescription>برای آوردن نام مشتری از <bdi dir="ltr">{'{name}'}</bdi> استفاده کنید.</FieldDescription>
          </Field>
          <Field>
            <FieldLabel htmlFor="bot-consent">متن رضایت خبرنامه</FieldLabel>
            <Textarea id="bot-consent" rows={3} maxLength={500} value={consent} onChange={(e) => setConsent(e.target.value)} className="resize-none rounded-sm p-4" />
            <FieldDescription>این متن کنار کلید خبرنامه نشان داده می‌شود و هر بار که مشتری فعالش کند، همراه زمان ذخیره می‌شود.</FieldDescription>
          </Field>
          <div>
            <Button disabled={!textsChanged || welcome.trim().length === 0 || consent.trim().length === 0 || busy !== null} onClick={() => run('texts', async () => apply(await adminMessagingService.save({ welcomeText: welcome.trim(), consentText: consent.trim() })), 'متن‌ها ذخیره شد')}>
              {busy === 'texts' ? <Spinner /> : <Save data-icon="inline-start" aria-hidden />} ذخیرهٔ متن‌ها
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-h3">پیام آزمایشی</CardTitle>
          <CardDescription>برای اطمینان از کار کردن مسیر ارسال. شناسهٔ گفتگوی عددی خودتان را بنویسید (ابتدا ربات را در بله استارت کنید).</CardDescription>
        </CardHeader>
        <CardContent className="flex gap-2">
          <Input dir="ltr" inputMode="numeric" value={chatId} onChange={(e) => setChatId(e.target.value)} placeholder="123456789" className="h-12 text-start" aria-label="شناسهٔ گفتگو" />
          <Button variant="outline" disabled={!view.hasToken || !/^-?\d{3,20}$/.test(chatId.trim()) || busy !== null} onClick={() => run('test', () => adminMessagingService.test(chatId.trim()), 'پیام آزمایشی فرستاده شد')}>
            {busy === 'test' ? <Spinner /> : <Send data-icon="inline-start" aria-hidden />} ارسال
          </Button>
        </CardContent>
      </Card>
    </div>
  )
}
