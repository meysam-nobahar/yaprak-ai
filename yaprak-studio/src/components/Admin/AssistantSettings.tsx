import { useCallback, useEffect, useMemo, useState } from 'react'
import { Ban, BookOpen, Brain, Check, Clock3, Eye, Headset, MessageSquareQuote, Plus, RotateCcw, Save, Send, Sparkles, UserRoundCheck, X } from 'lucide-react'
import { toast } from 'sonner'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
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
import type { AdminSettings, AssistantConfig, AssistantView, PersonaPreset } from '@/services/adminSettings.service'
import { parseNumber, toFa } from '@/utils/format'
import { cn } from '@/lib/utils'

const errorText = (e: unknown) => (e instanceof Error ? e.message : 'انجام نشد.')
const DAYS = ['شنبه', 'یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنجشنبه', 'جمعه']
const LENGTHS = { short: 'کوتاه (حداکثر ۳ جمله)', medium: 'متوسط (حداکثر ۶ جمله)', detailed: 'مفصل (حداکثر ۱۰ جمله)' } as const
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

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

/** A list of short texts the admin can add to, edit and remove. */
function ListEditor({ id, label, hint, items, onChange, max, placeholder, long }: { id: string; label: string; hint?: string; items: string[]; onChange: (v: string[]) => void; max: number; placeholder: string; long?: boolean }) {
  const [value, setValue] = useState('')
  const add = () => {
    const v = value.trim()
    if (v && items.length < max && !items.includes(v)) onChange([...items, v])
    setValue('')
  }
  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      {items.length > 0 && (
        <ul className="flex flex-col gap-2">
          {items.map((it, i) => (
            <li key={`${it}-${i}`} className="flex items-start gap-2 rounded-lg bg-surface-soft py-2 ps-3 pe-1.5">
              <span className="flex-1 text-label leading-relaxed">{it}</span>
              <button type="button" aria-label={`حذف: ${it}`} onClick={() => onChange(items.filter((_, j) => j !== i))} className="flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-full text-text-muted transition-colors hover:bg-border-soft hover:text-error"><X className="size-4" aria-hidden /></button>
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={(e) => { e.preventDefault(); add() }} className="flex items-start gap-2">
        {long ? (
          <Textarea id={id} value={value} onChange={(e) => setValue(e.target.value)} rows={2} placeholder={placeholder} className="min-h-12 flex-1 resize-none" />
        ) : (
          <Input id={id} value={value} onChange={(e) => setValue(e.target.value)} placeholder={placeholder} className="h-11 flex-1" />
        )}
        <Button type="submit" variant="outline" size="icon" aria-label="افزودن" disabled={!value.trim() || items.length >= max}><Plus aria-hidden /></Button>
      </form>
      <FieldDescription>{hint ? `${hint} ` : ''}{toFa(items.length)} از {toFa(max)}</FieldDescription>
    </Field>
  )
}

/** Admin: who the customer assistant is, what it may and may not do, when it hands over to a person, and what it remembers. */
export function AssistantSettings() {
  const [settings, setSettings] = useState<AdminSettings | null | undefined>(undefined)
  const [error, setError] = useState<string | null>(null)
  const [draft, setDraft] = useState<AssistantConfig | null>(null)
  const [saving, setSaving] = useState(false)
  const [resetting, setResetting] = useState(false)
  const [confirmReset, setConfirmReset] = useState(false)
  const [showPrompt, setShowPrompt] = useState<{ text: string; characters: number } | null>(null)
  const [promptBusy, setPromptBusy] = useState(false)

  // the test bench
  const [turns, setTurns] = useState<{ role: 'user' | 'assistant'; content: string; handoff?: boolean }[]>([])
  const [question, setQuestion] = useState('')
  const [asking, setAsking] = useState(false)

  const hydrate = useCallback((s: AdminSettings) => {
    setSettings(s)
    const { presets: _p, isDefault: _d, defaults: _f, ...config } = s.assistant
    setDraft(config)
  }, [])

  useEffect(() => {
    adminSettingsService.load().then((s) => (s ? hydrate(s) : setSettings(null))).catch((e) => setError(errorText(e)))
  }, [hydrate])

  const saved: AssistantView | undefined = settings?.assistant
  const dirty = useMemo(() => {
    if (!saved || !draft) return false
    const { presets: _p, isDefault: _d, defaults: _f, ...config } = saved
    return !same(config, draft)
  }, [saved, draft])

  if (error) return <Card><CardContent className="px-6 text-error">{error}</CardContent></Card>
  if (settings === undefined || !draft || !saved) return <div className="grid gap-4"><Skeleton className="h-64" /><Skeleton className="h-64" /></div>
  if (settings === null) return <Card><CardContent className="px-6 text-text-muted">برای تنظیم دستیار، برنامه باید به سرور وصل باشد.</CardContent></Card>

  const set = <K extends keyof AssistantConfig>(key: K, value: AssistantConfig[K]) => setDraft((d) => (d ? { ...d, [key]: value } : d))
  const num = (key: 'memoryWindow' | 'memoryMaxFacts', raw: string) => set(key, Math.round(parseNumber(raw)) as never)

  const save = async () => {
    setSaving(true)
    try {
      // a question or answer left empty is dropped instead of failing the whole save
      const clean = { ...draft, faq: draft.faq.filter((f) => f.q.trim() && f.a.trim()) }
      hydrate(await adminSettingsService.save({ assistant: clean }))
      toast.success('تنظیمات دستیار ذخیره شد', { description: 'از همین لحظه روی گفتگوهای تازه اثر می‌گذارد.' })
    } catch (e) {
      toast.error('ذخیره نشد', { description: errorText(e) })
    } finally {
      setSaving(false)
    }
  }

  const reset = async () => {
    setConfirmReset(false)
    setResetting(true)
    try {
      hydrate(await adminSettingsService.save({ assistant: null }))
      toast.success('همهٔ تنظیمات دستیار به حالت پیش‌فرض برگشت')
    } catch (e) {
      toast.error('بازنشانی نشد', { description: errorText(e) })
    } finally {
      setResetting(false)
    }
  }

  const viewPrompt = async () => {
    setPromptBusy(true)
    try {
      setShowPrompt(await adminSettingsService.assistantPrompt(draft))
    } catch (e) {
      toast.error('متن پرامپت ساخته نشد', { description: errorText(e) })
    } finally {
      setPromptBusy(false)
    }
  }

  const ask = async (text: string) => {
    const content = text.trim()
    if (!content || asking) return
    const next = [...turns, { role: 'user' as const, content }]
    setTurns(next)
    setQuestion('')
    setAsking(true)
    try {
      const r = await adminSettingsService.assistantPreview(next.map(({ role, content: c }) => ({ role, content: c })), draft)
      setTurns([...next, { role: 'assistant', content: r.text || '(پاسخی نیامد)', handoff: r.handoff }])
    } catch (e) {
      toast.error('آزمون انجام نشد', { description: errorText(e) })
      setTurns(turns)
    } finally {
      setAsking(false)
    }
  }

  const preset = saved.presets.find((p) => p.key === draft.preset)
  const toggleDay = (d: number) => set('hoursDays', draft.hoursDays.includes(d) ? draft.hoursDays.filter((x) => x !== d) : [...draft.hoursDays, d].sort())

  return (
    <div className="flex flex-col gap-4 pb-24">
      <Card data-anim="block">
        <CardHeader className="px-6">
          <CardTitle className="flex items-center gap-2"><Sparkles className="size-5 text-brand-green" aria-hidden />دستیار پاسخگو</CardTitle>
          <CardDescription>دستیاری که در صفحهٔ نتیجه با مشتری‌ها گفتگو می‌کند. شخصیت، قوانین، دانش و زمان ارجاع به انسان را اینجا تعیین می‌کنید و همهٔ این‌ها به‌عنوان ساختار دستیار به مدل داده می‌شود. اگر دستیار خاموش باشد، همهٔ پیام‌ها مستقیم به تیم می‌رسد.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-5 px-6">
          <Toggle label="دستیار فعال باشد" hint="خاموش = هر پیام مشتری مستقیم به صندوق گفتگوها می‌رود." checked={draft.enabled} onChange={(v) => set('enabled', v)} />
          <div className="grid gap-4 md:grid-cols-2">
            <Field>
              <FieldLabel htmlFor="as-name">نام دستیار</FieldLabel>
              <Input id="as-name" value={draft.name} maxLength={40} onChange={(e) => set('name', e.target.value)} className="h-12" />
              <FieldDescription>مشتری با همین نام با دستیار صحبت می‌کند.</FieldDescription>
            </Field>
            <Field>
              <FieldLabel htmlFor="as-greeting">پیام خوش‌آمد</FieldLabel>
              <Textarea id="as-greeting" value={draft.greeting} maxLength={300} rows={2} onChange={(e) => set('greeting', e.target.value)} className="resize-none" />
              <FieldDescription>اولین پیامی که مشتری در چت می‌بیند.</FieldDescription>
            </Field>
          </div>
          <ListEditor id="as-quick" label="پیشنهادهای سریع زیر چت" hint="دکمه‌هایی که مشتری با یک کلیک می‌فرستد." items={draft.quickReplies} onChange={(v) => set('quickReplies', v)} max={6} placeholder="مثلاً: پارچهٔ ضدلک پیشنهاد بده" />
        </CardContent>
      </Card>

      <Card data-anim="block">
        <CardHeader className="px-6">
          <CardTitle className="flex items-center gap-2"><UserRoundCheck className="size-5 text-brand-green" aria-hidden />شخصیت و لحن</CardTitle>
          <CardDescription>یکی از سبک‌های آماده را انتخاب کنید، یا شخصیت خودتان را بنویسید.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-5 px-6">
          <div role="radiogroup" aria-label="سبک گفتار" className="grid gap-3 sm:grid-cols-2">
            {[...saved.presets.map((p) => ({ key: p.key as PersonaPreset, label: p.label, text: p.text })), { key: 'custom' as PersonaPreset, label: 'شخصیت سفارشی', text: 'شخصیت و لحن را خودتان با کلمات خودتان تعریف می‌کنید.' }].map((p) => (
              <button
                key={p.key}
                type="button"
                role="radio"
                aria-checked={draft.preset === p.key}
                onClick={() => set('preset', p.key)}
                className={cn('flex cursor-pointer flex-col gap-1.5 rounded-xl border p-4 text-start transition-[border-color,background-color] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green', draft.preset === p.key ? 'border-brand-green bg-brand-green/5' : 'border-border-soft hover:border-brand-sage')}
              >
                <span className="flex items-center justify-between gap-2 text-body font-bold">{p.label}{draft.preset === p.key && <Check className="size-4 text-brand-green" aria-hidden />}</span>
                <span className="text-caption leading-relaxed text-text-secondary">{p.text}</span>
              </button>
            ))}
          </div>
          <Field>
            <FieldLabel htmlFor="as-persona">{draft.preset === 'custom' ? 'متن شخصیت (الزامی)' : 'توضیح اضافه دربارهٔ شخصیت (اختیاری)'}</FieldLabel>
            <Textarea id="as-persona" value={draft.customPersona} maxLength={1200} rows={4} onChange={(e) => set('customPersona', e.target.value)} placeholder={draft.preset === 'custom' ? 'مثلاً: مثل یک طراح داخلی خوش‌ذوق و صمیمی حرف بزن که مشتری را راحت می‌کند…' : preset ? `به «${preset.label}» اضافه می‌شود. مثلاً: همیشه در آخر بپرس اتاق چند متر است.` : ''} />
            <FieldDescription>{toFa(draft.customPersona.length)} از {toFa(1200)} نویسه</FieldDescription>
          </Field>
          <div className="grid gap-4 md:grid-cols-2">
            <Field>
              <FieldLabel htmlFor="as-length">طول پاسخ‌ها</FieldLabel>
              <Select value={draft.replyLength} onValueChange={(v) => set('replyLength', v as AssistantConfig['replyLength'])} dir="rtl">
                <SelectTrigger id="as-length" className="h-12 w-full"><SelectValue /></SelectTrigger>
                <SelectContent dir="rtl">{Object.entries(LENGTHS).map(([k, l]) => <SelectItem key={k} value={k}>{l}</SelectItem>)}</SelectContent>
              </Select>
            </Field>
            <Toggle label="استفاده از ایموجی" hint="گاهی یک ایموجی مناسب در پاسخ‌ها." checked={draft.emoji} onChange={(v) => set('emoji', v)} />
          </div>
        </CardContent>
      </Card>

      <Card data-anim="block">
        <CardHeader className="px-6">
          <CardTitle className="flex items-center gap-2"><Ban className="size-5 text-brand-green" aria-hidden />دستورها و محدودیت‌ها</CardTitle>
          <CardDescription>قوانین ایمنی ثابت (مثل «قیمت از خودت نساز» و نادیده‌گرفتن دستورهای مخرب در پیام مشتری) همیشه فعال‌اند و با این تنظیمات حذف نمی‌شوند.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-5 px-6">
          <Field>
            <FieldLabel htmlFor="as-extra">دستورهای اضافه</FieldLabel>
            <Textarea id="as-extra" value={draft.extraInstructions} maxLength={3000} rows={4} onChange={(e) => set('extraInstructions', e.target.value)} placeholder="مثلاً: اگر مشتری از پارچهٔ کتان پرسید، به ماندگاری آن اشاره کن. در پایان گفتگوی طولانی، پیشنهاد مشاورهٔ رایگان بده." />
            <FieldDescription>{toFa(draft.extraInstructions.length)} از {toFa(3000)} نویسه</FieldDescription>
          </Field>
          <ListEditor id="as-forbid" label="کارهایی که دستیار نباید انجام بدهد" hint="هر مورد یک خط." items={draft.forbidden} onChange={(v) => set('forbidden', v)} max={25} placeholder="مثلاً: اعلام قیمت نهایی یا تخفیف" long />
        </CardContent>
      </Card>

      <Card data-anim="block">
        <CardHeader className="px-6">
          <CardTitle className="flex items-center gap-2"><BookOpen className="size-5 text-brand-green" aria-hidden />دانش فروشگاه</CardTitle>
          <CardDescription>اطلاعاتی که دستیار فقط از همین‌جا می‌تواند بگوید: شعبه‌ها، ساعت کاری، تحویل، ضمانت. هرچه اینجا نباشد، دستیار نمی‌گوید و به همکاران ارجاع می‌دهد.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-5 px-6">
          <Field>
            <FieldLabel htmlFor="as-know">اطلاعات فروشگاه</FieldLabel>
            <Textarea id="as-know" value={draft.knowledge} maxLength={6000} rows={6} onChange={(e) => set('knowledge', e.target.value)} placeholder={'شعبهٔ ولنجک: شنبه تا چهارشنبه ۹ تا ۱۸\nتحویل: ۱۰ تا ۲۵ روز کاری، حمل رایگان در تهران\nضمانت: ۲ سال برای اسکلت'} />
            <FieldDescription>{toFa(draft.knowledge.length)} از {toFa(6000)} نویسه</FieldDescription>
          </Field>
          <Field>
            <FieldLabel>پرسش و پاسخ‌های آماده</FieldLabel>
            {draft.faq.map((f, i) => (
              <div key={i} className="flex flex-col gap-2 rounded-lg border border-border-soft p-3">
                <div className="flex items-center gap-2">
                  <Input value={f.q} maxLength={200} aria-label={`پرسش ${toFa(i + 1)}`} placeholder="پرسش" onChange={(e) => set('faq', draft.faq.map((x, j) => (j === i ? { ...x, q: e.target.value } : x)))} className="h-10 flex-1" />
                  <Button type="button" variant="ghost" size="icon-sm" aria-label={`حذف پرسش ${toFa(i + 1)}`} onClick={() => set('faq', draft.faq.filter((_, j) => j !== i))}><X aria-hidden /></Button>
                </div>
                <Textarea value={f.a} maxLength={800} rows={2} aria-label={`پاسخ ${toFa(i + 1)}`} placeholder="پاسخ" onChange={(e) => set('faq', draft.faq.map((x, j) => (j === i ? { ...x, a: e.target.value } : x)))} className="resize-none" />
              </div>
            ))}
            <Button type="button" variant="outline" size="sm" className="w-fit" disabled={draft.faq.length >= 30} onClick={() => set('faq', [...draft.faq, { q: '', a: '' }])}><Plus data-icon="inline-start" aria-hidden /> افزودن پرسش</Button>
            <FieldDescription>مواردی که پرسش یا پاسخشان خالی بماند ذخیره نمی‌شوند. {toFa(draft.faq.length)} از {toFa(30)}</FieldDescription>
          </Field>
        </CardContent>
      </Card>

      <Card data-anim="block">
        <CardHeader className="px-6">
          <CardTitle className="flex items-center gap-2"><Headset className="size-5 text-brand-green" aria-hidden />ارجاع به انسان</CardTitle>
          <CardDescription>چه وقت گفتگو به تیم می‌رسد: با دکمهٔ مشتری، با کلمه‌های کلیدی در پیام او، یا وقتی دستیار خودش تشخیص بدهد.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-5 px-6">
          <div className="grid gap-3 md:grid-cols-2">
            <Toggle label="دکمهٔ «گفتگو با کارشناس» دیده شود" hint="مشتری هر زمان بخواهد می‌تواند کارشناس بخواهد." checked={draft.handoffOfferButton} onChange={(v) => set('handoffOfferButton', v)} />
            <Toggle label="بعد از ارجاع، دستیار ساکت شود" hint="تا کارشناس پاسخ بدهد یا گفتگو را به دستیار برگرداند." checked={draft.handoffPauseAi} onChange={(v) => set('handoffPauseAi', v)} />
          </div>
          <ListEditor id="as-kw" label="کلمه‌های کلیدی" hint="اگر مشتری یکی از این‌ها را بنویسد، دستیار جواب نمی‌دهد و گفتگو مستقیم به تیم می‌رسد." items={draft.handoffKeywords} onChange={(v) => set('handoffKeywords', v)} max={40} placeholder="مثلاً: شکایت" />
          <Field>
            <FieldLabel htmlFor="as-rules">چه چیزهایی را دستیار خودش ارجاع بدهد؟</FieldLabel>
            <Textarea id="as-rules" value={draft.handoffAiRules} maxLength={1200} rows={3} onChange={(e) => set('handoffAiRules', e.target.value)} />
            <FieldDescription>به زبان ساده بنویسید؛ دستیار این‌ها را تشخیص می‌دهد و پاسخ مؤدبانه می‌دهد و ارجاع می‌دهد.</FieldDescription>
          </Field>
          <div className="grid gap-4 md:grid-cols-2">
            <Field>
              <FieldLabel htmlFor="as-hm">پیام به مشتری هنگام ارجاع (در ساعت کاری)</FieldLabel>
              <Textarea id="as-hm" value={draft.handoffMessage} maxLength={400} rows={3} onChange={(e) => set('handoffMessage', e.target.value)} className="resize-none" />
            </Field>
            <Field>
              <FieldLabel htmlFor="as-ho">پیام به مشتری خارج از ساعت کاری</FieldLabel>
              <Textarea id="as-ho" value={draft.handoffOffHoursMessage} maxLength={400} rows={3} onChange={(e) => set('handoffOffHoursMessage', e.target.value)} className="resize-none" />
            </Field>
          </div>
          <div className="flex flex-col gap-4 rounded-xl border border-border-soft p-4">
            <Toggle label="ساعت کاری تیم تعریف شود" hint="خارج از ساعت کاری، پیام دومِ بالا به مشتری نشان داده می‌شود (به وقت تهران)." checked={draft.hoursEnabled} onChange={(v) => set('hoursEnabled', v)} />
            {draft.hoursEnabled && (
              <>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field>
                    <FieldLabel htmlFor="as-from">از ساعت</FieldLabel>
                    <Input id="as-from" type="time" dir="ltr" value={draft.hoursFrom} onChange={(e) => set('hoursFrom', e.target.value)} className="h-12 text-start" />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="as-to">تا ساعت</FieldLabel>
                    <Input id="as-to" type="time" dir="ltr" value={draft.hoursTo} onChange={(e) => set('hoursTo', e.target.value)} className="h-12 text-start" />
                  </Field>
                </div>
                <div role="group" aria-label="روزهای کاری" className="flex flex-wrap gap-2">
                  {DAYS.map((d, i) => (
                    <button key={d} type="button" aria-pressed={draft.hoursDays.includes(i)} onClick={() => toggleDay(i)} className={cn('flex h-10 cursor-pointer items-center gap-1.5 rounded-full border px-4 text-label font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green', draft.hoursDays.includes(i) ? 'border-brand-green bg-brand-green text-white' : 'border-border-soft text-text-secondary hover:border-brand-sage')}>
                      {draft.hoursDays.includes(i) && <Clock3 className="size-3.5" aria-hidden />}{d}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        </CardContent>
      </Card>

      <Card data-anim="block">
        <CardHeader className="px-6">
          <CardTitle className="flex items-center gap-2"><Brain className="size-5 text-brand-green" aria-hidden />حافظه</CardTitle>
          <CardDescription>دستیار اطلاعات پایدار هر مشتری (اندازهٔ اتاق، رنگ مورد علاقه، حیوان خانگی…) را از گفتگوها یاد می‌گیرد و در گفتگوهای بعدی از آن استفاده می‌کند. حافظهٔ هر مشتری را در پرونده‌اش یا کنار گفتگو می‌توانید ببینید و اصلاح کنید.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-5 px-6">
          <div className="grid gap-3 md:grid-cols-2">
            <Toggle label="حافظه فعال باشد" hint="خاموش = دستیار چیزی را به خاطر نمی‌سپارد و حافظهٔ قبلی را استفاده نمی‌کند." checked={draft.memoryEnabled} onChange={(v) => set('memoryEnabled', v)} />
            <Toggle label="یادگیری خودکار از گفتگو" hint="هر چند پیام، خلاصه و واقعیت‌های تازه ذخیره می‌شود." checked={draft.memoryAutoSummarize} onChange={(v) => set('memoryAutoSummarize', v)} />
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <Field>
              <FieldLabel htmlFor="as-win">تعداد پیام‌های اخیر که دستیار می‌بیند</FieldLabel>
              <Input id="as-win" dir="ltr" inputMode="numeric" value={String(draft.memoryWindow)} onChange={(e) => num('memoryWindow', e.target.value)} className="h-12 text-start" />
              <FieldDescription>بین ۴ تا ۴۰؛ بیشتر = دقیق‌تر ولی کندتر و پرهزینه‌تر.</FieldDescription>
            </Field>
            <Field>
              <FieldLabel htmlFor="as-facts">حداکثر واقعیت‌های ذخیره‌شده برای هر مشتری</FieldLabel>
              <Input id="as-facts" dir="ltr" inputMode="numeric" value={String(draft.memoryMaxFacts)} onChange={(e) => num('memoryMaxFacts', e.target.value)} className="h-12 text-start" />
              <FieldDescription>بین ۳ تا ۳۰.</FieldDescription>
            </Field>
          </div>
        </CardContent>
      </Card>

      <ListEditor id="as-canned" label="پاسخ‌های آمادهٔ تیم" hint="در صندوق گفتگوها با یک کلیک وارد پاسخ می‌شوند." items={draft.cannedReplies} onChange={(v) => set('cannedReplies', v)} max={20} placeholder="مثلاً: سلام، وقتتان بخیر. برای بررسی یک لحظه صبر کنید." long />

      <Card data-anim="block">
        <CardHeader className="px-6">
          <CardTitle className="flex items-center gap-2"><MessageSquareQuote className="size-5 text-brand-green" aria-hidden />آزمون دستیار</CardTitle>
          <CardDescription>با تنظیمات بالا (حتی ذخیره‌نشده) چند پیام امتحان کنید. این گفتگو ذخیره نمی‌شود و به مشتری نمی‌رسد.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4 px-6">
          <div role="log" aria-live="polite" aria-label="گفتگوی آزمایشی" className="flex max-h-96 min-h-32 flex-col gap-3 overflow-y-auto rounded-xl bg-surface-soft p-4">
            {turns.length === 0 && <p className="m-auto text-label text-text-muted">یک پیام بنویسید، مثلاً: «برای اتاق کوچک و گربه‌دار چه پارچه‌ای خوب است؟»</p>}
            {turns.map((t, i) => (
              <div key={i} className={cn('flex max-w-[85%] flex-col gap-1', t.role === 'user' ? 'self-start' : 'self-end')}>
                <p className={cn('whitespace-pre-line rounded-2xl px-4 py-2.5 text-body leading-relaxed', t.role === 'user' ? 'rounded-ss-md border border-border-soft bg-card' : 'rounded-se-md bg-accent')}>{t.content}</p>
                {t.handoff && <span className="flex items-center gap-1.5 px-1 text-caption font-semibold text-warning"><Headset className="size-3.5" aria-hidden /> در گفتگوی واقعی، این پیام به کارشناس ارجاع می‌شد.</span>}
              </div>
            ))}
            {asking && <span className="self-end"><Spinner /></span>}
          </div>
          <form onSubmit={(e) => { e.preventDefault(); void ask(question) }} className="flex items-center gap-2">
            <Input value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="پیام آزمایشی…" aria-label="پیام آزمایشی" maxLength={1000} className="h-12 flex-1" />
            <Button type="submit" size="icon-lg" disabled={!question.trim() || asking} aria-label="ارسال پیام آزمایشی"><Send className="-scale-x-100" aria-hidden /></Button>
            <Button type="button" variant="outline" size="icon-lg" disabled={turns.length === 0} onClick={() => setTurns([])} aria-label="پاک‌کردن آزمون"><RotateCcw aria-hidden /></Button>
          </form>
          <Button type="button" variant="outline" onClick={viewPrompt} disabled={promptBusy} className="w-fit">
            {promptBusy ? <Spinner data-icon="inline-start" /> : <Eye data-icon="inline-start" aria-hidden />} دیدن متنی که به مدل داده می‌شود
          </Button>
        </CardContent>
      </Card>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border-soft bg-card/95 px-4 py-3 backdrop-blur supports-[backdrop-filter]:bg-card/80">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3">
          <p className={cn('min-w-0 text-label', dirty ? 'font-semibold text-warning' : 'text-text-muted')} role="status">{dirty ? 'تغییرهای ذخیره‌نشده دارید.' : saved.isDefault ? 'تنظیمات پیش‌فرض فعال است.' : 'همهٔ تغییرها ذخیره شده است.'}</p>
          <div className="flex flex-wrap items-center gap-2 max-sm:w-full max-sm:[&>button]:flex-1">
            <Button variant="outline" onClick={() => setConfirmReset(true)} disabled={resetting || saved.isDefault}>{resetting ? <Spinner data-icon="inline-start" /> : <RotateCcw data-icon="inline-start" aria-hidden />} بازگشت به پیش‌فرض</Button>
            <Button variant="outline" onClick={() => settings && hydrate(settings)} disabled={!dirty}>لغو تغییرها</Button>
            <Button onClick={save} disabled={!dirty || saving}>{saving ? <Spinner data-icon="inline-start" /> : <Save data-icon="inline-start" aria-hidden />} ذخیره</Button>
          </div>
        </div>
      </div>

      <Dialog open={Boolean(showPrompt)} onOpenChange={(o) => !o && setShowPrompt(null)}>
        <DialogContent dir="rtl" className="max-h-[85dvh] max-w-3xl gap-3 overflow-y-auto sm:max-w-3xl">
          <DialogTitle className="text-h3 font-bold">متنی که به مدل داده می‌شود</DialogTitle>
          <DialogDescription>{showPrompt ? `${toFa(showPrompt.characters)} نویسه · بر پایهٔ تنظیمات بالا و فهرست واقعی محصولات` : ''}</DialogDescription>
          <pre dir="rtl" className="whitespace-pre-wrap rounded-lg bg-surface-soft p-4 text-caption leading-relaxed">{showPrompt?.text}</pre>
        </DialogContent>
      </Dialog>

      <AlertDialog open={confirmReset} onOpenChange={setConfirmReset}>
        <AlertDialogContent dir="rtl">
          <AlertDialogHeader>
            <AlertDialogTitle>بازگشت به تنظیمات پیش‌فرض؟</AlertDialogTitle>
            <AlertDialogDescription>شخصیت، دستورها، دانش فروشگاه، پرسش و پاسخ‌ها و قوانین ارجاع به مقدار اولیه برمی‌گردند. حافظهٔ مشتری‌ها و گفتگوهای ذخیره‌شده دست‌نخورده می‌مانند.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>انصراف</AlertDialogCancel>
            <AlertDialogAction onClick={() => void reset()}>بازگشت به پیش‌فرض</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
