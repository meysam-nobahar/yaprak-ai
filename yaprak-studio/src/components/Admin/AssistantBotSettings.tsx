import { useEffect, useState } from 'react'
import { AlarmClock, BellRing, Brain, CircleAlert, Copy, ExternalLink, KeyRound, Link2, Save, Sun, Trash2, Unlink } from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Spinner } from '@/components/ui/spinner'
import { Switch } from '@/components/ui/switch'
import { assistantBotService } from '@/services/assistantBot.service'
import type { AssistantBotState, AssistantBotView, AssistantNotebook, BotChannel } from '@/services/assistantBot.service'
import { timeAgoFa } from '@/utils/time'

const errorText = (e: unknown) => (e instanceof Error ? e.message : 'انجام نشد.')
const NAME: Record<BotChannel, string> = { telegram: 'تلگرام', bale: 'بله' }
const FATHER: Record<BotChannel, string> = { telegram: '@BotFather', bale: '@botfather در بله' }

function BotCard({ bot, models, defaultModel, onSaved }: { bot: AssistantBotView; models: AssistantBotState['models']; defaultModel: string; onSaved: (v: AssistantBotView) => void }) {
  const [token, setToken] = useState('')
  const [relayUrl, setRelayUrl] = useState(bot.relayUrl)
  const [relayKey, setRelayKey] = useState('')
  const [model, setModel] = useState(bot.model)
  const [busy, setBusy] = useState(false)

  const save = async (enabled?: boolean) => {
    setBusy(true)
    try {
      const v = await assistantBotService.save(bot.id, {
        ...(token.trim() ? { token: token.trim() } : {}),
        ...(bot.id === 'telegram' ? { relayUrl } : {}),
        ...(relayKey.trim() ? { relayKey: relayKey.trim() } : {}),
        model: model === defaultModel ? '' : model,
        ...(enabled !== undefined ? { enabled } : {}),
      })
      onSaved(v)
      setToken(''); setRelayKey('')
      toast.success(enabled === false ? 'ربات خاموش شد' : enabled ? `ربات ${NAME[bot.id]} روشن شد` : 'ذخیره شد')
    } catch (e) {
      toast.error('انجام نشد', { description: errorText(e) })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <CardTitle className="flex items-center gap-2 text-h3">
            دستیار در {NAME[bot.id]}
            {bot.enabled ? <Badge className="bg-success/15 text-success">روشن</Badge> : <Badge variant="secondary">خاموش</Badge>}
          </CardTitle>
          <CardDescription>
            {bot.botUsername ? <>ربات <bdi dir="ltr">@{bot.botUsername}</bdi>{bot.lastSeenAt && ` · آخرین پیام ${timeAgoFa(bot.lastSeenAt)}`}</> : `یک ربات تازه در ${FATHER[bot.id]} بسازید و توکنش را اینجا بگذارید (جدا از ربات مشتریان).`}
          </CardDescription>
        </div>
        <label className="flex items-center gap-2 text-label font-semibold">
          {busy && <Spinner className="size-4" />}
          <Switch checked={bot.enabled} disabled={busy} onCheckedChange={(v) => void save(v)} aria-label={`روشن بودن ربات ${NAME[bot.id]}`} />
        </label>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        {bot.lastError && <p role="alert" className="flex items-start gap-2 rounded-lg bg-error/10 p-3 text-label text-error"><CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden /> {bot.lastError}</p>}
        <Field>
          <FieldLabel htmlFor={`${bot.id}-token`}>توکن ربات</FieldLabel>
          <Input id={`${bot.id}-token`} dir="ltr" value={token} onChange={(e) => setToken(e.target.value)} placeholder={bot.hasToken ? `•••• ${bot.tokenHint ?? ''} (برای عوض کردن، توکن تازه بنویسید)` : '123456789:AA…'} autoComplete="off" />
        </Field>
        {bot.id === 'telegram' && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field>
              <FieldLabel htmlFor="tg-relay">نشانی رلهٔ تلگرام</FieldLabel>
              <Input id="tg-relay" dir="ltr" value={relayUrl} onChange={(e) => setRelayUrl(e.target.value)} placeholder="https://yaprak-relay.<name>.workers.dev" />
              <FieldDescription>سرور ایران به تلگرام دسترسی ندارد؛ راهنمای ساخت رله پایین صفحه است. اگر خالی بماند، رلهٔ «تنظیمات › مدل‌ها و پرامپت» استفاده می‌شود.</FieldDescription>
            </Field>
            <Field>
              <FieldLabel htmlFor="tg-key">کلید رله</FieldLabel>
              <Input id="tg-key" dir="ltr" value={relayKey} onChange={(e) => setRelayKey(e.target.value)} placeholder={bot.hasRelayKey ? '•••• (ذخیره شده)' : 'همان RELAY_KEY در Cloudflare'} autoComplete="off" />
            </Field>
          </div>
        )}
        <Field>
          <FieldLabel>مدل هوش مصنوعی</FieldLabel>
          <Select value={model} onValueChange={setModel} dir="rtl">
            <SelectTrigger className="h-12 w-full"><SelectValue /></SelectTrigger>
            <SelectContent dir="rtl">{models.map((m) => <SelectItem key={m.id} value={m.id}>{m.label} · {m.note}{m.id === defaultModel ? ' (پیشنهادی)' : ''}</SelectItem>)}</SelectContent>
          </Select>
          <FieldDescription>از همان کلید OpenRouter تنظیمات هوش مصنوعی استفاده می‌شود. مدل پیشنهادی در کار با ابزارها (جستجو، ساخت تصویر) دقیق‌تر است.</FieldDescription>
        </Field>
        <Button onClick={() => void save()} disabled={busy} className="self-start"><Save data-icon="inline-start" aria-hidden /> ذخیره</Button>

        {bot.links.length > 0 && (
          <div className="flex flex-col gap-2">
            <span className="text-label font-bold">گفتگوهای وصل‌شده</span>
            {bot.links.map((l) => (
              <div key={l.id} className="flex items-center gap-3 rounded-lg border border-border-soft px-3 py-2 text-label">
                <span className="flex-1">{l.adminName}{l.username && <> · <bdi dir="ltr">@{l.username}</bdi></>} <span className="text-caption text-text-muted">· {timeAgoFa(l.lastSeenAt)}</span></span>
                <Button size="sm" variant="ghost" className="text-error" onClick={() => void assistantBotService.unlink(l.id).then(() => onSaved({ ...bot, links: bot.links.filter((x) => x.id !== l.id) })).catch((e) => toast.error(errorText(e)))}><Unlink data-icon="inline-start" aria-hidden /> قطع</Button>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  )
}

const REPEAT_FA = { none: '', daily: 'هر روز', weekly: 'هر هفته', monthly: 'هر ماه' } as const
const when = (iso: string) => new Intl.DateTimeFormat('fa-IR-u-ca-persian', { timeZone: 'Asia/Tehran', weekday: 'short', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(iso))

/** What the assistant remembers, the reminders still to come, the morning report and the notices. */
function NotebookCard({ notebook, onChange }: { notebook: AssistantNotebook; onChange: (n: AssistantNotebook) => void }) {
  const linked = notebook.links.length > 0
  const brief = notebook.links.find((l) => l.briefTime)?.briefTime ?? null
  const alerts = notebook.links.some((l) => l.alerts)
  const [time, setTime] = useState(brief ?? '09:00')
  const schedule = (patch: { briefTime?: string | null; alerts?: boolean }, ok: string) =>
    void assistantBotService.schedule(patch).then((n) => { onChange(n); toast.success(ok) }).catch((e) => toast.error('ذخیره نشد', { description: errorText(e) }))

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-h3">دفترچهٔ دستیار</CardTitle>
        <CardDescription>آنچه دستیار به خاطر سپرده و یادآوری‌های پیش رو. همهٔ این‌ها را در خود ربات هم با گفتن می‌شود تنظیم کرد («هر روز ساعت ۹ گزارش بده»، «یادت باشه…»، «فردا ساعت ۱۰ یادم بنداز…»).</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-6">
        {!linked && <p className="rounded-lg bg-surface-soft p-3 text-label text-text-secondary">بعد از وصل شدن ربات به حساب شما، گزارش صبح و خبرها اینجا تنظیم می‌شوند.</p>}
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="flex flex-col gap-2 rounded-lg border border-border-soft p-4">
            <span className="flex items-center gap-2 text-body font-semibold"><Sun className="size-4 text-champagne" aria-hidden /> گزارش صبح</span>
            <span className="text-caption text-text-muted">آمار دیروز، مشاوره‌های امروز، کارهای منتظر و یادآوری‌های روز.</span>
            <div className="flex items-center gap-2">
              <Input type="time" dir="ltr" value={time} onChange={(e) => setTime(e.target.value)} className="h-10 w-32" aria-label="ساعت گزارش صبح" disabled={!linked} />
              <Button size="sm" variant="outline" disabled={!linked} onClick={() => schedule({ briefTime: time }, `هر روز ساعت ${time} گزارش می‌آید`)}>{brief ? 'به‌روزرسانی' : 'روشن کن'}</Button>
              {brief && <Button size="sm" variant="ghost" onClick={() => schedule({ briefTime: null }, 'گزارش صبح خاموش شد')}>خاموش</Button>}
            </div>
          </div>
          <label className="flex cursor-pointer items-start justify-between gap-3 rounded-lg border border-border-soft p-4">
            <span className="flex flex-col gap-1">
              <span className="flex items-center gap-2 text-body font-semibold"><BellRing className="size-4 text-brand-green" aria-hidden /> خبر فوری</span>
              <span className="text-caption text-text-muted">رزرو مشاورهٔ تازه، ثبت‌نام مشتری، پذیرش پیش‌فاکتور، و مشتری‌ای که در گفتگوی سایت منتظر کارشناس است.</span>
            </span>
            <Switch checked={alerts} disabled={!linked} onCheckedChange={(v) => schedule({ alerts: v }, v ? 'خبرهای فوری روشن شد' : 'خبرهای فوری خاموش شد')} aria-label="خبر فوری" />
          </label>
        </div>

        <div className="flex flex-col gap-2">
          <span className="flex items-center gap-2 text-label font-bold"><AlarmClock className="size-4" aria-hidden /> یادآوری‌های پیش رو</span>
          {notebook.reminders.length === 0 ? <p className="text-caption text-text-muted">یادآوری‌ای ندارید.</p> : notebook.reminders.map((r) => (
            <div key={r.id} className="flex items-center gap-3 rounded-lg border border-border-soft px-3 py-2 text-label">
              <span className="flex-1">{r.text}<span className="block text-caption text-text-muted">{when(r.dueAt)}{r.repeat !== 'none' && ` · ${REPEAT_FA[r.repeat]}`}</span></span>
              <Button size="icon" variant="ghost" aria-label="لغو یادآوری" className="text-error" onClick={() => void assistantBotService.cancelReminder(r.id).then(() => onChange({ ...notebook, reminders: notebook.reminders.filter((x) => x.id !== r.id) }))}><Trash2 aria-hidden /></Button>
            </div>
          ))}
        </div>

        <div className="flex flex-col gap-2">
          <span className="flex items-center gap-2 text-label font-bold"><Brain className="size-4" aria-hidden /> حافظهٔ بلندمدت</span>
          {notebook.memories.length === 0 ? <p className="text-caption text-text-muted">هنوز چیزی به خاطر نسپرده است. در ربات بگویید «یادت باشه…».</p> : notebook.memories.map((m) => (
            <div key={m.id} className="flex items-center gap-3 rounded-lg border border-border-soft px-3 py-2 text-label">
              <span className="flex-1">{m.text}</span>
              <Button size="icon" variant="ghost" aria-label="فراموش کن" className="text-error" onClick={() => void assistantBotService.forget(m.id).then(() => onChange({ ...notebook, memories: notebook.memories.filter((x) => x.id !== m.id) }))}><Trash2 aria-hidden /></Button>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  )
}

/** Settings → "دستیار مدیر": the owner's private AI assistant on Telegram and Bale. */
export function AssistantBotSettings() {
  const [state, setState] = useState<AssistantBotState | null | undefined>(undefined)
  const [code, setCode] = useState<Awaited<ReturnType<typeof assistantBotService.code>> | null>(null)

  useEffect(() => { assistantBotService.load().then(setState).catch(() => setState(null)) }, [])

  if (state === undefined) return <Skeleton className="h-96 rounded-xl" />
  if (state === null) return <p className="text-label text-text-secondary">این بخش فقط با اتصال به سرور کار می‌کند.</p>

  const replace = (v: AssistantBotView) => setState({ ...state, bots: state.bots.map((b) => (b.id === v.id ? v : b)) })
  const anyOn = state.bots.some((b) => b.enabled)
  const copy = (t: string, ok: string) => { void navigator.clipboard?.writeText(t); toast.success(ok) }

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader>
          <CardTitle className="text-h3">دستیار هوشمند مدیر</CardTitle>
          <CardDescription className="leading-relaxed">یک دستیار همه‌کاره در تلگرام و بله که به اطلاعات یاپراک وصل است: پروندهٔ مشتریان، محصولات، پارچه‌ها، پیش‌فاکتورها و آمار را می‌بیند؛ با یک عکس و یک جمله تصویر مبل با پارچهٔ دلخواه می‌سازد؛ و در هر زمینه‌ای (طراحی، فروش، تبلیغات، نوشتن متن) مشاوره می‌دهد. کارهایی که چیزی را تغییر می‌دهند یا هزینه دارند فقط با دکمهٔ تأیید شما انجام می‌شوند. فقط مدیر کل می‌تواند وصل شود.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <Button onClick={() => void assistantBotService.code().then(setCode).catch((e) => toast.error('کد ساخته نشد', { description: errorText(e) }))} disabled={!anyOn} className="self-start"><KeyRound data-icon="inline-start" aria-hidden /> گرفتن کد اتصال</Button>
          {!anyOn && <p className="text-caption text-text-muted">اول یکی از ربات‌ها را روشن کنید.</p>}
          {code && (
            <div className="flex flex-col gap-2 rounded-xl bg-leaf-soft p-4 text-label">
              <span>این پیام را به ربات بفرستید (تا ۱۵ دقیقه معتبر است):</span>
              <button type="button" onClick={() => copy(`/start ${code.code}`, 'کپی شد')} className="flex w-fit items-center gap-2 rounded-lg bg-surface px-3 py-2 font-mono" dir="ltr"><Copy className="size-4" aria-hidden />/start {code.code}</button>
              <div className="flex flex-wrap gap-2">
                {code.telegram && <Button asChild size="sm" variant="outline"><a href={code.telegram} target="_blank" rel="noreferrer"><Link2 data-icon="inline-start" aria-hidden /> باز کردن در تلگرام</a></Button>}
                {code.bale && <Button asChild size="sm" variant="outline"><a href={code.bale} target="_blank" rel="noreferrer"><Link2 data-icon="inline-start" aria-hidden /> باز کردن در بله</a></Button>}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <NotebookCard notebook={state.notebook} onChange={(notebook) => setState({ ...state, notebook })} />

      {state.bots.map((b) => <BotCard key={b.id} bot={b} models={state.models} defaultModel={state.defaultModel} onSaved={replace} />)}

      <Card>
        <CardHeader>
          <CardTitle className="text-h3">ساخت رلهٔ خارج از ایران (یک بار، رایگان)</CardTitle>
          <CardDescription>سرور یاپراک در ایران است: به تلگرام نمی‌رسد و مسیرش به سرویس هوش مصنوعی (OpenRouter) ناپایدار است. این رلهٔ کوچک در حساب Cloudflare خودتان هر دو را رد و بدل می‌کند.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3 text-label leading-relaxed">
          <ol className="flex list-decimal flex-col gap-1.5 ps-5">
            <li>در <a href="https://dash.cloudflare.com" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-brand-green underline-offset-4 hover:underline">dash.cloudflare.com <ExternalLink className="size-3" aria-hidden /></a> وارد شوید (یا رایگان ثبت‌نام کنید).</li>
            <li>Workers &amp; Pages › Create › Create Worker؛ نامش را مثلاً yaprak-relay بگذارید و Deploy بزنید.</li>
            <li>Edit code: کد زیر را جای کد پیش‌فرض بگذارید و Deploy کنید.</li>
            <li>Settings › Variables and Secrets › Add: نوع Secret، نام <bdi dir="ltr">RELAY_KEY</bdi>، و یک رمز طولانی دلخواه.</li>
            <li>نشانی Worker (مثل <bdi dir="ltr">https://yaprak-relay.name.workers.dev</bdi>) و همان رمز را در «تنظیمات › مدل‌ها و پرامپت › رلهٔ خارج از ایران» بگذارید؛ ربات تلگرام هم خودکار از همان استفاده می‌کند.</li>
            <li>اگر قبلاً Worker را ساخته‌اید، کد تازهٔ زیر را جایگزین کنید (حالا OpenRouter را هم رد می‌کند) و دوباره Deploy بزنید.</li>
          </ol>
          <div className="relative">
            <pre dir="ltr" className="max-h-72 overflow-auto rounded-lg bg-[#1d1f1b] p-4 pt-12 text-[12px] leading-relaxed text-[#e8e6df]">{state.relayScript}</pre>
            <Button size="sm" variant="secondary" className="absolute end-2 top-2" onClick={() => copy(state.relayScript, 'کد رله کپی شد')}><Copy data-icon="inline-start" aria-hidden /> کپی</Button>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
