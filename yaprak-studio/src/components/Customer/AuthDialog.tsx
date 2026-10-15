import { useCallback, useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { ArrowRight, Leaf, MessageSquareText, Pencil, TriangleAlert } from 'lucide-react'
import { toast } from 'sonner'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Spinner } from '@/components/ui/spinner'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ApiError } from '@/lib/api'
import { customerAuthService } from '@/services/customerAuth.service'
import type { AuthConfig, CodeSent } from '@/services/customerAuth.service'
import { useCustomerStore } from '@/store/customer.store'
import { formatPhoneFa, toEn, toFa } from '@/utils/format'

type Mode = 'signup' | 'login'
type FieldKey = 'name' | 'mobile' | 'age' | 'code' | 'form' | 'terms'
type Errors = Partial<Record<FieldKey, string>>

const MOBILE = /^(\+98|0098|98|0)?9\d{9}$/

const FALLBACK: AuthConfig = { freeGenerations: 2, askAge: true, ageRequired: true, minAge: 15, otpLength: 5, resendSeconds: 60, signupMessage: '', smsReady: true }

/** The form itself. It lives inside the dialog, so closing the dialog throws its state away and the next opening starts fresh. */
function AuthBody() {
  const reason = useCustomerStore((s) => s.authReason)
  const signIn = useCustomerStore((s) => s.signIn)

  const [cfg, setCfg] = useState<AuthConfig>(FALLBACK)
  const [mode, setMode] = useState<Mode>('signup')
  const [step, setStep] = useState<'form' | 'code'>('form')
  const [name, setName] = useState('')
  const [mobile, setMobile] = useState('')
  const [age, setAge] = useState('')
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

  const switchMode = (m: string) => {
    setMode(m as Mode)
    setErrors({})
    setNotice(null)
  }

  const validate = (): Errors => {
    const e: Errors = {}
    const m = toEn(mobile).replace(/[\s-]/g, '')
    if (!MOBILE.test(m)) e.mobile = 'شمارهٔ موبایل را درست وارد کنید (مثل ۰۹۱۲۳۴۵۶۷۸۹).'
    if (mode === 'signup') {
      if (name.trim().length < 2) e.name = 'نام را کامل بنویسید.'
      if (cfg.askAge) {
        const a = Number(toEn(age).trim())
        if (!age.trim()) {
          if (cfg.ageRequired) e.age = 'سن را وارد کنید.'
        } else if (!Number.isInteger(a) || a < 10 || a > 100) e.age = 'سن واردشده معتبر نیست.'
        else if (a < cfg.minAge) e.age = `این سرویس برای افراد ${toFa(cfg.minAge)} سال به بالا است.`
      }
    }
    if (mode === 'signup' && !terms) e.terms = 'برای ثبت‌نام باید شرایط استفاده و حریم خصوصی را بپذیرید.'
    return e
  }

  const requestCode = useCallback(async () => {
    setPending(true)
    setErrors({})
    try {
      const a = Number(toEn(age).trim())
      const res = await customerAuthService.requestCode({
        intent: mode,
        mobile: toEn(mobile).replace(/[\s-]/g, ''),
        ...(mode === 'signup' ? { name: name.trim(), acceptTerms: terms, ...(cfg.askAge && age.trim() ? { age: a } : {}) } : {}),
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
        setNotice('با این شماره ثبت‌نام نکرده‌اید. نام و سن خود را وارد کنید.')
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
  }, [age, cfg.askAge, cfg.otpLength, cfg.resendSeconds, mobile, mode, name, terms])

  const formReady = Object.keys(validate()).length === 0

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

  const onCode = (v: string) => {
    const digits = toEn(v).replace(/\D/g, '').slice(0, cfg.otpLength)
    setCode(digits)
    if (digits.length === cfg.otpLength) void verify(digits)
  }

  const title = step === 'code' ? 'کد تأیید را وارد کنید' : mode === 'signup' ? 'ثبت‌نام در یاپراک' : 'ورود به یاپراک'
  const description =
    step === 'code'
      ? `کد ${toFa(sent?.length ?? cfg.otpLength)} رقمی به ${formatPhoneFa(toEn(mobile))} پیامک شد.`
      : reason === 'free-used' && cfg.signupMessage
        ? cfg.signupMessage
        : 'برای ساخت پیش‌نمایش و ذخیرهٔ پروژه‌ها، با شمارهٔ موبایل خود وارد شوید.'

  return (
    <>
        <div className="flex flex-col items-center gap-3 bg-gradient-to-b from-brand-sage/50 to-transparent px-6 pb-4 pt-8 text-center">
          <span className="flex size-14 items-center justify-center rounded-full bg-brand-green text-white shadow-md">
            {step === 'code' ? <MessageSquareText className="size-7" strokeWidth={1.5} aria-hidden /> : <Leaf className="size-7" strokeWidth={1.5} aria-hidden />}
          </span>
          <DialogTitle className="text-h3 font-bold">{title}</DialogTitle>
          <DialogDescription className="text-label leading-relaxed text-text-secondary">{description}</DialogDescription>
        </div>

        {step === 'form' ? (
          <form onSubmit={submitForm} noValidate className="flex flex-col gap-5 px-6 pb-6">
            <Tabs value={mode} onValueChange={switchMode} dir="rtl">
              <TabsList className="grid h-12 w-full grid-cols-2 rounded-full bg-surface-soft p-1">
                <TabsTrigger value="signup" className="rounded-full">ثبت‌نام</TabsTrigger>
                <TabsTrigger value="login" className="rounded-full">ورود</TabsTrigger>
              </TabsList>
            </Tabs>

            {!cfg.smsReady && (
              <p role="alert" className="flex items-start gap-2 rounded-sm bg-warning/10 px-4 py-3 text-label text-text-primary">
                <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
                ارسال پیامک موقتاً در دسترس نیست. کمی بعد دوباره امتحان کنید.
              </p>
            )}
            {notice && <p role="status" className="rounded-sm bg-brand-sage/40 px-4 py-3 text-label text-text-primary">{notice}</p>}

            <FieldGroup className="gap-4">
              {mode === 'signup' && (
                <Field data-invalid={Boolean(errors.name)}>
                  <FieldLabel htmlFor="au-name">نام</FieldLabel>
                  <Input id="au-name" autoComplete="given-name" value={name} onChange={(e) => setName(e.target.value)} aria-invalid={Boolean(errors.name)} placeholder="مثلاً سارا" />
                  {errors.name && <FieldError>{errors.name}</FieldError>}
                </Field>
              )}
              <Field data-invalid={Boolean(errors.mobile)}>
                <FieldLabel htmlFor="au-mobile">شمارهٔ موبایل</FieldLabel>
                <Input id="au-mobile" dir="ltr" type="tel" inputMode="tel" autoComplete="tel" value={mobile} onChange={(e) => setMobile(e.target.value)} aria-invalid={Boolean(errors.mobile)} className="text-start" placeholder="09123456789" />
                {errors.mobile && <FieldError>{errors.mobile}</FieldError>}
              </Field>
              {mode === 'signup' && cfg.askAge && (
                <Field data-invalid={Boolean(errors.age)}>
                  <FieldLabel htmlFor="au-age">سن{!cfg.ageRequired && ' (اختیاری)'}</FieldLabel>
                  <FieldDescription>برای رعایت حداقل سن استفاده ({toFa(cfg.minAge)} سال) می‌پرسیم و فقط برای همین ذخیره می‌شود.</FieldDescription>
                  <Input id="au-age" dir="ltr" inputMode="numeric" autoComplete="off" value={age} onChange={(e) => setAge(e.target.value)} aria-invalid={Boolean(errors.age)} className="text-start" placeholder="۲۸" maxLength={3} />
                  {errors.age && <FieldError>{errors.age}</FieldError>}
                </Field>
              )}
              {mode === 'signup' && (
                <Field data-invalid={Boolean(errors.terms)} orientation="horizontal" className="items-start gap-3">
                  <Checkbox id="au-terms" checked={terms} onCheckedChange={(v) => setTerms(v === true)} aria-invalid={Boolean(errors.terms)} className="mt-1" />
                  <span className="flex flex-col gap-1">
                    <label htmlFor="au-terms" className="cursor-pointer text-label leading-relaxed">
                      <Link to="/terms" target="_blank" className="font-semibold text-brand-green hover:underline">شرایط استفاده</Link> و <Link to="/privacy" target="_blank" className="font-semibold text-brand-green hover:underline">حریم خصوصی</Link> را می‌خوانم و می‌پذیرم.
                    </label>
                    {errors.terms && <FieldError>{errors.terms}</FieldError>}
                  </span>
                </Field>
              )}
              {errors.form && <p role="alert" className="rounded-sm bg-error/10 px-4 py-3 text-label text-error">{errors.form}</p>}
            </FieldGroup>

            <Button type="submit" size="lg" className="w-full" disabled={pending || !cfg.smsReady || !formReady}>
              {pending ? <Spinner data-icon="inline-start" /> : <MessageSquareText data-icon="inline-start" aria-hidden />}
              دریافت کد تأیید
            </Button>
            <p className="text-center text-caption text-text-muted">اطلاعات شما فقط برای ساخت و پیگیری پروژه‌ها استفاده می‌شود.</p>
          </form>
        ) : (
          <div className="flex flex-col gap-5 px-6 pb-6">
            {notice && <p role="status" className="rounded-sm bg-brand-sage/40 px-4 py-3 text-label text-text-primary">{notice}</p>}
            <Field data-invalid={Boolean(errors.code)}>
              <FieldLabel htmlFor="au-code" className="sr-only">کد تأیید</FieldLabel>
              <Input
                id="au-code"
                ref={codeInput}
                dir="ltr"
                inputMode="numeric"
                autoComplete="one-time-code"
                value={code}
                onChange={(e) => onCode(e.target.value)}
                disabled={pending}
                aria-invalid={Boolean(errors.code)}
                maxLength={cfg.otpLength + 2}
                className="h-14 text-center text-h3 font-bold tracking-[0.5em]"
                placeholder={'•'.repeat(cfg.otpLength)}
              />
              {errors.code && <FieldError>{errors.code}</FieldError>}
              {sent?.devCode && <FieldDescription>کد آزمایشی (فقط در حالت توسعه): <bdi dir="ltr" className="font-bold">{sent.devCode}</bdi></FieldDescription>}
            </Field>

            <div className="flex items-center justify-between gap-3 text-label">
              <button type="button" onClick={() => { setStep('form'); setErrors({}); setNotice(null) }} className="flex items-center gap-2 font-semibold text-text-secondary hover:text-text-primary">
                <Pencil className="size-4" aria-hidden /> ویرایش شماره
              </button>
              {left > 0 ? (
                <span className="text-text-muted" aria-live="off">ارسال دوباره تا {toFa(left)} ثانیه</span>
              ) : (
                <button type="button" onClick={() => void requestCode()} disabled={pending} className="flex items-center gap-2 font-semibold text-brand-green hover:underline disabled:opacity-50">
                  <ArrowRight className="size-4 rotate-180" aria-hidden /> ارسال دوبارهٔ کد
                </button>
              )}
            </div>
            {pending && <p role="status" className="flex items-center justify-center gap-2 text-label text-text-muted"><Spinner /> در حال بررسی…</p>}
          </div>
        )}
    </>
  )
}

/** Sign-up and sign-in with a phone number and a code sent by SMS. Opens from anywhere via useCustomerStore().openAuth(). */
export function AuthDialog() {
  const open = useCustomerStore((s) => s.authOpen)
  const close = useCustomerStore((s) => s.closeAuth)
  return (
    <Dialog open={open} onOpenChange={(v) => !v && close()}>
      <DialogContent dir="rtl" lang="fa" className="max-w-md gap-0 overflow-hidden p-0 sm:max-w-md">
        <AuthBody />
      </DialogContent>
    </Dialog>
  )
}
