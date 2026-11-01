import { useCallback, useEffect, useRef, useState } from 'react'
import type { ClipboardEvent, FormEvent, KeyboardEvent } from 'react'
import { ArrowRight, Check, MessageSquareText, Pencil, ShieldCheck, TriangleAlert } from 'lucide-react'
import { toast } from 'sonner'
import { Link } from 'react-router-dom'
import { Logo } from '@/components/Common/Logo'
import { JalaliDateField, PlaceFields } from '@/components/Customer/ProfileFields'
import { completeJalali } from '@/lib/jalali'
import type { Place } from '@/components/Customer/ProfileFields'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Spinner } from '@/components/ui/spinner'
import { ApiError } from '@/lib/api'
import { customerAuthService } from '@/services/customerAuth.service'
import type { AuthConfig, CodeSent } from '@/services/customerAuth.service'
import { useCustomerStore } from '@/store/customer.store'
import { cn } from '@/lib/utils'
import { formatPhoneFa, toEn, toFa } from '@/utils/format'

type Mode = 'signup' | 'login'
type FieldKey = 'name' | 'mobile' | 'city' | 'birth' | 'code' | 'form' | 'terms'
type Errors = Partial<Record<FieldKey, string>>

const MOBILE = /^(\+98|0098|98|0)?9\d{9}$/

const FALLBACK: AuthConfig = { freeGenerations: 2, askAge: true, ageRequired: false, minAge: 15, otpLength: 5, resendSeconds: 60, signupMessage: '', smsReady: true }

const field = 'h-12 w-full rounded-2xl border border-border-default bg-surface px-4 text-body outline-none transition-[border-color,box-shadow] placeholder:text-text-muted focus:border-brand-green focus:ring-4 focus:ring-brand-green/10 aria-[invalid=true]:border-error'

/** Full years since a Jalali birth date, against today's Jalali date. */
function ageOf(birth: string): number | undefined {
  if (!birth) return undefined
  const [y, m, d] = birth.split('/').map(Number) as [number, number, number]
  const now = new Intl.DateTimeFormat('en-u-ca-persian', { timeZone: 'Asia/Tehran', year: 'numeric', month: 'numeric', day: 'numeric' }).formatToParts(new Date())
  const part = (t: string) => Number(now.find((p) => p.type === t)?.value)
  return part('year') - y - (part('month') < m || (part('month') === m && part('day') < d) ? 1 : 0)
}

/** One box per digit: typing moves on, backspace moves back, a pasted code fills them all. */
function CodeBoxes({ length, value, onChange, disabled, invalid, first }: { length: number; value: string; onChange: (v: string) => void; disabled?: boolean; invalid?: boolean; first: React.RefObject<HTMLInputElement | null> }) {
  const boxes = useRef<(HTMLInputElement | null)[]>([])
  const focus = (i: number) => boxes.current[Math.max(0, Math.min(length - 1, i))]?.focus()
  const put = (i: number, raw: string) => {
    const digits = toEn(raw).replace(/\D/g, '')
    if (!digits) return
    const next = (value.slice(0, i) + digits).slice(0, length)
    onChange(next)
    focus(next.length)
  }
  const onKey = (i: number) => (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace') {
      e.preventDefault()
      onChange(value.slice(0, value[i] ? i : i - 1))
      focus(value[i] ? i : i - 1)
    }
  }
  const onPaste = (e: ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault()
    put(0, e.clipboardData.getData('text'))
  }
  return (
    <div dir="ltr" className="flex justify-center gap-2 sm:gap-3" role="group" aria-label="کد تأیید">
      {Array.from({ length }, (_, i) => (
        <input
          key={i}
          ref={(el) => { boxes.current[i] = el; if (i === 0) first.current = el }}
          inputMode="numeric"
          autoComplete={i === 0 ? 'one-time-code' : 'off'}
          aria-label={`رقم ${toFa(i + 1)}`}
          maxLength={length}
          disabled={disabled}
          value={value[i] ? toFa(value[i]) : ''}
          onChange={(e) => put(i, e.target.value)}
          onKeyDown={onKey(i)}
          onPaste={onPaste}
          onFocus={(e) => e.target.select()}
          aria-invalid={invalid || undefined}
          className={cn('size-12 rounded-2xl border bg-surface text-center text-[22px] font-bold outline-none transition-[border-color,box-shadow] focus:border-brand-green focus:ring-4 focus:ring-brand-green/10 sm:size-14', value[i] ? 'border-brand-green/50' : 'border-border-default', invalid && 'border-error')}
        />
      ))}
    </div>
  )
}

/** The form itself. It lives inside the dialog, so closing the dialog throws its state away and the next opening starts fresh. */
function AuthBody() {
  const reason = useCustomerStore((s) => s.authReason)
  const signIn = useCustomerStore((s) => s.signIn)

  const [cfg, setCfg] = useState<AuthConfig>(FALLBACK)
  const [mode, setMode] = useState<Mode>('signup')
  const [step, setStep] = useState<'form' | 'code'>('form')
  const [name, setName] = useState('')
  const [mobile, setMobile] = useState('')
  const [place, setPlace] = useState<Place>({ province: '', city: '', address: '' })
  const [birth, setBirth] = useState('')
  const [terms, setTerms] = useState(false)
  const [code, setCode] = useState('')
  const [errors, setErrors] = useState<Errors>({})
  const [notice, setNotice] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const [sent, setSent] = useState<CodeSent | null>(null)
  const [left, setLeft] = useState(0)
  const codeInput = useRef<HTMLInputElement>(null)
  const verifying = useRef(false)

  useEffect(() => {
    customerAuthService.config().then(setCfg).catch(() => undefined)
  }, [])

  useEffect(() => {
    if (step !== 'code' || left <= 0) return
    const id = setInterval(() => setLeft((s) => Math.max(0, s - 1)), 1000)
    return () => clearInterval(id)
  }, [step, left])

  const switchMode = (m: Mode) => {
    setMode(m)
    setErrors({})
    setNotice(null)
  }

  const validate = (): Errors => {
    const e: Errors = {}
    const m = toEn(mobile).replace(/[\s-]/g, '')
    if (!MOBILE.test(m)) e.mobile = 'شمارهٔ موبایل را درست وارد کنید (مثل ۰۹۱۲۳۴۵۶۷۸۹).'
    if (mode === 'signup') {
      if (name.trim().length < 2) e.name = 'نام را کامل بنویسید.'
      if (place.city.trim().length < 2) e.city = 'شهر خود را انتخاب کنید.'
      if (cfg.askAge) {
        const full = completeJalali(birth)
        const partial = birth.replace(/\//g, '') !== '' && !full
        if (partial) e.birth = 'روز، ماه و سال تولد را کامل انتخاب کنید.'
        else if (!full && cfg.ageRequired) e.birth = 'تاریخ تولد را وارد کنید.'
        else if (full && (ageOf(full) ?? 99) < cfg.minAge) e.birth = `این سرویس برای افراد ${toFa(cfg.minAge)} سال به بالا است.`
      }
      if (!terms) e.terms = 'برای ثبت‌نام باید شرایط استفاده و حریم خصوصی را بپذیرید.'
    }
    return e
  }

  const requestCode = useCallback(async () => {
    setPending(true)
    setErrors({})
    try {
      const birthDate = completeJalali(birth)
      const res = await customerAuthService.requestCode({
        intent: mode,
        mobile: toEn(mobile).replace(/[\s-]/g, ''),
        ...(mode === 'signup'
          ? {
              name: name.trim(),
              acceptTerms: terms,
              city: place.city.trim(),
              ...(place.province ? { province: place.province } : {}),
              ...(place.address.trim() ? { address: place.address.trim() } : {}),
              ...(cfg.askAge && birthDate ? { birthDate } : {}),
            }
          : {}),
      })
      setSent(res)
      setLeft(res.resendSeconds)
      setCode('')
      setStep('code')
      setNotice(null)
      setTimeout(() => codeInput.current?.focus(), 50)
    } catch (err) {
      if (err instanceof ApiError && err.code === 'ALREADY_REGISTERED') {
        setMode('login')
        setNotice('این شماره قبلاً ثبت‌نام کرده است. برای ورود، دکمهٔ «دریافت کد» را بزنید.')
      } else if (err instanceof ApiError && err.code === 'NOT_REGISTERED') {
        setMode('signup')
        setNotice('با این شماره ثبت‌نام نکرده‌اید. چند خط زیر را پر کنید.')
      } else if (err instanceof ApiError && err.code === 'OTP_COOLDOWN') {
        // a code was sent a moment ago: go on to the code step instead of a dead end
        setStep('code')
        setSent({ ttlSeconds: 120, resendSeconds: cfg.resendSeconds, length: cfg.otpLength })
        setLeft(cfg.resendSeconds)
        setNotice(err.message)
      } else {
        setErrors({ form: err instanceof ApiError ? err.message : 'ارسال کد انجام نشد. دوباره امتحان کنید.' })
      }
    } finally {
      setPending(false)
    }
  }, [birth, cfg.askAge, cfg.otpLength, cfg.resendSeconds, mobile, mode, name, place, terms])

  const submitForm = (e: FormEvent) => {
    e.preventDefault()
    const found = validate()
    setErrors(found)
    if (Object.keys(found).length === 0) void requestCode()
  }

  const verify = useCallback(async (value: string) => {
    if (verifying.current) return
    verifying.current = true
    setPending(true)
    setErrors({})
    try {
      const res = await customerAuthService.verifyCode(toEn(mobile).replace(/[\s-]/g, ''), value)
      signIn(res.customer, res.token)
      toast.success(res.isNew ? 'ثبت‌نام شما انجام شد' : `خوش آمدید ${res.customer.name}`)
      setCode('')
    } catch (err) {
      setErrors({ code: err instanceof ApiError ? err.message : 'تأیید کد انجام نشد. دوباره امتحان کنید.' })
      setCode('')
      setTimeout(() => codeInput.current?.focus(), 50)
    } finally {
      verifying.current = false
      setPending(false)
    }
  }, [mobile, signIn])

  const length = sent?.length ?? cfg.otpLength
  const onCode = (v: string) => {
    setCode(v)
    if (v.length === length) void verify(v)
  }

  const title = step === 'code' ? 'کد تأیید را وارد کنید' : mode === 'signup' ? 'به یاپراک خوش آمدید' : 'ورود به یاپراک'
  const description =
    step === 'code'
      ? `کد ${toFa(length)} رقمی به ${formatPhoneFa(toEn(mobile))} پیامک شد.`
      : reason === 'free-used' && cfg.signupMessage
        ? cfg.signupMessage
        : mode === 'signup'
          ? 'پیش‌نمایش‌ها و پروژه‌هایتان روی همهٔ دستگاه‌ها با شما می‌ماند.'
          : 'با شمارهٔ موبایل خود وارد شوید.'

  return (
    <div className="grid max-h-[92dvh] md:grid-cols-[minmax(0,1fr)_280px]">
      <div className="flex min-h-0 flex-col overflow-y-auto">
        <header className="flex flex-col gap-2 px-6 pb-5 pt-7 sm:px-8">
          <Logo className="mb-2 h-10 md:hidden" />
          <DialogTitle className="text-[24px] font-bold leading-[1.45]">{title}</DialogTitle>
          <DialogDescription className="text-label leading-relaxed text-text-secondary">{description}</DialogDescription>
        </header>

        {step === 'form' ? (
          <form onSubmit={submitForm} noValidate className="flex flex-col gap-6 px-6 pb-7 sm:px-8">
            <div role="tablist" aria-label="ثبت‌نام یا ورود" className="grid grid-cols-2 gap-1 rounded-full bg-surface-soft p-1">
              {(['signup', 'login'] as const).map((m) => (
                <button key={m} type="button" role="tab" aria-selected={mode === m} onClick={() => switchMode(m)} className={cn('h-10 cursor-pointer rounded-full text-label font-bold transition-[background-color,color,box-shadow]', mode === m ? 'bg-surface text-text-primary shadow-xs' : 'text-text-secondary hover:text-text-primary')}>
                  {m === 'signup' ? 'ثبت‌نام' : 'ورود'}
                </button>
              ))}
            </div>

            {!cfg.smsReady && (
              <p role="alert" className="flex items-start gap-2 rounded-2xl bg-warning/10 px-4 py-3 text-label text-text-primary">
                <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
                ارسال پیامک موقتاً در دسترس نیست. کمی بعد دوباره امتحان کنید.
              </p>
            )}
            {notice && <p role="status" className="rounded-2xl bg-leaf-soft px-4 py-3 text-label text-text-primary">{notice}</p>}

            <div className="flex flex-col gap-4">
              {mode === 'signup' && (
                <div className="flex flex-col gap-2">
                  <label htmlFor="au-name" className="text-label font-semibold">نام و نام خانوادگی</label>
                  <input id="au-name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} aria-invalid={Boolean(errors.name) || undefined} placeholder="مثلاً سارا احمدی" className={field} />
                  {errors.name && <p role="alert" className="text-caption font-semibold text-error">{errors.name}</p>}
                </div>
              )}
              <div className="flex flex-col gap-2">
                <label htmlFor="au-mobile" className="text-label font-semibold">شمارهٔ موبایل</label>
                <input id="au-mobile" dir="ltr" type="tel" inputMode="tel" autoComplete="tel" value={mobile} onChange={(e) => setMobile(e.target.value)} aria-invalid={Boolean(errors.mobile) || undefined} placeholder="0912 345 6789" className={cn(field, 'text-start tracking-wide')} />
                {errors.mobile && <p role="alert" className="text-caption font-semibold text-error">{errors.mobile}</p>}
              </div>
            </div>

            {mode === 'signup' && (
              <>
                <div className="flex flex-col gap-3 border-t border-border-soft pt-5">
                  <p className="text-body font-bold">کجا زندگی می‌کنید؟</p>
                  <PlaceFields value={place} onChange={setPlace} cityError={errors.city} />
                </div>
                {cfg.askAge && (
                  <div className="border-t border-border-soft pt-5">
                    <JalaliDateField value={birth} onChange={setBirth} optional={!cfg.ageRequired} error={errors.birth} />
                  </div>
                )}
                <div className="flex items-start gap-3">
                  <Checkbox id="au-terms" checked={terms} onCheckedChange={(v) => setTerms(v === true)} aria-invalid={Boolean(errors.terms)} className="mt-0.5 size-6" />
                  <span className="flex flex-col gap-1">
                    <label htmlFor="au-terms" className="cursor-pointer text-label leading-relaxed">
                      <Link to="/terms" target="_blank" className="font-semibold text-brand-green hover:underline">شرایط استفاده</Link> و <Link to="/privacy" target="_blank" className="font-semibold text-brand-green hover:underline">حریم خصوصی</Link> را می‌پذیرم.
                    </label>
                    {errors.terms && <p role="alert" className="text-caption font-semibold text-error">{errors.terms}</p>}
                  </span>
                </div>
              </>
            )}
            {errors.form && <p role="alert" className="rounded-2xl bg-error/10 px-4 py-3 text-label text-error">{errors.form}</p>}

            <Button type="submit" size="lg" className="w-full" disabled={pending || !cfg.smsReady}>
              {pending ? <Spinner data-icon="inline-start" /> : <MessageSquareText data-icon="inline-start" aria-hidden />}
              دریافت کد تأیید
            </Button>
          </form>
        ) : (
          <div className="flex flex-col gap-6 px-6 pb-7 sm:px-8">
            {notice && <p role="status" className="rounded-2xl bg-leaf-soft px-4 py-3 text-label text-text-primary">{notice}</p>}
            <CodeBoxes length={length} value={code} onChange={onCode} disabled={pending} invalid={Boolean(errors.code)} first={codeInput} />
            {errors.code && <p role="alert" className="text-center text-label font-semibold text-error">{errors.code}</p>}
            {sent?.devCode && <p className="text-center text-caption text-text-muted">کد آزمایشی (فقط در حالت توسعه): <bdi dir="ltr" className="font-bold">{sent.devCode}</bdi></p>}

            <div className="flex items-center justify-between gap-3 text-label">
              <button type="button" onClick={() => { setStep('form'); setErrors({}); setNotice(null) }} className="flex cursor-pointer items-center gap-2 font-semibold text-text-secondary hover:text-text-primary">
                <Pencil className="size-4" aria-hidden /> ویرایش شماره
              </button>
              {left > 0 ? (
                <span className="tabular-nums text-text-muted" aria-live="off">ارسال دوباره تا {toFa(left)} ثانیه</span>
              ) : (
                <button type="button" onClick={() => void requestCode()} disabled={pending} className="flex cursor-pointer items-center gap-2 font-semibold text-brand-green hover:underline disabled:opacity-50">
                  <ArrowRight className="size-4 rotate-180" aria-hidden /> ارسال دوبارهٔ کد
                </button>
              )}
            </div>
            {pending && <p role="status" className="flex items-center justify-center gap-2 text-label text-text-muted"><Spinner /> در حال بررسی…</p>}
          </div>
        )}
      </div>

      {/* a room to look at while filling in the form (wide screens) */}
      <aside className="relative isolate hidden overflow-hidden md:block" aria-hidden>
        <img src="/images/start/auth-aside.webp" alt="" className="absolute inset-0 -z-10 size-full object-cover" />
        <span className="absolute inset-0 -z-10 bg-gradient-to-t from-black/75 via-black/30 to-black/10" />
        <div className="flex h-full flex-col justify-between p-6 text-white">
          <span className="glass w-fit rounded-2xl px-3 py-2"><Logo className="h-8" /></span>
          <ul className="flex flex-col gap-3 text-label">
            {['پیش‌نمایش در اتاق خودتان', 'پروژه‌ها روی همهٔ دستگاه‌ها', 'گفتگو با کارشناس یاپراک'].map((t) => (
              <li key={t} className="flex items-center gap-2"><span className="flex size-6 items-center justify-center rounded-full bg-white/20"><Check className="size-3.5" aria-hidden /></span>{t}</li>
            ))}
            <li className="mt-2 flex items-center gap-2 text-caption text-white/75"><ShieldCheck className="size-4" aria-hidden /> اطلاعات شما نزد یاپراک می‌ماند.</li>
          </ul>
        </div>
      </aside>
    </div>
  )
}

/** Sign-up and sign-in with a phone number and a code sent by SMS. Opens from anywhere via useCustomerStore().openAuth(). */
export function AuthDialog() {
  const open = useCustomerStore((s) => s.authOpen)
  const close = useCustomerStore((s) => s.closeAuth)
  return (
    <Dialog open={open} onOpenChange={(v) => !v && close()}>
      <DialogContent dir="rtl" lang="fa" className="max-w-[min(94vw,30rem)] gap-0 overflow-hidden rounded-[28px] border-0 p-0 sm:max-w-[min(94vw,30rem)] md:max-w-[min(94vw,52rem)]">
        <AuthBody />
      </DialogContent>
    </Dialog>
  )
}
