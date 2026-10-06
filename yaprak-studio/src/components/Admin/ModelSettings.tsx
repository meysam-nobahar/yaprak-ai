import { useCallback, useEffect, useRef, useState } from 'react'
import { CheckCircle2, Eye, ImageIcon, KeyRound, MessageCircle, RotateCcw, Save, ScrollText, Wifi, XCircle } from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Spinner } from '@/components/ui/spinner'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { adminSettingsService } from '@/services/adminSettings.service'
import type { AdminSettings, ChatModelInfo, ImageModelInfo, ImageService, KeyState, SettingsPatch } from '@/services/adminSettings.service'
import { toFa } from '@/utils/format'

const PROVIDERS = { openrouter: 'OpenRouter (پیش‌فرض)', kie: 'KIE.AI (Gemini Nano Banana)', gemini: 'Google Gemini (مستقیم)', mock: 'آفلاین (آزمایشی)' } as const
const IMAGE_MODELS = {
  openrouter: ['google/gemini-2.5-flash-image', 'google/gemini-3.1-flash-image', 'openai/gpt-image-1-mini'],
  kie: ['google/nano-banana-edit'],
  gemini: ['gemini-2.5-flash-image'],
} as const
const KEY_LABEL = { openrouter: 'کلید API سرویس OpenRouter', kie: 'کلید API سرویس KIE.AI', gemini: 'کلید API گوگل' } as const

const modelOf = (s: AdminSettings, p: ImageService) => (p === 'openrouter' ? s.image.openrouterModel : p === 'gemini' ? s.image.geminiModel : p === 'kie' ? s.image.kieModel : '')
const keyStateOf = (s: AdminSettings, p: ImageService) => (p === 'openrouter' ? s.image.openrouterKey : p === 'gemini' ? s.image.geminiKey : s.image.kieKey)

const errorText = (e: unknown) => (e instanceof Error ? e.message : 'انجام نشد.')

function KeyField({ id, label, state, value, onChange }: { id: string; label: string; state: KeyState; value: string; onChange: (v: string) => void }) {
  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <div className="relative">
        <KeyRound className="pointer-events-none absolute inset-y-0 start-3 my-auto size-4 text-text-muted" aria-hidden />
        <Input id={id} dir="ltr" type="password" autoComplete="off" value={value} onChange={(e) => onChange(e.target.value)} placeholder={state.configured ? `${state.hint} — برای تغییر، کلید جدید را وارد کنید` : 'کلید API را وارد کنید'} className="ps-10 text-start" />
      </div>
      <FieldDescription>
        {state.configured ? `کلید فعلی از ${state.source === 'admin' ? 'همین پنل' : 'تنظیمات سرور'} آمده است. کلید در سرور ذخیره می‌شود و دوباره نمایش داده نمی‌شود.` : 'هنوز کلیدی تنظیم نشده است.'}
      </FieldDescription>
    </Field>
  )
}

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
        <p role="status" className={`flex items-start gap-2 text-label ${state.ok ? 'text-brand-green' : 'text-error'}`}>
          {state.ok ? <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden /> : <XCircle className="mt-0.5 size-4 shrink-0" aria-hidden />}
          <span>{state.message}</span>
        </p>
      )}
    </div>
  )
}

/** Admin: image service + model, chat model + vision pre-pass, and the editable image prompt. */
export function ModelSettings() {
  const [settings, setSettings] = useState<AdminSettings | null | undefined>(undefined)
  const [error, setError] = useState<string | null>(null)

  // editable copies
  const [provider, setProvider] = useState<ImageService>('openrouter')
  const [imageModel, setImageModel] = useState('')
  const [imageKey, setImageKey] = useState('')
  const [chatModel, setChatModel] = useState('')
  const [fallback, setFallback] = useState('')
  const [chatKey, setChatKey] = useState('')
  const [baseUrl, setBaseUrl] = useState('')
  const [analysisOn, setAnalysisOn] = useState(true)
  const [analysisModel, setAnalysisModel] = useState('')
  const [template, setTemplate] = useState('')
  const [models, setModels] = useState<ChatModelInfo[] | null>(null)
  const [orModels, setOrModels] = useState<ImageModelInfo[] | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [preview, setPreview] = useState<{ text: string; version: string; characters: number } | null>(null)
  const [pv, setPv] = useState({ productId: '', fabricId: '' })
  const area = useRef<HTMLTextAreaElement>(null)

  const hydrate = useCallback((s: AdminSettings) => {
    setSettings(s)
    setProvider(s.image.provider)
    setImageModel(modelOf(s, s.image.provider))
    setChatModel(s.chat.model)
    setFallback(s.chat.fallbackModel)
    setBaseUrl(s.chat.baseUrl)
    setAnalysisOn(s.analysis.enabled)
    setAnalysisModel(s.analysis.model)
    setTemplate(s.prompt.template)
    setImageKey('')
    setChatKey('')
    setPv((p) => ({ productId: p.productId || s.products[0]?.id || '', fabricId: p.fabricId || s.fabrics[0]?.id || '' }))
  }, [])

  useEffect(() => {
    adminSettingsService.load().then((s) => (s ? hydrate(s) : setSettings(null))).catch((e) => setError(errorText(e)))
  }, [hydrate])

  useEffect(() => {
    if (provider === 'openrouter' && !orModels) adminSettingsService.imageModels().then(setOrModels).catch(() => setOrModels([]))
  }, [provider, orModels])

  if (error) return <Card><CardContent className="px-6 text-error">{error}</CardContent></Card>
  if (settings === undefined) return <div className="grid gap-4"><Skeleton className="h-64" /><Skeleton className="h-64" /></div>
  if (settings === null) return <Card><CardContent className="px-6 text-text-muted">برای تنظیم مدل‌ها و پرامپت، برنامه باید به سرور وصل باشد.</CardContent></Card>

  const save = async (name: string, patch: SettingsPatch, done: string) => {
    setBusy(name)
    try {
      hydrate(await adminSettingsService.save(patch))
      toast.success(done)
    } catch (e) {
      toast.error('ذخیره نشد', { description: errorText(e) })
    } finally {
      setBusy(null)
    }
  }

  const saveImage = () => {
    const modelField = provider === 'openrouter' ? { openrouterModel: imageModel.trim() || null } : provider === 'gemini' ? { geminiModel: imageModel.trim() || null } : provider === 'kie' ? { kieModel: imageModel.trim() || null } : {}
    const k = imageKey.trim()
    const keyField = k ? (provider === 'openrouter' ? { openrouterApiKey: k } : provider === 'gemini' ? { geminiApiKey: k } : { kieApiKey: k }) : {}
    return save('image', { image: { provider, ...modelField, ...keyField } }, 'تنظیمات تصویرسازی ذخیره شد')
  }

  const saveChat = () =>
    save('chat', {
      chat: { model: chatModel.trim() || null, fallbackModel: fallback.trim() || null, baseUrl: baseUrl.trim() || null, ...(chatKey.trim() ? { apiKey: chatKey.trim() } : {}) },
      analysis: { enabled: analysisOn, model: analysisModel.trim() || null },
    }, 'تنظیمات گفتگو ذخیره شد')

  const loadModels = async () => {
    setBusy('models')
    try { setModels(await adminSettingsService.chatModels()) } catch (e) { toast.error('فهرست مدل‌ها دریافت نشد', { description: errorText(e) }) } finally { setBusy(null) }
  }

  const insertVar = (name: string) => {
    const el = area.current
    const token = `{{${name}}}`
    if (!el) return setTemplate((t) => t + token)
    const [a, b] = [el.selectionStart, el.selectionEnd]
    setTemplate(template.slice(0, a) + token + template.slice(b))
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(a + token.length, a + token.length) })
  }

  const runPreview = async () => {
    setBusy('preview')
    try { setPreview(await adminSettingsService.preview({ ...pv, template })) } catch (e) { toast.error('پیش‌نمایش ساخته نشد', { description: errorText(e) }) } finally { setBusy(null) }
  }

  const modelOptions = (vision: boolean) => (models ?? []).filter((m) => !vision || m.vision)
  const imagePresets: readonly string[] = provider === 'mock' ? [] : provider === 'openrouter' && orModels ? orModels.map((m) => m.id) : IMAGE_MODELS[provider]
  const orNote = provider === 'openrouter' ? orModels?.find((m) => m.id === imageModel)?.note : undefined
  const templateChanged = template !== settings.prompt.template
  const keyState = keyStateOf(settings, provider === 'mock' ? 'openrouter' : provider)

  const modelPicker = (id: string, label: string, value: string, set: (v: string) => void, vision = false) => (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      {models ? (
        <Select value={value} onValueChange={set} dir="rtl">
          <SelectTrigger id={id} dir="ltr" className="h-12 text-start"><SelectValue /></SelectTrigger>
          <SelectContent dir="ltr" className="max-h-72">
            {!modelOptions(vision).some((m) => m.id === value) && <SelectItem value={value}>{value}</SelectItem>}
            {modelOptions(vision).map((m) => <SelectItem key={m.id} value={m.id}>{m.id}</SelectItem>)}
          </SelectContent>
        </Select>
      ) : (
        <Input id={id} dir="ltr" value={value} onChange={(e) => set(e.target.value)} className="text-start" />
      )}
    </Field>
  )

  return (
    <div className="flex flex-col gap-4">
      <Card data-anim="block">
        <CardHeader className="px-6">
          <CardTitle className="flex items-center gap-2"><ImageIcon className="size-5 text-brand-green" aria-hidden />ساخت تصویر</CardTitle>
          <CardDescription>مدلی که عکس اتاق را با مبل و پارچه می‌سازد. سرویس‌دهنده‌ی پیش‌فرض OpenRouter است و می‌توانید هر سرویس دیگری را انتخاب کنید؛ تنظیمات و کلید هر سرویس جدا نگهداری می‌شود. تغییرها بدون راه‌اندازی دوباره‌ی سرور اعمال می‌شوند.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-5 px-6">
          <div className="grid gap-4 md:grid-cols-2">
            <Field>
              <FieldLabel htmlFor="im-provider">سرویس‌دهنده</FieldLabel>
              <Select value={provider} onValueChange={(v) => { const p = v as typeof provider; setProvider(p); setImageModel(modelOf(settings, p)); setImageKey('') }} dir="rtl">
                <SelectTrigger id="im-provider" className="h-12"><SelectValue /></SelectTrigger>
                <SelectContent dir="rtl">{Object.entries(PROVIDERS).map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}</SelectContent>
              </Select>
            </Field>
            {provider !== 'mock' && (
              <Field>
                <FieldLabel htmlFor="im-model">نام مدل</FieldLabel>
                <Input id="im-model" dir="ltr" list="im-presets" value={imageModel} onChange={(e) => setImageModel(e.target.value)} className="text-start" />
                <datalist id="im-presets">{imagePresets.map((m) => <option key={m} value={m} />)}</datalist>
                <FieldDescription>می‌توانید نام هر مدل دیگری را که سرویس‌دهنده پشتیبانی می‌کند وارد کنید.{orNote ? <> هزینه‌ی خروجی این مدل: <bdi dir="ltr">{orNote}</bdi></> : null}</FieldDescription>
              </Field>
            )}
          </div>
          {provider !== 'mock' && <KeyField id="im-key" label={KEY_LABEL[provider]} state={keyState} value={imageKey} onChange={setImageKey} />}
          {provider === 'mock' && <p className="rounded-sm bg-surface-soft p-4 text-label text-text-secondary">در حالت آفلاین، تصویر با ترکیب ساده‌ی عکس‌ها ساخته می‌شود و هوش مصنوعی استفاده نمی‌شود. فقط برای آزمایش مناسب است.</p>}
          <div className="flex flex-wrap items-start gap-3">
            <Button type="button" onClick={saveImage} disabled={busy === 'image'}>{busy === 'image' ? <Spinner data-icon="inline-start" /> : <Save data-icon="inline-start" aria-hidden />} ذخیره</Button>
            <TestButton target="image" />
          </div>
        </CardContent>
      </Card>

      <Card data-anim="block">
        <CardHeader className="px-6">
          <CardTitle className="flex items-center gap-2"><MessageCircle className="size-5 text-brand-green" aria-hidden />گفتگو و تحلیل اتاق</CardTitle>
          <CardDescription>مدل‌های دستیار مشتری و پنل مدیریت، و تحلیل خودکار عکس اتاق قبل از ساخت تصویر (دقت چیدمان را بالا می‌برد). هر سرویس سازگار با OpenAI را می‌توان جایگزین کرد.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-5 px-6">
          <div className="grid gap-4 md:grid-cols-2">
            {modelPicker('ch-model', 'مدل اصلی گفتگو', chatModel, setChatModel)}
            {modelPicker('ch-fallback', 'مدل جایگزین', fallback, setFallback)}
          </div>
          <Button type="button" variant="outline" onClick={loadModels} disabled={busy === 'models'} className="w-fit">
            {busy === 'models' ? <Spinner data-icon="inline-start" /> : null} {models ? `${toFa(models.length)} مدل دریافت شد` : 'دریافت فهرست مدل‌ها از سرویس'}
          </Button>
          <div className="grid gap-4 md:grid-cols-2">
            <Field>
              <FieldLabel htmlFor="ch-url">آدرس سرویس (OpenAI-compatible)</FieldLabel>
              <Input id="ch-url" dir="ltr" value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} className="text-start" />
            </Field>
            <KeyField id="ch-key" label="کلید API گفتگو" state={settings.chat.key} value={chatKey} onChange={setChatKey} />
          </div>
          <label className="flex min-h-16 cursor-pointer items-center justify-between gap-4 rounded-sm border border-border-soft px-4 py-3">
            <span className="flex flex-col gap-0.5">
              <span className="text-body font-semibold">تحلیل خودکار عکس اتاق</span>
              <span className="text-caption text-text-muted">یک مدل بینایی ارزان، نور و جای مناسب مبل را توصیف می‌کند و به پرامپت اضافه می‌شود. چند ثانیه به زمان ساخت اضافه می‌کند.</span>
            </span>
            <Switch checked={analysisOn} onCheckedChange={setAnalysisOn} aria-label="تحلیل خودکار عکس اتاق" />
          </label>
          {analysisOn && modelPicker('ch-vision', 'مدل تحلیل عکس (باید بینایی داشته باشد)', analysisModel, setAnalysisModel, true)}
          <div className="flex flex-wrap items-start gap-3">
            <Button type="button" onClick={saveChat} disabled={busy === 'chat'}>{busy === 'chat' ? <Spinner data-icon="inline-start" /> : <Save data-icon="inline-start" aria-hidden />} ذخیره</Button>
            <TestButton target="chat" />
          </div>
        </CardContent>
      </Card>

      <Card data-anim="block">
        <CardHeader className="px-6">
          <CardTitle className="flex flex-wrap items-center gap-2">
            <ScrollText className="size-5 text-brand-green" aria-hidden />پرامپت ساخت تصویر
            <Badge variant={settings.prompt.isDefault ? 'secondary' : 'default'}><bdi dir="ltr">{settings.prompt.version}</bdi></Badge>
            {!settings.prompt.isDefault && <Badge variant="outline">ویرایش‌شده</Badge>}
          </CardTitle>
          <CardDescription>متن انگلیسی که همراه عکس‌ها به مدل داده می‌شود (برای Gemini بهینه شده است). جاهای <bdi dir="ltr">{'{{...}}'}</bdi> برای هر درخواست پر می‌شوند. هر ساخت با نسخه‌ی پرامپتش ثبت می‌شود تا نتیجه‌ها قابل مقایسه باشند.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4 px-6">
          <div className="flex flex-wrap gap-2" aria-label="متغیرها">
            {settings.templateVars.map((v) => (
              <button key={v.name} type="button" title={v.description} onClick={() => insertVar(v.name)} className="rounded-full border border-border-default bg-surface px-3 py-1.5 text-caption transition-colors hover:bg-surface-selected">
                <bdi dir="ltr">{`{{${v.name}}}`}</bdi>{v.required && <span className="text-error"> *</span>}
              </button>
            ))}
          </div>
          <Textarea ref={area} dir="ltr" lang="en" spellCheck={false} value={template} onChange={(e) => setTemplate(e.target.value)} rows={24} className="min-h-96 resize-y rounded-sm p-4 text-start font-mono text-[13px] leading-relaxed" aria-label="متن پرامپت" />
          <div className="flex flex-wrap items-center justify-between gap-3 text-caption text-text-muted">
            <span>{toFa(template.length)} نویسه از {toFa(8000)}</span>
            <span>متغیرهای ستاره‌دار (*) باید در متن باشند.</span>
          </div>
          <div className="flex flex-wrap items-end gap-3">
            <Button type="button" onClick={() => save('prompt', { promptTemplate: template }, 'پرامپت ذخیره شد و از ساخت بعدی اعمال می‌شود')} disabled={busy === 'prompt' || !templateChanged}>
              {busy === 'prompt' ? <Spinner data-icon="inline-start" /> : <Save data-icon="inline-start" aria-hidden />} ذخیره‌ی پرامپت
            </Button>
            <Button type="button" variant="outline" disabled={settings.prompt.isDefault && !templateChanged} onClick={() => (settings.prompt.isDefault ? setTemplate(settings.prompt.defaultTemplate) : save('prompt', { promptTemplate: null }, 'به پرامپت پیش‌فرض برگشت'))}>
              <RotateCcw data-icon="inline-start" aria-hidden /> بازگشت به پیش‌فرض
            </Button>
          </div>
          <div className="grid gap-3 rounded-lg border border-border-soft bg-surface-soft p-4 md:grid-cols-[1fr_1fr_auto] md:items-end">
            <Field>
              <FieldLabel htmlFor="pv-product">مبل نمونه</FieldLabel>
              <Select value={pv.productId} onValueChange={(v) => setPv((p) => ({ ...p, productId: v }))} dir="rtl">
                <SelectTrigger id="pv-product" className="h-12"><SelectValue /></SelectTrigger>
                <SelectContent dir="rtl">{settings.products.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent>
              </Select>
            </Field>
            <Field>
              <FieldLabel htmlFor="pv-fabric">پارچه‌ی نمونه</FieldLabel>
              <Select value={pv.fabricId} onValueChange={(v) => setPv((p) => ({ ...p, fabricId: v }))} dir="rtl">
                <SelectTrigger id="pv-fabric" className="h-12"><SelectValue /></SelectTrigger>
                <SelectContent dir="rtl">{settings.fabrics.map((f) => <SelectItem key={f.id} value={f.id}>{f.name}</SelectItem>)}</SelectContent>
              </Select>
            </Field>
            <Button type="button" variant="outline" size="lg" onClick={runPreview} disabled={busy === 'preview'}>
              {busy === 'preview' ? <Spinner data-icon="inline-start" /> : <Eye data-icon="inline-start" aria-hidden />} پیش‌نمایش متن نهایی
            </Button>
          </div>
        </CardContent>
      </Card>

      <Dialog open={Boolean(preview)} onOpenChange={(o) => !o && setPreview(null)}>
        <DialogContent dir="rtl" className="max-w-3xl gap-4">
          <DialogTitle>متن نهایی ارسالی به مدل</DialogTitle>
          <DialogDescription>نمونه‌ی واقعی با مبل و پارچه‌ی انتخابی و یک تحلیل اتاق نمونه · نسخه <bdi dir="ltr">{preview?.version}</bdi> · {toFa(preview?.characters ?? 0)} نویسه</DialogDescription>
          <pre dir="ltr" className="max-h-[60dvh] overflow-auto whitespace-pre-wrap rounded-sm bg-surface-soft p-4 text-start font-mono text-[12.5px] leading-relaxed">{preview?.text}</pre>
        </DialogContent>
      </Dialog>
    </div>
  )
}
