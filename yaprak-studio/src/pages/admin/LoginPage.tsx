import { useState } from 'react'
import type { FormEvent } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { Eye, EyeOff, Leaf } from 'lucide-react'
import { z } from 'zod'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Field, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Spinner } from '@/components/ui/spinner'
import { authService } from '@/services/auth.service'
import type { LoginResult } from '@/services/auth.service'
import { useAuthStore } from '@/store/auth.store'
import { usePageEnter } from '@/lib/motion'

const schema = z.object({
  email: z.string().min(1, 'ایمیل را وارد کنید.').email('ایمیل معتبر نیست.'),
  password: z.string().min(4, 'رمز عبور دست‌کم ۴ نویسه است.'),
})

type Errors = Partial<Record<'email' | 'password' | 'form', string>>

export function LoginPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const user = useAuthStore((s) => s.user)
  const login = useAuthStore((s) => s.login)
  const scope = usePageEnter()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [pending, setPending] = useState(false)
  const [errors, setErrors] = useState<Errors>({})
  const [step, setStep] = useState<Extract<LoginResult, { kind: 'code' }> | null>(null)
  const [code, setCode] = useState('')

  const from = (location.state as { from?: string } | null)?.from ?? '/admin'
  if (user) return <Navigate to={from} replace />

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const parsed = schema.safeParse({ email, password })
    if (!parsed.success) {
      const flat = parsed.error.flatten().fieldErrors
      return setErrors({ email: flat.email?.[0], password: flat.password?.[0] })
    }
    setErrors({})
    setPending(true)
    try {
      const res = await authService.login(parsed.data.email, parsed.data.password)
      if (res.kind === 'code') {
        setStep(res)
        setCode('')
        return
      }
      login(res.user)
      navigate(from, { replace: true })
    } catch (err) {
      setErrors({ form: err instanceof Error ? err.message : 'ورود انجام نشد. دوباره تلاش کنید.' })
    } finally {
      setPending(false)
    }
  }

  const verify = async (e: FormEvent) => {
    e.preventDefault()
    if (!step) return
    const digits = code.replace(/D/g, '')
    if (digits.length < 4) return setErrors({ form: 'کد پیامکی را کامل بنویسید.' })
    setErrors({})
    setPending(true)
    try {
      login(await authService.verify(step.challenge, digits))
      navigate(from, { replace: true })
    } catch (err) {
      setErrors({ form: err instanceof Error ? err.message : 'ورود انجام نشد. دوباره تلاش کنید.' })
    } finally {
      setPending(false)
    }
  }

  return (
    <div ref={scope} dir="rtl" lang="fa" className="grid min-h-dvh bg-canvas lg:grid-cols-2">
      <div className="flex flex-col justify-center px-6 py-10 sm:px-12 lg:px-20">
        <div className="mx-auto flex w-full max-w-sm flex-col gap-8">
          <div data-anim="head" className="flex items-center gap-3 text-brand-green" dir="ltr">
            <Leaf className="size-10" strokeWidth={1.5} aria-hidden />
            <span className="flex flex-col leading-none">
              <span className="text-[28px] font-medium tracking-[0.22em]">YAPRAK</span>
              <span className="mt-1 text-[10px] tracking-[0.32em] text-text-secondary">INTERIOR AI</span>
            </span>
          </div>

          <div data-anim="head" className="flex flex-col gap-2">
            <h1 className="text-h1 font-extrabold">ورود به پنل مدیریت</h1>
            <p className="text-body text-text-secondary">برای مدیریت مشتریان، گفتگوها و محصولات وارد شوید.</p>
          </div>

          {step ? (
            <form data-anim="block" onSubmit={verify} noValidate className="flex flex-col gap-6">
              {errors.form && (
                <Alert variant="destructive" role="alert">
                  <AlertDescription>{errors.form}</AlertDescription>
                </Alert>
              )}
              <p className="text-body text-text-secondary">
                کد تأیید به شمارهٔ <bdi dir="ltr" className="font-semibold text-text-primary">{step.mobileHint}</bdi> پیامک شد.
                {step.devCode && <> (حالت آزمایشی: <bdi dir="ltr">{step.devCode}</bdi>)</>}
              </p>
              <Field>
                <FieldLabel htmlFor="otp">کد تأیید</FieldLabel>
                <Input id="otp" dir="ltr" autoFocus autoComplete="one-time-code" inputMode="numeric" maxLength={8} value={code} onChange={(e) => setCode(e.target.value)} className="h-12 text-center text-h3 tracking-[0.4em]" />
              </Field>
              <Button type="submit" size="lg" disabled={pending}>
                {pending && <Spinner data-icon="inline-start" />} تأیید و ورود
              </Button>
              <Button type="button" variant="ghost" onClick={() => { setStep(null); setPassword(''); setErrors({}) }}>بازگشت و ورود دوباره</Button>
            </form>
          ) : (
          <form data-anim="block" onSubmit={submit} noValidate className="flex flex-col gap-6">
            {errors.form && (
              <Alert variant="destructive" role="alert">
                <AlertDescription>{errors.form}</AlertDescription>
              </Alert>
            )}
            <FieldGroup>
              <Field data-invalid={Boolean(errors.email)}>
                <FieldLabel htmlFor="email">ایمیل</FieldLabel>
                <Input id="email" type="email" dir="ltr" autoComplete="username" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} aria-invalid={Boolean(errors.email)} className="text-start" />
                {errors.email && <FieldError>{errors.email}</FieldError>}
              </Field>
              <Field data-invalid={Boolean(errors.password)}>
                <FieldLabel htmlFor="password">رمز عبور</FieldLabel>
                <div className="relative">
                  <Input id="password" type={show ? 'text' : 'password'} dir="ltr" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} aria-invalid={Boolean(errors.password)} className="pe-12 text-start" />
                  <Button type="button" variant="ghost" size="icon-sm" className="absolute end-1 top-1" aria-label={show ? 'پنهان کردن رمز' : 'نمایش رمز'} onClick={() => setShow(!show)}>
                    {show ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
                  </Button>
                </div>
                {errors.password && <FieldError>{errors.password}</FieldError>}
              </Field>
            </FieldGroup>
            <label className="flex min-h-11 cursor-pointer items-center gap-3 text-label font-semibold">
              <Checkbox defaultChecked /> مرا در این دستگاه به خاطر بسپار
            </label>
            <Button type="submit" size="lg" disabled={pending}>
              {pending && <Spinner data-icon="inline-start" />} ورود
            </Button>
          </form>
          )}
        </div>
      </div>

      <div data-anim="aside" className="relative hidden overflow-hidden lg:block">
        <img src="/images/room-studio.jpg" alt="" className="absolute inset-0 size-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-t from-brand-green/80 via-brand-green/20 to-transparent" aria-hidden />
        <div className="absolute inset-x-12 bottom-12 flex max-w-md flex-col gap-3 text-white">
          <p className="text-h2 font-bold">هر مشتری، یک پروژه‌ی طراحی؛ همه‌چیز یک‌جا.</p>
          <p className="text-body opacity-90">پیگیری سرنخ‌ها، پاسخ به گفتگوها و مدیریت کاتالوگ در یک پنل.</p>
        </div>
      </div>
    </div>
  )
}
