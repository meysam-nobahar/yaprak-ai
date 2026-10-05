import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { Leaf, Send, ShieldCheck, Sparkles } from 'lucide-react'
import { toast } from 'sonner'
import { AdminPage } from '@/components/Admin/AdminPage'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Slider } from '@/components/ui/slider'
import { Spinner } from '@/components/ui/spinner'
import { Switch } from '@/components/ui/switch'
import { adminAiService } from '@/services/adminOps.service'
import { gsap, prefersReducedMotion, useGSAP } from '@/lib/motion'
import type { AssistantMessage, AssistantSettings } from '@/types/admin'
import type { AdminAiSuggestion } from '@/types/models'
import { toFa } from '@/utils/format'
import { clockFa } from '@/utils/time'
import { cn } from '@/lib/utils'

const QUICK = ['سرنخ‌های داغ امروز کدامند؟', 'کدام پارچه محبوب‌تر است؟', 'کدام گفتگوها منتظر پاسخ‌اند؟', 'گزارش این هفته را بده']

export function AssistantPage() {
  const navigate = useNavigate()
  const [messages, setMessages] = useState<AssistantMessage[]>(() => [
    { id: 'hello', role: 'assistant', text: 'سلام! درباره‌ی مشتریان، گفتگوها، پارچه‌ها و آمار فروش بپرسید. من فقط پیشنهاد و پیش‌نویس می‌دهم و پیامی را خودکار برای مشتری نمی‌فرستم.', at: new Date().toISOString() },
  ])
  const [draft, setDraft] = useState('')
  const [typing, setTyping] = useState(false)
  const [suggestions, setSuggestions] = useState<AdminAiSuggestion[] | null>(null)
  const [settings, setSettings] = useState<AssistantSettings | null>(null)
  const [saving, setSaving] = useState(false)
  const log = useRef<HTMLDivElement>(null)

  useEffect(() => {
    adminAiService.suggestions().then(setSuggestions)
    adminAiService.getSettings().then(setSettings)
  }, [])

  useGSAP(() => {
    const el = log.current
    if (!el) return
    el.scrollTo({ top: el.scrollHeight })
    const last = el.querySelector('[data-msg]:last-of-type')
    if (last && messages.length > 1 && !prefersReducedMotion()) gsap.from(last, { autoAlpha: 0, y: 12, duration: 0.35, ease: 'power3.out', clearProps: 'opacity,visibility,transform' })
  }, { scope: log, dependencies: [messages.length, typing] })

  const ask = async (text: string) => {
    const q = text.trim()
    if (!q || typing) return
    setMessages((m) => [...m, { id: `u${Date.now()}`, role: 'user', text: q, at: new Date().toISOString() }])
    setDraft('')
    setTyping(true)
    try {
      const answer = await adminAiService.ask(q)
      setMessages((m) => [...m, answer])
    } catch (e) {
      setMessages((m) => [...m, { id: `e${Date.now()}`, role: 'assistant', text: e instanceof Error ? e.message : 'پاسخی دریافت نشد.', at: new Date().toISOString() }])
    } finally {
      setTyping(false)
    }
  }

  const submit = (e: FormEvent) => { e.preventDefault(); void ask(draft) }

  const save = async () => {
    if (!settings) return
    setSaving(true)
    await adminAiService.saveSettings(settings)
    setSaving(false)
    toast.success('تنظیمات دستیار ذخیره شد')
  }

  const open = (s: AdminAiSuggestion) => {
    if (!s.targetId) return
    navigate(s.targetId.startsWith('con-') ? `/admin/conversations?c=${s.targetId}` : `/admin/customers?c=${s.targetId}`)
  }

  return (
    <AdminPage title="دستیار هوشمند" description="از داده‌های خودتان بپرسید و پیشنهاد بگیرید.">
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <Card data-anim="block" className="h-[calc(100dvh-13rem)] min-h-[32rem] gap-0 overflow-hidden py-0">
          <div ref={log} role="log" aria-live="polite" aria-label="گفتگو با دستیار" className="flex flex-1 flex-col gap-4 overflow-y-auto bg-surface-soft/60 p-4 sm:p-6">
            {messages.map((m) => (
              <div key={m.id} data-msg className={cn('flex gap-3', m.role === 'user' && 'flex-row-reverse')}>
                {m.role === 'assistant' && <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-accent text-brand-green" aria-hidden><Leaf className="size-5" strokeWidth={1.5} /></span>}
                <div className={cn('flex max-w-[85%] flex-col gap-1', m.role === 'user' && 'items-end')}>
                  <p className={cn('rounded-lg px-4 py-3 text-body leading-relaxed', m.role === 'assistant' ? 'bg-card shadow-xs' : 'bg-brand-green text-white')}>{m.text}</p>
                  <span className="px-1 text-[11px] text-text-muted">{clockFa(m.at)}</span>
                </div>
              </div>
            ))}
            {typing && <p className="flex items-center gap-2 px-14 text-caption text-text-muted"><Spinner className="size-3.5" /> دستیار در حال بررسی داده‌هاست…</p>}
          </div>
          <div className="flex flex-col gap-3 border-t border-border-soft p-4">
            <div className="-mx-4 flex gap-2 overflow-x-auto px-4 scrollbar-none sm:mx-0 sm:flex-wrap sm:px-0">
              {QUICK.map((q) => <Button key={q} type="button" variant="outline" size="sm" className="shrink-0 rounded-full" onClick={() => ask(q)}>{q}</Button>)}
            </div>
            <form onSubmit={submit} className="flex items-center gap-2">
              <input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="سؤال خود را بنویسید…" aria-label="سؤال شما" className="h-12 min-w-0 flex-1 rounded-full border border-border bg-card px-5 text-body placeholder:text-text-muted focus:border-brand-green" />
              <Button type="submit" size="icon-lg" className="rounded-full" disabled={!draft.trim() || typing} aria-label="ارسال سؤال"><Send className="-scale-x-100" aria-hidden /></Button>
            </form>
          </div>
        </Card>

        <div data-anim="aside" className="flex flex-col gap-4">
          <Card>
            <CardHeader className="px-5">
              <CardTitle className="flex items-center gap-2"><Sparkles className="size-5 text-brand-green" aria-hidden /> پیشنهادهای امروز</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-3 px-5">
              {suggestions === null && Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="h-20 rounded-lg" />)}
              {suggestions?.map((s) => (
                <div key={s.id} className="flex flex-col gap-2 rounded-lg border border-border-soft bg-surface-soft p-3">
                  <div className="flex items-start justify-between gap-2"><h3 className="text-label font-bold">{s.title}</h3><Badge variant="outline" className="shrink-0">{toFa(Math.round(s.confidence * 100))}٪</Badge></div>
                  <p className="text-caption leading-relaxed text-text-secondary">{s.description}</p>
                  {s.actionText && s.targetId && <Button variant="outline" size="xs" className="w-fit" onClick={() => open(s)}>{s.actionText}</Button>}
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="px-5">
              <CardTitle>تنظیمات دستیار</CardTitle>
              <CardDescription>رفتار پاسخ‌ها و محدودیت‌ها</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-5 px-5">
              {settings === null ? <Skeleton className="h-48 rounded-lg" /> : (
                <>
                  <Field>
                    <FieldLabel>لحن پاسخ‌ها</FieldLabel>
                    <Select value={settings.tone} onValueChange={(v) => setSettings({ ...settings, tone: v as AssistantSettings['tone'] })} dir="rtl">
                      <SelectTrigger className="h-12 w-full"><SelectValue /></SelectTrigger>
                      <SelectContent dir="rtl"><SelectItem value="friendly">صمیمی</SelectItem><SelectItem value="formal">رسمی</SelectItem></SelectContent>
                    </Select>
                  </Field>
                  <Field>
                    <div className="flex items-center justify-between"><FieldLabel>سقف روزانه‌ی پیام</FieldLabel><span className="text-label font-bold">{toFa(settings.dailyLimit)}</span></div>
                    <Slider min={50} max={500} step={50} dir="rtl" value={[settings.dailyLimit]} onValueChange={([v]) => setSettings({ ...settings, dailyLimit: v })} aria-label="سقف روزانه‌ی پیام" />
                  </Field>
                  <label className="flex min-h-14 cursor-pointer items-center justify-between gap-4 rounded-sm border border-border-soft px-4">
                    <span className="flex flex-col"><span className="text-label font-semibold">پیشنهاد تحویل به انسان</span><span className="text-caption text-text-muted">وقتی مشتری مشاور خواست</span></span>
                    <Switch checked={settings.suggestHandoff} onCheckedChange={(v) => setSettings({ ...settings, suggestHandoff: v })} />
                  </label>
                  <Field orientation="horizontal" className="items-center rounded-sm border border-border-soft bg-surface-soft px-4 py-3">
                    <ShieldCheck className="size-5 shrink-0 text-success" aria-hidden />
                    <div className="flex flex-1 flex-col"><FieldLabel>فقط پیش‌نویس</FieldLabel><FieldDescription>پیام‌ها بدون تأیید شما برای مشتری ارسال نمی‌شوند.</FieldDescription></div>
                    <Switch checked disabled aria-label="فقط پیش‌نویس (همیشه فعال)" />
                  </Field>
                  <Button size="lg" onClick={save} disabled={saving}>{saving && <Spinner data-icon="inline-start" />} ذخیره‌ی تنظیمات</Button>
                </>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </AdminPage>
  )
}
