import { useEffect, useState } from 'react'
import { Activity, CheckCircle2, Globe, ImageIcon, MessageCircle, PlugZap, Save, Wifi, XCircle } from 'lucide-react'
import { toast } from 'sonner'
import { KeyField } from '@/components/Admin/KeyField'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Spinner } from '@/components/ui/spinner'
import { Switch } from '@/components/ui/switch'
import { adminSettingsService } from '@/services/adminSettings.service'
import type { AdminSettings, ChatModelOption, ConnectivityReport, ImageModelLive, Quality, Resolution, SettingsPatch, Tier } from '@/services/adminSettings.service'
import { Input } from '@/components/ui/input'
import { toFa } from '@/utils/format'
import { cn } from '@/lib/utils'

const TIER: Record<Tier, { label: string; tone: string }> = {
  quality: { label: 'بالاترین کیفیت', tone: 'bg-brand-sage/60 text-brand-green' },
  balanced: { label: 'متعادل', tone: 'bg-info/10 text-info' },
  fast: { label: 'سریع و ارزان', tone: 'bg-surface-soft text-text-secondary' },
}
const QUALITY_LABEL: Record<Quality, string> = { auto: 'خودکار (بالاترین ممکن)', low: 'پایین', medium: 'متوسط', high: 'بالا' }
const RESOLUTION_LABEL: Record<Resolution, string> = { auto: 'خودکار (۲K در صورت پشتیبانی)', '1K': '۱K', '2K': '۲K', '4K': '۴K (گران‌تر)' }
const NONE = '__none__'

const errorText = (e: unknown) => (e instanceof Error ? e.message : 'انجام نشد.')

function TestButton({ target }: { target: 'image' | 'chat' }) {
  const [state, setState] = useState<'idle' | 'busy' | { ok: boolean; message: string }>('idle')
  const run = async () => {
    setState('busy')
    try { setState(await adminSettingsService.test(target)) } catch (e) { setState({ ok: false, message: errorText(e) }) }
  }
  return (
    <div className="flex flex-col gap-2">
      <Button type="button" variant="outline" onClick={run} disabled={state === 'busy'} className="w-fit">
        {state === 'busy' ? <Spinner data-icon="inline-start" /> : <Wifi data-icon="inline-start" aria-hidden />} آزمون اتصال
      </Button>
      {typeof state === 'object' && (
        <p role="status" className={cn('flex items-start gap-2 text-label', state.ok ? 'text-brand-green' : 'text-error')}>
          {state.ok ? <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden /> : <XCircle className="mt-0.5 size-4 shrink-0" aria-hidden />}
          <span>{state.message}</span>
        </p>
      )}
    </div>
  )
}

const duration = (s: number) => (s < 120 ? `${toFa(s)} ثانیه` : s < 7200 ? `${toFa(Math.round(s / 60))} دقیقه` : s < 172800 ? `${toFa(Math.round(s / 3600))} ساعت` : `${toFa(Math.round(s / 86400))} روز`)

/** Measures the server's routes to OpenRouter (direct and through the relay) and to the bots, and how the server itself is doing. */
function ConnectivityCheck() {
  const [report, setReport] = useState<ConnectivityReport | null>(null)
  const [busy, setBusy] = useState(false)
  const run = async () => {
    setBusy(true)
    try { setReport(await adminSettingsService.connectivity()) } catch (e) { toast.error('آزمایش انجام نشد', { description: errorText(e) }) } finally { setBusy(false) }
  }
  return (
    <div className="flex flex-col gap-3">
      <Button type="button" variant="outline" onClick={() => void run()} disabled={busy} className="w-fit">
        {busy ? <Spinner data-icon="inline-start" /> : <Activity data-icon="inline-start" aria-hidden />} آزمایش مسیرها از سرور
      </Button>
      {report && (
        <div className="flex flex-col gap-2" role="status">
          {report.probes.map((p) => (
            <div key={p.id} className={cn('flex items-start gap-3 rounded-lg border px-3 py-2 text-label', p.ok ? 'border-brand-green/30 bg-brand-sage/20' : 'border-error/30 bg-error/5')}>
              {p.ok ? <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-brand-green" aria-hidden /> : <XCircle className="mt-0.5 size-4 shrink-0 text-error" aria-hidden />}
              <span className="flex flex-1 flex-col gap-0.5">
                <span className="font-semibold">{p.label}</span>
                <span className="text-caption text-text-secondary">{p.note}</span>
              </span>
              {p.ms !== null && <span className="text-caption tabular-nums text-text-muted">{toFa((p.ms / 1000).toFixed(1))} ثانیه</span>}
            </div>
          ))}
          <p className="text-caption text-text-muted">
            سرور {duration(report.server.uptimeSeconds)} است که بی‌وقفه روشن است · حافظه {toFa(report.server.rssMb)} مگابایت
            {report.server.uptimeSeconds < 900 && ' — اگر خودتان سرور را تازه راه نینداخته‌اید، یعنی سرور از کار افتاده و دوباره بالا آمده (معمولاً کمبود حافظه). در آروان مقدار RAM کانتینر را بیشتر کنید.'}
          </p>
        </div>
      )}
    </div>
  )
}

function ModelSelect({ id, label, value, onChange, options, allowNone, description }: {
  id: string; label: string; value: string; onChange: (v: string) => void
  options: { id: string; label: string; note?: string }[]; allowNone?: boolean; description?: string
}) {
  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Select value={value || NONE} onValueChange={(v) => onChange(v === NONE ? '' : v)} dir="rtl">
        <SelectTrigger id={id} className="h-12 w-full"><SelectValue /></SelectTrigger>
        <SelectContent dir="rtl">
          {allowNone && <SelectItem value={NONE}>بدون جایگزین</SelectItem>}
          {options.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}
        </SelectContent>
      </Select>
      {description && <FieldDescription>{description}</FieldDescription>}
    </Field>
  )
}

/** The one place for the AI connection: the OpenRouter key and which of the few curated models do which job. */
export function OpenRouterSettings({ settings, onChange }: { settings: AdminSettings; onChange: (s: AdminSettings) => void }) {
  const or = settings.openrouter
  const [key, setKey] = useState('')
  const [imageModel, setImageModel] = useState(or.image.model)
  const [imageFallback, setImageFallback] = useState(or.image.fallbackModel ?? '')
  const [quality, setQuality] = useState<Quality>(or.image.quality)
  const [resolution, setResolution] = useState<Resolution>(or.image.resolution)
  const [chatModel, setChatModel] = useState(or.chat.model)
  const [chatFallback, setChatFallback] = useState(or.chat.fallbackModel ?? '')
  const [analysisOn, setAnalysisOn] = useState(or.analysis.enabled)
  const [analysisModel, setAnalysisModel] = useState(or.analysis.model)
  const [live, setLive] = useState<{ image: ImageModelLive[]; chat: ChatModelOption[] } | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [relayUrl, setRelayUrl] = useState(or.relay?.url ?? '')
  const [relayKey, setRelayKey] = useState('')

  useEffect(() => {
    let alive = true
    adminSettingsService.openrouterModels().then((m) => { if (alive) setLive(m) }).catch(() => undefined)
    return () => { alive = false }
  }, [or.key.configured])

  const imageOptions: ImageModelLive[] = live?.image.length ? live.image : or.catalog.image.map((m) => ({ ...m, available: null, aspectRatios: [], resolutions: [], qualities: [] }))
  const chosen = imageOptions.find((m) => m.id === imageModel)

  const save = async (name: string, patch: SettingsPatch['openrouter'], done: string) => {
    setBusy(name)
    try {
      const next = await adminSettingsService.save({ openrouter: patch })
      onChange(next)
      setKey('')
      toast.success(done)
    } catch (e) {
      toast.error('ذخیره نشد', { description: errorText(e) })
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <Card data-anim="block">
        <CardHeader className="px-6">
          <CardTitle className="flex flex-wrap items-center gap-2"><PlugZap className="size-5 text-brand-green" aria-hidden />اتصال به OpenRouter <Badge variant={or.ready ? 'default' : 'secondary'}>{or.ready ? 'وصل' : 'آفلاین'}</Badge></CardTitle>
          <CardDescription>تنها سرویس هوش مصنوعی این سیستم است: ساخت تصویر، گفتگوی دستیار و تحلیل عکس اتاق همه با همین یک کلید انجام می‌شوند. بدون کلید، سیستم در حالت آفلاین (آزمایشی) کار می‌کند.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-5 px-6">
          <KeyField id="or-key" label="کلید API (openrouter.ai/keys)" state={or.key} value={key} onChange={setKey} />
          <div className="flex flex-wrap items-start gap-3">
            <Button type="button" onClick={() => save('key', { apiKey: key.trim() }, 'کلید ذخیره شد')} disabled={busy === 'key' || key.trim().length < 8}>
              {busy === 'key' ? <Spinner data-icon="inline-start" /> : <Save data-icon="inline-start" aria-hidden />} ذخیره‌ی کلید
            </Button>
            {or.key.source === 'admin' && <Button type="button" variant="ghost" onClick={() => save('key', { apiKey: null }, 'کلید برداشته شد')} disabled={busy === 'key'}>برداشتن کلید</Button>}
            <TestButton target="image" />
          </div>
        </CardContent>
      </Card>

      <Card data-anim="block">
        <CardHeader className="px-6">
          <CardTitle className="flex flex-wrap items-center gap-2"><Globe className="size-5 text-brand-green" aria-hidden />رلهٔ خارج از ایران <Badge variant={or.relay?.url ? 'default' : 'secondary'}>{or.relay?.url ? 'فعال' : 'خاموش'}</Badge></CardTitle>
          <CardDescription className="leading-relaxed">سرور در ایران است و مسیرش به OpenRouter فیلتر و ناپایدار است؛ نتیجه‌اش قطع شدن و کندی ساخت تصویر و خطای ۴۰۳ ربات است. با رله، درخواست‌ها از یک Worker رایگان در Cloudflare (خارج از ایران) رد می‌شوند. همان Worker ربات تلگرام را هم راه می‌اندازد؛ کد و راهنمای ساختش در «تنظیمات › دستیار مدیر» است.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-5 px-6">
          <div className="grid gap-4 md:grid-cols-2">
            <Field>
              <FieldLabel htmlFor="relay-url">نشانی رله</FieldLabel>
              <Input id="relay-url" dir="ltr" value={relayUrl} onChange={(e) => setRelayUrl(e.target.value)} placeholder="https://yaprak-relay.<name>.workers.dev" />
            </Field>
            <Field>
              <FieldLabel htmlFor="relay-key">کلید رله</FieldLabel>
              <Input id="relay-key" dir="ltr" value={relayKey} onChange={(e) => setRelayKey(e.target.value)} placeholder={or.relay?.keyConfigured ? '•••• (ذخیره شده)' : 'همان RELAY_KEY در Cloudflare'} autoComplete="off" />
            </Field>
          </div>
          <div className="flex flex-wrap items-start gap-3">
            <Button type="button" onClick={() => save('relay', { relayUrl: relayUrl.trim() || null, ...(relayKey.trim() ? { relayKey: relayKey.trim() } : {}) }, relayUrl.trim() ? 'رله فعال شد' : 'رله خاموش شد')} disabled={busy === 'relay'}>
              {busy === 'relay' ? <Spinner data-icon="inline-start" /> : <Save data-icon="inline-start" aria-hidden />} ذخیره
            </Button>
            {or.relay?.url && <Button type="button" variant="ghost" onClick={() => { setRelayUrl(''); void save('relay', { relayUrl: null, relayKey: null }, 'رله خاموش شد') }} disabled={busy === 'relay'}>خاموش کردن رله</Button>}
          </div>
          <ConnectivityCheck />
        </CardContent>
      </Card>

      <Card data-anim="block">
        <CardHeader className="px-6">
          <CardTitle className="flex items-center gap-2"><ImageIcon className="size-5 text-brand-green" aria-hidden />مدل ساخت تصویر</CardTitle>
          <CardDescription>فقط مدل‌هایی که برای این کار (ویرایش عکس واقعی اتاق با چند عکس مرجع) انتخاب شده‌اند. تغییر بدون راه‌اندازی دوباره‌ی سرور اعمال می‌شود.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-5 px-6">
          <div role="radiogroup" aria-label="مدل ساخت تصویر" className="grid gap-3 md:grid-cols-2">
            {imageOptions.map((m) => {
              const on = m.id === imageModel
              return (
                <button
                  key={m.id}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => { setImageModel(m.id); if (imageFallback === m.id) setImageFallback('') }}
                  className={cn('flex flex-col gap-2 rounded-lg border p-4 text-start transition-colors focus-visible:outline-2 focus-visible:outline-brand-green', on ? 'border-brand-green bg-brand-sage/30' : 'border-border-soft bg-surface hover:bg-surface-soft')}
                >
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="text-body font-bold">{m.label}</span>
                    <Badge className={TIER[m.tier].tone}>{TIER[m.tier].label}</Badge>
                    {m.available === false && <Badge variant="outline" className="text-error">فعلاً در OpenRouter نیست</Badge>}
                  </span>
                  <span className="text-caption leading-relaxed text-text-secondary">{m.note}</span>
                  <span className="flex flex-wrap items-center gap-x-3 text-caption text-text-muted">
                    <bdi dir="ltr">{m.id}</bdi>
                    <span>تا {toFa(m.maxReferences)} عکس مرجع</span>
                  </span>
                </button>
              )
            })}
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            <ModelSelect id="im-fallback" label="مدل جایگزین (اختیاری)" value={imageFallback} onChange={setImageFallback} allowNone options={imageOptions.filter((m) => m.id !== imageModel)} description="فقط وقتی مدل اصلی در دسترس نباشد یا تصویری برنگرداند، یک بار امتحان می‌شود." />
            <Field>
              <FieldLabel htmlFor="im-quality">کیفیت</FieldLabel>
              <Select value={quality} onValueChange={(v) => setQuality(v as Quality)} dir="rtl">
                <SelectTrigger id="im-quality" className="h-12 w-full"><SelectValue /></SelectTrigger>
                <SelectContent dir="rtl">{or.catalog.qualities.map((q) => <SelectItem key={q} value={q}>{QUALITY_LABEL[q]}</SelectItem>)}</SelectContent>
              </Select>
              <FieldDescription>{chosen && chosen.available !== null && chosen.qualities.length === 0 ? 'این مدل تنظیم کیفیت ندارد.' : 'فقط برای مدل‌هایی که پشتیبانی می‌کنند اعمال می‌شود.'}</FieldDescription>
            </Field>
            <Field>
              <FieldLabel htmlFor="im-res">اندازه‌ی خروجی</FieldLabel>
              <Select value={resolution} onValueChange={(v) => setResolution(v as Resolution)} dir="rtl">
                <SelectTrigger id="im-res" className="h-12 w-full"><SelectValue /></SelectTrigger>
                <SelectContent dir="rtl">{or.catalog.resolutions.map((r) => <SelectItem key={r} value={r}>{RESOLUTION_LABEL[r]}</SelectItem>)}</SelectContent>
              </Select>
              <FieldDescription>نسبت تصویر همیشه از روی عکس مشتری تنظیم می‌شود.</FieldDescription>
            </Field>
          </div>

          <Button
            type="button"
            className="w-fit"
            onClick={() => save('image', { imageModel, imageFallbackModel: imageFallback || null, quality, resolution }, 'مدل ساخت تصویر ذخیره شد')}
            disabled={busy === 'image'}
          >
            {busy === 'image' ? <Spinner data-icon="inline-start" /> : <Save data-icon="inline-start" aria-hidden />} ذخیره
          </Button>
        </CardContent>
      </Card>

      <Card data-anim="block">
        <CardHeader className="px-6">
          <CardTitle className="flex items-center gap-2"><MessageCircle className="size-5 text-brand-green" aria-hidden />گفتگو و تحلیل اتاق</CardTitle>
          <CardDescription>مدل دستیار مشتری و پنل، و تحلیل خودکار عکس اتاق قبل از ساخت تصویر. مدل جایگزین در یک درخواست، خود OpenRouter را به کار می‌گیرد.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-5 px-6">
          <div className="grid gap-4 md:grid-cols-2">
            <ModelSelect id="ch-model" label="مدل گفتگو" value={chatModel} onChange={(v) => { setChatModel(v); if (chatFallback === v) setChatFallback('') }} options={or.catalog.chat} />
            <ModelSelect id="ch-fallback" label="مدل جایگزین" value={chatFallback} onChange={setChatFallback} allowNone options={or.catalog.chat.filter((m) => m.id !== chatModel)} />
          </div>
          <label className="flex min-h-16 cursor-pointer items-center justify-between gap-4 rounded-sm border border-border-soft px-4 py-3">
            <span className="flex flex-col gap-0.5">
              <span className="text-body font-semibold">تحلیل خودکار عکس اتاق</span>
              <span className="text-caption text-text-muted">یک مدل بینایی، نور و جای مناسب مبل را توصیف می‌کند و به پرامپت اضافه می‌شود. چند ثانیه به زمان ساخت اضافه می‌کند.</span>
            </span>
            <Switch checked={analysisOn} onCheckedChange={setAnalysisOn} aria-label="تحلیل خودکار عکس اتاق" />
          </label>
          {analysisOn && <ModelSelect id="ch-vision" label="مدل تحلیل عکس" value={analysisModel} onChange={setAnalysisModel} options={or.catalog.chat} />}
          <div className="flex flex-wrap items-start gap-3">
            <Button
              type="button"
              onClick={() => save('chat', { chatModel, chatFallbackModel: chatFallback || null, analysisEnabled: analysisOn, analysisModel }, 'تنظیمات گفتگو ذخیره شد')}
              disabled={busy === 'chat'}
            >
              {busy === 'chat' ? <Spinner data-icon="inline-start" /> : <Save data-icon="inline-start" aria-hidden />} ذخیره
            </Button>
            <TestButton target="chat" />
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
