import { useCallback, useEffect, useState } from 'react'
import { CheckCircle2, MessageSquareText, RefreshCw, Save, Send, ShieldCheck, TriangleAlert, UserPlus, Wifi, XCircle } from 'lucide-react'
import { toast } from 'sonner'
import { KeyField } from '@/components/Admin/KeyField'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Spinner } from '@/components/ui/spinner'
import { Switch } from '@/components/ui/switch'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Textarea } from '@/components/ui/textarea'
import { adminSettingsService } from '@/services/adminSettings.service'
import type { AdminSettings, SettingsPatch, SmsLogEntry } from '@/services/adminSettings.service'
import { parseNumber, toFa } from '@/utils/format'

const errorText = (e: unknown) => (e instanceof Error ? e.message : 'انجام نشد.')
const KIND: Record<SmsLogEntry['kind'], string> = { otp: 'کد تأیید', single: 'تکی', bulk: 'گروهی', test: 'آزمایشی' }
const when = new Intl.DateTimeFormat('fa-IR', { dateStyle: 'short', timeStyle: 'short' })

/** A whole number inside a range, read from a text box that may hold Persian digits. */
function whole(label: string, raw: string, min: number, max: number): number {
  const n = parseNumber(raw)
  if (!raw.trim() || !Number.isInteger(n) || n < min || n > max) throw new Error(`${label} باید عددی بین ${toFa(min)} تا ${toFa(max)} باشد.`)
  return n
}

function NumberField({ id, label, value, onChange, hint }: { id: string; label: string; value: string; onChange: (v: string) => void; hint?: string }) {
  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Input id={id} dir="ltr" inputMode="numeric" value={value} onChange={(e) => onChange(e.target.value)} className="text-start" />
      {hint && <FieldDescription>{hint}</FieldDescription>}
    </Field>
  )
}

function Toggle({ label, hint, checked, onChange, disabled }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <label className={`flex min-h-16 items-center justify-between gap-4 rounded-sm border border-border-soft px-4 py-3 ${disabled ? 'opacity-50' : 'cursor-pointer'}`}>
      <span className="flex flex-col gap-0.5">
        <span className="text-body font-semibold">{label}</span>
        {hint && <span className="text-caption text-text-muted">{hint}</span>}
      </span>
      <Switch checked={checked} onCheckedChange={onChange} disabled={disabled} aria-label={label} />
    </label>
  )
}

function Result({ state }: { state: { ok: boolean; message: string } | null }) {
  if (!state) return null
  return (
    <p role="status" className={`flex items-start gap-2 text-label ${state.ok ? 'text-brand-green' : 'text-error'}`}>
      {state.ok ? <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden /> : <XCircle className="mt-0.5 size-4 shrink-0" aria-hidden />}
      <span>{state.message}</span>
    </p>
  )
}

/** Admin: sign-up rules, free previews, verification codes, the sms.ir connection and sending messages. */
export function AuthSmsSettings() {
  const [settings, setSettings] = useState<AdminSettings | null | undefined>(undefined)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)

  // sign-up rules
  const [free, setFree] = useState('')
  const [askAge, setAskAge] = useState(true)
  const [ageRequired, setAgeRequired] = useState(true)
  const [minAge, setMinAge] = useState('')
  const [message, setMessage] = useState('')
  // codes
  const [length, setLength] = useState('5')
  const [ttl, setTtl] = useState('')
  const [resend, setResend] = useState('')
  const [attempts, setAttempts] = useState('')
  const [perDay, setPerDay] = useState('')
  // sms.ir
  const [provider, setProvider] = useState<'smsir' | 'mock'>('mock')
  const [apiKey, setApiKey] = useState('')
  const [templateId, setTemplateId] = useState('')
  const [lineNumber, setLineNumber] = useState('')
  const [paramName, setParamName] = useState('Code')
  const [testMobile, setTestMobile] = useState('')
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null)
  // sending
  const [audience, setAudience] = useState<'numbers' | 'customers'>('numbers')
  const [mobiles, setMobiles] = useState('')
  const [text, setText] = useState('')
  const [sendAt, setSendAt] = useState('')
  const [confirm, setConfirm] = useState(false)
  const [log, setLog] = useState<SmsLogEntry[]>([])

  const loadLog = useCallback(() => adminSettingsService.smsLog().then(setLog).catch(() => undefined), [])

  const hydrate = useCallback((s: AdminSettings) => {
    setSettings(s)
    setFree(String(s.auth.freeGenerations))
    setAskAge(s.auth.askAge)
    setAgeRequired(s.auth.ageRequired)
    setMinAge(String(s.auth.minAge))
    setMessage(s.auth.signupMessage)
    setLength(String(s.auth.otpLength))
    setTtl(String(s.auth.otpTtlSeconds))
    setResend(String(s.auth.resendSeconds))
    setAttempts(String(s.auth.maxAttempts))
    setPerDay(String(s.auth.maxSendsPerDay))
    setProvider(s.sms.provider)
    setTemplateId(s.sms.templateId ? String(s.sms.templateId) : '')
    setLineNumber(s.sms.lineNumber ? String(s.sms.lineNumber) : '')
    setParamName(s.sms.paramName)
    setApiKey('')
  }, [])

  useEffect(() => {
    adminSettingsService.load().then((s) => (s ? hydrate(s) : setSettings(null))).catch((e) => setError(errorText(e)))
    void loadLog()
  }, [hydrate, loadLog])

  if (error) return <Card><CardContent className="px-6 text-error">{error}</CardContent></Card>
  if (settings === undefined) return <div className="grid gap-4"><Skeleton className="h-64" /><Skeleton className="h-64" /></div>
  if (settings === null) return <Card><CardContent className="px-6 text-text-muted">برای تنظیم ورود و پیامک، برنامه باید به سرور وصل باشد.</CardContent></Card>

  const save = async (name: string, build: () => SettingsPatch, done: string) => {
    setBusy(name)
    try {
      hydrate(await adminSettingsService.save(build()))
      toast.success(done)
    } catch (e) {
      toast.error('ذخیره نشد', { description: errorText(e) })
    } finally {
      setBusy(null)
    }
  }

  const saveRules = () =>
    save('rules', () => ({
      auth: {
        freeGenerations: whole('تعداد ساخت رایگان', free, 0, 100),
        askAge,
        ageRequired,
        minAge: whole('حداقل سن', minAge, 0, 40),
        signupMessage: message.trim(),
      },
    }), 'تنظیمات ثبت‌نام ذخیره شد')

  const saveCodes = () =>
    save('codes', () => ({
      auth: {
        otpLength: whole('طول کد', length, 4, 6),
        otpTtlSeconds: whole('مدت اعتبار کد', ttl, 60, 900),
        resendSeconds: whole('فاصلهٔ ارسال دوباره', resend, 20, 600),
        maxAttempts: whole('تعداد تلاش مجاز', attempts, 3, 10),
        maxSendsPerDay: whole('سقف ارسال روزانه برای هر شماره', perDay, 3, 50),
      },
    }), 'تنظیمات کد تأیید ذخیره شد')

  const saveSms = () =>
    save('sms', () => ({
      sms: {
        provider,
        paramName: paramName.trim() || 'Code',
        templateId: templateId.trim() ? whole('شناسهٔ قالب', templateId, 1, 2_000_000_000) : null,
        lineNumber: lineNumber.trim() ? whole('شمارهٔ خط', lineNumber, 1, 2_000_000_000_000) : null,
        ...(apiKey.trim() ? { apiKey: apiKey.trim() } : {}),
      },
    }), 'تنظیمات پیامک ذخیره شد')

  const test = async (target: 'credit' | 'otp') => {
    setBusy(`test-${target}`)
    setTestResult(null)
    try {
      setTestResult(await adminSettingsService.testSms(target, testMobile))
      void loadLog()
    } catch (e) {
      setTestResult({ ok: false, message: errorText(e) })
    } finally {
      setBusy(null)
    }
  }

  const numbers = mobiles.split(/[\s,،;]+/).filter(Boolean)
  const canSend = text.trim().length >= 2 && (audience === 'customers' || numbers.length > 0)

  const send = async () => {
    setConfirm(false)
    setBusy('send')
    try {
      const res = await adminSettingsService.sendSms({
        audience,
        text: text.trim(),
        ...(audience === 'numbers' ? { mobiles: numbers } : {}),
        ...(sendAt ? { sendAt: new Date(sendAt).toISOString() } : {}),
      })
      toast.success(res.scheduled ? `برای ${toFa(res.sent)} شماره زمان‌بندی شد` : `پیامک برای ${toFa(res.sent)} شماره ارسال شد`, {
        description: res.invalid.length ? `${toFa(res.invalid.length)} شمارهٔ نامعتبر نادیده گرفته شد.` : undefined,
      })
      setText('')
      setMobiles('')
      setSendAt('')
      void loadLog()
    } catch (e) {
      toast.error('ارسال نشد', { description: errorText(e) })
    } finally {
      setBusy(null)
    }
  }

  const smsReady = settings.sms.ready

  return (
    <div className="flex flex-col gap-4">
      <Card data-anim="block">
        <CardHeader className="px-6">
          <CardTitle className="flex items-center gap-2"><UserPlus className="size-5 text-brand-green" aria-hidden />ثبت‌نام و ساخت رایگان</CardTitle>
          <CardDescription>هر دستگاه تا سقف زیر می‌تواند بدون ثبت‌نام تصویر بسازد. بعد از آن فرم ثبت‌نام (نام، شمارهٔ موبایل، سن و کد تأیید) باز می‌شود.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-5 px-6">
          <div className="grid gap-4 md:grid-cols-2">
            <NumberField id="au-free" label="ساخت رایگان قبل از ثبت‌نام (برای هر دستگاه)" value={free} onChange={setFree} hint="صفر یعنی از همان ابتدا ثبت‌نام لازم است." />
            <NumberField id="au-min" label="حداقل سن" value={minAge} onChange={setMinAge} hint="صفر یعنی محدودیتی نیست." />
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            <Toggle label="گرفتن سن در فرم ثبت‌نام" checked={askAge} onChange={setAskAge} />
            <Toggle label="وارد کردن سن اجباری باشد" checked={ageRequired} onChange={setAgeRequired} disabled={!askAge} />
          </div>
          <Field>
            <FieldLabel htmlFor="au-msg">پیامی که بعد از اتمام ساخت رایگان بالای فرم دیده می‌شود</FieldLabel>
            <Textarea id="au-msg" value={message} onChange={(e) => setMessage(e.target.value)} maxLength={200} rows={2} />
            <FieldDescription>{toFa(message.length)} از {toFa(200)} نویسه</FieldDescription>
          </Field>
          <Button type="button" onClick={saveRules} disabled={busy === 'rules'} className="w-fit">
            {busy === 'rules' ? <Spinner data-icon="inline-start" /> : <Save data-icon="inline-start" aria-hidden />} ذخیره
          </Button>
        </CardContent>
      </Card>

      <Card data-anim="block">
        <CardHeader className="px-6">
          <CardTitle className="flex items-center gap-2"><ShieldCheck className="size-5 text-brand-green" aria-hidden />کد تأیید (OTP)</CardTitle>
          <CardDescription>این محدودیت‌ها جلوی هدررفتن اعتبار پیامک و حدس‌زدن کد را می‌گیرند.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-5 px-6">
          <div className="grid gap-4 md:grid-cols-3">
            <Field>
              <FieldLabel htmlFor="ot-len">طول کد</FieldLabel>
              <Select value={length} onValueChange={setLength} dir="rtl">
                <SelectTrigger id="ot-len" className="h-12"><SelectValue /></SelectTrigger>
                <SelectContent dir="rtl">{[4, 5, 6].map((n) => <SelectItem key={n} value={String(n)}>{toFa(n)} رقمی</SelectItem>)}</SelectContent>
              </Select>
            </Field>
            <NumberField id="ot-ttl" label="مدت اعتبار کد (ثانیه)" value={ttl} onChange={setTtl} />
            <NumberField id="ot-resend" label="فاصلهٔ ارسال دوباره (ثانیه)" value={resend} onChange={setResend} />
            <NumberField id="ot-att" label="تعداد تلاش مجاز برای هر کد" value={attempts} onChange={setAttempts} />
            <NumberField id="ot-day" label="سقف ارسال کد در روز برای هر شماره" value={perDay} onChange={setPerDay} />
          </div>
          <Button type="button" onClick={saveCodes} disabled={busy === 'codes'} className="w-fit">
            {busy === 'codes' ? <Spinner data-icon="inline-start" /> : <Save data-icon="inline-start" aria-hidden />} ذخیره
          </Button>
        </CardContent>
      </Card>

      <Card data-anim="block">
        <CardHeader className="px-6">
          <CardTitle className="flex items-center gap-2"><MessageSquareText className="size-5 text-brand-green" aria-hidden />سرویس پیامک (sms.ir)</CardTitle>
          <CardDescription>
            در پنل sms.ir یک قالب «کد تأیید» بسازید که یک متغیر برای کد دارد، سپس شناسهٔ قالب و نام همان متغیر را اینجا بنویسید. تغییرها بدون راه‌اندازی دوبارهٔ سرور اعمال می‌شوند.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-5 px-6">
          {!smsReady && (
            <p role="status" className="flex items-start gap-2 rounded-sm bg-warning/10 px-4 py-3 text-label">
              <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
              <span>سرویس واقعی تنظیم نشده است. تا آن زمان در سرور اصلی کدی به مشتری نمی‌رسد و ثبت‌نام ممکن نیست.</span>
            </p>
          )}
          <div className="grid gap-4 md:grid-cols-2">
            <Field>
              <FieldLabel htmlFor="sm-provider">سرویس‌دهنده</FieldLabel>
              <Select value={provider} onValueChange={(v) => setProvider(v as 'smsir' | 'mock')} dir="rtl">
                <SelectTrigger id="sm-provider" className="h-12"><SelectValue /></SelectTrigger>
                <SelectContent dir="rtl">
                  <SelectItem value="smsir">sms.ir</SelectItem>
                  <SelectItem value="mock">آزمایشی (بدون ارسال)</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <NumberField id="sm-template" label="شناسهٔ قالب کد تأیید" value={templateId} onChange={setTemplateId} />
            <NumberField id="sm-line" label="شمارهٔ خط ارسال (برای پیام‌های گروهی)" value={lineNumber} onChange={setLineNumber} />
            <Field>
              <FieldLabel htmlFor="sm-param">نام متغیر کد در قالب</FieldLabel>
              <Input id="sm-param" dir="ltr" value={paramName} onChange={(e) => setParamName(e.target.value)} className="text-start" />
              <FieldDescription>پیش‌فرض: Code</FieldDescription>
            </Field>
          </div>
          <KeyField id="sm-key" label="کلید API پنل sms.ir" state={settings.sms.key} value={apiKey} onChange={setApiKey} />
          <div className="flex flex-wrap items-center gap-3">
            <Button type="button" onClick={saveSms} disabled={busy === 'sms'}>
              {busy === 'sms' ? <Spinner data-icon="inline-start" /> : <Save data-icon="inline-start" aria-hidden />} ذخیره
            </Button>
            <Button type="button" variant="outline" onClick={() => test('credit')} disabled={busy === 'test-credit'}>
              {busy === 'test-credit' ? <Spinner data-icon="inline-start" /> : <Wifi data-icon="inline-start" aria-hidden />} آزمون اتصال و موجودی
            </Button>
          </div>
          <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
            <Field>
              <FieldLabel htmlFor="sm-test-mobile">ارسال کد آزمایشی به شمارهٔ شما</FieldLabel>
              <Input id="sm-test-mobile" dir="ltr" type="tel" inputMode="tel" value={testMobile} onChange={(e) => setTestMobile(e.target.value)} className="text-start" placeholder="09123456789" />
            </Field>
            <Button type="button" variant="outline" onClick={() => test('otp')} disabled={busy === 'test-otp' || !testMobile.trim()}>
              {busy === 'test-otp' ? <Spinner data-icon="inline-start" /> : <Send data-icon="inline-start" aria-hidden />} ارسال کد آزمایشی
            </Button>
          </div>
          <Result state={testResult} />
        </CardContent>
      </Card>

      <Card data-anim="block">
        <CardHeader className="px-6">
          <CardTitle className="flex items-center gap-2"><Send className="size-5 text-brand-green" aria-hidden />ارسال پیامک</CardTitle>
          <CardDescription>
            ارسال یک پیام به یک یا چند شماره یا به همهٔ مشتریان ثبت‌نام‌شده. پیامک تبلیغاتی باید از خط مناسب و با رعایت قوانین (رضایت گیرنده، امکان لغو، ساعات مجاز) فرستاده شود؛ پیش از ارسال گروهی با sms.ir هماهنگ کنید.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-5 px-6">
          <div className="grid gap-4 md:grid-cols-2">
            <Field>
              <FieldLabel htmlFor="sd-audience">گیرندگان</FieldLabel>
              <Select value={audience} onValueChange={(v) => setAudience(v as 'numbers' | 'customers')} dir="rtl">
                <SelectTrigger id="sd-audience" className="h-12"><SelectValue /></SelectTrigger>
                <SelectContent dir="rtl">
                  <SelectItem value="numbers">شماره‌های مشخص</SelectItem>
                  <SelectItem value="customers">همهٔ مشتریان ثبت‌نام‌شده</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <Field>
              <FieldLabel htmlFor="sd-at">زمان ارسال (اختیاری)</FieldLabel>
              <Input id="sd-at" dir="ltr" type="datetime-local" value={sendAt} onChange={(e) => setSendAt(e.target.value)} className="text-start" />
            </Field>
          </div>
          {audience === 'numbers' && (
            <Field>
              <FieldLabel htmlFor="sd-numbers">شماره‌ها</FieldLabel>
              <Textarea id="sd-numbers" dir="ltr" value={mobiles} onChange={(e) => setMobiles(e.target.value)} rows={3} placeholder={'09123456789\n09351112233'} className="text-start" />
              <FieldDescription>هر شماره در یک خط، یا با ویرگول جدا شود. {numbers.length > 0 && `${toFa(numbers.length)} شماره وارد شده است.`}</FieldDescription>
            </Field>
          )}
          <Field>
            <FieldLabel htmlFor="sd-text">متن پیام</FieldLabel>
            <Textarea id="sd-text" value={text} onChange={(e) => setText(e.target.value)} rows={4} maxLength={600} />
            <FieldDescription>{toFa(text.length)} از {toFa(600)} نویسه. پیام فارسی بیش از حدود ۷۰ نویسه به چند بخش تقسیم و حساب می‌شود.</FieldDescription>
          </Field>
          <Button type="button" onClick={() => setConfirm(true)} disabled={!canSend || busy === 'send'} className="w-fit">
            {busy === 'send' ? <Spinner data-icon="inline-start" /> : <Send data-icon="inline-start" aria-hidden />} ارسال
          </Button>
        </CardContent>
      </Card>

      <Card data-anim="block">
        <CardHeader className="flex-row items-start justify-between gap-3 px-6">
          <div className="flex flex-col gap-1.5">
            <CardTitle>تاریخچهٔ پیامک‌ها</CardTitle>
            <CardDescription>شماره‌ها در تاریخچه ناقص نمایش داده می‌شوند.</CardDescription>
          </div>
          <Button type="button" variant="outline" size="icon" onClick={() => void loadLog()} aria-label="تازه‌سازی"><RefreshCw aria-hidden /></Button>
        </CardHeader>
        <CardContent className="px-2 sm:px-6">
          {log.length === 0 ? (
            <p className="px-4 py-6 text-center text-label text-text-muted">هنوز پیامکی ثبت نشده است.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>زمان</TableHead>
                  <TableHead>نوع</TableHead>
                  <TableHead>گیرنده</TableHead>
                  <TableHead>وضعیت</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {log.slice(0, 30).map((e) => (
                  <TableRow key={e.id}>
                    <TableCell className="whitespace-nowrap">{when.format(new Date(e.at))}</TableCell>
                    <TableCell><Badge variant="outline">{KIND[e.kind]}</Badge></TableCell>
                    <TableCell dir="ltr" className="max-w-40 truncate text-start">{e.to.length > 1 ? `${e.to[0]} +${toFa(e.to.length - 1)}` : e.to[0]}</TableCell>
                    <TableCell>
                      {e.ok ? <span className="text-brand-green">ارسال شد</span> : <span className="text-error" title={e.error}>ناموفق</span>}
                      {e.provider === 'mock' && <span className="ms-2 text-caption text-text-muted">(آزمایشی)</span>}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <AlertDialog open={confirm} onOpenChange={setConfirm}>
        <AlertDialogContent dir="rtl">
          <AlertDialogHeader>
            <AlertDialogTitle>ارسال پیامک؟</AlertDialogTitle>
            <AlertDialogDescription>
              {audience === 'customers' ? 'این پیام برای همهٔ مشتریان ثبت‌نام‌شده ارسال می‌شود.' : `این پیام برای ${toFa(numbers.length)} شماره ارسال می‌شود.`}
              {sendAt ? ' ارسال در زمان انتخاب‌شده انجام می‌شود.' : ' ارسال بلافاصله انجام می‌شود و قابل بازگشت نیست.'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>انصراف</AlertDialogCancel>
            <AlertDialogAction onClick={() => void send()}>ارسال</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
